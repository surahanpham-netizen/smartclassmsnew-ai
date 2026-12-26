import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';

export interface SidebarSubItemConfig {
  label: string;
  path: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export interface SidebarItemConfig {
  id?: string;
  label: string;
  path?: string;
  onClick?: () => void;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  children?: SidebarSubItemConfig[];
}

export interface SidebarItemProps {
  item: SidebarItemConfig;
  isOpen?: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
}

export const SidebarItem: React.FC<SidebarItemProps> = ({
  item,
  isOpen: controlledOpen,
  onToggle,
  onNavigate
}) => {
  const location = useLocation();
  const [localOpen, setLocalOpen] = useState(true);
  const Icon = item.icon;

  const isChildMatch = (childPath: string) => {
    if (location.pathname === childPath) return true;
    if (
      childPath === '/teacher/assignments' &&
      location.pathname.startsWith('/teacher/assignments') &&
      !location.pathname.includes('/create')
    ) {
      return true;
    }
    if (
      childPath === '/teacher/assignments/create-from-bank' &&
      location.pathname.includes('/create')
    ) {
      return true;
    }
    if (childPath === '/teacher/topics' && location.pathname.startsWith('/teacher/topics')) {
      return true;
    }
    if (
      childPath === '/teacher/attendance/history' &&
      location.pathname.startsWith('/teacher/attendance/history')
    ) {
      return true;
    }
    if (
      childPath === '/teacher/attendance' &&
      location.pathname === '/teacher/attendance'
    ) {
      return true;
    }
    return false;
  };

  if (item.children && item.children.length > 0) {
    const isExpanded = controlledOpen !== undefined ? controlledOpen : localOpen;
    const handleToggle = onToggle || (() => setLocalOpen(prev => !prev));
    const isParentActive = item.children.some(child => isChildMatch(child.path));

    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isExpanded}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF] ${
            isParentActive
              ? 'bg-[#102746] text-[#00D9FF] border border-[#00D9FF]/45'
              : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] border border-transparent'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isParentActive ? 'text-[#00D9FF]' : 'text-[#A9BCD5]'
              }`}
            />
            <span className="truncate">{item.label}</span>
          </div>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
              isExpanded ? 'rotate-180 text-[#00D9FF]' : ''
            }`}
          />
        </button>

        {isExpanded && (
          <div className="ml-3 pl-3 border-l border-[#245078] space-y-1 py-0.5">
            {item.children.map(child => {
              const ChildIcon = child.icon;
              const active = isChildMatch(child.path);
              return (
                <NavLink
                  key={child.path}
                  to={child.path}
                  onClick={onNavigate}
                  className={`flex items-center justify-between px-3 py-1.5 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF] ${
                    active
                      ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-bold cyber-clip-sm shadow-[0_0_14px_rgba(0,217,255,0.28)]'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] font-medium'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {ChildIcon && (
                      <ChildIcon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-[#06152E]' : 'text-[#A9BCD5]'
                        }`}
                      />
                    )}
                    <span className="truncate">{child.label}</span>
                  </div>
                  {child.badge && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-tech font-bold ${
                        active
                          ? 'bg-[#06152E]/15 text-[#06152E]'
                          : 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/35'
                      }`}
                    >
                      {child.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (item.onClick && !item.path) {
    return (
      <button
        type="button"
        onClick={() => {
          item.onClick?.();
          onNavigate?.();
        }}
        className="w-full flex items-center justify-between px-3 py-2 text-xs text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] font-medium border border-transparent transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 shrink-0 text-[#A9BCD5]" />
          <span className="truncate">{item.label}</span>
        </div>
        {item.badge && (
          <span className="px-1.5 py-0.5 text-[10px] font-tech font-bold bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/35">
            {item.badge}
          </span>
        )}
      </button>
    );
  }

  const currentFullUrl = `${location.pathname}${location.search}`;
  const isPathWithQuery = Boolean(item.path && item.path.includes('?'));

  return (
    <NavLink
      to={item.path!}
      end={item.path === '/teacher/attendance' || item.path === '/teacher/tools'}
      onClick={onNavigate}
      className={({ isActive }) => {
        const active = isPathWithQuery
          ? currentFullUrl === item.path
          : item.path === '/teacher/tools'
          ? location.pathname === '/teacher/tools' && !location.search.includes('tool=wheel')
          : isActive;

        return `flex items-center justify-between px-3 py-2 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF] ${
          active
            ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-bold cyber-clip-sm shadow-[0_0_16px_rgba(0,217,255,0.28)]'
            : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] font-medium border border-transparent'
        }`;
      }}
    >
      {({ isActive }) => {
        const active = isPathWithQuery
          ? currentFullUrl === item.path
          : item.path === '/teacher/tools'
          ? location.pathname === '/teacher/tools' && !location.search.includes('tool=wheel')
          : isActive;

        return (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 ${active ? 'text-[#06152E]' : 'text-[#A9BCD5]'}`}
              />
              <span className="truncate">{item.label}</span>
            </div>
            {item.badge && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-tech font-bold ${
                  active
                    ? 'bg-[#06152E]/20 text-[#06152E]'
                    : item.badge === 'AI'
                    ? 'bg-[#A45CFF]/20 text-[#C08EFF] border border-[#A45CFF]/45'
                    : 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/35'
                }`}
              >
                {item.badge}
              </span>
            )}
          </>
        );
      }}
    </NavLink>
  );
};
