import React from 'react';
import { GlobalHeader } from '../cyber/GlobalHeader';

interface HeaderProps {
  onToggleSidebar: () => void;
  isDesktopSidebarOpen?: boolean;
  isMobileSidebarOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  isDesktopSidebarOpen,
  isMobileSidebarOpen
}) => {
  return (
    <GlobalHeader
      onToggleSidebar={onToggleSidebar}
      isDesktopSidebarOpen={isDesktopSidebarOpen}
      isMobileSidebarOpen={isMobileSidebarOpen}
    />
  );
};
