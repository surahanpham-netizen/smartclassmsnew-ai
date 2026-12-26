import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  UserPlus,
  GraduationCap,
  Users,
  User,
  Eye,
  EyeOff,
  Mail,
  Lock,
  Phone,
  AtSign,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ShieldAlert
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { checkAccountAvailability } from '../../services/firebase';

type AllowedRegisterRole = 'TEACHER' | 'STUDENT' | 'PARENT';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<AllowedRegisterRole>('TEACHER');

  // UI states
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Email format validation helper
  const isValidEmail = (emailStr: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(emailStr.trim());
  };

  // Username format validation helper (letters, numbers, underscore, 3-24 chars)
  const isValidUsername = (usernameStr: string): boolean => {
    const usernameRegex = /^[a-zA-Z0-9_.-]{3,30}$/;
    return usernameRegex.test(usernameStr.trim());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // 1. Check required fields
    if (!fullName.trim()) {
      setFormError('Vui lòng nhập Họ và tên.');
      return;
    }

    if (!email.trim()) {
      setFormError('Vui lòng nhập địa chỉ Email.');
      return;
    }

    if (!isValidEmail(email)) {
      setFormError('Định dạng Email không hợp lệ (Ví dụ: name@example.com).');
      return;
    }

    if (!username.trim()) {
      setFormError('Vui lòng nhập Tên đăng nhập.');
      return;
    }

    if (!isValidUsername(username)) {
      setFormError('Tên đăng nhập phải từ 3 đến 30 ký tự, không dấu cách và không ký tự đặc biệt.');
      return;
    }

    if (!password) {
      setFormError('Vui lòng nhập Mật khẩu.');
      return;
    }

    if (password.length < 6) {
      setFormError('Mật khẩu phải có tối thiểu 6 ký tự để đảm bảo an toàn.');
      return;
    }

    if (password !== confirmPassword) {
      setFormError('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    // Role check: explicitly disallow ADMIN
    if (role !== 'TEACHER' && role !== 'STUDENT' && role !== 'PARENT') {
      setFormError('Vai trò đăng ký không hợp lệ.');
      return;
    }

    setIsLoading(true);

    try {
      // Pre-check availability in Firestore / users
      const availability = await checkAccountAvailability(email, username);
      if (!availability.available && availability.error) {
        setFormError(availability.error);
        setIsLoading(false);
        return;
      }

      // Perform Firebase Auth registration and Firestore user profile write
      const result = await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        username: username.trim().toLowerCase(),
        password,
        phone: phone.trim() || undefined,
        role
      });

      if (!result.success) {
        const errorMsg = result.error || 'Đăng ký tài khoản không thành công. Vui lòng thử lại.';
        setFormError(errorMsg);
        toastError(errorMsg);
        setIsLoading(false);
        return;
      }

      // Success notification
      success('Đăng ký tài khoản thành công! Vui lòng đăng nhập bằng tài khoản vừa tạo.');

      // Redirect to login page with pre-filled email and registration state
      navigate('/login', {
        replace: true,
        state: {
          email: email.trim().toLowerCase(),
          registered: true,
          role
        }
      });
    } catch (err: any) {
      console.error('Registration submit error:', err);
      const msg = err?.message || 'Có lỗi xảy ra trong quá trình đăng ký';
      setFormError(msg);
      toastError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06152E] cyber-grid-bg text-[#F4F7FF] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Brand Header */}
      <div className="relative z-10 sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/login" className="inline-block transition-transform hover:scale-105">
          <div className="w-12 h-12 bg-gradient-to-br from-[#00D9FF]/20 to-[#367CFF]/20 border border-[#00D9FF]/60 rounded-xl mx-auto flex items-center justify-center text-[#00D9FF] font-extrabold text-xl shadow-[0_0_20px_rgba(0,217,255,0.2)]">
            SC
          </div>
        </Link>
        <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-[#F4F7FF]">
          Tạo Tài Khoản SMART CLASS
        </h2>
        <p className="mt-1 text-xs text-[#A9BCD5]">
          Hệ sinh thái kết nối Giáo viên, Học sinh và Phụ huynh
        </p>
      </div>

      <div className="relative z-10 mt-6 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="relative bg-[#0D2240]/95 py-8 px-6 sm:px-9 shadow-[0_18px_50px_rgba(3,10,24,0.65)] rounded-xl border border-[#245078]">
          <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00D9FF] rounded-tl-xl" />
          <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#367CFF] rounded-br-xl" />

          {/* Error Banner */}
          {formError && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#FF4D9D]/12 border border-[#FF4D9D]/40 flex items-start gap-3 text-[#FF85BC] text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF4D9D]" />
              <div className="flex-1 font-medium">{formError}</div>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            {/* 1. Chọn vai trò đăng ký */}
            <div>
              <label className="block text-xs font-semibold text-[#A9BCD5] mb-2">
                Vai trò đăng ký của bạn <span className="text-[#FF4D9D]">*</span>:
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('TEACHER')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                    role === 'TEACHER'
                      ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#00D9FF]'
                      : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5]'
                  }`}
                >
                  <GraduationCap className={`w-5 h-5 mb-1 ${role === 'TEACHER' ? 'text-[#00D9FF]' : 'text-[#A9BCD5]'}`} />
                  <span>Giáo viên</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('STUDENT')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                    role === 'STUDENT'
                      ? 'border-[#18D9A0] bg-[#18D9A0]/15 text-[#18D9A0]'
                      : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5]'
                  }`}
                >
                  <User className={`w-5 h-5 mb-1 ${role === 'STUDENT' ? 'text-[#18D9A0]' : 'text-[#A9BCD5]'}`} />
                  <span>Học sinh</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('PARENT')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                    role === 'PARENT'
                      ? 'border-[#A45CFF] bg-[#A45CFF]/15 text-[#C79BFF]'
                      : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5]'
                  }`}
                >
                  <Users className={`w-5 h-5 mb-1 ${role === 'PARENT' ? 'text-[#A45CFF]' : 'text-[#A9BCD5]'}`} />
                  <span>Phụ huynh</span>
                </button>
              </div>

              {/* Note on Admin */}
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#A9BCD5] bg-[#081A35] px-3 py-2 rounded-lg border border-[#245078]">
                <ShieldAlert className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" />
                <span>
                  Lưu ý: Quyền Quản trị viên chỉ được cấp bởi Quản trị viên hệ thống.
                </span>
              </div>
            </div>

            {/* 2. Họ và tên */}
            <div>
              <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                Họ và tên <span className="text-[#FF4D9D]">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={e => {
                  setFullName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Ví dụ: Nguyễn Văn An"
                className="w-full px-3.5 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none transition-all"
              />
            </div>

            {/* 3. Email và Tên đăng nhập */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                  Địa chỉ Email <span className="text-[#FF4D9D]">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A9BCD5]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => {
                      setEmail(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="name@example.com"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                  Tên đăng nhập <span className="text-[#FF4D9D]">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A9BCD5]">
                    <AtSign className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={e => {
                      setUsername(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="nguyenvanan"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            {/* 4. Số điện thoại */}
            <div>
              <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                Số điện thoại <span className="text-[#A9BCD5]/60 font-normal">(không bắt buộc)</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A9BCD5]">
                  <Phone className="w-4 h-4" />
                </div>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="0912 345 678"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none transition-all"
                />
              </div>
            </div>

            {/* 5. Mật khẩu và Xác nhận mật khẩu */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                  Mật khẩu <span className="text-[#FF4D9D]">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A9BCD5]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => {
                      setPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Tối thiểu 6 ký tự"
                    className="w-full pl-9 pr-9 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex={-1}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#A9BCD5] hover:text-[#00D9FF] cursor-pointer"
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                  Xác nhận mật khẩu <span className="text-[#FF4D9D]">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A9BCD5]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={e => {
                      setConfirmPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Nhập lại mật khẩu"
                    className={`w-full pl-9 pr-9 py-2.5 text-sm bg-[#081A35] border text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:ring-1 outline-none transition-all ${
                      confirmPassword && password !== confirmPassword
                        ? 'border-[#FF4D9D] focus:border-[#FF4D9D] focus:ring-[#FF4D9D]'
                        : 'border-[#245078] focus:border-[#00D9FF] focus:ring-[#00D9FF]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    tabIndex={-1}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#A9BCD5] hover:text-[#00D9FF] cursor-pointer"
                    title={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {confirmPassword && (
              <div className="text-[11px] flex items-center gap-1.5">
                {password === confirmPassword ? (
                  <span className="text-[#18D9A0] font-medium inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mật khẩu xác nhận trùng khớp
                  </span>
                ) : (
                  <span className="text-[#FF4D9D] font-medium inline-flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Mật khẩu xác nhận chưa trùng khớp
                  </span>
                )}
              </div>
            )}

            {/* Submit button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#29E3FF] hover:to-[#4C8CFF] text-[#06152E] text-sm font-bold rounded-lg shadow-[0_0_20px_rgba(0,217,255,0.28)] transition-all cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-[#06152E] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Đăng ký tài khoản</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Firebase Authentication Security Notice */}
          <div className="mt-5 p-3 rounded-lg bg-[#081A35] border border-[#245078] text-[11px] text-[#A9BCD5] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" />
            <div>
              Tài khoản được bảo vệ qua <strong className="text-[#F4F7FF]">Firebase Authentication</strong>. Mật khẩu được mã hóa an toàn và không bao giờ lưu dưới dạng văn bản thô.
            </div>
          </div>

          {/* Link back to Login */}
          <div className="mt-5 pt-4 border-t border-[#245078]/70 text-center">
            <p className="text-xs text-[#A9BCD5]">
              Đã có tài khoản?{' '}
              <Link
                to="/login"
                className="font-bold text-[#00D9FF] hover:text-[#65BFFF] transition-colors inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Đăng nhập ngay
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
