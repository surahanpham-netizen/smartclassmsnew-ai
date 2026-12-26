import React, { ReactNode } from 'react';

export type QuickActionColor = 'cyan' | 'green' | 'purple' | 'blue' | 'yellow' | 'magenta';

export interface QuickActionCardProps {
  label: string;
  subtitle?: string;
  icon: ReactNode;
  color: QuickActionColor;
  onClick: () => void;
}

export const QuickActionCard: React.FC<QuickActionCardProps> = ({
  label,
  subtitle,
  icon,
  color,
  onClick
}) => {
  const colorMap: Record<
    QuickActionColor,
    { cardBorder: string; iconFrame: string; topBar: string }
  > = {
    cyan: {
      cardBorder:
        'border-[#00D9FF]/40 hover:border-[#00D9FF] hover:shadow-[0_0_18px_rgba(0,217,255,0.18)]',
      iconFrame: 'border-[#00D9FF]/50 bg-[#00D9FF]/15 text-[#00D9FF]',
      topBar: 'bg-[#00D9FF]'
    },
    green: {
      cardBorder:
        'border-[#18D9A0]/40 hover:border-[#18D9A0] hover:shadow-[0_0_18px_rgba(24,217,160,0.18)]',
      iconFrame: 'border-[#18D9A0]/50 bg-[#18D9A0]/15 text-[#18D9A0]',
      topBar: 'bg-[#18D9A0]'
    },
    purple: {
      cardBorder:
        'border-[#A45CFF]/40 hover:border-[#A45CFF] hover:shadow-[0_0_18px_rgba(164,92,255,0.18)]',
      iconFrame: 'border-[#A45CFF]/50 bg-[#A45CFF]/15 text-[#A45CFF]',
      topBar: 'bg-[#A45CFF]'
    },
    blue: {
      cardBorder:
        'border-[#367CFF]/45 hover:border-[#65BFFF] hover:shadow-[0_0_18px_rgba(54,124,255,0.2)]',
      iconFrame: 'border-[#367CFF]/55 bg-[#367CFF]/20 text-[#65BFFF]',
      topBar: 'bg-[#367CFF]'
    },
    yellow: {
      cardBorder:
        'border-[#F5E900]/40 hover:border-[#F5E900] hover:shadow-[0_0_18px_rgba(245,233,0,0.16)]',
      iconFrame: 'border-[#F5E900]/50 bg-[#F5E900]/15 text-[#F5E900]',
      topBar: 'bg-[#F5E900]'
    },
    magenta: {
      cardBorder:
        'border-[#FF4D9D]/40 hover:border-[#FF4D9D] hover:shadow-[0_0_18px_rgba(255,77,157,0.18)]',
      iconFrame: 'border-[#FF4D9D]/50 bg-[#FF4D9D]/15 text-[#FF4D9D]',
      topBar: 'bg-[#FF4D9D]'
    }
  };

  const styles = colorMap[color];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex flex-col items-center justify-center text-center p-4 bg-[#102746] hover:bg-[#16365B] border transition-all duration-200 cursor-pointer rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] ${styles.cardBorder}`}
    >
      <span className={`absolute top-0 left-0 right-0 h-[2px] opacity-65 group-hover:opacity-100 transition-opacity ${styles.topBar}`} />
      <div
        className={`w-10 h-10 border flex items-center justify-center mb-2.5 transition-transform duration-200 group-hover:scale-105 ${styles.iconFrame}`}
      >
        {icon}
      </div>
      <span className="text-xs font-semibold text-[#F4F7FF] tracking-wide whitespace-nowrap">
        {label}
      </span>
      {subtitle && (
        <span className="text-[11px] text-[#A9BCD5] mt-0.5 truncate max-w-full">
          {subtitle}
        </span>
      )}
    </button>
  );
};
