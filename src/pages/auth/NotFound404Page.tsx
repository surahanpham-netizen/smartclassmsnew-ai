import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, Home } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export const NotFound404Page: React.FC = () => {
  const { role } = useAuth();
  const homePath = role ? `/${role.toLowerCase()}/dashboard` : '/login';

  return (
    <div className="min-h-screen bg-[#06152E] cyber-grid-bg text-[#F4F7FF] flex items-center justify-center p-6 text-center">
      <div className="relative max-w-md w-full bg-[#0D2240]/95 p-8 rounded-xl border border-[#245078] shadow-[0_18px_50px_rgba(3,10,24,0.65)]">
        <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00D9FF] rounded-tl-xl" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#367CFF] rounded-br-xl" />

        <div className="w-14 h-14 bg-[#00D9FF]/12 border border-[#00D9FF]/40 text-[#00D9FF] rounded-xl mx-auto flex items-center justify-center mb-4">
          <FileQuestion className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-[#F4F7FF]">404 - Không Tìm Thấy Trang</h1>
        <p className="mt-2 text-sm text-[#A9BCD5] leading-relaxed">
          Đường dẫn bạn yêu cầu không tồn tại hoặc đã được di chuyển trong hệ thống SMART CLASS.
        </p>

        <div className="mt-6 flex justify-center">
          <Link
            to={homePath}
            className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#06152E] bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#29E3FF] hover:to-[#4C8CFF] rounded-lg transition-all shadow-[0_0_16px_rgba(0,217,255,0.25)]"
          >
            <Home className="w-4 h-4" /> Về trang chủ
          </Link>
        </div>
      </div>
    </div>
  );
};
