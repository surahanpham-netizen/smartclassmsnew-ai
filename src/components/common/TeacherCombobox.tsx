import React, { useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, Check, User, Plus, X } from 'lucide-react';

export interface TeacherOption {
  id: string;
  name: string;
  department?: string;
  avatar?: string;
  email?: string;
}

export const DEFAULT_TEACHERS: TeacherOption[] = [
  {
    id: 'usr-teacher-1',
    name: 'Cô Trần Thị Mai Phương',
    department: 'Tổ Toán - Tin học',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
    email: 'phuong.ttm@smartclass.local'
  },
  {
    id: 'usr-teacher-2',
    name: 'Thầy Lê Minh Tuấn',
    department: 'Tổ Ngữ Văn - GDCD',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    email: 'tuan.lm@smartclass.local'
  },
  {
    id: 'usr-teacher-3',
    name: 'Cô Phạm Thị Lan',
    department: 'Tổ Ngoại ngữ - Tiếng Anh',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
    email: 'lan.pt@smartclass.local'
  },
  {
    id: 'usr-teacher-4',
    name: 'Thầy Hoàng Đức Minh',
    department: 'Tổ Vật lý - KHTN',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
    email: 'minh.hd@smartclass.local'
  },
  {
    id: 'usr-teacher-5',
    name: 'Cô Vũ Thu Hằng',
    department: 'Tổ Hóa học - Sinh học',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80',
    email: 'hang.vt@smartclass.local'
  },
  {
    id: 'usr-teacher-6',
    name: 'Thầy Nguyễn Quốc Huy',
    department: 'Tổ Toán học (BGH)',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=200&q=80',
    email: 'huy.nq@smartclass.local'
  },
  {
    id: 'usr-teacher-7',
    name: 'Cô Đặng Thảo Linh',
    department: 'Tổ Lịch sử - Địa lý',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    email: 'linh.dt@smartclass.local'
  },
  {
    id: 'usr-teacher-8',
    name: 'Thầy Bùi Gia Khiêm',
    department: 'Tổ Tin học - STEM',
    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=200&q=80',
    email: 'khiem.bg@smartclass.local'
  }
];

interface TeacherComboboxProps {
  value: string;
  onChange: (teacherName: string, teacherId?: string) => void;
  teachers?: TeacherOption[];
  placeholder?: string;
  className?: string;
  label?: string;
  required?: boolean;
}

export const TeacherCombobox: React.FC<TeacherComboboxProps> = ({
  value,
  onChange,
  teachers = DEFAULT_TEACHERS,
  placeholder = 'Chọn giáo viên phụ trách...',
  className = '',
  label = 'GIÁO VIÊN PHỤ TRÁCH',
  required = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Find currently matched teacher if any
  const selectedTeacher = teachers.find(
    t => t.name.trim().toLowerCase() === value.trim().toLowerCase()
  );

  // Filter teachers based on query
  const filteredTeachers = teachers.filter(t => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      (t.department && t.department.toLowerCase().includes(q)) ||
      (t.email && t.email.toLowerCase().includes(q))
    );
  });

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus search input when open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const handleSelect = (teacher: TeacherOption) => {
    onChange(teacher.name, teacher.id);
    setIsOpen(false);
    setQuery('');
  };

  const handleCustomSelect = () => {
    if (query.trim()) {
      onChange(query.trim());
      setIsOpen(false);
      setQuery('');
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
  };

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {label && (
        <label className="block text-xs font-semibold text-[#F4F7FF] uppercase tracking-wider mb-1.5 flex items-center justify-between">
          <span>
            {label} {required && <span className="text-[#FF4D9D]">*</span>}
          </span>
          <span className="text-[10px] text-[#00D9FF] font-normal lowercase tracking-normal">
            (danh sách giáo viên)
          </span>
        </label>
      )}

      {/* Main Trigger Field */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full px-3.5 py-2.5 rounded-xl bg-[#081A35] border transition-all cursor-pointer flex items-center justify-between gap-2.5 select-none ${
          isOpen
            ? 'border-[#00D9FF] ring-2 ring-[#00D9FF]/20 shadow-lg shadow-[#00D9FF]/10'
            : 'border-[#245078] hover:border-[#65BFFF]/60 bg-[#081A35]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {selectedTeacher?.avatar ? (
            <img
              src={selectedTeacher.avatar}
              alt={selectedTeacher.name}
              className="w-6 h-6 rounded-full object-cover ring-1 ring-[#00D9FF]/50 shrink-0"
            />
          ) : value ? (
            <div className="w-6 h-6 rounded-full bg-[#00D9FF]/20 border border-[#00D9FF]/45 text-[#00D9FF] flex items-center justify-center text-xs font-bold shrink-0">
              {value.charAt(0).toUpperCase()}
            </div>
          ) : (
            <div className="w-6 h-6 rounded-full bg-[#102746] text-[#A9BCD5] flex items-center justify-center text-xs shrink-0">
              <User className="w-3.5 h-3.5" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            {value ? (
              <div className="flex items-center gap-2 truncate">
                <span className="text-sm font-medium text-[#F4F7FF] truncate">{value}</span>
                {selectedTeacher?.department && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#102746] text-[#65BFFF] border border-[#245078] shrink-0 hidden sm:inline-block">
                    {selectedTeacher.department}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-sm text-[#A9BCD5]/70">{placeholder}</span>
            )}
          </div>
        </div>

        {/* Action icons */}
        <div className="flex items-center gap-1.5 shrink-0 text-[#A9BCD5]">
          {value && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 hover:text-[#FF4D9D] hover:bg-[#16365B] rounded transition-colors cursor-pointer"
              title="Xóa lựa chọn"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#00D9FF]' : 'text-[#A9BCD5]'
            }`}
          />
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-[#0D2240] border border-[#00D9FF]/45 rounded-xl shadow-2xl shadow-[#06152E]/85 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Search Box */}
          <div className="p-2.5 border-b border-[#245078] bg-[#0A2042]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#00D9FF] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filteredTeachers.length > 0) {
                      handleSelect(filteredTeachers[0]);
                    } else if (query.trim()) {
                      handleCustomSelect();
                    }
                  } else if (e.key === 'Escape') {
                    setIsOpen(false);
                  }
                }}
                placeholder="Tìm theo tên hoặc tổ bộ môn..."
                className="w-full pl-9 pr-3 py-1.5 bg-[#081A35] border border-[#245078] rounded-lg text-xs text-[#F4F7FF] placeholder-[#A9BCD5]/60 focus:outline-none focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF]"
              />
            </div>
          </div>

          {/* Teacher Options List */}
          <div className="max-h-56 overflow-y-auto p-1.5 space-y-1 scrollbar-thin scrollbar-thumb-[#245078]">
            {filteredTeachers.length > 0 ? (
              filteredTeachers.map(teacher => {
                const isSelected =
                  value.trim().toLowerCase() === teacher.name.trim().toLowerCase();

                return (
                  <button
                    key={teacher.id}
                    type="button"
                    onClick={() => handleSelect(teacher)}
                    className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#16365B] text-[#00D9FF] border border-[#00D9FF]/45'
                        : 'hover:bg-[#16365B] text-[#F4F7FF]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {teacher.avatar ? (
                        <img
                          src={teacher.avatar}
                          alt={teacher.name}
                          className="w-7 h-7 rounded-full object-cover ring-1 ring-[#00D9FF]/45 shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-[#102746] border border-[#245078] text-[#F4F7FF] flex items-center justify-center text-xs font-semibold shrink-0">
                          {teacher.name.charAt(0)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate flex items-center gap-2">
                          <span>{teacher.name}</span>
                          {teacher.department && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#102746] text-[#A9BCD5] border border-[#245078]">
                              {teacher.department}
                            </span>
                          )}
                        </div>
                        {teacher.email && (
                          <div className="text-[10px] text-[#A9BCD5]/75 truncate">{teacher.email}</div>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <Check className="w-4 h-4 text-[#00D9FF] shrink-0 stroke-[2.5]" />
                    )}
                  </button>
                );
              })
            ) : (
              <div className="p-3 text-center text-xs text-[#A9BCD5]">
                <span>Không tìm thấy giáo viên trong danh sách có sẵn.</span>
              </div>
            )}

            {/* Custom value entry option */}
            {query.trim() &&
              !teachers.some(
                t => t.name.toLowerCase() === query.trim().toLowerCase()
              ) && (
                <button
                  type="button"
                  onClick={handleCustomSelect}
                  className="w-full mt-1 px-3 py-2 rounded-lg text-left flex items-center gap-2 text-xs text-[#00D9FF] bg-[#102746] hover:bg-[#16365B] border border-[#00D9FF]/45 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" />
                  <span className="truncate">
                    Sử dụng tên: <strong className="text-[#F4F7FF]">"{query.trim()}"</strong>
                  </span>
                </button>
              )}
          </div>
        </div>
      )}
    </div>
  );
};
