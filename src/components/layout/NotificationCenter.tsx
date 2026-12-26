import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { NotificationItem } from '../../types';

export const NotificationCenter: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const loadNotifications = () => {
    const list = StorageService.getNotifications();
    setNotifications(list);
  };

  useEffect(() => {
    loadNotifications();
    const handleUpdate = () => loadNotifications();
    window.addEventListener('smartclass_storage_update', handleUpdate);
    return () => window.removeEventListener('smartclass_storage_update', handleUpdate);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAsRead = (id: string) => {
    const updated = notifications.map(n => (n.id === id ? { ...n, read: true } : n));
    StorageService.setNotifications(updated);
    setNotifications(updated);
  };

  const markAllAsRead = () => {
    const updated = notifications.map(n => ({ ...n, read: true }));
    StorageService.setNotifications(updated);
    setNotifications(updated);
  };

  const handleClickItem = (item: NotificationItem) => {
    markAsRead(item.id);
    setIsOpen(false);
    navigate(item.link);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF] text-[#A9BCD5] hover:text-[#00D9FF] transition-colors cursor-pointer"
        aria-label="Thông báo"
        aria-expanded={isOpen}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#FF4D9D] text-white font-tech text-[10px] font-bold flex items-center justify-center border border-[#0A2042] tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="cyber-panel cyber-card absolute right-0 mt-2 w-80 sm:w-96 py-2 z-50 shadow-[0_12px_32px_rgba(6,21,46,0.85)]">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#245078]/80">
            <div className="flex items-center gap-2">
              <span className="font-cyber text-xs font-bold uppercase tracking-wider text-[#F4F7FF]">
                Thông báo hệ thống
              </span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-tech font-bold bg-[#FF4D9D]/15 text-[#FF4D9D] border border-[#FF4D9D]/45 px-1.5 py-0.5 tabular-nums">
                  {unreadCount} mới
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-semibold text-[#00D9FF] hover:text-[#65BFFF] cursor-pointer"
              >
                Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#245078]/60">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#A9BCD5]">
                Không có thông báo nào
              </div>
            ) : (
              notifications.map(item => (
                <div
                  key={item.id}
                  onClick={() => handleClickItem(item)}
                  className={`p-3.5 hover:bg-[#16365B] transition-colors cursor-pointer flex items-start gap-3 ${
                    !item.read ? 'bg-[#00D9FF]/8' : ''
                  }`}
                >
                  <div
                    className="w-2 h-2 mt-1.5 shrink-0 bg-[#00D9FF]"
                    style={{ visibility: item.read ? 'hidden' : 'visible' }}
                  />
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-xs ${
                        item.read ? 'text-[#A9BCD5] font-medium' : 'text-[#F4F7FF] font-bold'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-xs text-[#A9BCD5] mt-0.5 leading-snug line-clamp-2">
                      {item.message}
                    </p>
                    <span className="text-[10px] font-tech text-[#A9BCD5]/80 mt-1 block tabular-nums">
                      {item.createdAt}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
