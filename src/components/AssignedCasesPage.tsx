import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileEdit,
  Inbox,
  PhoneCall,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  CONTACT_STATUS_OPTIONS,
  type CaseDocument,
  type ContactStatus,
} from '../types/forms';
import { normalizeEmail } from '../services/roles';
import { CONTACT_BADGE_STYLES } from './ManagerDashboard';

interface AssignedCasesPageProps {
  cases: CaseDocument[];
  activeCaseId: string | null;
  currentUserEmail: string;
  isManager: boolean;
  isSignedIn: boolean;
  onOpenCaseForm: (c: CaseDocument) => void;
  onOpenCaseContact: (c: CaseDocument) => void;
  onOpenManagerDashboard?: () => void;
}

export const AssignedCasesPage: React.FC<AssignedCasesPageProps> = ({
  cases,
  activeCaseId,
  currentUserEmail,
  isManager,
  isSignedIn,
  onOpenCaseForm,
  onOpenCaseContact,
  onOpenManagerDashboard,
}) => {
  const [searchText, setSearchText] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | ContactStatus>('ALL');

  const myEmail = normalizeEmail(currentUserEmail);

  // Cases sent/assigned directly to the signed-in researcher (works for midommb4@gmail.com too!)
  const myAssignedCases = useMemo(() => {
    if (!myEmail) return [];
    return cases.filter((c) => normalizeEmail(c.assignedToEmail) === myEmail);
  }, [cases, myEmail]);

  // For Admin/Dual user: cases sent/assigned to other team members (or awaiting assignment)
  const teamSentCases = useMemo(() => {
    if (!isManager) return [];
    return cases.filter((c) => normalizeEmail(c.assignedToEmail) !== myEmail);
  }, [cases, isManager, myEmail]);

  const filterFn = (list: CaseDocument[]) => {
    const q = searchText.trim().toLowerCase();
    return list.filter((c) => {
      if (filterStatus !== 'ALL' && (c.contactStatus || 'جديدة') !== filterStatus) {
        return false;
      }
      if (q) {
        return (
          (c.debtorName || '').toLowerCase().includes(q) ||
          (c.nationalId || '').includes(q) ||
          (c.governorate || '').toLowerCase().includes(q) ||
          (c.assignedToName || '').toLowerCase().includes(q) ||
          (c.sheetRowValues?.[5] || '').includes(q) ||
          String(c.serialNumber).includes(q)
        );
      }
      return true;
    });
  };

  const filteredMine = useMemo(() => filterFn(myAssignedCases), [myAssignedCases, searchText, filterStatus]);
  const filteredTeam = useMemo(() => filterFn(teamSentCases), [teamSentCases, searchText, filterStatus]);

  const stats = useMemo(() => {
    const newCount = myAssignedCases.filter((c) => (c.contactStatus || 'جديدة') === 'جديدة').length;
    const inProgress = myAssignedCases.filter(
      (c) =>
        c.contactStatus === 'تم التواصل وجاري البحث' ||
        c.contactStatus === 'تم النزول الميداني'
    ).length;
    const completed = myAssignedCases.filter((c) => c.contactStatus === 'مكتملة للمراجعة').length;
    return { total: myAssignedCases.length, newCount, inProgress, completed };
  }, [myAssignedCases]);

  const renderCaseCard = (c: CaseDocument, showAssignee: boolean) => {
    const status = c.contactStatus || 'جديدة';
    const isActive = c.id === activeCaseId;
    return (
      <div
        key={c.id}
        className={`p-3.5 sm:p-4 transition ${
          isActive ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50/70'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-extrabold text-slate-500">
                #{c.serialNumber}
              </span>
              <span className="text-sm font-extrabold text-slate-900">
                {c.debtorName || 'بدون اسم'}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  CONTACT_BADGE_STYLES[status] || CONTACT_BADGE_STYLES['جديدة']
                }`}
              >
                {status}
              </span>
              {c.eligibility && (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    c.eligibility === 'يستحق'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {c.eligibility}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              {c.nationalId && <span className="font-mono">قومي: {c.nationalId}</span>}
              {c.sheetRowValues?.[5] && (
                <span className="font-mono">هاتف: {c.sheetRowValues[5]}</span>
              )}
              {(c.governorate || c.sheetRowValues?.[8]) && (
                <span>
                  الموقع: {[c.governorate, c.sheetRowValues?.[8]].filter(Boolean).join(' - ')}
                </span>
              )}
              {c.sheetRowValues?.[9] && <span>الموقف القانوني: {c.sheetRowValues[9]}</span>}
              {c.sheetRowValues?.[10] && (
                <span className="font-bold text-slate-800">
                  الدين: {c.sheetRowValues[10]} ({c.sheetRowValues?.[11] || 'دائن'})
                </span>
              )}
            </div>

            {showAssignee && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-indigo-800 font-bold pt-0.5">
                <UserCheck className="h-3.5 w-3.5" />
                <span>
                  مرسلة إلى: {c.assignedToName || c.assignedToEmail || 'غير مسندة بعد'}
                </span>
              </div>
            )}

            {c.contactNotes && (
              <div className="text-xs text-slate-700 bg-slate-100 rounded px-2.5 py-1 inline-block mt-1">
                ملاحظة التواصل: {c.contactNotes}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenCaseContact(c)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-700 hover:text-white transition"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span>موقف التواصل</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCaseForm(c)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition"
            >
              <FileEdit className="h-3.5 w-3.5" />
              <span>فتح الاستمارة</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-5">
      {/* Summary Header */}
      <div className="rounded-xl border border-indigo-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <Inbox className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                الحالات المرسلة من المديرة
              </h2>
              <p className="text-xs text-slate-600">
                {isManager
                  ? 'يعرض حالاتك المسندة إليك كباحث، مع سجل الحالات الموزعة على باقي المتطوعين والباحثين.'
                  : 'جميع الحالات التي أرسلتها المديرة لك وحدك للبحث الميداني وتعبئة الاستمارات (معزولة عن باقي الباحثين).'}
              </p>
            </div>
          </div>

          {isManager && onOpenManagerDashboard && (
            <button
              type="button"
              onClick={onOpenManagerDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-900"
            >
              <Send className="h-3.5 w-3.5" />
              <span>إرسال / توزيع حالات جديدة (لوحة المديرة)</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold text-slate-500">الحالات المرسلة إليّ</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-0.5">{stats.total}</div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
            <div className="text-[11px] font-bold text-amber-800">جديدة بانتظار التواصل</div>
            <div className="text-2xl font-extrabold text-amber-900 mt-0.5">{stats.newCount}</div>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3">
            <div className="text-[11px] font-bold text-blue-700">جاري البحث / ميداني</div>
            <div className="text-2xl font-extrabold text-blue-900 mt-0.5">{stats.inProgress}</div>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="text-[11px] font-bold text-emerald-700">مكتملة للمراجعة</div>
            <div className="text-2xl font-extrabold text-emerald-900 mt-0.5">{stats.completed}</div>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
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
              الكل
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
                {st}
              </button>
            ))}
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
      </div>

      {!isSignedIn ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-semibold text-slate-600">
          يرجى تسجيل الدخول بحساب Google لعرض الحالات المرسلة إليك من المديرة.
        </div>
      ) : (
        <>
          {/* Section 1: Cases Assigned Directly to Current User */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                <span>
                  {isManager
                    ? `حالاتي المرسلة إليّ كباحث (${filteredMine.length})`
                    : `الحالات الواردة لك من المديرة (${filteredMine.length})`}
                </span>
              </h3>
              <span className="text-[11px] text-slate-500 font-mono" dir="ltr">
                {myEmail}
              </span>
            </div>

            {filteredMine.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-xs font-semibold text-slate-500">
                لا توجد حالات مرسلة إلى حسابك حالياً مطابقة للبحث.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                {filteredMine.map((c) => renderCaseCard(c, false))}
              </div>
            )}
          </div>

          {/* Section 2 (Admin/Dual view): Cases Sent to Other Team Members */}
          {isManager && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-blue-800" />
                  <span>حالات مرسلة لباقي الباحثين / غير مسندة ({filteredTeam.length})</span>
                </h3>
              </div>

              {filteredTeam.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 py-6 text-center text-xs font-semibold text-slate-500">
                  لا توجد حالات مرسلة لباقي الباحثين حالياً.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                  {filteredTeam.map((c) => renderCaseCard(c, true))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
