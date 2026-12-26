import React, { ReactNode } from 'react';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  className = ''
}) => {
  const variantStyles: Record<BadgeVariant, string> = {
    success: 'bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/45',
    warning: 'bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/45',
    danger: 'bg-[#FF4D9D]/15 text-[#FF4D9D] border border-[#FF4D9D]/45',
    info: 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/45',
    neutral: 'bg-[#0D2240] text-[#A9BCD5] border border-[#245078]',
    primary: 'bg-[#367CFF]/20 text-[#65BFFF] border border-[#367CFF]/50'
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium tracking-wide whitespace-nowrap ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
