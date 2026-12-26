import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { LogIn, Shield, GraduationCap, Users, User, ArrowRight, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Role } from '../../types';

export const LoginPage: React.FC = () => {
  const { loginWithCredentials, loginWithGoogle } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('teacher@smartclass.local');
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<Role>('TEACHER');
  const [isLoading, setIsLoading] = useState(false);
  const [justRegistered, setJustRegistered] = useState(false);

  // Check if redirected from Registration page
  useEffect(() => {
    if (location.state && (location.state as any).registered) {
      const stateObj = location.state as { email?: string; role?: Role; registered?: boolean };
      if (stateObj.email) {
        setEmail(stateObj.email);
        setPassword('');
      }
      if (stateObj.role) {
        setSelectedRole(stateObj.role);
      }
      setJustRegistered(true);
    }
  }, [location.state]);

  const handleRoleQuickSelect = (role: Role, defaultEmail: string) => {
    setSelectedRole(role);
    setEmail(defaultEmail);
    setPassword('123456');
    setJustRegistered(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      error('Vui lòng nhập đầy đủ email và mật khẩu');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginWithCredentials(email, password, selectedRole);
      if (res.success) {
        const targetRole = res.role || selectedRole;
        success(`Đăng nhập thành công với vai trò ${targetRole}`);
        navigate(`/${targetRole.toLowerCase()}/dashboard`);
      } else {
        error(res.error || 'Đăng nhập không thành công, vui lòng thử lại');
      }
    } catch (err: any) {
      error('Đăng nhập không thành công, vui lòng thử lại');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06152E] cyber-grid-bg text-[#F4F7FF] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Subtle Ambient Blue Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[260px] rounded-full bg-[#00D9FF]/8 blur-[120px]" />
        <div className="absolute -bottom-32 right-1/4 w-[420px] h-[240px] rounded-full bg-[#367CFF]/10 blur-[120px]" />
      </div>

      <div className="relative z-10 sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="w-14 h-14 bg-gradient-to-br from-[#00D9FF]/20 to-[#367CFF]/20 border border-[#00D9FF]/60 rounded-xl mx-auto flex items-center justify-center shadow-[0_0_24px_rgba(0,217,255,0.22)] relative">
          <span className="text-lg font-extrabold tracking-wider text-[#00D9FF]">SC</span>
          <span className="absolute -top-[1px] -left-[1px] w-2.5 h-2.5 border-t-2 border-l-2 border-[#00D9FF]" />
          <span className="absolute -bottom-[1px] -right-[1px] w-2.5 h-2.5 border-b-2 border-r-2 border-[#367CFF]" />
        </div>
        <h2 className="mt-4 text-2xl font-extrabold tracking-wide text-[#F4F7FF] uppercase">
          SMART CLASS
        </h2>
        <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#00D9FF]">
          AI-POWERED SMART CLASSROOM MANAGEMENT SYSTEM
        </p>
      </div>

      <div className="relative z-10 mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="relative bg-[#0D2240]/95 py-7 px-6 sm:px-9 rounded-xl border border-[#245078] shadow-[0_18px_50px_rgba(3,10,24,0.65)]">
          {/* Corner Accents */}
          <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00D9FF] rounded-tl-xl" />
          <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#367CFF] rounded-tr-xl" />
          <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#367CFF] rounded-bl-xl" />
          <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#00D9FF] rounded-br-xl" />

          {/* Registration Success Banner */}
          {justRegistered && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#18D9A0]/12 border border-[#18D9A0]/40 flex items-start gap-3 text-[#18D9A0] text-xs">
              <CheckCircle2 className="w-4 h-4 text-[#18D9A0] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#F4F7FF]">Đăng ký tài khoản thành công!</p>
                <p className="text-[11px] text-[#A9BCD5] mt-0.5">
                  Vui lòng nhập mật khẩu bạn vừa thiết lập để đăng nhập vào Smart Class.
                </p>
              </div>
            </div>
          )}

          {/* Demo Account Fast-Fill Switcher */}
          <div className="mb-6">
            <span className="block text-[11px] font-semibold text-[#A9BCD5] uppercase tracking-wider mb-2.5">
              Chọn nhanh tài khoản Demo:
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleRoleQuickSelect('TEACHER', 'teacher@smartclass.local')}
                className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedRole === 'TEACHER'
                    ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#00D9FF] shadow-[0_0_12px_rgba(0,217,255,0.18)]'
                    : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF]'
                }`}
              >
                <GraduationCap className="w-4 h-4 text-[#00D9FF] shrink-0" />
                <span className="truncate">Giáo viên</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleQuickSelect('STUDENT', 'student@smartclass.local')}
                className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedRole === 'STUDENT'
                    ? 'border-[#18D9A0] bg-[#18D9A0]/15 text-[#18D9A0] shadow-[0_0_12px_rgba(24,217,160,0.18)]'
                    : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF]'
                }`}
              >
                <User className="w-4 h-4 text-[#18D9A0] shrink-0" />
                <span className="truncate">Học sinh</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleQuickSelect('PARENT', 'parent@smartclass.local')}
                className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedRole === 'PARENT'
                    ? 'border-[#A45CFF] bg-[#A45CFF]/15 text-[#C79BFF] shadow-[0_0_12px_rgba(164,92,255,0.2)]'
                    : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF]'
                }`}
              >
                <Users className="w-4 h-4 text-[#A45CFF] shrink-0" />
                <span className="truncate">Phụ huynh</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleQuickSelect('ADMIN', 'admin@smartclass.local')}
                className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedRole === 'ADMIN'
                    ? 'border-[#FF4D9D] bg-[#FF4D9D]/15 text-[#FF4D9D] shadow-[0_0_12px_rgba(255,77,157,0.18)]'
                    : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF]'
                }`}
              >
                <Shield className="w-4 h-4 text-[#FF4D9D] shrink-0" />
                <span className="truncate">Quản trị viên</span>
              </button>
            </div>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                Email hoặc Tên đăng nhập
              </label>
              <input
                type="text"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@smartclass.local"
                className="w-full px-3.5 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none transition-all"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#A9BCD5]">
                  Mật khẩu
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#00D9FF] hover:text-[#65BFFF] transition-colors"
                >
                  Quên mật khẩu?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none transition-all"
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
                Vai trò truy cập
              </label>
              <select
                value={selectedRole}
                onChange={e => setSelectedRole(e.target.value as Role)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none"
              >
                <option value="TEACHER">Giáo viên (Quản lý lớp, điểm, bài tập)</option>
                <option value="STUDENT">Học sinh (Xem lịch học, nộp bài, kiểm tra)</option>
                <option value="PARENT">Phụ huynh (Theo dõi điểm, chuyên cần con)</option>
                <option value="ADMIN">Quản trị viên (Toàn quyền hệ thống)</option>
              </select>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#29E3FF] hover:to-[#4C8CFF] text-[#06152E] text-sm font-bold rounded-lg shadow-[0_0_20px_rgba(0,217,255,0.3)] transition-all cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-[#06152E] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Đăng nhập hệ thống</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Firebase Google Auth Divider */}
          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#245078]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-[#0D2240] px-2.5 text-[#A9BCD5]">hoặc qua Firebase Auth</span>
            </div>
          </div>

          {/* Firebase Google Sign In */}
          <button
            type="button"
            onClick={async () => {
              setIsLoading(true);
              const res = await loginWithGoogle(selectedRole);
              setIsLoading(false);
              if (res.success) {
                success('Đăng nhập Google Firebase thành công!');
                navigate(`/${selectedRole.toLowerCase()}/dashboard`);
              } else {
                error(res.error || 'Đăng nhập Google thất bại');
              }
            }}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/60 text-[#F4F7FF] text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Đăng nhập với Google (Firebase Auth)</span>
          </button>

          {/* Registration CTA Button right below Google login */}
          <div className="mt-5 pt-4 border-t border-[#245078]/70 text-center">
            <p className="text-xs text-[#A9BCD5] mb-2">
              Chưa có tài khoản?
            </p>
            <Link
              to="/register"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-[#00D9FF]/60 bg-[#081A35] text-[#00D9FF] hover:bg-[#16365B] text-xs font-bold transition-all"
            >
              <span>Đăng ký ngay</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-4 text-center text-xs text-[#A9BCD5]/80">
            Mật khẩu mẫu mặc định: <code className="bg-[#081A35] border border-[#245078] px-1.5 py-0.5 rounded font-mono text-[#00D9FF]">123456</code>
          </div>
        </div>
      </div>
    </div>
  );
};
