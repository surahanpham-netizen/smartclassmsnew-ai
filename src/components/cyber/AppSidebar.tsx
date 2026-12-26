import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Calendar,
  BookOpen,
  FileText,
  Sparkles,
  Award,
  AlertTriangle,
  Wrench,
  Bell,
  BarChart3,
  GraduationCap,
  MessageSquare,
  Settings,
  History,
  CheckSquare,
  Bookmark,
  X,
  ChevronsUpDown,
  Cpu,
  Disc
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useClass } from '../../contexts/ClassContext';
import { StorageService } from '../../services/storage';
import { Role } from '../../types';
import { FirebaseConfigModal } from '../common/FirebaseConfigModal';
import { SidebarGroup } from './SidebarGroup';
import { SidebarItem, SidebarItemConfig } from './SidebarItem';

export interface AppSidebarProps {
  isOpen: boolean;
  isDesktopOpen?: boolean;
  onClose: () => void;
}

interface NavSectionConfig {
  id: string;
  title?: string;
  icon?: React.ComponentType<{ className?: string }>;
  items: SidebarItemConfig[];
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isOpen,
  isDesktopOpen = true,
  onClose
}) => {
  const { role } = useAuth();
  const { classes, currentClass, setCurrentClassId } = useClass();
  const location = useLocation();
  const prevPathRef = React.useRef(location.pathname);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState(false);

  const activeAlertCount = useMemo(() => {
    try {
      return StorageService.getAlerts().filter(a => a.status !== 'resolved').length;
    } catch {
      return 3;
    }
  }, [location.pathname]);

  const sections: NavSectionConfig[] = useMemo(() => {
    switch (role) {
      case 'TEACHER':
        return [
          {
            id: 'overview',
            title: 'TỔNG QUAN',
            icon: LayoutDashboard,
            items: [
              { label: 'Tổng quan', path: '/teacher/dashboard', icon: LayoutDashboard }
            ]
          },
          {
            id: 'classes',
            title: 'LỚP HỌC',
            icon: BookOpen,
            items: [
              { label: 'Lớp của tôi', path: '/teacher/classes', icon: BookOpen },
              { label: 'Học sinh', path: '/teacher/students', icon: Users },
              {
                id: 'attendance-menu',
                label: 'Điểm danh',
                icon: CheckSquare,
                children: [
                  { label: 'Điểm danh hằng ngày', path: '/teacher/attendance', icon: CheckSquare },
                  { label: 'Báo cáo điểm danh', path: '/teacher/attendance/history', icon: UserCheck }
                ]
              },
              { label: 'Thời khóa biểu', path: '/teacher/schedule', icon: Calendar }
            ]
          },
          {
            id: 'teaching',
            title: 'DẠY VÀ HỌC',
            icon: FileText,
            items: [
              { label: 'Ngân hàng câu hỏi', path: '/teacher/question-bank', icon: Bookmark },
              {
                id: 'assignments-menu',
                label: 'Giao bài tập',
                icon: FileText,
                children: [
                  { label: 'Quản lý chủ đề', path: '/teacher/topics', icon: BookOpen },
                  { label: 'Tạo bài tập', path: '/teacher/assignments/create-from-bank', icon: Sparkles },
                  { label: 'Danh sách bài tập đã giao', path: '/teacher/assignments', icon: CheckSquare }
                ]
              },
              { label: 'Nhập sổ điểm', path: '/teacher/grades', icon: BarChart3 },
              { label: 'Kết quả học tập', path: '/teacher/reports', icon: GraduationCap },
              { label: 'Thi đua & Huy hiệu', path: '/teacher/rewards', icon: Award },
              {
                label: 'Cảnh báo học sinh',
                path: '/teacher/alerts',
                icon: AlertTriangle,
                badge: activeAlertCount > 0 ? String(activeAlertCount) : undefined
              }
            ]
          },
          {
            id: 'tools',
            title: 'CÔNG CỤ THÔNG MINH',
            icon: Wrench,
            items: [
              { label: 'Vòng quay may mắn', path: '/teacher/tools?tool=wheel', icon: Disc },
              { label: 'AI Soạn bài', path: '/teacher/ai', icon: Sparkles, badge: 'AI' },
              { label: 'Công cụ lớp học', path: '/teacher/tools', icon: Wrench }
            ]
          },
          {
            id: 'other',
            title: 'HỆ THỐNG',
            icon: Settings,
            items: [
              { label: 'Thông báo', path: '/teacher/announcements', icon: Bell },
              { label: 'Cài đặt', onClick: () => setIsFirebaseModalOpen(true), icon: Settings }
            ]
          }
        ];

      case 'STUDENT':
        return [
          {
            id: 'overview',
            items: [
              { label: 'Trang chủ', path: '/student/dashboard', icon: LayoutDashboard },
              { label: 'Lịch học', path: '/student/schedule', icon: Calendar }
            ]
          },
          {
            id: 'learning',
            title: 'HỌC TẬP',
            icon: FileText,
            items: [
              { label: 'Bài tập cần làm', path: '/student/assignments', icon: FileText }
            ]
          },
          {
            id: 'results',
            title: 'KẾT QUẢ',
            icon: BarChart3,
            items: [
              { label: 'Điểm số của tôi', path: '/student/grades', icon: BarChart3 },
              { label: 'Chuyên cần', path: '/student/attendance', icon: UserCheck },
              { label: 'Thành tích & Huy hiệu', path: '/student/achievements', icon: Award },
              { label: 'Thông báo', path: '/student/announcements', icon: Bell },
              { label: 'Hồ sơ học sinh', path: '/student/profile', icon: Users }
            ]
          }
        ];

      case 'PARENT':
        return [
          {
            id: 'overview',
            items: [
              { label: 'Tổng quan con', path: '/parent/dashboard', icon: LayoutDashboard }
            ]
          },
          {
            id: 'tracking',
            title: 'THEO DÕI HỌC TẬP',
            icon: BarChart3,
            items: [
              { label: 'Bảng điểm của con', path: '/parent/grades', icon: BarChart3 },
              { label: 'Tình hình chuyên cần', path: '/parent/attendance', icon: UserCheck },
              { label: 'Bài tập về nhà', path: '/parent/assignments', icon: FileText },
              { label: 'Lịch học', path: '/parent/schedule', icon: Calendar }
            ]
          },
          {
            id: 'connect',
            title: 'KẾT NỐI NHÀ TRƯỜNG',
            icon: MessageSquare,
            items: [
              { label: 'Trao đổi giáo viên', path: '/parent/chat', icon: MessageSquare },
              { label: 'Thông báo nhà trường', path: '/parent/announcements', icon: Bell }
            ]
          }
        ];

      case 'ADMIN':
        return [
          {
            id: 'overview',
            items: [
              { label: 'Dashboard Quản trị', path: '/admin/dashboard', icon: LayoutDashboard }
            ]
          },
          {
            id: 'school_management',
            title: 'QUẢN LÝ TRƯỜNG',
            icon: GraduationCap,
            items: [
              { label: 'Trường & Cơ sở', path: '/admin/schools', icon: GraduationCap },
              { label: 'Quản lý người dùng', path: '/admin/users', icon: Users },
              { label: 'Nhật ký Audit Log', path: '/admin/audit-logs', icon: History },
              { label: 'Cấu hình hệ thống', path: '/admin/settings', icon: Settings }
            ]
          }
        ];

      default:
        return [];
    }
  }, [role, activeAlertCount]);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    sections.forEach(s => {
      initial[s.id] =
        s.id === 'overview' ||
        s.id === 'classes' ||
        s.id === 'teaching' ||
        s.id === 'tools' ||
        s.id === 'learning' ||
        s.id === 'tracking' ||
        s.id === 'school_management' ||
        s.id === 'connect';
    });
    return initial;
  });

  const [openSubMenus, setOpenSubMenus] = useState<Record<string, boolean>>({
    'assignments-menu': true,
    'attendance-menu': true
  });

  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      sections.forEach(section => {
        const isCurrentSectionActive = section.items.some(item => {
          if (item.path && (location.pathname === item.path || location.pathname.startsWith(item.path + '/'))) {
            return true;
          }
          if (item.children) {
            const hasChild = item.children.some(
              child => location.pathname === child.path || location.pathname.startsWith(child.path + '/')
            );
            if (hasChild && item.id) {
              setOpenSubMenus(prev => ({ ...prev, [item.id!]: true }));
            }
            return hasChild;
          }
          return false;
        });
        if (isCurrentSectionActive) {
          setOpenSections(prev => ({ ...prev, [section.id]: true }));
        }
      });
    }
  }, [location.pathname, sections]);

  const toggleSection = (sectionId: string) => {
    setOpenSections(prev => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const toggleSubMenu = (menuId: string) => {
    setOpenSubMenus(prev => ({ ...prev, [menuId]: !prev[menuId] }));
  };

  const allOpen = sections.filter(s => !!s.title).every(s => openSections[s.id] !== false);

  const toggleAllSections = () => {
    const nextState = !allOpen;
    const updated: Record<string, boolean> = {};
    sections.forEach(s => {
      updated[s.id] = nextState;
    });
    setOpenSections(updated);
  };

  const handleMobileNavigate = () => {
    if (window.innerWidth < 1280) {
      onClose();
    }
  };

  const activeClassShort = currentClass ? currentClass.name.split(' - ')[0] : 'Lớp 10A1';
  const activeClassStudents = currentClass?.studentCount ?? 32;

  return (
    <>
      {/* Mobile / Tablet Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-[#06152E]/80 backdrop-blur-xs z-40 xl:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Fixed Sidebar 308px on Desktop >=1280px (collapsible), Drawer on <1280px */}
      <aside
        aria-label="Thanh điều hướng chính"
        className={`fixed top-0 xl:top-[70px] bottom-0 left-0 z-50 xl:z-30 w-[308px] max-w-[85vw] bg-[#081A35] border-r border-[#245078] text-[#A9BCD5] flex flex-col transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } ${isDesktopOpen ? 'xl:translate-x-0' : 'xl:-translate-x-full'}`}
      >
        {/* Mobile drawer header */}
        <div className="h-[70px] px-4 flex items-center justify-between border-b border-[#00D9FF]/40 xl:hidden bg-[#0A2042]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 border border-[#00D9FF]/60 bg-[#00D9FF]/15 flex items-center justify-center text-[#00D9FF] font-cyber font-bold text-sm">
              SC
            </div>
            <div>
              <span className="font-cyber font-bold text-sm tracking-wider text-[#F4F7FF] block uppercase">
                SMART <span className="text-[#00D9FF]">CLASS</span>
              </span>
              <span className="font-tech text-[9.5px] text-[#A9BCD5] block uppercase">
                AI-POWERED LEARNING MANAGEMENT
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] bg-[#102746] border border-[#245078] cursor-pointer"
            aria-label="Đóng menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* SMART CLASS NODE Status Card */}
        <div className="p-4 border-b border-[#245078]/70">
          <div className="cyber-panel cyber-card p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 font-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#00D9FF]">
                <Cpu className="w-3.5 h-3.5 text-[#00D9FF]" />
                SMART CLASS NODE
              </span>
              <span className="font-tech text-[10px] font-bold text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-2 py-0.5 tabular-nums uppercase">
                {activeClassStudents} HỌC SINH
              </span>
            </div>

            {role === 'TEACHER' && classes.length > 0 ? (
              <div className="space-y-1">
                <div className="text-[10px] font-tech uppercase tracking-wider text-[#A9BCD5]">
                  Lớp hiện tại:
                </div>
                <select
                  aria-label="Chọn lớp học đang quản lý"
                  value={currentClass?.id || ''}
                  onChange={e => setCurrentClassId(e.target.value)}
                  className="w-full bg-[#0D2240] border border-[#245078] hover:border-[#00D9FF]/80 focus:border-[#00D9FF] text-xs font-bold text-[#F4F7FF] px-2.5 py-1.5 outline-none cursor-pointer transition-colors"
                >
                  {classes.map(c => (
                    <option key={c.id} value={c.id} className="bg-[#0D2240] text-[#F4F7FF]">
                      {c.name.split(' - ')[0]} · {c.studentCount} HS
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#A9BCD5] truncate pt-0.5">
                  {currentClass?.subject || 'Toán học & Chủ nhiệm'}
                </p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-bold text-[#F4F7FF]">Lớp hiện tại: {activeClassShort}</p>
                <p className="text-[11px] text-[#A9BCD5] mt-0.5">Smart Class Active Node</p>
              </div>
            )}
          </div>
        </div>

        {/* Section Toggle Toolbar */}
        <div className="px-4 pt-3 pb-1 flex items-center justify-between text-[10px] font-tech uppercase tracking-wider text-[#A9BCD5]">
          <span>Phân hệ chức năng</span>
          <button
            type="button"
            onClick={toggleAllSections}
            className="inline-flex items-center gap-1 hover:text-[#00D9FF] transition-colors cursor-pointer"
          >
            <ChevronsUpDown className="w-3 h-3" />
            <span>{allOpen ? 'Thu gọn' : 'Mở tất cả'}</span>
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-3" aria-label="Menu chức năng">
          {sections.map(section => (
            <SidebarGroup
              key={section.id}
              title={section.title}
              icon={section.icon}
              isOpen={openSections[section.id] !== false}
              onToggle={() => toggleSection(section.id)}
              itemCount={section.title ? section.items.length : undefined}
            >
              {section.items.map(item => (
                <SidebarItem
                  key={item.path || item.id || item.label}
                  item={item}
                  isOpen={item.id ? openSubMenus[item.id] !== false : undefined}
                  onToggle={item.id ? () => toggleSubMenu(item.id!) : undefined}
                  onNavigate={handleMobileNavigate}
                />
              ))}
            </SidebarGroup>
          ))}
        </nav>

        {/* Bottom School Info */}
        <div className="px-4 py-3 border-t border-[#245078]/80 bg-[#0A2042] flex items-center justify-between text-[11px]">
          <span className="text-[#A9BCD5] font-medium truncate">THCS Lê Quý Đôn</span>
          <span className="font-tech text-[10px] text-[#00D9FF] uppercase tracking-wider">
            SMART CLASS
          </span>
        </div>
      </aside>

      <FirebaseConfigModal isOpen={isFirebaseModalOpen} onClose={() => setIsFirebaseModalOpen(false)} />
    </>
  );
};
