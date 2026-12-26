import React, { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  count?: number | string;
  badgeText?: string;
  icon?: ReactNode;
  actionLabel?: string;
  actionTo?: string;
  onActionClick?: () => void;
  rightSlot?: ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  count,
  badgeText,
  icon,
  actionLabel,
  actionTo,
  onActionClick,
  rightSlot,
  className = ''
}) => {
  return (
    <div className={`flex items-start sm:items-center justify-between gap-3 mb-4 ${className}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          {icon && <span className="text-[#00D9FF] shrink-0">{icon}</span>}
          <h2 className="font-cyber text-sm sm:text-base font-bold uppercase tracking-[0.08em] text-[#F4F7FF] truncate">
            {title}
            {count !== undefined && (
              <span className="ml-2 font-tech text-xs text-[#00D9FF] tabular-nums">({count})</span>
            )}
          </h2>
          {badgeText && (
            <span className="px-2 py-0.5 text-[10px] font-tech font-bold uppercase tracking-wider bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40 tabular-nums">
              {badgeText}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-xs text-[#A9BCD5] mt-0.5">{subtitle}</p>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {rightSlot}
        {actionLabel && actionTo && (
          <Link
            to={actionTo}
            className="inline-flex items-center gap-1 text-xs font-cyber font-bold uppercase tracking-wider text-[#00D9FF] hover:text-[#65BFFF] transition-colors whitespace-nowrap"
          >
            <span>{actionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
        {actionLabel && !actionTo && onActionClick && (
          <button
            type="button"
            onClick={onActionClick}
            className="inline-flex items-center gap-1 text-xs font-cyber font-bold uppercase tracking-wider text-[#00D9FF] hover:text-[#65BFFF] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>{actionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
