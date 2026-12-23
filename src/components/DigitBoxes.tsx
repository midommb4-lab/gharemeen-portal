import React, { useRef } from 'react';

interface DigitBoxesProps {
  value: string;
  length: number;
  onChange: (next: string) => void;
  boxClassName?: string;
  ariaLabel?: string;
  allowText?: boolean;
}

export const DigitBoxes: React.FC<DigitBoxesProps> = ({
  value,
  length,
  onChange,
  boxClassName = 'w-6 h-7 text-xs',
  ariaLabel,
  allowText = false,
}) => {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const padded = Array.from({ length }, (_, idx) => value[idx] || '');

  const updateAt = (idx: number, raw: string) => {
    const cleaned = allowText ? raw : raw.replace(/[^\d٠-٩]/g, '');
    // Convert Arabic-Indic digits if typed
    const normalized = cleaned.replace(/[٠-٩]/g, (d) =>
      String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    );

    if (normalized.length > 1) {
      // Handle multi-character paste across boxes
      const chars = padded.slice();
      for (let i = 0; i < normalized.length && idx + i < length; i++) {
        chars[idx + i] = normalized[i];
      }
      onChange(chars.join('').trimEnd());
      const focusIdx = Math.min(idx + normalized.length, length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }

    const chars = padded.slice();
    chars[idx] = normalized.slice(-1);
    onChange(chars.join('').replace(/\s+$/, ''));
    if (normalized && idx < length - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !padded[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  return (
    <div
      dir="ltr"
      className="digit-boxes-wrap inline-flex items-center border border-slate-900 bg-white"
      aria-label={ariaLabel}
    >
      {padded.map((char, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode={allowText ? 'text' : 'numeric'}
          value={char}
          maxLength={length}
          onChange={(e) => updateAt(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          className={`digit-box-input ${boxClassName} border-l border-slate-800 first:border-l-0 text-center font-bold text-slate-900 outline-none focus:bg-blue-50 bg-transparent p-0`}
        />
      ))}
    </div>
  );
};
