import React, { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  iconBg?: string;
  iconColor?: string;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  iconBg = 'bg-[#00D9FF]/15 border border-[#00D9FF]/40',
  iconColor = 'text-[#00D9FF]',
  trend,
  onClick
}) => {
  return (
    <div
      onClick={onClick}
      className={`cyber-panel cyber-card p-5 transition-all ${
        onClick ? 'cursor-pointer cyber-panel-hover' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-cyber font-bold uppercase tracking-wider text-[#A9BCD5]">{title}</p>
        <div className={`p-2.5 shrink-0 ${iconBg} ${iconColor}`}>{icon}</div>
      </div>
      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="font-cyber text-3xl font-bold tracking-tight text-[#F4F7FF] tabular-nums">{value}</span>
        {trend && (
          <span
            className={`text-xs font-medium ${
              trend.isPositive ? 'text-[#18D9A0]' : 'text-[#A9BCD5]'
            }`}
          >
            {trend.value}
          </span>
        )}
      </div>
      {subtitle && <p className="mt-1 text-xs text-[#A9BCD5]">{subtitle}</p>}
    </div>
  );
};
