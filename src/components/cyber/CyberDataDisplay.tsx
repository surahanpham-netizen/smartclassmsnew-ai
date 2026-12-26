import React, { ReactNode, useEffect } from 'react';
import { X, Inbox, CheckCircle2, AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { CyberPanel } from './CyberPanel';
import { CyberButton } from './CyberButton';

/* ============================================================================
 * 1. CyberTable
 * ============================================================================ */
export interface CyberTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  render: (row: T, index: number) => ReactNode;
}

export interface CyberTableProps<T> {
  columns: CyberTableColumn<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function CyberTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription = 'Dữ liệu sẽ hiển thị tại đây khi có bản ghi phù hợp.'
}: CyberTableProps<T>) {
  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <CyberPanel padding="none" className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#0A2042] border-b border-[#245078] text-[#A9BCD5] font-cyber uppercase tracking-wider text-[11px]">
              {columns.map(col => (
                <th
                  key={col.key}
                  className={`py-3 px-4 font-bold ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#245078]/60">
            {data.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors duration-150 ${
                  onRowClick ? 'hover:bg-[#16365B] cursor-pointer' : 'hover:bg-[#16365B]/70'
                }`}
              >
                {columns.map(col => (
                  <td
                    key={col.key}
                    className={`py-3 px-4 text-[#F4F7FF] ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    }`}
                  >
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CyberPanel>
  );
}

/* ============================================================================
 * 2. CyberModal
 * ============================================================================ */
export interface CyberModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
}

export const CyberModal: React.FC<CyberModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'lg'
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', onKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const widthMap = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '4xl': 'max-w-4xl'
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className="fixed inset-0 bg-[#06152E]/80 backdrop-blur-xs"
          onClick={onClose}
          aria-hidden="true"
        />
        <CyberPanel
          surface="card"
          padding="none"
          className={`relative z-10 w-full ${widthMap[maxWidth]} shadow-[0_0_40px_rgba(0,217,255,0.16)]`}
        >
          <div className="px-5 py-4 bg-[#0A2042] border-b border-[#245078] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-cyber text-base font-bold uppercase tracking-wider text-[#F4F7FF] truncate">
                {title}
              </h3>
              {subtitle && <p className="text-xs text-[#A9BCD5] mt-0.5 truncate">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] border border-transparent hover:border-[#245078] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 max-h-[80vh] overflow-y-auto text-[#F4F7FF]">{children}</div>
        </CyberPanel>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. CyberTabs
 * ============================================================================ */
export interface CyberTabOption {
  id: string;
  label: string;
  count?: number;
}

export interface CyberTabsProps {
  tabs: CyberTabOption[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}

export const CyberTabs: React.FC<CyberTabsProps> = ({
  tabs,
  activeTab,
  onChange,
  className = ''
}) => {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 p-1 bg-[#081A35] border border-[#245078] ${className}`}
      role="tablist"
    >
      {tabs.map(tab => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`px-3 py-1.5 text-xs font-cyber font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00D9FF] ${
              isActive
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] cyber-clip-sm'
                : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className={`ml-1.5 font-tech text-[11px] tabular-nums ${isActive ? 'text-[#06152E]' : 'text-[#00D9FF]'}`}>
                ({tab.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * 4. CyberToast
 * ============================================================================ */
export interface CyberToastProps {
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  onClose: () => void;
}

export const CyberToast: React.FC<CyberToastProps> = ({ type, message, onClose }) => {
  const styles = {
    success: {
      border: 'border-[#18D9A0]/65',
      bar: 'bg-[#18D9A0]',
      icon: <CheckCircle2 className="w-4 h-4 text-[#18D9A0] shrink-0" />
    },
    error: {
      border: 'border-[#FF4D9D]/65',
      bar: 'bg-[#FF4D9D]',
      icon: <AlertCircle className="w-4 h-4 text-[#FF4D9D] shrink-0" />
    },
    warning: {
      border: 'border-[#F5E900]/65',
      bar: 'bg-[#F5E900]',
      icon: <AlertTriangle className="w-4 h-4 text-[#F5E900] shrink-0" />
    },
    info: {
      border: 'border-[#00D9FF]/65',
      bar: 'bg-[#00D9FF]',
      icon: <Info className="w-4 h-4 text-[#00D9FF] shrink-0" />
    }
  }[type];

  return (
    <div
      className={`pointer-events-auto relative flex items-start gap-3 p-3.5 bg-[#102746] border ${styles.border} text-xs text-[#F4F7FF] shadow-[0_8px_28px_rgba(6,21,46,0.85)] cyber-clip-sm`}
    >
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${styles.bar}`} />
      {styles.icon}
      <div className="flex-1 leading-relaxed pl-0.5">{message}</div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng thông báo"
        className="text-[#A9BCD5] hover:text-[#F4F7FF] p-0.5 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

/* ============================================================================
 * 5. EmptyState
 * ============================================================================ */
export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  actionLabel,
  onAction
}) => {
  return (
    <CyberPanel surface="card" padding="lg" className="text-center flex flex-col items-center justify-center py-10">
      <div className="w-12 h-12 border border-[#245078] bg-[#0D2240] text-[#00D9FF] flex items-center justify-center mb-3">
        {icon || <Inbox className="w-6 h-6" />}
      </div>
      <h4 className="font-cyber text-base font-bold uppercase tracking-wider text-[#F4F7FF]">
        {title}
      </h4>
      <p className="text-xs text-[#A9BCD5] max-w-sm mt-1 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-4">
          <CyberButton variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </CyberButton>
        </div>
      )}
    </CyberPanel>
  );
};

/* ============================================================================
 * 6. LoadingSkeleton
 * ============================================================================ */
export interface LoadingSkeletonProps {
  rows?: number;
  className?: string;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  rows = 3,
  className = ''
}) => {
  return (
    <CyberPanel padding="md" className={`space-y-3 ${className}`}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-9 bg-[#102746] border border-[#245078]/60 animate-pulse"
          style={{ width: i === rows - 1 ? '72%' : '100%' }}
        />
      ))}
    </CyberPanel>
  );
};
