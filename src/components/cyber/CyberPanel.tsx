import React, { ReactNode } from 'react';

export interface CyberPanelProps {
  children: ReactNode;
  className?: string;
  hoverable?: boolean;
  surface?: 'panel' | 'card';
  onClick?: () => void;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  ariaLabel?: string;
}

export const CyberPanel: React.FC<CyberPanelProps> = ({
  children,
  className = '',
  hoverable = false,
  surface = 'panel',
  onClick,
  padding = 'md',
  ariaLabel
}) => {
  const paddingClasses = {
    none: '',
    sm: 'p-3.5',
    md: 'p-5',
    lg: 'p-6'
  };

  const isInteractive = Boolean(onClick);

  return (
    <div
      onClick={onClick}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={ariaLabel}
      onKeyDown={
        isInteractive
          ? e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`cyber-panel ${surface === 'card' ? 'cyber-card' : ''} ${
        hoverable || isInteractive ? 'cyber-panel-hover cursor-pointer' : ''
      } ${
        isInteractive
          ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]'
          : ''
      } ${paddingClasses[padding]} ${className}`}
    >
      {children}
    </div>
  );
};
