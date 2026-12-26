import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, User, BookOpen, FileText, Bell, School, ArrowRight, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const { role, currentUser } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Search pools
  const classes = StorageService.getClasses();
  const students = StorageService.getStudents();
  const assignments = StorageService.getAssignments();
  const announcements = StorageService.getAnnouncements();

  const q = query.trim().toLowerCase();

  // Role filtering
  let matchedStudents = students.filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.studentCode.toLowerCase().includes(q) ||
    s.className.toLowerCase().includes(q)
  );
  if (role === 'STUDENT') {
    // Only see self
    matchedStudents = matchedStudents.filter(s => s.id === currentUser?.studentId);
  } else if (role === 'PARENT') {
    // Only see linked children
    matchedStudents = matchedStudents.filter(s => currentUser?.linkedStudentIds?.includes(s.id));
  }

  const matchedClasses = role === 'STUDENT' || role === 'PARENT'
    ? []
    : classes.filter(c => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));

  const matchedAssignments = assignments.filter(a =>
    a.title.toLowerCase().includes(q) || a.subject.toLowerCase().includes(q)
  );

  const matchedAnnouncements = announcements.filter(a =>
    a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q)
  );

  const handleSelect = (url: string) => {
    navigate(url);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-start justify-center p-4 pt-16 text-center">
        <div
          className="fixed inset-0 bg-[#06152E]/85 backdrop-blur-xs transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />

        <div className="cyber-panel relative transform overflow-hidden bg-[#0D2240] text-left shadow-[0_0_36px_rgba(0,217,255,0.18)] transition-all w-full max-w-xl border border-[#245078] text-[#F4F7FF]">
          {/* Search Input Bar */}
          <div className="flex items-center px-4 py-3.5 border-b border-[#245078] bg-[#0A2042]">
            <Search className="w-5 h-5 text-[#00D9FF] shrink-0 mr-3" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Tìm học sinh, lớp, bài tập, thông báo... (Ctrl + K)"
              className="w-full text-sm outline-none bg-transparent placeholder:text-[#A9BCD5]/60 text-[#F4F7FF]"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="p-1 text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <kbd className="hidden sm:inline-block ml-2 px-2 py-0.5 text-[10px] font-mono text-[#A9BCD5] bg-[#081A35] border border-[#245078]">
              ESC
            </kbd>
          </div>

          {/* Results Area */}
          <div className="max-h-[60vh] overflow-y-auto p-3 flex flex-col gap-4">
            {query.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#A9BCD5]">
                Nhập từ khóa để tìm kiếm nhanh trong toàn bộ hệ thống SMART CLASS
              </div>
            ) : matchedStudents.length === 0 &&
              matchedClasses.length === 0 &&
              matchedAssignments.length === 0 &&
              matchedAnnouncements.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#A9BCD5]">
                Không tìm thấy kết quả phù hợp với "<span className="text-[#00D9FF]">{query}</span>"
              </div>
            ) : (
              <>
                {/* Students */}
                {matchedStudents.length > 0 && (
                  <div>
                    <span className="font-tech text-[10px] font-bold text-[#65BFFF] uppercase tracking-wider px-2">
                      Học sinh ({matchedStudents.length})
                    </span>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {matchedStudents.slice(0, 4).map(s => (
                        <button
                          key={s.id}
                          onClick={() => handleSelect(role === 'TEACHER' ? `/teacher/students/${s.id}` : `/student/profile`)}
                          className="flex items-center justify-between p-2 hover:bg-[#16365B] transition-colors text-left group cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <img src={s.avatar} alt={s.name} className="w-7 h-7 rounded-full object-cover border border-[#00D9FF]/40" />
                            <div>
                              <p className="text-xs font-semibold text-[#F4F7FF]">{s.name}</p>
                              <p className="text-[11px] text-[#A9BCD5]">{s.studentCode} · {s.className}</p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#A9BCD5] group-hover:text-[#00D9FF] group-hover:translate-x-0.5 transition-all" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Classes */}
                {matchedClasses.length > 0 && (
                  <div>
                    <span className="font-tech text-[10px] font-bold text-[#65BFFF] uppercase tracking-wider px-2">
                      Lớp học ({matchedClasses.length})
                    </span>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {matchedClasses.map(c => (
                        <button
                          key={c.id}
                          onClick={() => handleSelect(`/teacher/classes/${c.id}`)}
                          className="flex items-center justify-between p-2 hover:bg-[#16365B] transition-colors text-left group cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 bg-[#00D9FF]/15 border border-[#00D9FF]/40 text-[#00D9FF] flex items-center justify-center font-bold text-xs">
                              {c.name.substring(0, 3)}
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-[#F4F7FF]">{c.name}</p>
                              <p className="text-[11px] text-[#A9BCD5]">{c.studentCount} học sinh · {c.room}</p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#A9BCD5] group-hover:text-[#00D9FF] group-hover:translate-x-0.5 transition-all" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Assignments */}
                {matchedAssignments.length > 0 && (
                  <div>
                    <span className="font-tech text-[10px] font-bold text-[#65BFFF] uppercase tracking-wider px-2">
                      Bài tập ({matchedAssignments.length})
                    </span>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {matchedAssignments.slice(0, 3).map(a => (
                        <button
                          key={a.id}
                          onClick={() => handleSelect(role === 'TEACHER' ? `/teacher/assignments/${a.id}/grading` : `/student/assignments`)}
                          className="flex items-center justify-between p-2 hover:bg-[#16365B] transition-colors text-left group cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <FileText className="w-4 h-4 text-[#F5E900]" />
                            <div>
                              <p className="text-xs font-semibold text-[#F4F7FF] truncate max-w-sm">{a.title}</p>
                              <p className="text-[11px] text-[#A9BCD5]">{a.subject} · Lớp {a.className}</p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#A9BCD5] group-hover:text-[#00D9FF] group-hover:translate-x-0.5 transition-all" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Announcements */}
                {matchedAnnouncements.length > 0 && (
                  <div>
                    <span className="font-tech text-[10px] font-bold text-[#65BFFF] uppercase tracking-wider px-2">
                      Thông báo ({matchedAnnouncements.length})
                    </span>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {matchedAnnouncements.slice(0, 3).map(ann => (
                        <button
                          key={ann.id}
                          onClick={() => handleSelect(role === 'TEACHER' ? `/teacher/announcements` : `/${role?.toLowerCase()}/announcements`)}
                          className="flex items-center justify-between p-2 hover:bg-[#16365B] transition-colors text-left group cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <Bell className="w-4 h-4 text-[#00D9FF]" />
                            <div>
                              <p className="text-xs font-semibold text-[#F4F7FF] truncate max-w-sm">{ann.title}</p>
                              <p className="text-[11px] text-[#A9BCD5]">{ann.senderName}</p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#A9BCD5] group-hover:text-[#00D9FF] group-hover:translate-x-0.5 transition-all" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
