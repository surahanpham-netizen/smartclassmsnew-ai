import React, { ReactNode } from 'react';

export type CyberBadgeColor =
  | 'cyan'
  | 'magenta'
  | 'green'
  | 'yellow'
  | 'purple'
  | 'blue'
  | 'neutral';

export interface CyberBadgeProps {
  children: ReactNode;
  color?: CyberBadgeColor;
  className?: string;
}

export const CyberBadge: React.FC<CyberBadgeProps> = ({
  children,
  color = 'cyan',
  className = ''
}) => {
  const styles: Record<CyberBadgeColor, string> = {
    cyan: 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/45',
    magenta: 'bg-[#FF4D9D]/15 text-[#FF7AB8] border-[#FF4D9D]/45',
    green: 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/45',
    yellow: 'bg-[#F5E900]/15 text-[#F5E900] border-[#F5E900]/45',
    purple: 'bg-[#A45CFF]/15 text-[#C08EFF] border-[#A45CFF]/45',
    blue: 'bg-[#367CFF]/20 text-[#65BFFF] border-[#367CFF]/50',
    neutral: 'bg-[#102746] text-[#A9BCD5] border-[#245078]'
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-cyber font-bold uppercase tracking-wider border rounded-xs whitespace-nowrap shrink-0 ${styles[color]} ${className}`}
    >
      {children}
    </span>
  );
};
