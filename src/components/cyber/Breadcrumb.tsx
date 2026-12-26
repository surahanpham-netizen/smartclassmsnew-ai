import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

export interface CyberBreadcrumbItem {
  label: string;
  path?: string;
}

export interface BreadcrumbProps {
  items: CyberBreadcrumbItem[];
  className?: string;
}

export const Breadcrumb: React.FC<BreadcrumbProps> = ({ items, className = '' }) => {
  return (
    <nav
      className={`flex items-center text-xs font-tech text-[#A9BCD5] ${className}`}
      aria-label="Breadcrumb"
    >
      <ol className="flex items-center gap-1.5 flex-wrap">
        <li>
          <Link
            to="/"
            className="text-[#A9BCD5] hover:text-[#00D9FF] flex items-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF]"
            aria-label="Trang chủ"
          >
            <Home className="w-3.5 h-3.5" />
          </Link>
        </li>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={idx} className="flex items-center gap-1.5">
              <ChevronRight className="w-3.5 h-3.5 text-[#245078] shrink-0" />
              {item.path && !isLast ? (
                <Link
                  to={item.path}
                  className="hover:text-[#00D9FF] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-[#00D9FF] font-bold truncate max-w-xs">{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
