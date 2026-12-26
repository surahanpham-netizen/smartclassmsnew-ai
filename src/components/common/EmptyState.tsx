import React, { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action
}) => {
  return (
    <div className="cyber-panel flex flex-col items-center justify-center p-10 text-center">
      <div className="p-3.5 bg-[#102746] border border-[#245078] text-[#00D9FF] mb-3.5">
        {icon || <Inbox className="w-8 h-8" />}
      </div>
      <h4 className="font-cyber text-base font-bold uppercase tracking-wide text-[#F4F7FF]">{title}</h4>
      <p className="text-sm text-[#A9BCD5] max-w-sm mt-1 mb-5">{description}</p>
      {action && (
        <button
          onClick={action.onClick}
          className="px-4 py-2 text-xs font-cyber font-bold uppercase tracking-wider text-[#06152E] bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] transition-all shadow-[0_0_16px_rgba(0,217,255,0.25)] cursor-pointer"
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
