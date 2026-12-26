import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Users, UserPlus, CheckSquare, FileText, Bell, ChevronDown } from 'lucide-react';
import { useClass } from '../../contexts/ClassContext';

export const QuickCreateMenu: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { currentClass } = useClass();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleAction = (path: string) => {
    navigate(path);
    setIsOpen(false);
  };

  const classParam = currentClass ? `?classId=${currentClass.id}` : '';

  return (
    <div className="relative hidden sm:block" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-cyber font-bold uppercase tracking-wider text-[#06152E] bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] cyber-clip-sm transition-all shadow-[0_0_14px_rgba(0,217,255,0.28)] cursor-pointer"
        aria-expanded={isOpen}
      >
        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
        <span>Tạo nhanh</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="cyber-panel cyber-card absolute right-0 mt-2 w-56 py-1.5 z-50 shadow-[0_12px_32px_rgba(6,21,46,0.85)]">
          <div className="px-3 py-2 border-b border-[#245078]/80 font-tech text-[10px] uppercase font-bold text-[#00D9FF]">
            {currentClass ? `Thao tác · ${currentClass.name.split(' - ')[0]}` : 'Thao tác giáo viên'}
          </div>

          <button
            type="button"
            onClick={() => handleAction(`/teacher/classes?create=true`)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F4F7FF] hover:bg-[#16365B] transition-colors text-left cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#00D9FF]" />
            <span>Tạo lớp học mới</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction(`/teacher/students/create${classParam}`)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F4F7FF] hover:bg-[#16365B] transition-colors text-left cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#18D9A0]" />
            <span>Thêm học sinh mới</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction(`/teacher/attendance${classParam}`)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F4F7FF] hover:bg-[#16365B] transition-colors text-left cursor-pointer"
          >
            <CheckSquare className="w-4 h-4 text-[#367CFF]" />
            <span>Điểm danh hôm nay</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction(`/teacher/assignments/create-from-bank${classParam}`)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F4F7FF] hover:bg-[#16365B] transition-colors text-left cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#F5E900]" />
            <span>Giao bài tập mới</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction(`/teacher/announcements/create${classParam}`)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F4F7FF] hover:bg-[#16365B] transition-colors text-left cursor-pointer"
          >
            <Bell className="w-4 h-4 text-[#FF4D9D]" />
            <span>Gửi thông báo lớp</span>
          </button>
        </div>
      )}
    </div>
  );
};
