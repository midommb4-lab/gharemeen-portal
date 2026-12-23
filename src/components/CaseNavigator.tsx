import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  List,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { CaseDocument } from '../types/forms';
import { CONTACT_BADGE_STYLES } from './ManagerDashboard';

interface CaseNavigatorProps {
  cases: CaseDocument[];
  activeCaseId: string | null;
  currentSerial: number;
  currentDebtorName: string;
  isDirty: boolean;
  isManager: boolean;
  autoSaving: boolean;
  lastAutoSaveAt: string | null;
  isOnline: boolean;
  onSelectCase: (c: CaseDocument) => void;
  onNewCase: () => void;
  onSaveAndNewCase: () => void;
  saving: boolean;
}

export const CaseNavigator: React.FC<CaseNavigatorProps> = ({
  cases,
  activeCaseId,
  currentSerial,
  currentDebtorName,
  isDirty,
  isManager,
  autoSaving,
  lastAutoSaveAt,
  isOnline,
  onSelectCase,
  onNewCase,
  onSaveAndNewCase,
  saving,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchText, setSearchText] = useState('');

  const currentIdx = useMemo(
    () => (activeCaseId ? cases.findIndex((c) => c.id === activeCaseId) : -1),
    [cases, activeCaseId]
  );

  const prevCase =
    currentIdx > 0
      ? cases[currentIdx - 1]
      : currentIdx === -1 && cases.length > 0
      ? cases[cases.length - 1]
      : null;

  const nextCase =
    currentIdx >= 0 && currentIdx < cases.length - 1 ? cases[currentIdx + 1] : null;

  const filteredCases = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter(
      (c) =>
        (c.debtorName || '').toLowerCase().includes(q) ||
        (c.nationalId || '').includes(q) ||
        (c.governorate || '').toLowerCase().includes(q) ||
        (c.assignedToName || '').toLowerCase().includes(q) ||
        (c.sheetRowValues?.[5] || '').includes(q) ||
        String(c.serialNumber).includes(q)
    );
  }, [cases, searchText]);

  return (
    <>
      {/* Persistent Quick Case Switcher Bar */}
      <div className="no-print mx-auto max-w-[1160px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        {/* Right: Prev / Current Selector / Next */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => prevCase && onSelectCase(prevCase)}
            disabled={!prevCase}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white disabled:opacity-40 disabled:hover:bg-slate-50 disabled:hover:text-slate-800 transition"
            title="الانتقال للحالة السابقة"
          >
            <ChevronRight className="h-4 w-4" />
            <span>السابقة</span>
          </button>

          {/* Direct Dropdown Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="التنقل السريع بين الحالات"
              value={activeCaseId || '__new__'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__new__') {
                  onNewCase();
                } else {
                  const target = cases.find((c) => c.id === val);
                  if (target) onSelectCase(target);
                }
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 max-w-[250px] sm:max-w-[330px]"
            >
              <option value="__new__">
                + حالة جديدة (#{currentIdx === -1 ? currentSerial : cases.length + 1})
              </option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.serialNumber} — {c.debtorName || 'بدون اسم'}
                  {c.contactStatus && c.contactStatus !== 'جديدة'
                    ? ` [${c.contactStatus}]`
                    : ''}
                  {isManager && c.assignedToName ? ` (${c.assignedToName})` : ''}
                </option>
              ))}
            </select>

            {/* 10s Auto-Save live indicator */}
            {autoSaving ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-900">
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span>حفظ تلقائي...</span>
              </span>
            ) : isDirty ? (
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                حفظ تلقائي خلال ثوانٍ...
              </span>
            ) : lastAutoSaveAt ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3 w-3" />
                <span>
                  {isOnline ? 'حفظ تلقائي' : 'محفوظ أوفلاين'}: {lastAutoSaveAt}
                </span>
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => (nextCase ? onSelectCase(nextCase) : onNewCase())}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition"
            title={nextCase ? 'الانتقال للحالة التالية' : 'بدء حالة جديدة'}
          >
            <span>{nextCase ? 'التالية' : 'حالة جديدة'}</span>
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        {/* Left: Case Counter + Drawer Trigger + Save & Next New Case */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 hidden lg:inline">
            {currentIdx >= 0
              ? `حالة ${currentIdx + 1} من ${cases.length}${currentDebtorName ? `: ${currentDebtorName}` : ''}`
              : `حالة جديدة (إجمالي: ${cases.length})`}
          </span>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
          >
            <List className="h-3.5 w-3.5" />
            <span>قائمة الحالات ({cases.length})</span>
          </button>

          <button
            type="button"
            onClick={onSaveAndNewCase}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            title="حفظ الحالة الحالية والانتقال فوراً لإدخال حالة جديدة"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>حفظ والانتقال لحالة جديدة</span>
          </button>
        </div>
      </div>

      {/* Slide-Over Searchable Cases Drawer */}
      {drawerOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-start bg-slate-900/40 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة الحالات المسجلة"
        >
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {isManager
                    ? `جميع الحالات (${cases.length})`
                    : `حالاتي المسندة إليّ (${cases.length})`}
                </h2>
                <p className="text-xs text-slate-500">
                  اضغط على أي حالة للانتقال إليها فوراً
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 space-y-2">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="بحث بالاسم، الرقم القومي، التليفون، أو المحافظة..."
                  className="w-full rounded-lg border border-slate-300 pr-9 pl-3 py-2 text-xs outline-none focus:border-slate-900"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onNewCase();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-800"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>إضافة حالة جديدة</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredCases.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {cases.length === 0
                    ? 'لا توجد حالات مسجلة بعد.'
                    : 'لا توجد نتائج مطابقة للبحث.'}
                </div>
              ) : (
                filteredCases.map((c) => {
                  const isActive = c.id === activeCaseId;
                  const status = c.contactStatus || 'جديدة';
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onSelectCase(c);
                      }}
                      className={`w-full text-right rounded-xl border p-3 transition ${
                        isActive
                          ? 'border-slate-900 bg-blue-50/70 ring-1 ring-slate-900'
                          : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-slate-900 truncate">
                          #{c.serialNumber} — {c.debtorName || 'بدون اسم'}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                            CONTACT_BADGE_STYLES[status] || CONTACT_BADGE_STYLES['جديدة']
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                        {c.nationalId && <span className="font-mono">{c.nationalId}</span>}
                        {c.governorate && <span>{c.governorate}</span>}
                        {isManager && c.assignedToName && (
                          <span className="font-bold text-slate-800">
                            الباحث: {c.assignedToName}
                          </span>
                        )}
                        {isManager && (
                          c.googleSheetSynced ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold">
                              <CheckCircle2 className="h-3 w-3" /> مرحّل
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-amber-800 font-bold">
                              <Clock className="h-3 w-3" /> غير مرحّل
                            </span>
                          )
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}
    </>
  );
};
