import React, { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SidebarGroupProps {
  title?: string;
  icon?: React.ComponentType<{ className?: string }>;
  isOpen: boolean;
  onToggle?: () => void;
  itemCount?: number;
  children: ReactNode;
}

export const SidebarGroup: React.FC<SidebarGroupProps> = ({
  title,
  icon: GroupIcon,
  isOpen,
  onToggle,
  itemCount,
  children
}) => {
  if (!title) {
    return <div className="space-y-1">{children}</div>;
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-cyber font-bold uppercase tracking-[0.12em] text-[#A9BCD5] hover:text-[#00D9FF] transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF]"
      >
        <span className="flex items-center gap-2 truncate">
          {GroupIcon && <GroupIcon className="w-3.5 h-3.5 text-[#00D9FF]/80 shrink-0" />}
          <span className="truncate">{title}</span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {itemCount !== undefined && (
            <span className="font-tech text-[10px] text-[#65BFFF]/70">{itemCount}</span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#00D9FF]' : 'rotate-0 text-[#A9BCD5]/60'
            }`}
          />
        </span>
      </button>

      {isOpen && <div className="space-y-1">{children}</div>}
    </div>
  );
};
