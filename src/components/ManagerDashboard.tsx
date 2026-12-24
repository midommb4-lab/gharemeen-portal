import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FileEdit,
  FileSpreadsheet,
  Loader2,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CONTACT_STATUS_OPTIONS,
  type CaseDocument,
  type ContactStatus,
  type ResearcherProfile,
} from '../types/forms';
import type { CasePdfPackageMeta } from '../utils/requiredDocs';
import { parseXlsxBuffer, type ParsedExcelCaseRow } from '../utils/xlsxImport';

interface ManagerDashboardProps {
  cases: CaseDocument[];
  researchers: ResearcherProfile[];
  pdfPackagesMap: Record<string, CasePdfPackageMeta>;
  onAddResearcher: (r: { name: string; email: string; code: string }) => Promise<void>;
  onDeleteResearcher: (r: ResearcherProfile) => Promise<void>;
  onCreateAssignedCase: (input: {
    debtorName: string;
    nationalId: string;
    phone1: string;
    governorate: string;
    district: string;
    legalStatus: string;
    debtAmount: string;
    creditorName: string;
    assignedToEmail: string;
    assignedToName: string;
  }) => Promise<void>;
  onBulkImportCases: (
    rows: Array<{
      debtorName: string;
      nationalId: string;
      phone1: string;
      governorate: string;
      district: string;
      legalStatus: string;
      debtAmount: string;
      creditorName: string;
    }>,
    assignMode: 'round_robin' | string
  ) => Promise<void>;
  onImportExcelFileRows: (
    rows: ParsedExcelCaseRow[],
    assignMode: 'round_robin' | string
  ) => Promise<void>;
  onReassignCase: (
    c: CaseDocument,
    assignedToEmail: string,
    assignedToName: string
  ) => Promise<void>;
  onOpenCase: (c: CaseDocument) => void;
  onDownloadPdfPackage: (meta: CasePdfPackageMeta) => Promise<void>;
  onRequestSyncCase: (c: CaseDocument) => void;
  onRequestSyncAllUnsynced: () => void;
  onOpenMasterSheet: () => void;
}

export const CONTACT_BADGE_STYLES: Record<ContactStatus, string> = {
  'جديدة': 'bg-slate-100 text-slate-700 border-slate-300',
  'تم التواصل وجاري البحث': 'bg-blue-100 text-blue-900 border-blue-300',
  'تم النزول الميداني': 'bg-indigo-100 text-indigo-900 border-indigo-300',
  'مكتملة للمراجعة': 'bg-emerald-100 text-emerald-900 border-emerald-300',
  'تعذر التواصل': 'bg-rose-100 text-rose-900 border-rose-300',
};

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  cases,
  researchers,
  pdfPackagesMap,
  onAddResearcher,
  onDeleteResearcher,
  onCreateAssignedCase,
  onBulkImportCases,
  onImportExcelFileRows,
  onReassignCase,
  onOpenCase,
  onDownloadPdfPackage,
  onRequestSyncCase,
  onRequestSyncAllUnsynced,
  onOpenMasterSheet,
}) => {
  // Researcher form state
  const [resName, setResName] = useState('');
  const [resEmail, setResEmail] = useState('');
  const [resCode, setResCode] = useState('');
  const [addingRes, setAddingRes] = useState(false);

  // Quick single-case upload & assign state
  const [newName, setNewName] = useState('');
  const [newNid, setNewNid] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newGov, setNewGov] = useState('');
  const [newDist, setNewDist] = useState('');
  const [newLegal, setNewLegal] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newCreditor, setNewCreditor] = useState('');
  const [newAssignEmail, setNewAssignEmail] = useState('');
  const [creatingCase, setCreatingCase] = useState(false);

  // Bulk & XLSX import state
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkAssignMode, setBulkAssignMode] = useState<string>('round_robin');
  const [importingBulk, setImportingBulk] = useState(false);
  const [xlsxFileName, setXlsxFileName] = useState('');
  const [xlsxParsedRows, setXlsxParsedRows] = useState<ParsedExcelCaseRow[]>([]);
  const [xlsxError, setXlsxError] = useState('');
  const xlsxInputRef = useRef<HTMLInputElement | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  // Filters
  const [filterResearcher, setFilterResearcher] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');

  const stats = useMemo(() => {
    const total = cases.length;
    const contacted = cases.filter((c) => c.contactStatus === 'تم التواصل وجاري البحث').length;
    const fieldVisit = cases.filter((c) => c.contactStatus === 'تم النزول الميداني').length;
    const completed = cases.filter((c) => c.contactStatus === 'مكتملة للمراجعة').length;
    const unsynced = cases.filter((c) => !c.googleSheetSynced).length;
    const pdfCount = Object.keys(pdfPackagesMap).length;
    return { total, contacted, fieldVisit, completed, unsynced, pdfCount };
  }, [cases, pdfPackagesMap]);

  const filteredCases = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return cases.filter((c) => {
      if (filterResearcher === 'UNASSIGNED' && c.assignedToEmail) return false;
      if (
        filterResearcher !== 'ALL' &&
        filterResearcher !== 'UNASSIGNED' &&
        (c.assignedToEmail || '').toLowerCase() !== filterResearcher.toLowerCase()
      ) {
        return false;
      }
      if (filterStatus !== 'ALL' && (c.contactStatus || 'جديدة') !== filterStatus) {
        return false;
      }
      if (q) {
        const hit =
          (c.debtorName || '').toLowerCase().includes(q) ||
          (c.nationalId || '').includes(q) ||
          (c.governorate || '').toLowerCase().includes(q) ||
          (c.assignedToName || '').toLowerCase().includes(q) ||
          (c.sheetRowValues?.[5] || '').includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [cases, filterResearcher, filterStatus, searchText]);

  const handleResearcherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim() || !resEmail.trim()) return;
    setAddingRes(true);
    try {
      await onAddResearcher({
        name: resName.trim(),
        email: resEmail.trim().toLowerCase(),
        code: resCode.trim(),
      });
      setResName('');
      setResEmail('');
      setResCode('');
    } finally {
      setAddingRes(false);
    }
  };

  const handleQuickCaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreatingCase(true);
    try {
      const targetRes = researchers.find((r) => r.email === newAssignEmail);
      await onCreateAssignedCase({
        debtorName: newName.trim(),
        nationalId: newNid.trim(),
        phone1: newPhone.trim(),
        governorate: newGov.trim(),
        district: newDist.trim(),
        legalStatus: newLegal.trim(),
        debtAmount: newAmount.trim(),
        creditorName: newCreditor.trim(),
        assignedToEmail: targetRes?.email || '',
        assignedToName: targetRes?.name || '',
      });
      setNewName('');
      setNewNid('');
      setNewPhone('');
      setNewGov('');
      setNewDist('');
      setNewLegal('');
      setNewAmount('');
      setNewCreditor('');
    } finally {
      setCreatingCase(false);
    }
  };

  const handleBulkSubmit = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed = lines
      .map((line) => {
        const parts = line.includes('\t')
          ? line.split('\t')
          : line.split(/[,،|]/);
        return {
          debtorName: (parts[0] || '').trim(),
          nationalId: (parts[1] || '').trim(),
          phone1: (parts[2] || '').trim(),
          governorate: (parts[3] || '').trim(),
          district: (parts[4] || '').trim(),
          legalStatus: (parts[5] || '').trim(),
          debtAmount: (parts[6] || '').trim(),
          creditorName: (parts[7] || '').trim(),
        };
      })
      .filter((r) => r.debtorName.length > 0);

    if (parsed.length === 0) return;
    setImportingBulk(true);
    try {
      await onBulkImportCases(parsed, bulkAssignMode);
      setBulkText('');
      setShowBulk(false);
    } finally {
      setImportingBulk(false);
    }
  };

  const handleXlsxFilePick = async (file: File | null) => {
    setXlsxError('');
    setXlsxParsedRows([]);
    setXlsxFileName('');
    if (!file) return;
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const rows = parseXlsxBuffer(buf);
      if (rows.length === 0) {
        setXlsxError('لم يتم العثور على صفوف حالات صالحة داخل ملف الإكسل.');
        return;
      }
      setXlsxFileName(file.name);
      setXlsxParsedRows(rows);
    } catch (err) {
      setXlsxError(err instanceof Error ? err.message : 'تعذر قراءة ملف الإكسل (.xlsx).');
    } finally {
      if (xlsxInputRef.current) xlsxInputRef.current.value = '';
    }
  };

  const handleImportXlsxSubmit = async () => {
    if (xlsxParsedRows.length === 0) return;
    setImportingBulk(true);
    try {
      await onImportExcelFileRows(xlsxParsedRows, bulkAssignMode);
      setXlsxParsedRows([]);
      setXlsxFileName('');
      setShowBulk(false);
    } finally {
      setImportingBulk(false);
    }
  };

  const handleDownloadPdf = async (meta: CasePdfPackageMeta) => {
    setDownloadingPdfId(meta.caseId);
    try {
      await onDownloadPdfPackage(meta);
    } finally {
      setDownloadingPdfId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] space-y-5">
      {/* Header & KPI Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              لوحة الإدارة وتوزيع الباحثين (أدمن + باحث)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              إضافة وتوزيع الحالات على الباحثين (بما فيهم حسابك كأدمن وباحث). الشيت المربوط حالياً هو <strong>شيت المتطوعين</strong>، وسيتم ربط <strong>شيت المديرة الخاص</strong> فور إرسال رابطه لاحقاً.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stats.unsynced > 0 && (
              <button
                type="button"
                onClick={onRequestSyncAllUnsynced}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 shadow-xs"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>ترحيل الجديد لشيت المتطوعين ({stats.unsynced})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenMasterSheet}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>فتح شيت المتطوعين</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold text-slate-500">إجمالي الحالات</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-0.5">{stats.total}</div>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3">
            <div className="text-[11px] font-bold text-blue-700">تم التواصل وجاري البحث</div>
            <div className="text-2xl font-extrabold text-blue-900 mt-0.5">{stats.contacted}</div>
          </div>
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3">
            <div className="text-[11px] font-bold text-indigo-700">تم النزول الميداني</div>
            <div className="text-2xl font-extrabold text-indigo-900 mt-0.5">{stats.fieldVisit}</div>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="text-[11px] font-bold text-emerald-700">مكتملة للمراجعة</div>
            <div className="text-2xl font-extrabold text-emerald-900 mt-0.5">{stats.completed}</div>
          </div>
          <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3">
            <div className="text-[11px] font-bold text-teal-800">ملفات PDF مكتملة</div>
            <div className="text-2xl font-extrabold text-teal-900 mt-0.5">{stats.pdfCount}</div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
            <div className="text-[11px] font-bold text-amber-800">بانتظار الترحيل للشيت</div>
            <div className="text-2xl font-extrabold text-amber-900 mt-0.5">{stats.unsynced}</div>
          </div>
        </div>
      </div>

      {/* Two-Column Management Row: Researchers Team + Upload/Distribute Cases */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Team of Researchers */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-800" />
              <h3 className="text-sm font-extrabold text-slate-900">
                فريق الباحثين ({researchers.length})
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              كل باحث يرى حالاته فقط
            </span>
          </div>

          <form onSubmit={handleResearcherSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
            <input
              type="text"
              placeholder="اسم الباحث (مثال: محمد)"
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              required
              className="sm:col-span-4 rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900"
            />
            <input
              type="email"
              dir="ltr"
              placeholder="example@gmail.com"
              value={resEmail}
              onChange={(e) => setResEmail(e.target.value)}
              required
              className="sm:col-span-5 rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900 text-left"
            />
            <input
              type="text"
              placeholder="كود"
              value={resCode}
              onChange={(e) => setResCode(e.target.value)}
              className="sm:col-span-3 rounded-lg border border-slate-300 px-2 py-2 outline-none focus:border-slate-900 text-center"
            />
            <button
              type="submit"
              disabled={addingRes}
              className="sm:col-span-12 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{addingRes ? 'جارٍ الإضافة...' : 'إضافة باحث للفريق'}</span>
            </button>
          </form>

          <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto border border-slate-200 rounded-lg">
            {researchers.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                أضف إيميلات Google الخاصة بالباحثين (حتى 6 باحثين أو أكثر) لتتمكن من إسناد الحالات لكل باحث بشكل معزول تماماً.
              </div>
            ) : (
              researchers.map((r) => {
                const count = cases.filter(
                  (c) => (c.assignedToEmail || '').toLowerCase() === r.email.toLowerCase()
                ).length;
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {r.name} {r.code ? `(${r.code})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate" dir="ltr">
                        {r.email}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {count} حالة
                      </span>
                      {r.email.toLowerCase() === 'midommb4@gmail.com' ? (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-blue-900">
                          أدمن + باحث
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onDeleteResearcher(r)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="حذف الباحث"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Upload & Assign Cases */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-extrabold text-slate-900">
                رفع حالات جديدة وتقسيمها على الباحثين
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowBulk((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{showBulk ? 'رفع حالة واحدة' : 'استيراد وتوزيع جماعي من Excel'}</span>
            </button>
          </div>

          {!showBulk ? (
            <form onSubmit={handleQuickCaseSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <input
                type="text"
                placeholder="اسم الغارم *"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900 font-semibold"
              />
              <input
                type="text"
                dir="ltr"
                maxLength={14}
                placeholder="الرقم القومي (14 رقم)"
                value={newNid}
                onChange={(e) => setNewNid(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900 text-right font-mono"
              />
              <input
                type="tel"
                dir="ltr"
                placeholder="رقم التليفون"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900 text-right font-mono"
              />
              <input
                type="text"
                placeholder="المحافظة"
                value={newGov}
                onChange={(e) => setNewGov(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900"
              />
              <input
                type="text"
                placeholder="المركز / القسم"
                value={newDist}
                onChange={(e) => setNewDist(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900"
              />
              <input
                type="text"
                placeholder="الموقف القانوني"
                value={newLegal}
                onChange={(e) => setNewLegal(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900"
              />
              <input
                type="text"
                placeholder="مبلغ الدين"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900"
              />
              <input
                type="text"
                placeholder="اسم الدائن"
                value={newCreditor}
                onChange={(e) => setNewCreditor(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none focus:border-slate-900"
              />
              <select
                value={newAssignEmail}
                onChange={(e) => setNewAssignEmail(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 font-bold outline-none focus:border-slate-900 bg-white"
              >
                <option value="">-- إسناد لباحث (اختياري) --</option>
                {researchers.map((r) => (
                  <option key={r.id} value={r.email}>
                    {r.name} ({r.email})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={creatingCase}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{creatingCase ? 'جارٍ الرفع...' : 'رفع الحالة وإسنادها فوراً'}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-emerald-950">
                      رفع ملف شيت إكسل كامل (.xlsx)
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      يقرأ الأعمدة (A–Z) كاملةً (الاسم، القومي، النوع، الزوج/ة، عدد الأفراد، الحالة الاجتماعية، الدخل، الإنفاق، الاستحقاق).
                    </div>
                  </div>
                  <input
                    ref={xlsxInputRef}
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    onChange={(e) => handleXlsxFilePick(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => xlsxInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-extrabold text-white hover:bg-emerald-800"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>اختيار ملف .xlsx</span>
                  </button>
                </div>

                {xlsxError && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-rose-800 font-bold">
                    {xlsxError}
                  </div>
                )}

                {xlsxParsedRows.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-emerald-200 px-3 py-2">
                    <div className="text-emerald-950 font-bold">
                      الملف: <span className="font-mono">{xlsxFileName}</span> — تم اكتشاف{' '}
                      <span className="text-emerald-700">{xlsxParsedRows.length}</span> حالة صالحة
                    </div>
                    <button
                      type="button"
                      disabled={importingBulk}
                      onClick={handleImportXlsxSubmit}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {importingBulk ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>استيراد وتوزيع الـ {xlsxParsedRows.length} حالة</span>
                    </button>
                  </div>
                )}
              </div>

              <p className="text-slate-600">
                أو انسخ الصفوف مباشرة من Excel والصقها هنا (كل سطر حالة بالترتيب: <strong>الاسم، الرقم القومي، التليفون، المحافظة، المركز، الموقف القانوني، مبلغ الدين، الدائن</strong>):
              </p>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="محمد أحمد علي&#9;28505121400123&#9;01012345678&#9;الإسماعيلية&#9;أبو صوير&#9;مديون&#9;15000&#9;بنك مصر"
                className="w-full rounded-lg border border-slate-300 p-2.5 font-mono text-xs outline-none focus:border-slate-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={bulkAssignMode}
                  onChange={(e) => setBulkAssignMode(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-bold bg-white outline-none"
                >
                  <option value="round_robin">
                    توزيع تلقائي بالتساوي على جميع الباحثين ({researchers.length})
                  </option>
                  <option value="">بدون إسناد الآن</option>
                  {researchers.map((r) => (
                    <option key={r.id} value={r.email}>
                      إسناد الكل إلى: {r.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleBulkSubmit}
                  disabled={importingBulk || !bulkText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{importingBulk ? 'جارٍ الاستيراد...' : 'استيراد الصفوف الملصوقة'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Tracking Table of All Cases, Researchers & Contact Status */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-extrabold text-slate-900">
              متابعة مواقف التواصل وتوزيع الحالات ({filteredCases.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="بحث بالاسم / القومي / الباحث..."
                className="rounded-lg border border-slate-300 pr-8 pl-2.5 py-1.5 outline-none focus:border-slate-900"
              />
            </div>

            <select
              value={filterResearcher}
              onChange={(e) => setFilterResearcher(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold bg-white"
            >
              <option value="ALL">جميع الباحثين</option>
              <option value="UNASSIGNED">حالات غير مسندة</option>
              {researchers.map((r) => (
                <option key={r.id} value={r.email}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold bg-white"
            >
              <option value="ALL">جميع مواقف التواصل</option>
              {CONTACT_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-right border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 font-extrabold border-b border-slate-300">
                <th className="p-2.5 w-10 text-center">م</th>
                <th className="p-2.5">اسم الغارم</th>
                <th className="p-2.5">الرقم القومي / التليفون</th>
                <th className="p-2.5">المحافظة</th>
                <th className="p-2.5">الباحث المسند إليه</th>
                <th className="p-2.5">موقف التواصل والبحث</th>
                <th className="p-2.5 text-center">الاستحقاق</th>
                <th className="p-2.5 text-center">شيت المتطوعين</th>
                <th className="p-2.5 text-center">ملف PDF</th>
                <th className="p-2.5 text-center">فتح</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500">
                    لا توجد حالات مطابقة حالياً.
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => {
                  const status: ContactStatus = c.contactStatus || 'جديدة';
                  const pdfPkg = pdfPackagesMap[c.id];
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="p-2.5 text-center font-bold text-slate-500">
                        {c.serialNumber}
                      </td>
                      <td className="p-2.5 font-extrabold text-slate-900">
                        {c.debtorName || 'بدون اسم'}
                      </td>
                      <td className="p-2.5 font-mono text-[11px] text-slate-700">
                        <div>{c.nationalId || '—'}</div>
                        <div className="text-slate-500">{c.sheetRowValues?.[5] || ''}</div>
                      </td>
                      <td className="p-2.5 text-slate-700">{c.governorate || '—'}</td>
                      <td className="p-2.5">
                        <select
                          value={c.assignedToEmail || ''}
                          onChange={(e) => {
                            const email = e.target.value;
                            const found = researchers.find((r) => r.email === email);
                            onReassignCase(c, found?.email || '', found?.name || '');
                          }}
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-bold outline-none focus:border-slate-900"
                        >
                          <option value="">غير مسندة</option>
                          {researchers.map((r) => (
                            <option key={r.id} value={r.email}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2.5">
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              CONTACT_BADGE_STYLES[status] || CONTACT_BADGE_STYLES['جديدة']
                            }`}
                          >
                            {status}
                          </span>
                          {(c.contactedByName || c.contactNotes) && (
                            <div className="text-[10px] text-slate-500 leading-tight">
                              {c.contactedByName && <span>بواسطة: {c.contactedByName}</span>}
                              {c.contactedAt && (
                                <span className="mr-1.5">
                                  ({new Date(c.contactedAt).toLocaleString('ar-EG', {
                                    month: 'numeric',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })})
                                </span>
                              )}
                              {c.contactNotes && (
                                <div className="text-slate-700 font-semibold truncate max-w-[200px]">
                                  {c.contactNotes}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5 text-center font-bold">
                        {c.eligibility === 'يستحق' ? (
                          <span className="text-emerald-700">يستحق</span>
                        ) : c.eligibility === 'لا يستحق' ? (
                          <span className="text-rose-700">لا يستحق</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        {c.googleSheetSynced ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            مرحّل
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRequestSyncCase(c)}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-200"
                          >
                            <Clock className="h-3 w-3" />
                            ترحيل
                          </button>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        {pdfPkg ? (
                          <button
                            type="button"
                            disabled={downloadingPdfId === c.id}
                            onClick={() => handleDownloadPdf(pdfPkg)}
                            title={`تحميل ${pdfPkg.fileName}`}
                            className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[10px] font-bold text-teal-900 hover:bg-teal-200 disabled:opacity-60"
                          >
                            {downloadingPdfId === c.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                            <span>
                              PDF ({pdfPkg.pageCount}ص)
                            </span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                            <FileCheck2 className="h-3 w-3 opacity-40" />
                            <span>غير مرسل</span>
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => onOpenCase(c)}
                          className="rounded-md p-1.5 text-blue-700 hover:bg-blue-50"
                          title="فتح ومراجعة الاستمارة"
                        >
                          <FileEdit className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
