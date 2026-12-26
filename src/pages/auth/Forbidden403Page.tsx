import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export const Forbidden403Page: React.FC = () => {
  const { role } = useAuth();
  const navigate = useNavigate();

  const homePath = role ? `/${role.toLowerCase()}/dashboard` : '/login';

  return (
    <div className="min-h-screen bg-[#06152E] cyber-grid-bg text-[#F4F7FF] flex items-center justify-center p-6 text-center">
      <div className="relative max-w-md w-full bg-[#0D2240]/95 p-8 rounded-xl border border-[#245078] shadow-[0_18px_50px_rgba(3,10,24,0.65)]">
        <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#FF4D9D] rounded-tl-xl" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#00D9FF] rounded-br-xl" />

        <div className="w-14 h-14 bg-[#FF4D9D]/15 border border-[#FF4D9D]/40 text-[#FF4D9D] rounded-xl mx-auto flex items-center justify-center mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-[#F4F7FF]">403 - Không Có Quyền Truy Cập</h1>
        <p className="mt-2 text-sm text-[#A9BCD5] leading-relaxed">
          Tài khoản hiện tại của bạn không có đặc quyền để truy cập vào khu vực này. Hệ thống đảm bảo phân quyền nghiêm ngặt giữa Học sinh, Phụ huynh, Giáo viên và Quản trị viên.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => navigate(-1)}
            className="px-4 py-2 text-xs font-semibold text-[#F4F7FF] bg-[#0D2240] border border-[#00D9FF]/50 hover:bg-[#16365B] rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#00D9FF]" /> Quay lại
          </button>
          <Link
            to={homePath}
            className="px-4 py-2 text-xs font-bold text-[#06152E] bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#29E3FF] hover:to-[#4C8CFF] rounded-lg transition-all"
          >
            Về Dashboard của bạn
          </Link>
        </div>
      </div>
    </div>
  );
};
