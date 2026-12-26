import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const { success } = useToast();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setSubmitted(true);
    success('Đã gửi mã hướng dẫn khôi phục về hòm thư của bạn');
  };

  return (
    <div className="min-h-screen bg-[#06152E] cyber-grid-bg text-[#F4F7FF] flex items-center justify-center p-6">
      <div className="relative max-w-md w-full bg-[#0D2240]/95 p-8 rounded-xl border border-[#245078] shadow-[0_18px_50px_rgba(3,10,24,0.65)]">
        <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00D9FF] rounded-tl-xl" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#367CFF] rounded-br-xl" />

        <div className="w-12 h-12 bg-[#00D9FF]/12 border border-[#00D9FF]/40 text-[#00D9FF] rounded-xl mx-auto flex items-center justify-center mb-4">
          <KeyRound className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-center text-[#F4F7FF]">Khôi Phục Mật Khẩu</h1>
        <p className="mt-1 text-xs text-center text-[#A9BCD5]">
          Nhập địa chỉ email liên kết với tài khoản SMART CLASS của bạn
        </p>

        {submitted ? (
          <div className="mt-6 p-4 rounded-xl bg-[#18D9A0]/12 border border-[#18D9A0]/40 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#18D9A0] mx-auto mb-2" />
            <p className="text-xs font-semibold text-[#F4F7FF]">
              Kiểm tra email của bạn ({email})
            </p>
            <p className="text-[11px] text-[#A9BCD5] mt-1">
              Hệ thống đã gửi liên kết đặt lại mật khẩu tạm thời.
            </p>
            <Link
              to="/login"
              className="inline-block mt-4 text-xs font-bold text-[#00D9FF] hover:text-[#65BFFF] hover:underline"
            >
              Quay lại đăng nhập
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                Email tài khoản
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="teacher@smartclass.local"
                className="w-full px-3.5 py-2.5 text-sm bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/50 rounded-lg focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#29E3FF] hover:to-[#4C8CFF] text-[#06152E] font-bold text-xs rounded-lg shadow-[0_0_16px_rgba(0,217,255,0.25)] transition-all cursor-pointer"
            >
              Gửi Liên Kết Khôi Phục
            </button>

            <div className="text-center pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-xs text-[#A9BCD5] hover:text-[#00D9FF] font-medium transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Quay lại đăng nhập
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
