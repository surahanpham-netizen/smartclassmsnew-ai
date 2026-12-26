import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  collection,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { User, RegisterUserData, Role } from '../types';

// Initialize Firebase App
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Authentication instance
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Firestore instance targeting the provisioned database ID
export const db =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);

// Export active config for user inspection
export const getActiveFirebaseConfig = () => ({
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
  appId: firebaseConfig.appId,
  storageBucket: firebaseConfig.storageBucket
});

// Test Firestore connectivity
export async function testFirestoreConnection(): Promise<{
  success: boolean;
  latencyMs?: number;
  error?: string;
}> {
  const start = performance.now();
  try {
    const pingDoc = doc(db, 'system', 'ping');
    // Try to write and then read server ping
    await setDoc(pingDoc, {
      ping: true,
      lastChecked: serverTimestamp(),
      appletId: '1cee065e-acf4-463f-b9b2-e9b29fed1c25'
    }, { merge: true });

    await getDocFromServer(pingDoc);
    const latencyMs = Math.round(performance.now() - start);
    return { success: true, latencyMs };
  } catch (err: any) {
    console.warn('[Firebase] Ping test encountered notice:', err);
    // Even if permission or offline, return clean diagnostic
    return {
      success: false,
      error: err?.message || 'Không thể kết nối tới Firestore'
    };
  }
}

// Google Sign-In helper
export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { user: result.user, error: null };
  } catch (err: any) {
    return { user: null, error: err?.message || 'Đăng nhập Google thất bại' };
  }
}

// Firebase Sign-out helper
export async function firebaseSignOut() {
  try {
    await signOut(auth);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

/**
 * Check if email or username is already registered in Firestore users
 */
export async function checkAccountAvailability(email: string, username: string): Promise<{
  available: boolean;
  field?: 'email' | 'username';
  error?: string;
}> {
  try {
    const usersCol = collection(db, 'users');

    // Check email
    const emailQuery = query(usersCol, where('email', '==', email.trim().toLowerCase()), limit(1));
    const emailSnap = await getDocs(emailQuery);
    if (!emailSnap.empty) {
      return { available: false, field: 'email', error: 'Email này đã được sử dụng trong hệ thống.' };
    }

    // Check username
    const usernameQuery = query(usersCol, where('username', '==', username.trim().toLowerCase()), limit(1));
    const usernameSnap = await getDocs(usernameQuery);
    if (!usernameSnap.empty) {
      return { available: false, field: 'username', error: 'Tên đăng nhập này đã có người sử dụng.' };
    }

    return { available: true };
  } catch (err: any) {
    console.warn('[Firebase] Availability check notice:', err);
    // If permission or offline, let Firebase Auth handle email uniqueness
    return { available: true };
  }
}

/**
 * Register a new user with Firebase Authentication (Email/Password)
 * and persist profile strictly into Firestore users collection.
 * Plaintext password is NEVER stored in Firestore!
 * Role is strictly checked: regular self-registration cannot be ADMIN.
 */
export async function registerWithFirebase(data: RegisterUserData): Promise<{
  success: boolean;
  user?: FirebaseUser;
  profile?: User;
  error?: string;
}> {
  try {
    const { fullName, email, username, password, phone, role } = data;

    // Security Gate: Disallow Admin self-registration
    if (role !== 'TEACHER' && role !== 'STUDENT' && role !== 'PARENT') {
      return {
        success: false,
        error: 'Vai trò đăng ký không hợp lệ. Quản trị viên chỉ được cấp bởi quản trị viên hệ thống.'
      };
    }

    // 1. Create account with Firebase Authentication
    const credential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    const fbUser = credential.user;

    // 2. Update display name in Firebase Auth
    try {
      await updateProfile(fbUser, {
        displayName: fullName.trim()
      });
    } catch (profileErr) {
      console.warn('Notice updating Firebase Auth displayName:', profileErr);
    }

    // 3. Prepare user profile object (without plain password!)
    const createdAtIso = new Date().toISOString();
    const userProfile: User = {
      id: fbUser.uid,
      email: email.trim().toLowerCase(),
      name: fullName.trim(),
      username: username.trim().toLowerCase(),
      role: role,
      phone: phone ? phone.trim() : undefined,
      avatar:
        role === 'TEACHER'
          ? 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80'
          : role === 'STUDENT'
          ? 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
          : 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
      createdAt: createdAtIso
    };

    // 4. Save profile strictly to Firestore users/{uid}
    const userDocRef = doc(db, 'users', fbUser.uid);
    await setDoc(userDocRef, {
      id: fbUser.uid,
      uid: fbUser.uid,
      name: userProfile.name,
      fullName: userProfile.name,
      email: userProfile.email,
      username: userProfile.username,
      phone: userProfile.phone || '',
      role: userProfile.role,
      avatar: userProfile.avatar || '',
      createdAt: createdAtIso,
      status: 'active'
    }, { merge: true });

    // 5. Sign out immediately so user can transition back to login page
    // and log in explicitly with their newly created credentials
    await signOut(auth);

    return {
      success: true,
      user: fbUser,
      profile: userProfile
    };
  } catch (err: any) {
    console.error('Firebase registration error:', err);
    let errorMsg = 'Đăng ký tài khoản không thành công, vui lòng thử lại.';
    if (err?.code === 'auth/email-already-in-use') {
      errorMsg = 'Địa chỉ email này đã được sử dụng. Vui lòng đăng nhập hoặc sử dụng email khác.';
    } else if (err?.code === 'auth/invalid-email') {
      errorMsg = 'Địa chỉ email không đúng định dạng.';
    } else if (err?.code === 'auth/weak-password') {
      errorMsg = 'Mật khẩu quá yếu. Vui lòng chọn mật khẩu từ 6 ký tự trở lên.';
    } else if (err?.code === 'auth/operation-not-allowed') {
      errorMsg = 'Phương thức đăng ký Email/Password chưa được kích hoạt trên Firebase.';
    } else if (err?.message) {
      errorMsg = err.message;
    }

    return {
      success: false,
      error: errorMsg
    };
  }
}

/**
 * Sign in with Firebase Auth using email/username & password
 */
export async function signInWithFirebaseEmailPassword(
  emailOrUsername: string,
  password: string
): Promise<{
  success: boolean;
  user?: FirebaseUser;
  profile?: User;
  error?: string;
  code?: string;
}> {
  try {
    let emailToUse = emailOrUsername.trim().toLowerCase();

    // If input is not an email format, try resolving username in Firestore
    if (!emailToUse.includes('@')) {
      try {
        const usersCol = collection(db, 'users');
        const q = query(usersCol, where('username', '==', emailToUse), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
          emailToUse = snap.docs[0].data().email;
        }
      } catch (err) {
        console.warn('Notice resolving username to email:', err);
      }
    }

    const credential = await signInWithEmailAndPassword(auth, emailToUse, password);
    const fbUser = credential.user;

    // Fetch user profile from Firestore
    let profile: User | undefined;
    try {
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      if (snap.exists()) {
        const data = snap.data();
        profile = {
          id: fbUser.uid,
          email: data.email || fbUser.email || '',
          name: data.name || fbUser.displayName || 'Người dùng Smart Class',
          username: data.username,
          role: (data.role as Role) || 'TEACHER',
          phone: data.phone,
          avatar: data.avatar || fbUser.photoURL || undefined,
          createdAt: data.createdAt
        };
      }
    } catch (e) {
      console.warn('Notice fetching user profile from Firestore:', e);
    }

    return {
      success: true,
      user: fbUser,
      profile
    };
  } catch (err: any) {
    return {
      success: false,
      code: err?.code,
      error: err?.message || 'Đăng nhập không thành công'
    };
  }
}
