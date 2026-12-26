import React, { ReactNode } from 'react';
import { CyberPanel } from './CyberPanel';

export type StatCardAccent = 'cyan' | 'green' | 'purple' | 'magenta' | 'yellow' | 'blue';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  secondaryNote?: string;
  badgeText?: string;
  icon: ReactNode;
  accent?: StatCardAccent;
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  secondaryNote,
  badgeText,
  icon,
  accent = 'cyan',
  onClick
}) => {
  const accentMap: Record<StatCardAccent, { iconBox: string; badge: string; valueGlow: string }> = {
    cyan: {
      iconBox: 'border-[#00D9FF]/50 bg-[#00D9FF]/15 text-[#00D9FF]',
      badge: 'text-[#00D9FF] border-[#00D9FF]/45 bg-[#00D9FF]/15',
      valueGlow: 'text-[#F4F7FF]'
    },
    green: {
      iconBox: 'border-[#18D9A0]/50 bg-[#18D9A0]/15 text-[#18D9A0]',
      badge: 'text-[#18D9A0] border-[#18D9A0]/45 bg-[#18D9A0]/15',
      valueGlow: 'text-[#F4F7FF]'
    },
    purple: {
      iconBox: 'border-[#A45CFF]/50 bg-[#A45CFF]/15 text-[#A45CFF]',
      badge: 'text-[#C08EFF] border-[#A45CFF]/45 bg-[#A45CFF]/15',
      valueGlow: 'text-[#F4F7FF]'
    },
    magenta: {
      iconBox: 'border-[#FF4D9D]/50 bg-[#FF4D9D]/15 text-[#FF4D9D]',
      badge: 'text-[#FF7AB8] border-[#FF4D9D]/45 bg-[#FF4D9D]/15',
      valueGlow: 'text-[#F4F7FF]'
    },
    yellow: {
      iconBox: 'border-[#F5E900]/50 bg-[#F5E900]/15 text-[#F5E900]',
      badge: 'text-[#F5E900] border-[#F5E900]/45 bg-[#F5E900]/15',
      valueGlow: 'text-[#F4F7FF]'
    },
    blue: {
      iconBox: 'border-[#367CFF]/55 bg-[#367CFF]/20 text-[#65BFFF]',
      badge: 'text-[#65BFFF] border-[#367CFF]/50 bg-[#367CFF]/20',
      valueGlow: 'text-[#F4F7FF]'
    }
  };

  const styles = accentMap[accent];

  return (
    <CyberPanel
      surface="card"
      hoverable={Boolean(onClick)}
      onClick={onClick}
      padding="md"
      className="flex flex-col justify-between min-h-[146px]"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="font-cyber text-xs font-bold uppercase tracking-[0.08em] text-[#A9BCD5] leading-snug">
          {title}
        </span>
        <div
          className={`w-9 h-9 border flex items-center justify-center shrink-0 rounded-xs ${styles.iconBox}`}
        >
          {icon}
        </div>
      </div>

      <div className="mt-3 flex items-baseline gap-2.5 flex-wrap">
        <span className={`font-cyber text-[38px] leading-none font-bold tracking-tight tabular-nums ${styles.valueGlow}`}>
          {value}
        </span>
        {badgeText && (
          <span className={`px-2 py-0.5 text-[11px] font-tech font-bold border rounded-xs tabular-nums ${styles.badge}`}>
            {badgeText}
          </span>
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-[#245078]/60 flex items-center justify-between gap-2 text-xs text-[#A9BCD5]">
        <span className="truncate">{subtitle || '\u00A0'}</span>
        {secondaryNote && (
          <span className="font-tech text-[11px] text-[#A9BCD5] shrink-0 tabular-nums">
            {secondaryNote}
          </span>
        )}
      </div>
    </CyberPanel>
  );
};
