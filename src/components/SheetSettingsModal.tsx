import React, { useState, useEffect } from 'react';
import { ExternalLink, Link2, X } from 'lucide-react';
import {
  DEFAULT_SHEET_TAB,
  DEFAULT_SPREADSHEET_ID,
  DEFAULT_SPREADSHEET_TITLE,
  extractSpreadsheetId,
  getSpreadsheetUrl,
} from '../services/googleSheets';

interface SheetSettingsModalProps {
  open: boolean;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTabName: string;
  onSave: (next: { spreadsheetId: string; spreadsheetTitle: string; sheetTabName: string }) => Promise<void>;
  onClose: () => void;
}

export const SheetSettingsModal: React.FC<SheetSettingsModalProps> = ({
  open,
  spreadsheetId,
  spreadsheetTitle,
  sheetTabName,
  onSave,
  onClose,
}) => {
  const [urlOrId, setUrlOrId] = useState(spreadsheetId);
  const [title, setTitle] = useState(spreadsheetTitle);
  const [tab, setTab] = useState(sheetTabName);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setUrlOrId(spreadsheetId);
      setTitle(spreadsheetTitle);
      setTab(sheetTabName);
    }
  }, [open, spreadsheetId, spreadsheetTitle, sheetTabName]);

  if (!open) return null;

  const resolvedId = extractSpreadsheetId(urlOrId) || DEFAULT_SPREADSHEET_ID;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        spreadsheetId: resolvedId,
        spreadsheetTitle: title.trim() || DEFAULT_SPREADSHEET_TITLE,
        sheetTabName: tab.trim() || DEFAULT_SHEET_TAB,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-settings-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-emerald-700" />
            <h2 id="sheet-settings-title" className="text-base font-bold text-slate-900">
              إعدادات شيت المتطوعين الأونلاين (Google Sheets)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4 text-sm">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 font-semibold leading-relaxed">
            الشيت المربوط حالياً هو <strong>شيت المتطوعين</strong>. سيتم ربط <strong>شيت المديرة الخاص</strong> بشكل منفصل فور إرسال رابطه لاحقاً.
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              رابط أو معرف شيت المتطوعين (Google Sheets)
            </label>
            <input
              type="text"
              dir="ltr"
              value={urlOrId}
              onChange={(e) => setUrlOrId(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              required
            />
            <p className="mt-1 text-xs text-slate-500">
              الشيت الافتراضي للمتطوعين مجهز مسبقاً بنفس الأعمدة الـ 26 والترويسات المدمجة.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">اسم الشيت للعرض</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">اسم التبويب (Sheet Tab)</label>
              <input
                type="text"
                value={tab}
                onChange={(e) => setTab(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-emerald-900">فتح شيت المتطوعين الأونلاين</span>
            <a
              href={getSpreadsheetUrl(resolvedId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
            >
              <span>فتح في Google Sheets</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setUrlOrId(DEFAULT_SPREADSHEET_ID);
                setTitle(DEFAULT_SPREADSHEET_TITLE);
                setTab(DEFAULT_SHEET_TAB);
              }}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
            >
              استعادة الشيت الافتراضي
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
