import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { GlobalHeader } from './GlobalHeader';
import { AppSidebar } from './AppSidebar';

const SIDEBAR_STORAGE_KEY = 'sc_desktop_sidebar_open';

export const AppShell: React.FC = () => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1280) {
      setDesktopSidebarOpen(prev => {
        const next = !prev;
        try {
          localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    } else {
      setMobileSidebarOpen(prev => !prev);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#06152E] text-[#F4F7FF] overflow-x-hidden">
      {/* Top Fixed GlobalHeader (70px) */}
      <GlobalHeader
        onToggleSidebar={handleToggleSidebar}
        isDesktopSidebarOpen={desktopSidebarOpen}
        isMobileSidebarOpen={mobileSidebarOpen}
      />

      <div className="flex flex-1 min-h-0">
        {/* Left Fixed Sidebar on Desktop >=1280px (308px, collapsible), Drawer on <1280px */}
        <AppSidebar
          isOpen={mobileSidebarOpen}
          isDesktopOpen={desktopSidebarOpen}
          onClose={() => setMobileSidebarOpen(false)}
        />

        {/* Main Workspace with 32px technical grid - expands seamlessly when sidebar is closed */}
        <div
          className={`flex-1 flex flex-col min-w-0 cyber-grid-bg transition-[padding] duration-200 ease-out ${
            desktopSidebarOpen ? 'xl:pl-[308px]' : 'xl:pl-0'
          }`}
        >
          <main
            className={`flex-1 w-full p-4 sm:p-6 xl:p-[30px] mx-auto transition-[max-width] duration-200 ${
              desktopSidebarOpen ? 'max-w-[1600px]' : 'max-w-none'
            }`}
          >
            <Outlet context={{ onToggleSidebar: handleToggleSidebar }} />
          </main>
        </div>
      </div>
    </div>
  );
};
