import React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy bỏ',
  isDestructive = true
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="md">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`p-2.5 border shrink-0 ${
              isDestructive
                ? 'bg-[#FF4D9D]/15 border-[#FF4D9D]/45 text-[#FF4D9D]'
                : 'bg-[#F5E900]/15 border-[#F5E900]/45 text-[#F5E900]'
            }`}
          >
            {isDestructive ? <Trash2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
          </div>
          <p className="text-sm text-[#A9BCD5] leading-relaxed pt-1">{message}</p>
        </div>

        <div className="flex items-center justify-end gap-3 mt-4 pt-3 border-t border-[#245078]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF] bg-[#0D2240] border border-[#00D9FF]/50 hover:bg-[#16365B] transition-colors cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`px-4 py-2 text-xs font-cyber font-bold uppercase tracking-wider transition-all cursor-pointer ${
              isDestructive
                ? 'bg-[#FF4D9D] hover:bg-[#FF6FB0] text-white shadow-[0_0_16px_rgba(255,77,157,0.3)]'
                : 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] text-[#06152E]'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </Modal>
  );
};
