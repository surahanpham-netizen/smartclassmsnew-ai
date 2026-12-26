import React, { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type CyberButtonVariant = 'primary' | 'outline' | 'ghost' | 'magenta' | 'green';
export type CyberButtonSize = 'sm' | 'md' | 'lg';

export interface CyberButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: CyberButtonVariant;
  size?: CyberButtonSize;
  icon?: ReactNode;
  isLoading?: boolean;
  cutCorner?: boolean;
  children: ReactNode;
}

export const CyberButton: React.FC<CyberButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon,
  isLoading = false,
  cutCorner = true,
  disabled,
  className = '',
  children,
  ...rest
}) => {
  const variantStyles: Record<CyberButtonVariant, string> = {
    primary:
      'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] hover:from-[#33E3FF] hover:to-[#5390FF] font-bold shadow-[0_0_16px_rgba(0,217,255,0.24)] border border-[#00D9FF]/80',
    outline:
      'bg-[#0D2240] text-[#F4F7FF] border border-[#00D9FF]/60 hover:border-[#00D9FF] hover:bg-[#16365B] hover:text-[#00D9FF] font-semibold',
    ghost:
      'bg-transparent text-[#A9BCD5] border border-transparent hover:text-[#F4F7FF] hover:bg-[#16365B] font-medium',
    magenta:
      'bg-[#FF4D9D]/15 text-[#FF7AB8] border border-[#FF4D9D]/50 hover:bg-[#FF4D9D]/25 hover:text-[#F4F7FF] font-semibold',
    green:
      'bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/50 hover:bg-[#18D9A0]/25 hover:text-[#F4F7FF] font-semibold'
  };

  const sizeStyles: Record<CyberButtonSize, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-xs',
    lg: 'px-5 py-2.5 text-sm'
  };

  return (
    <button
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06152E] ${
        cutCorner ? 'cyber-clip-sm' : 'rounded-xs'
      } ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...rest}
    >
      {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : icon}
      <span>{children}</span>
    </button>
  );
};
