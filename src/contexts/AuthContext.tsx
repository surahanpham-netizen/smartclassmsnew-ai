import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, Role, RegisterUserData } from '../types';
import { StorageService, initializeStorage } from '../services/storage';
import { ALL_SEED_USERS } from '../data/seedData';
import {
  auth,
  signInWithGoogle,
  firebaseSignOut,
  db,
  registerWithFirebase,
  signInWithFirebaseEmailPassword
} from '../services/firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { clearMemorySession } from '../services/assignmentApi';

interface AuthContextType {
  currentUser: User | null;
  role: Role | null;
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  login: (email: string, role: Role) => Promise<boolean>;
  loginWithCredentials: (
    emailOrUsername: string,
    password: string,
    fallbackRole?: Role
  ) => Promise<{ success: boolean; error?: string; role?: Role }>;
  register: (data: RegisterUserData) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: (defaultRole?: Role) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  switchRole: (role: Role) => void;
  updateUser: (user: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    initializeStorage();
    const storedUser = StorageService.getCurrentUser();
    if (storedUser) {
      setCurrentUser(storedUser);
    }

    // Subscribe to Firebase Auth state
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        // Try getting Firestore user profile first
        try {
          const userDoc = await getDoc(doc(db, 'users', fbUser.uid));
          if (userDoc.exists()) {
            const data = userDoc.data();
            const profile: User = {
              id: fbUser.uid,
              email: data.email || fbUser.email || '',
              name: data.name || fbUser.displayName || 'Người dùng Smart Class',
              username: data.username,
              role: (data.role as Role) || 'TEACHER',
              phone: data.phone,
              avatar: data.avatar || fbUser.photoURL || undefined,
              createdAt: data.createdAt
            };
            StorageService.setCurrentUser(profile);
            setCurrentUser(profile);
            const currentUsers = StorageService.getUsers();
            if (!currentUsers.some(u => u.id === profile.id)) {
              StorageService.setUsers([...currentUsers, profile]);
            }
            setLoading(false);
            return;
          }
        } catch (e) {
          console.warn('Notice checking Firestore user:', e);
        }

        // If there is a Firebase user logged in, match or create user profile in Storage
        const email = fbUser.email || '';
        const users = StorageService.getUsers();
        let target = users.find(u => u.email.toLowerCase() === email.toLowerCase());
        if (!target) {
          target = {
            id: fbUser.uid,
            email: email,
            name: fbUser.displayName || email.split('@')[0] || 'Người dùng Firebase',
            role: 'TEACHER',
            avatar: fbUser.photoURL || undefined
          };
          StorageService.setUsers([...users, target]);
        }
        StorageService.setCurrentUser(target);
        setCurrentUser(target);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async (defaultRole: Role = 'TEACHER'): Promise<{ success: boolean; error?: string }> => {
    const { user, error } = await signInWithGoogle();
    if (error || !user) {
      return { success: false, error: error || 'Đăng nhập Google không thành công' };
    }

    const email = user.email || '';
    const users = StorageService.getUsers();
    let target = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!target) {
      target = {
        id: user.uid,
        email: email,
        name: user.displayName || 'Giáo viên Google',
        role: defaultRole,
        avatar: user.photoURL || undefined
      };
      StorageService.setUsers([...users, target]);
    }

    // Sync profile to Firestore users collection
    try {
      await setDoc(doc(db, 'users', target.id), target, { merge: true });
    } catch (e) {
      console.warn('Sync profile to Firestore notice:', e);
    }

    StorageService.setCurrentUser(target);
    setCurrentUser(target);

    StorageService.addAuditLog({
      userName: target.name,
      userRole: target.role,
      action: 'Đăng nhập Firebase Google Auth',
      entity: 'Auth',
      entityId: target.id,
      details: `Đăng nhập Google thành công với vai trò ${target.role}`
    });

    return { success: true };
  };

  const register = async (data: RegisterUserData): Promise<{ success: boolean; error?: string }> => {
    // 1. Enforce Role security: never allow ADMIN self-registration
    if (data.role !== 'TEACHER' && data.role !== 'STUDENT' && data.role !== 'PARENT') {
      return {
        success: false,
        error: 'Vai trò đăng ký không hợp lệ. Quản trị viên chỉ có thể được chỉ định bởi quản trị viên hệ thống.'
      };
    }

    // 2. Pre-check email & username in local storage
    const currentUsers = StorageService.getUsers();
    const emailNorm = data.email.trim().toLowerCase();
    const userNorm = data.username.trim().toLowerCase();

    if (currentUsers.some(u => u.email.toLowerCase() === emailNorm)) {
      return {
        success: false,
        error: 'Địa chỉ email này đã được sử dụng. Vui lòng đăng nhập hoặc sử dụng email khác.'
      };
    }

    if (currentUsers.some(u => u.username && u.username.toLowerCase() === userNorm)) {
      return {
        success: false,
        error: 'Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên đăng nhập khác.'
      };
    }

    // 3. Register user with Firebase Auth + persist to Firestore (NO plaintext password in DB!)
    const res = await registerWithFirebase(data);
    if (!res.success || !res.profile) {
      return {
        success: false,
        error: res.error || 'Đăng ký tài khoản thất bại'
      };
    }

    // 4. Cache user profile in StorageService (without password)
    StorageService.setUsers([...currentUsers, res.profile]);

    // 5. Add Audit Log
    StorageService.addAuditLog({
      userName: res.profile.name,
      userRole: res.profile.role,
      action: 'Đăng ký tài khoản',
      entity: 'Auth',
      entityId: res.profile.id,
      details: `Đăng ký thành công tài khoản ${res.profile.email} với vai trò ${res.profile.role}`
    });

    return { success: true };
  };

  const loginWithCredentials = async (
    emailOrUsername: string,
    password: string,
    fallbackRole: Role = 'TEACHER'
  ): Promise<{ success: boolean; error?: string; role?: Role }> => {
    const trimmedInput = emailOrUsername.trim();
    if (!trimmedInput || !password.trim()) {
      return { success: false, error: 'Vui lòng nhập đầy đủ thông tin đăng nhập' };
    }

    // 1. Attempt real Firebase Authentication
    const fbRes = await signInWithFirebaseEmailPassword(trimmedInput, password);
    if (fbRes.success && fbRes.user) {
      let userProfile = fbRes.profile;
      if (!userProfile) {
        const users = StorageService.getUsers();
        userProfile =
          users.find(
            u =>
              u.id === fbRes.user!.uid ||
              u.email.toLowerCase() === (fbRes.user!.email || '').toLowerCase()
          ) || {
            id: fbRes.user.uid,
            email: fbRes.user.email || trimmedInput,
            name: fbRes.user.displayName || trimmedInput.split('@')[0],
            role: fallbackRole
          };
      }

      StorageService.setCurrentUser(userProfile);
      setCurrentUser(userProfile);

      // Keep user in storage
      const currentUsers = StorageService.getUsers();
      if (!currentUsers.some(u => u.id === userProfile!.id)) {
        StorageService.setUsers([...currentUsers, userProfile]);
      }

      StorageService.addAuditLog({
        userName: userProfile.name,
        userRole: userProfile.role,
        action: 'Đăng nhập Firebase Email Auth',
        entity: 'Auth',
        entityId: userProfile.id,
        details: `Đăng nhập thành công với vai trò ${userProfile.role}`
      });

      return { success: true, role: userProfile.role };
    }

    // 2. Fallback to Local Storage/Seed Users for predefined demo accounts
    const queryLower = trimmedInput.toLowerCase();
    const users = StorageService.getUsers();
    const matched = users.find(
      u =>
        u.email.toLowerCase() === queryLower ||
        (u.username && u.username.toLowerCase() === queryLower)
    );

    if (matched) {
      StorageService.setCurrentUser(matched);
      setCurrentUser(matched);
      StorageService.addAuditLog({
        userName: matched.name,
        userRole: matched.role,
        action: 'Đăng nhập tài khoản hệ thống',
        entity: 'Auth',
        entityId: matched.id,
        details: `Đăng nhập thành công với vai trò ${matched.role}`
      });
      return { success: true, role: matched.role };
    }

    // 3. Fallback for demo role selector if user typed sample credentials
    if (
      queryLower.includes('teacher') ||
      queryLower.includes('student') ||
      queryLower.includes('parent') ||
      queryLower.includes('admin')
    ) {
      const target =
        users.find(u => u.role === fallbackRole) ||
        ALL_SEED_USERS.find(u => u.role === fallbackRole) ||
        ALL_SEED_USERS[1];
      StorageService.setCurrentUser(target);
      setCurrentUser(target);
      return { success: true, role: target.role };
    }

    // Specific Firebase Auth error translation
    let errorMsg = fbRes.error || 'Email hoặc mật khẩu không chính xác';
    if (fbRes.code === 'auth/invalid-credential' || fbRes.code === 'auth/wrong-password') {
      errorMsg = 'Email/tên đăng nhập hoặc mật khẩu không chính xác.';
    } else if (fbRes.code === 'auth/user-not-found') {
      errorMsg = 'Tài khoản không tồn tại. Vui lòng kiểm tra lại hoặc đăng ký tài khoản mới.';
    } else if (fbRes.code === 'auth/too-many-requests') {
      errorMsg = 'Quá nhiều lần thử đăng nhập không thành công. Vui lòng thử lại sau ít phút.';
    }

    return { success: false, error: errorMsg };
  };

  const login = async (email: string, role: Role): Promise<boolean> => {
    // Look up by role or email
    const users = StorageService.getUsers();
    let target = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!target) {
      target = users.find(u => u.role === role);
    }
    if (!target) {
      target = ALL_SEED_USERS.find(u => u.role === role) || ALL_SEED_USERS[1];
    }

    StorageService.setCurrentUser(target);
    setCurrentUser(target);
    StorageService.addAuditLog({
      userName: target.name,
      userRole: target.role,
      action: 'Đăng nhập hệ thống',
      entity: 'Auth',
      entityId: target.id,
      details: `Đăng nhập thành công với vai trò ${target.role}`
    });
    return true;
  };

  const switchRole = (newRole: Role) => {
    clearMemorySession();
    const users = StorageService.getUsers();
    const targetUser = users.find(u => u.role === newRole) || ALL_SEED_USERS.find(u => u.role === newRole);
    if (targetUser) {
      StorageService.setCurrentUser(targetUser);
      setCurrentUser(targetUser);
      StorageService.addAuditLog({
        userName: targetUser.name,
        userRole: targetUser.role,
        action: 'Chuyển đổi vai trò demo',
        entity: 'Auth',
        entityId: targetUser.id,
        details: `Chuyển vai trò sang ${newRole}`
      });
    }
  };

  const logout = () => {
    clearMemorySession();
    if (currentUser) {
      StorageService.addAuditLog({
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Đăng xuất',
        entity: 'Auth',
        entityId: currentUser.id,
        details: 'Người dùng đăng xuất khỏi phiên làm việc'
      });
    }
    firebaseSignOut();
    setCurrentUser(null);
    setFirebaseUser(null);
    localStorage.removeItem('sc_current_user');
  };

  const updateUser = (data: Partial<User>) => {
    if (!currentUser) return;
    const updated = { ...currentUser, ...data };
    setCurrentUser(updated);
    StorageService.setCurrentUser(updated);

    const allUsers = StorageService.getUsers();
    const newUsers = allUsers.map(u => (u.id === updated.id ? updated : u));
    StorageService.setUsers(newUsers);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06152E] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-[#00D9FF] border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-cyber font-semibold text-[#A9BCD5]">Đang khởi tạo Smart Class...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        role: currentUser?.role || null,
        firebaseUser,
        isAuthenticated: !!currentUser,
        login,
        loginWithCredentials,
        register,
        loginWithGoogle,
        logout,
        switchRole,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
