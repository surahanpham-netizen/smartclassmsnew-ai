import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
}

export const Breadcrumb: React.FC<BreadcrumbProps> = ({ items }) => {
  return (
    <nav className="flex items-center text-xs text-[#A9BCD5] font-medium py-1" aria-label="Breadcrumb">
      <ol className="flex items-center gap-1.5 flex-wrap">
        <li>
          <Link to="/" className="text-[#65BFFF] hover:text-[#00D9FF] flex items-center transition-colors">
            <Home className="w-3.5 h-3.5" />
          </Link>
        </li>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={idx} className="flex items-center gap-1.5">
              <ChevronRight className="w-3.5 h-3.5 text-[#245078] shrink-0" />
              {item.path && !isLast ? (
                <Link to={item.path} className="hover:text-[#00D9FF] transition-colors">
                  {item.label}
                </Link>
              ) : (
                <span className="text-[#F4F7FF] font-semibold truncate max-w-xs">{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
