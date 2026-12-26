import React, { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes, ReactNode } from 'react';

interface BaseFieldProps {
  label?: string;
  error?: string;
  helperText?: string;
}

export interface CyberInputProps extends InputHTMLAttributes<HTMLInputElement>, BaseFieldProps {
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
}

export const CyberInput: React.FC<CyberInputProps> = ({
  label,
  error,
  helperText,
  leftIcon,
  rightSlot,
  className = '',
  id,
  ...rest
}) => {
  const inputId = id || (label ? `cyber-input-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined);

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block font-cyber text-xs font-bold uppercase tracking-wider text-[#A9BCD5]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3 text-[#A9BCD5] pointer-events-none flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          className={`w-full bg-[#081A35] border text-xs text-[#F4F7FF] placeholder-[#65BFFF]/45 px-3 py-2 rounded-xs outline-none transition-colors duration-150 focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] disabled:opacity-50 disabled:cursor-not-allowed ${
            leftIcon ? 'pl-9' : ''
          } ${rightSlot ? 'pr-9' : ''} ${
            error ? 'border-[#FF4D9D] focus:border-[#FF4D9D] focus:ring-[#FF4D9D]' : 'border-[#245078]'
          } ${className}`}
          {...rest}
        />
        {rightSlot && <span className="absolute right-2.5 flex items-center">{rightSlot}</span>}
      </div>
      {error && <p className="text-[11px] text-[#FF7AB8]">{error}</p>}
      {!error && helperText && <p className="text-[11px] text-[#A9BCD5]">{helperText}</p>}
    </div>
  );
};

export interface CyberSelectProps extends SelectHTMLAttributes<HTMLSelectElement>, BaseFieldProps {
  options?: { value: string; label: string }[];
}

export const CyberSelect: React.FC<CyberSelectProps> = ({
  label,
  error,
  helperText,
  options,
  children,
  className = '',
  id,
  ...rest
}) => {
  const selectId = id || (label ? `cyber-select-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined);

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="block font-cyber text-xs font-bold uppercase tracking-wider text-[#A9BCD5]"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full bg-[#081A35] border text-xs text-[#F4F7FF] px-3 py-2 rounded-xs outline-none transition-colors duration-150 focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
          error ? 'border-[#FF4D9D]' : 'border-[#245078]'
        } ${className}`}
        {...rest}
      >
        {options
          ? options.map(opt => (
              <option key={opt.value} value={opt.value} className="bg-[#0D2240] text-[#F4F7FF]">
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {error && <p className="text-[11px] text-[#FF7AB8]">{error}</p>}
      {!error && helperText && <p className="text-[11px] text-[#A9BCD5]">{helperText}</p>}
    </div>
  );
};

export interface CyberTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, BaseFieldProps {}

export const CyberTextarea: React.FC<CyberTextareaProps> = ({
  label,
  error,
  helperText,
  className = '',
  id,
  ...rest
}) => {
  const textareaId = id || (label ? `cyber-textarea-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined);

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={textareaId}
          className="block font-cyber text-xs font-bold uppercase tracking-wider text-[#A9BCD5]"
        >
          {label}
        </label>
      )}
      <textarea
        id={textareaId}
        className={`w-full bg-[#081A35] border text-xs text-[#F4F7FF] placeholder-[#65BFFF]/45 px-3 py-2.5 rounded-xs outline-none leading-relaxed transition-colors duration-150 focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] disabled:opacity-50 disabled:cursor-not-allowed ${
          error ? 'border-[#FF4D9D]' : 'border-[#245078]'
        } ${className}`}
        {...rest}
      />
      {error && <p className="text-[11px] text-[#FF7AB8]">{error}</p>}
      {!error && helperText && <p className="text-[11px] text-[#A9BCD5]">{helperText}</p>}
    </div>
  );
};
