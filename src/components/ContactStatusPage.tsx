import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileEdit,
  PhoneCall,
  Save,
  Search,
  UserCheck,
} from 'lucide-react';
import {
  CONTACT_STATUS_OPTIONS,
  type CaseDocument,
  type ContactStatus,
  type ResearcherProfile,
} from '../types/forms';
import { CONTACT_BADGE_STYLES } from './ManagerDashboard';

interface ContactStatusPageProps {
  cases: CaseDocument[];
  activeCaseId: string | null;
  currentSerial: number;
  currentDebtorName: string;
  contactStatus: ContactStatus;
  contactedByName: string;
  contactedAt: string;
  contactNotes: string;
  assignedToEmail: string;
  researchers: ResearcherProfile[];
  isManager: boolean;
  saving: boolean;
  onChangeContactStatus: (status: ContactStatus) => void;
  onChangeContactNotes: (notes: string) => void;
  onChangeAssignedResearcher: (email: string, name: string) => void;
  onSaveCurrentCase: () => void;
  onOpenCaseForm: (c: CaseDocument) => void;
  onQuickUpdateCaseStatus: (c: CaseDocument, status: ContactStatus) => Promise<void>;
}

export const ContactStatusPage: React.FC<ContactStatusPageProps> = ({
  cases,
  activeCaseId,
  currentSerial,
  currentDebtorName,
  contactStatus,
  contactedByName,
  contactedAt,
  contactNotes,
  assignedToEmail,
  researchers,
  isManager,
  saving,
  onChangeContactStatus,
  onChangeContactNotes,
  onChangeAssignedResearcher,
  onSaveCurrentCase,
  onOpenCaseForm,
  onQuickUpdateCaseStatus,
}) => {
  const [filterStatus, setFilterStatus] = useState<'ALL' | ContactStatus>('ALL');
  const [searchText, setSearchText] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const statusCounts = useMemo(() => {
    const counts: Record<ContactStatus, number> = {
      'جديدة': 0,
      'تم التواصل وجاري البحث': 0,
      'تم النزول الميداني': 0,
      'مكتملة للمراجعة': 0,
      'تعذر التواصل': 0,
    };
    cases.forEach((c) => {
      const st = c.contactStatus || 'جديدة';
      if (st in counts) counts[st] += 1;
    });
    return counts;
  }, [cases]);

  const filteredCases = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return cases.filter((c) => {
      if (filterStatus !== 'ALL' && (c.contactStatus || 'جديدة') !== filterStatus) {
        return false;
      }
      if (q) {
        const hit =
          (c.debtorName || '').toLowerCase().includes(q) ||
          (c.nationalId || '').includes(q) ||
          (c.governorate || '').toLowerCase().includes(q) ||
          (c.assignedToName || '').toLowerCase().includes(q) ||
          (c.sheetRowValues?.[5] || '').includes(q) ||
          String(c.serialNumber).includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [cases, filterStatus, searchText]);

  const handleRowStatusClick = async (c: CaseDocument, st: ContactStatus) => {
    setUpdatingId(c.id);
    try {
      await onQuickUpdateCaseStatus(c, st);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-5">
      {/* Active Case Contact Status Editor */}
      <div className="rounded-xl border border-blue-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <PhoneCall className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                موقف التواصل مع الحالة (يظهر لحظياً للمديرة)
              </h2>
              <p className="text-xs text-slate-600">
                {activeCaseId
                  ? `الحالة المفتوحة حالياً: #${currentSerial} — ${currentDebtorName || 'بدون اسم'}`
                  : `حالة جديدة (#${currentSerial})${currentDebtorName ? ` — ${currentDebtorName}` : ''}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-extrabold ${
                CONTACT_BADGE_STYLES[contactStatus]
              }`}
            >
              {contactStatus}
            </span>

            {isManager && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-slate-600">إسناد للباحث:</span>
                <select
                  value={assignedToEmail}
                  onChange={(e) => {
                    const em = e.target.value;
                    const found = researchers.find((r) => r.email === em);
                    onChangeAssignedResearcher(found?.email || '', found?.name || '');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold outline-none focus:border-slate-900"
                >
                  <option value="">غير مسندة</option>
                  {researchers.map((r) => (
                    <option key={r.id} value={r.email}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CONTACT_STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onChangeContactStatus(st)}
              className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                contactStatus === st
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={contactNotes}
            onChange={(e) => onChangeContactNotes(e.target.value)}
            placeholder="ملاحظة سريعة عن التواصل (مثال: تم الاتصال وتحديد موعد الزيارة)..."
            className="flex-1 min-w-[240px] rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-slate-900"
          />
          <button
            type="button"
            onClick={onSaveCurrentCase}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'جارٍ الحفظ...' : 'حفظ موقف التواصل'}</span>
          </button>
        </div>

        {contactedByName && (
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-1">
            <span className="inline-flex items-center gap-1">
              <UserCheck className="h-3.5 w-3.5 text-slate-400" />
              <span>آخر تحديث بواسطة: {contactedByName}</span>
            </span>
            {contactedAt && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  {new Date(contactedAt).toLocaleString('ar-EG', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Quick Contact Tracker Across All Accessible Cases */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              متابعة سريعة لمواقف التواصل ({cases.length} حالة)
            </h3>
            <p className="text-xs text-slate-500">
              تقدر تغيّر موقف التواصل لأي حالة مباشرة من هنا ويسمّع فوراً عند المديرة
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="بحث بالاسم أو القومي أو التليفون..."
              className="w-full rounded-lg border border-slate-300 pr-8 pl-3 py-1.5 text-xs outline-none focus:border-slate-900"
            />
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterStatus('ALL')}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
              filterStatus === 'ALL'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            الكل ({cases.length})
          </button>
          {CONTACT_STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                filterStatus === st
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {st} ({statusCounts[st]})
            </button>
          ))}
        </div>

        {filteredCases.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-xs font-semibold text-slate-500">
            لا توجد حالات مطابقة للبحث أو الفلتر المحدد.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
            {filteredCases.map((c) => {
              const currentSt = c.contactStatus || 'جديدة';
              const isSelected = c.id === activeCaseId;
              const isRowBusy = updatingId === c.id;
              return (
                <div
                  key={c.id}
                  className={`p-3 sm:p-4 transition ${
                    isSelected ? 'bg-blue-50/50' : 'bg-white hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2.5">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-500">
                          #{c.serialNumber}
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">
                          {c.debtorName || 'بدون اسم'}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            CONTACT_BADGE_STYLES[currentSt]
                          }`}
                        >
                          {currentSt}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        {c.sheetRowValues?.[5] && (
                          <span className="font-mono">هاتف: {c.sheetRowValues[5]}</span>
                        )}
                        {c.governorate && <span>المحافظة: {c.governorate}</span>}
                        {isManager && (
                          <span>
                            الباحث: {c.assignedToName || c.assignedToEmail || 'غير مسندة'}
                          </span>
                        )}
                        {c.contactedByName && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>تحديث: {c.contactedByName}</span>
                          </span>
                        )}
                      </div>
                      {c.contactNotes && (
                        <div className="text-xs text-slate-700 bg-slate-100/80 rounded px-2 py-1 mt-1 inline-block">
                          ملاحظة: {c.contactNotes}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenCaseForm(c)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition"
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                      <span>فتح الاستمارة</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {CONTACT_STATUS_OPTIONS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => handleRowStatusClick(c, st)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                          currentSt === st
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
