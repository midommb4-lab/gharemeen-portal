import React from 'react';
import { FileSpreadsheet, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  actionDescription: string;
  targetName: string;
  itemCountLabel: string;
  previewItems?: Array<{ label: string; value: string }>;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  actionDescription,
  targetName,
  itemCountLabel,
  previewItems = [],
  confirmLabel = 'تأكيد الترحيل إلى الشيت الأونلاين',
  cancelLabel = 'إلغاء',
  busy = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h2 id="confirm-modal-title" className="text-base font-bold text-slate-900">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm text-slate-700">
          <div className="rounded-lg bg-slate-50 p-3.5 space-y-2 border border-slate-200">
            <div className="flex justify-between gap-4">
              <span className="font-semibold text-slate-500">الإجراء:</span>
              <span className="font-bold text-slate-900 text-left">{actionDescription}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="font-semibold text-slate-500">الشيت المستهدف:</span>
              <span className="font-bold text-emerald-800 text-left">{targetName}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="font-semibold text-slate-500">عدد العناصر المتأثرة:</span>
              <span className="font-bold text-slate-900 text-left">{itemCountLabel}</span>
            </div>
          </div>

          {previewItems.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
              <p className="text-xs font-bold text-slate-500">ملخص البيانات المرسلة:</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                {previewItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 truncate">
                    <span className="text-slate-500">{item.label}:</span>
                    <span className="font-semibold text-slate-900 truncate">
                      {item.value || '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-3.5 bg-slate-50 rounded-b-xl">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
          >
            {busy ? 'جارٍ الترحيل...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
