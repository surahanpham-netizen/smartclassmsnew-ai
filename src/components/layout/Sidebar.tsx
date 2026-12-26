import React from 'react';
import { AppSidebar } from '../cyber/AppSidebar';

interface SidebarProps {
  isOpen: boolean;
  isDesktopOpen?: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, isDesktopOpen, onClose }) => {
  return <AppSidebar isOpen={isOpen} isDesktopOpen={isDesktopOpen} onClose={onClose} />;
};
