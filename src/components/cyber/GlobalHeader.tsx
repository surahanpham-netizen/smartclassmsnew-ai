import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  ChevronDown,
  RefreshCw,
  Cloud,
  Calendar
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Role } from '../../types';
import { GlobalSearchModal } from '../layout/GlobalSearchModal';
import { QuickCreateMenu } from '../layout/QuickCreateMenu';
import { NotificationCenter } from '../layout/NotificationCenter';
import { FirebaseConfigModal } from '../common/FirebaseConfigModal';

export interface GlobalHeaderProps {
  onToggleSidebar: () => void;
  isDesktopSidebarOpen?: boolean;
  isMobileSidebarOpen?: boolean;
}

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  onToggleSidebar,
  isDesktopSidebarOpen = true,
  isMobileSidebarOpen = false
}) => {
  const { currentUser, role, logout, switchRole } = useAuth();
  const navigate = useNavigate();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const roleNames: Record<Role, string> = {
    ADMIN: 'Quản trị viên',
    TEACHER: 'Giáo viên',
    STUDENT: 'Học sinh',
    PARENT: 'Phụ huynh'
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleRoleChange = (newRole: Role) => {
    switchRole(newRole);
    setIsUserMenuOpen(false);
    navigate(`/${newRole.toLowerCase()}/dashboard`);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const displayName = currentUser?.name || 'Cô Nguyễn Thị Mai';
  const initials = displayName
    .split(' ')
    .slice(-2)
    .map(w => w[0])
    .join('')
    .toUpperCase();

  return (
    <>
      <header className="h-[70px] bg-[#0A2042] border-b border-[#00D9FF]/45 shadow-[0_2px_18px_rgba(0,217,255,0.08)] px-4 xl:px-6 flex items-center justify-between gap-4 sticky top-0 z-40">
        {/* Left: Sidebar Collapse/Expand Toggle + Geometric Logo + Brand & Subtitle */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            title={
              isDesktopSidebarOpen
                ? 'Đóng menu trái (mở rộng không gian nội dung)'
                : 'Mở menu trái'
            }
            aria-label={isDesktopSidebarOpen ? 'Đóng / thu gọn menu trái' : 'Mở menu trái'}
            aria-expanded={isDesktopSidebarOpen}
            className={`p-2 border transition-colors cursor-pointer ${
              isDesktopSidebarOpen
                ? 'bg-[#102746] hover:bg-[#16365B] border-[#245078] hover:border-[#00D9FF]/80 text-[#00D9FF]'
                : 'bg-[#00D9FF]/15 hover:bg-[#00D9FF]/25 border-[#00D9FF]/60 text-[#00D9FF] shadow-[0_0_12px_rgba(0,217,255,0.22)]'
            }`}
          >
            {/* Mobile / Tablet icon (< 1280px) */}
            <span className="xl:hidden block">
              {isMobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </span>
            {/* Desktop icon (>= 1280px) */}
            <span className="hidden xl:block">
              {isDesktopSidebarOpen ? (
                <PanelLeftClose className="w-5 h-5" />
              ) : (
                <PanelLeftOpen className="w-5 h-5" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate(role ? `/${role.toLowerCase()}/dashboard` : '/')}
            className="flex items-center gap-3 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF]"
          >
            {/* Geometric Cyber Emblem: Open Book + AI Chip Circuit */}
            <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 40 40"
                className="w-10 h-10 drop-shadow-[0_0_10px_rgba(0,217,255,0.35)]"
                aria-hidden="true"
              >
                <polygon
                  points="20,2 37,11 37,29 20,38 3,29 3,11"
                  fill="#0D2240"
                  stroke="#00D9FF"
                  strokeWidth="1.6"
                />
                {/* Open book geometry */}
                <path
                  d="M10 15.5 L20 18.5 L30 15.5 L30 26.5 L20 29.5 L10 26.5 Z"
                  fill="#081A35"
                  stroke="#F4F7FF"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <line x1="20" y1="18.5" x2="20" y2="29.5" stroke="#00D9FF" strokeWidth="1.3" />
                {/* AI chip node & circuit traces */}
                <rect x="17" y="9" width="6" height="6" fill="#102746" stroke="#00D9FF" strokeWidth="1.2" />
                <circle cx="20" cy="12" r="1.4" fill="#65BFFF" />
                <line x1="17" y1="12" x2="12" y2="12" stroke="#00D9FF" strokeWidth="1" />
                <line x1="23" y1="12" x2="28" y2="12" stroke="#367CFF" strokeWidth="1" />
                <circle cx="11.5" cy="12" r="1.1" fill="#00D9FF" />
                <circle cx="28.5" cy="12" r="1.1" fill="#65BFFF" />
              </svg>
            </div>

            <div className="min-w-0">
              <div className="font-cyber text-lg font-bold tracking-[0.1em] uppercase leading-none whitespace-nowrap">
                <span className="text-[#F4F7FF]">SMART</span>{' '}
                <span className="text-[#00D9FF] drop-shadow-[0_0_10px_rgba(0,217,255,0.45)]">
                  CLASS
                </span>
              </div>
              <div className="font-tech text-[9.5px] uppercase tracking-[0.08em] text-[#A9BCD5] mt-1 whitespace-nowrap hidden sm:block">
                AI-POWERED LEARNING MANAGEMENT
              </div>
            </div>
          </button>
        </div>

        {/* Center: Chamfered Blue Cyber System Banner */}
        <div className="hidden lg:flex items-center justify-center flex-1 max-w-lg px-2">
          <div className="relative px-6 py-1.5 bg-[#0D2240] border border-[#00D9FF]/55 cyber-banner-clip shadow-[0_0_20px_rgba(0,217,255,0.14)]">
            <span className="absolute top-0 left-0 w-3.5 h-[2px] bg-[#00D9FF]" />
            <span className="absolute bottom-0 right-0 w-3.5 h-[2px] bg-[#367CFF]" />
            <span className="font-cyber text-xs font-bold uppercase tracking-[0.16em] text-[#F4F7FF] whitespace-nowrap">
              <span className="text-[#00D9FF]">SMART CLASS</span>{' '}
              <span className="text-[#245078] mx-1">|</span> AI-POWERED CLASSROOM MANAGEMENT SYSTEM
            </span>
          </div>
        </div>

        {/* Right: Search, Firebase Status, QuickCreate, Notification Bell, User Dropdown */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Quick Search Trigger */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            title="Tìm kiếm toàn hệ thống (Ctrl+K)"
            aria-label="Tìm kiếm"
            className="flex items-center gap-2 px-2.5 py-1.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF] text-[#A9BCD5] hover:text-[#F4F7FF] text-xs transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#00D9FF]" />
            <span className="hidden 2xl:inline">Tìm kiếm...</span>
            <kbd className="hidden xl:inline-block px-1.5 py-0.5 text-[10px] font-tech bg-[#081A35] border border-[#245078] text-[#A9BCD5]">
              Ctrl+K
            </kbd>
          </button>

          {/* Firebase Status Modal Button */}
          <button
            type="button"
            onClick={() => setIsFirebaseModalOpen(true)}
            title="Cấu hình Firebase & Firestore"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#18D9A0]/70 text-xs text-[#F4F7FF] transition-colors cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5 text-[#18D9A0]" />
            <span className="font-tech text-[10px] uppercase tracking-wider text-[#18D9A0]">
              Cloud
            </span>
          </button>

          {/* Teacher Schedule Quick Link */}
          {role === 'TEACHER' && (
            <button
              type="button"
              onClick={() => navigate('/teacher/schedule')}
              title="Xem thời khóa biểu giảng dạy"
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/80 text-xs font-medium text-[#F4F7FF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Calendar className="w-3.5 h-3.5 text-[#00D9FF]" />
              <span>Thời khóa biểu</span>
            </button>
          )}

          {/* Quick Create Menu for Teacher */}
          {role === 'TEACHER' && <QuickCreateMenu />}

          {/* Notification Center */}
          <NotificationCenter />

          {/* User Profile Dropdown */}
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              className="flex items-center gap-2.5 pl-2 pr-2.5 py-1 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/80 transition-colors text-left cursor-pointer"
              aria-expanded={isUserMenuOpen}
            >
              {currentUser?.avatar && !avatarError ? (
                <img
                  src={currentUser.avatar}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 object-cover border border-[#00D9FF]/60 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 bg-[#00D9FF]/15 border border-[#00D9FF]/60 text-[#00D9FF] font-cyber font-bold text-xs flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}

              <div className="hidden md:flex flex-col min-w-0">
                <span className="text-xs font-semibold text-[#F4F7FF] truncate max-w-[140px]">
                  {displayName}
                </span>
                <span className="font-tech text-[10px] text-[#00D9FF] uppercase tracking-wider">
                  {role ? roleNames[role] : 'Giáo viên'}
                </span>
              </div>

              <ChevronDown
                className={`w-3.5 h-3.5 text-[#A9BCD5] hidden sm:block transition-transform duration-150 ${
                  isUserMenuOpen ? 'rotate-180 text-[#00D9FF]' : ''
                }`}
              />
            </button>

            {isUserMenuOpen && (
              <div className="cyber-panel cyber-card absolute right-0 mt-2 w-64 py-2 z-50 shadow-[0_8px_32px_rgba(6,21,46,0.9)]">
                <div className="px-4 py-2.5 border-b border-[#245078]/80">
                  <p className="text-xs font-bold text-[#F4F7FF] truncate">{displayName}</p>
                  <p className="text-[11px] text-[#A9BCD5] truncate">{currentUser?.email}</p>
                  {role && (
                    <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-cyber font-bold uppercase tracking-wider bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/45">
                      {roleNames[role]}
                    </span>
                  )}
                </div>

                {/* Role Switcher */}
                <div className="px-3 py-2.5 border-b border-[#245078]/80">
                  <div className="flex items-center gap-1.5 text-[10px] font-tech font-bold text-[#A9BCD5] uppercase tracking-wider mb-2">
                    <RefreshCw className="w-3 h-3 text-[#00D9FF]" />
                    <span>Chuyển vai trò hệ thống</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['ADMIN', 'TEACHER', 'STUDENT', 'PARENT'] as Role[]).map(r => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleRoleChange(r)}
                        className={`px-2 py-1.5 text-[11px] font-medium text-left transition-colors cursor-pointer border ${
                          role === r
                            ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] border-[#00D9FF] font-bold'
                            : 'bg-[#081A35] text-[#A9BCD5] border-[#245078] hover:text-[#F4F7FF] hover:bg-[#16365B] hover:border-[#00D9FF]/60'
                        }`}
                      >
                        {roleNames[r]}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsFirebaseModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#18D9A0] hover:bg-[#16365B] transition-colors text-left cursor-pointer"
                >
                  <Cloud className="w-4 h-4" />
                  <span>Cấu hình Firebase & Firestore</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#FF4D9D] hover:bg-[#FF4D9D]/15 transition-colors text-left border-t border-[#245078]/80 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <FirebaseConfigModal isOpen={isFirebaseModalOpen} onClose={() => setIsFirebaseModalOpen(false)} />
    </>
  );
};
