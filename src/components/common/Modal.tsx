import React, { useEffect, ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = 'lg'
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '4xl': 'max-w-4xl'
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-center justify-center p-4 text-center sm:p-0">
        <div
          className="fixed inset-0 bg-[#06152E]/85 backdrop-blur-xs transition-opacity animate-in fade-in"
          onClick={onClose}
          aria-hidden="true"
        />

        <div
          className={`cyber-panel relative transform overflow-hidden bg-[#0D2240] text-left shadow-[0_0_36px_rgba(0,217,255,0.16)] transition-all w-full my-8 border border-[#245078] text-[#F4F7FF] ${maxWidthClasses[maxWidth]} animate-in zoom-in-95 duration-200`}
        >
          <div className="flex items-center justify-between border-b border-[#245078] bg-[#0A2042] px-6 py-4">
            <h3 className="font-cyber text-lg font-bold uppercase tracking-wide text-[#F4F7FF]">{title}</h3>
            <button
              onClick={onClose}
              className="p-1.5 text-[#A9BCD5] hover:bg-[#16365B] hover:text-[#00D9FF] border border-transparent hover:border-[#245078] transition-colors cursor-pointer"
              aria-label="Đóng cửa sổ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="px-6 py-5 max-h-[80vh] overflow-y-auto text-[#F4F7FF]">{children}</div>
        </div>
      </div>
    </div>
  );
};
