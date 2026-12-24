import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  FolderOpen,
  HeartHandshake,
  Loader2,
  Paperclip,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  MARITAL_STATUS_MAP,
  buildSheetRowValues,
  type CaseDocument,
  type DebtorFormData,
  type HouseholdFormData,
  type OfficeSheetExtras,
} from '../types/forms';
import {
  deleteCaseAttachment,
  fileToLocalAttachment,
  getCaseAttachments,
  getCaseDocOptions,
  saveCaseAttachment,
  saveCaseDocOptions,
} from '../utils/docStorage';
import { generateCombinedCasePdf } from '../utils/pdfBundle';
import {
  buildRequiredDocumentsList,
  type CaseDocCategory,
  type CaseDocOptions,
  type CasePdfPackageMeta,
  type LocalDocumentAttachment,
  type MemberDocKind,
  type NormalizedMarital,
  type RequiredDocumentItem,
} from '../utils/requiredDocs';

interface RequiredDocumentsPageProps {
  activeCaseId: string | null;
  cases: CaseDocument[];
  currentSerial: number;
  debtor: DebtorFormData;
  household: HouseholdFormData;
  extras: OfficeSheetExtras;
  currentSheetRowValues?: string[];
  isManager: boolean;
  userEmail: string;
  userDisplayName: string;
  pdfPackagesMap: Record<string, CasePdfPackageMeta>;
  onSelectCase: (c: CaseDocument) => void;
  onSendPdfToManager: (params: {
    caseDoc: CaseDocument;
    category: CaseDocCategory;
    items: RequiredDocumentItem[];
    attachments: Record<string, LocalDocumentAttachment>;
    pdfBytes: Uint8Array;
    pageCount: number;
    fileName: string;
  }) => Promise<void>;
  onDownloadPdfPackage: (meta: CasePdfPackageMeta) => Promise<void>;
}

const MARITAL_LABELS: Record<NormalizedMarital, string> = {
  married: 'متزوج / متزوجة',
  divorced: 'مطلق / مطلقة',
  separated: 'منفصل / منفصلة',
  widowed: 'أرمل / أرملة',
  single: 'أعزب / غير متزوج',
  other: 'غير محدد',
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'استمارة إلكترونية';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const androidBridge = (
    window as unknown as {
      AndroidFiles?: { saveBase64File?: (b64: string, mime: string, name: string) => void };
    }
  ).AndroidFiles;

  if (androidBridge && typeof androidBridge.saveBase64File === 'function') {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const b64 = res.includes(',') ? res.split(',')[1] : res;
      if (b64) {
        androidBridge.saveBase64File?.(b64, blob.type || 'application/pdf', fileName);
      }
    };
    reader.readAsDataURL(blob);
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const RequiredDocumentsPage: React.FC<RequiredDocumentsPageProps> = ({
  activeCaseId,
  cases,
  currentSerial,
  debtor,
  household,
  extras,
  currentSheetRowValues,
  isManager,
  userEmail,
  userDisplayName,
  pdfPackagesMap,
  onSelectCase,
  onSendPdfToManager,
  onDownloadPdfPackage,
}) => {
  const storageKey = activeCaseId || 'draft_active_case';
  const [options, setOptions] = useState<CaseDocOptions>({});
  const [attachments, setAttachments] = useState<Record<string, LocalDocumentAttachment>>({});
  const [loadingLocal, setLoadingLocal] = useState(true);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'preview' | 'send' | null>(null);
  const [downloadingPkgId, setDownloadingPkgId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    let cancelled = false;
    setLoadingLocal(true);
    setFeedback(null);
    Promise.all([getCaseOptionsSafe(storageKey), getCaseAttachmentsSafe(storageKey)])
      .then(([opts, atts]) => {
        if (cancelled) return;
        setOptions(opts);
        setAttachments(atts);
      })
      .finally(() => {
        if (!cancelled) setLoadingLocal(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  const activeCaseDoc = useMemo<CaseDocument | null>(
    () => (activeCaseId ? cases.find((c) => c.id === activeCaseId) || null : null),
    [activeCaseId, cases]
  );

  const effectiveSheetRowValues = useMemo(() => {
    if (currentSheetRowValues && currentSheetRowValues.length >= 26) {
      return currentSheetRowValues;
    }
    if (activeCaseDoc?.sheetRowValues?.length) {
      return activeCaseDoc.sheetRowValues;
    }
    return buildSheetRowValues(currentSerial, debtor, household, extras);
  }, [currentSheetRowValues, activeCaseDoc, currentSerial, debtor, household, extras]);

  const evaluation = useMemo(
    () =>
      buildRequiredDocumentsList({
        debtor,
        household,
        extras,
        sheetRowValues: effectiveSheetRowValues,
        options,
      }),
    [debtor, household, extras, effectiveSheetRowValues, options]
  );

  const { category, marital, familyCount, bridePreparing, items } = evaluation;

  const completedCount = useMemo(
    () => items.filter((item) => Boolean(attachments[item.docKey])).length,
    [items, attachments]
  );
  const missingItems = useMemo(
    () => items.filter((item) => !attachments[item.docKey]),
    [items, attachments]
  );
  const isAllComplete = items.length > 0 && completedCount === items.length;
  const completionPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  const updateOptions = async (patch: Partial<CaseDocOptions>) => {
    const next: CaseDocOptions = { ...options, ...patch };
    setOptions(next);
    try {
      await saveCaseDocOptions(storageKey, next);
    } catch {
      // Non-fatal offline cache error
    }
  };

  const handleToggleMemberKind = async (memberIndex: number, kind: MemberDocKind) => {
    const nextModes = { ...(options.memberDocModes || {}), [memberIndex]: kind };
    await updateOptions({ memberDocModes: nextModes });
  };

  const handleFileSelected = async (item: RequiredDocumentItem, file: File | null) => {
    if (!file) return;
    setFeedback(null);
    setUploadingKey(item.docKey);
    try {
      const att = await fileToLocalAttachment(item.docKey, item.title, file);
      await saveCaseAttachment(storageKey, att);
      setAttachments((prev) => ({ ...prev, [item.docKey]: att }));
      setFeedback({ type: 'success', text: `تم إرفاق «${item.title}» بنجاح.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر قراءة أو ضغط الملف المرفوع.',
      });
    } finally {
      setUploadingKey(null);
      const inputEl = fileInputsRef.current[item.docKey];
      if (inputEl) inputEl.value = '';
    }
  };

  const handleUseAppSocialForm = async (item: RequiredDocumentItem) => {
    setFeedback(null);
    const att: LocalDocumentAttachment = {
      docKey: item.docKey,
      title: item.title,
      fileName: 'استمارة_البحث_الإجتماعى_المسجلة_بالموقع.app',
      mimeType: 'application/x-app-form',
      base64Data: '',
      pageCount: 1,
      byteSize: 0,
      addedAt: new Date().toISOString(),
    };
    await saveCaseAttachment(storageKey, att);
    setAttachments((prev) => ({ ...prev, [item.docKey]: att }));
    setFeedback({
      type: 'success',
      text: 'تم اعتماد استمارة البحث الإجتماعى المسجلة بالموقع وتضمينها داخل ملف الـ PDF.',
    });
  };

  const handleRemoveAttachment = async (docKey: string) => {
    await deleteCaseAttachment(storageKey, docKey);
    setAttachments((prev) => {
      const copy = { ...prev };
      delete copy[docKey];
      return copy;
    });
  };

  const buildEffectiveCaseDoc = (): CaseDocument => {
    if (activeCaseDoc) return activeCaseDoc;
    const nowIso = new Date().toISOString();
    return {
      id: storageKey,
      ownerId: '',
      serialNumber: currentSerial,
      debtorName: debtor.name || household.debtorFullName || `حالة #${currentSerial}`,
      nationalId: debtor.nationalId || '',
      governorate: household.governorate || '',
      eligibility: debtor.eligibilityResult || '',
      debtorFormJson: JSON.stringify(debtor),
      householdFormJson: JSON.stringify(household),
      sheetRowValues: effectiveSheetRowValues,
      googleSheetSynced: false,
      googleSheetId: '',
      googleSheetSyncedAt: '',
      contactStatus: 'جديدة',
      contactedByName: '',
      contactedAt: '',
      contactNotes: '',
      assignedToEmail: userEmail,
      assignedToName: userDisplayName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  };

  const handlePreviewDownloadPdf = async () => {
    if (!isAllComplete) return;
    setFeedback(null);
    setBusyAction('preview');
    try {
      const caseObj = buildEffectiveCaseDoc();
      const res = await generateCombinedCasePdf({
        caseDoc: caseObj,
        category,
        debtor,
        household,
        items,
        attachments,
        sentByName: userDisplayName || userEmail || 'الباحث',
      });
      const blob = new Blob([res.pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      triggerBlobDownload(blob, res.fileName);
      setFeedback({
        type: 'success',
        text: `تم تجميع ملف الـ PDF (${res.pageCount} صفحات، ${formatBytes(
          res.pdfBytes.byteLength
        )}) وتحميله بنجاح.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'حدث خطأ أثناء تجميع ملف الـ PDF.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCompileAndSendToManager = async () => {
    if (!isAllComplete || !activeCaseDoc || !userEmail) return;
    setFeedback(null);
    setBusyAction('send');
    try {
      const res = await generateCombinedCasePdf({
        caseDoc: activeCaseDoc,
        category,
        debtor,
        household,
        items,
        attachments,
        sentByName: userDisplayName || userEmail || 'الباحث',
      });
      await onSendPdfToManager({
        caseDoc: activeCaseDoc,
        category,
        items,
        attachments,
        pdfBytes: res.pdfBytes,
        pageCount: res.pageCount,
        fileName: res.fileName,
      });
      setFeedback({
        type: 'success',
        text: `تم تجميع ملف الـ PDF المكتمل (${res.pageCount} صفحات) وإرساله إلى حساب المديرة بنجاح!`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر إرسال ملف الـ PDF إلى المديرة.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadSavedPackage = async (meta: CasePdfPackageMeta) => {
    setFeedback(null);
    setDownloadingPkgId(meta.caseId);
    try {
      await onDownloadPdfPackage(meta);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تحميل ملف الـ PDF من قاعدة البيانات.',
      });
    } finally {
      setDownloadingPkgId(null);
    }
  };

  const sentPackage = activeCaseId ? pdfPackagesMap[activeCaseId] : undefined;
  const allPackagesList = useMemo(
    () =>
      Object.values(pdfPackagesMap).sort((a, b) =>
        (b.sentAt || '').localeCompare(a.sentAt || '')
      ),
    [pdfPackagesMap]
  );

  const groupedSections: Array<{
    group: RequiredDocumentItem['group'];
    title: string;
    subtitle: string;
  }> = [
    {
      group: 'identity',
      title: '1) إثبات الشخصية والأسرة (حسب عدد أفراد الأسرة)',
      subtitle: `عدد أفراد الأسرة المسجل: ${familyCount} — البطاقة للبالغين (16+ سنة) وشهادة الميلاد لمن ليس لديه بطاقة`,
    },
    {
      group: 'core',
      title:
        category === 'health_insurance'
          ? '2) أوراق حالة التأمين الصحي'
          : '2) أوراق حالة الغارم / الحكم القضائي',
      subtitle:
        category === 'health_insurance'
          ? 'البحث الإجتماعى + التقرير الطبي المعتمد'
          : 'صورة الحكم + صورة من واقع الجدول + البحث الإجتماعى',
    },
    {
      group: 'marital',
      title: '3) أوراق الحالة الاجتماعية / العروسة',
      subtitle: `الحالة الاجتماعية الحالية: ${
        MARITAL_LABELS[marital]
      }${marital !== 'married' && !bridePreparing && items.every((i) => i.group !== 'marital') ? ' — لا توجد مستندات إضافية مطلوبة' : ''}`,
    },
  ];

  return (
    <div dir="rtl" className="max-w-5xl mx-auto px-3 sm:px-4 py-5 space-y-5">
      {/* Header & Case Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
              <FolderOpen className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                صفحة الورق المطلوب وتجميع ملف الحالة (PDF)
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                ترتيب تلقائي للأوراق حسب نوع الحالة (تأمين صحي / غارم أو حكم) وعدد أفراد الأسرة
                والحالة الاجتماعية، ثم تجميعها في ملف PDF واحد وإرساله للمديرة فور الاكتمال.
              </p>
            </div>
          </div>

          {cases.length > 0 && (
            <div className="w-full lg:w-80">
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                تبديل الحالة النشطة ({cases.length} حالة):
              </label>
              <select
                value={activeCaseId || ''}
                onChange={(e) => {
                  const found = cases.find((c) => c.id === e.target.value);
                  if (found) onSelectCase(found);
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {!activeCaseId && <option value="">مسودة الحالية (#{currentSerial})</option>}
                {cases.map((c) => {
                  const hasPdf = Boolean(pdfPackagesMap[c.id]);
                  return (
                    <option key={c.id} value={c.id}>
                      #{c.serialNumber} — {c.debtorName || 'بدون اسم'}
                      {hasPdf ? ' ✓ (PDF مرسل)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}
        </div>

        {/* Active Case Strip */}
        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold">اسم الحالة</div>
            <div className="text-xs sm:text-sm font-bold text-slate-900 truncate mt-0.5">
              #{currentSerial} — {debtor.name || household.debtorFullName || 'حالة جديدة'}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold">نوع الحالة المحدد</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  category === 'health_insurance'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                }`}
              >
                {category === 'health_insurance' ? 'تأمين صحي' : 'غارم / حكم / دين'}
              </span>
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> عدد أفراد الأسرة
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
              {familyCount} {familyCount === 1 ? 'فرد' : familyCount === 2 ? 'فردان' : 'أفراد'}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold">الحالة الاجتماعية</div>
            <div className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
              {MARITAL_LABELS[marital]}
              {household.members[0]?.q105_maritalStatus
                ? ` (${MARITAL_STATUS_MAP[household.members[0].q105_maritalStatus] || ''})`
                : ''}
            </div>
          </div>
        </div>

        {/* Manual Category & Bride Toggle Controls */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600">التصنيف:</span>
            {(
              [
                { id: 'auto', label: 'تلقائي (من الشيت)' },
                { id: 'health_insurance', label: 'تأمين صحي' },
                { id: 'debtor_verdict', label: 'غارم / حكم / غير التأمين' },
              ] as const
            ).map((btn) => {
              const selected = (options.categoryOverride || 'auto') === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => updateOptions({ categoryOverride: btn.id })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                    selected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          {category === 'debtor_verdict' && (
            <label
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                bridePreparing
                  ? 'bg-rose-50 border-rose-300 text-rose-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <input
                type="checkbox"
                checked={bridePreparing}
                onChange={(e) => updateOptions({ bridePreparing: e.target.checked })}
                className="w-4 h-4 accent-rose-600 rounded"
              />
              <HeartHandshake className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                عروسة بتجهز نفسها وتعثرت في السداد{' '}
                {marital === 'married' ? '(شهادة الزواج مطلوبة بالفعل)' : '(يطلب قسيمة الجواز)'}
              </span>
            </label>
          )}
        </div>
      </div>

      {/* Progress + Compile & Send Card */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 shadow-sm transition ${
          isAllComplete
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isAllComplete ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <Paperclip className="w-5 h-5 text-amber-600" />
                )}
                <span className="text-sm sm:text-base font-bold text-slate-900">
                  اكتمال الورق المطلوب: {completedCount} من {items.length} ({completionPct}%)
                </span>
              </div>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  isAllComplete ? 'bg-emerald-600' : 'bg-indigo-600'
                }`}
                style={{ width: `${completionPct}%` }}
              />
            </div>
            {!isAllComplete && (
              <p className="text-xs text-amber-800 font-medium">
                متبقي {missingItems.length} مستند:{' '}
                {missingItems.map((m) => m.title).join(' — ')}
              </p>
            )}
            {isAllComplete && !activeCaseId && (
              <p className="text-xs text-amber-800 font-semibold">
                جميع الأوراق مكتملة! احفظ الحالة في قاعدة البيانات أولاً لتفعيل الإرسال لحساب
                المديرة، أو حمّل ملف الـ PDF المجمّع محلياً الآن.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isAllComplete || busyAction !== null || loadingLocal}
              onClick={handlePreviewDownloadPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-sm"
            >
              {busyAction === 'preview' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-slate-700" />
              )}
              <span>معاينة / تحميل PDF</span>
            </button>

            <button
              type="button"
              disabled={!isAllComplete || !activeCaseId || !userEmail || busyAction !== null}
              onClick={handleCompileAndSendToManager}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed transition shadow-sm"
            >
              {busyAction === 'send' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>تجميع PDF وإرساله للمديرة</span>
            </button>
          </div>
        </div>

        {sentPackage && (
          <div className="mt-4 pt-3 border-t border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/80 rounded-xl px-3.5 py-2.5 border">
            <div className="flex items-center gap-2 text-xs text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>تم إرسال ملف PDF للمديرة:</strong> {sentPackage.fileName} (
                {sentPackage.pageCount} صفحات — {formatBytes(sentPackage.byteLength)} — بواسطة{' '}
                {sentPackage.sentByName})
              </span>
            </div>
            <button
              type="button"
              disabled={downloadingPkgId === sentPackage.caseId}
              onClick={() => handleDownloadSavedPackage(sentPackage)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 disabled:opacity-60"
            >
              {downloadingPkgId === sentPackage.caseId ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>تحميل الملف المرسل</span>
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Checklist Sections */}
      {loadingLocal ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 flex items-center justify-center gap-2 text-slate-600 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          <span>جاري تحميل مرفقات الحالة...</span>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedSections.map((section) => {
            const sectionItems = items.filter((it) => it.group === section.group);
            return (
              <div
                key={section.group}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      {section.title}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500">{section.subtitle}</p>
                  </div>
                  <span className="text-xs font-bold text-slate-700 bg-white px-2.5 py-1 rounded-full border border-slate-200 self-start sm:self-center">
                    {sectionItems.filter((i) => attachments[i.docKey]).length} /{' '}
                    {sectionItems.length}
                  </span>
                </div>

                {sectionItems.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500">
                    لا توجد مستندات إضافية مطلوبة لهذا القسم وفقاً لبيانات الحالة الحالية.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {sectionItems.map((item) => {
                      const att = attachments[item.docKey];
                      const isUploading = uploadingKey === item.docKey;
                      return (
                        <div
                          key={item.docKey}
                          className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/50 transition"
                        >
                          <div className="flex items-start gap-3 flex-1">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                                att
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {att ? (
                                <FileCheck2 className="w-5 h-5" />
                              ) : (
                                <FileText className="w-5 h-5" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-slate-900">
                                  {item.title}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    att
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {att ? 'تم الإرفاق' : 'مطلوب'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">{item.subtitle}</p>

                              {item.canToggleMemberKind && item.memberIndex && (
                                <div className="mt-2 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleMemberKind(item.memberIndex!, 'national_id')
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                                      item.memberDocKind === 'national_id'
                                        ? 'bg-indigo-600 text-white shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    بطاقة شخصية
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleMemberKind(item.memberIndex!, 'birth_cert')
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                                      item.memberDocKind === 'birth_cert'
                                        ? 'bg-indigo-600 text-white shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    شهادة ميلاد
                                  </button>
                                </div>
                              )}

                              {att && (
                                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-700 bg-slate-100 rounded-lg px-2.5 py-1.5 w-fit">
                                  <span className="font-semibold truncate max-w-[220px]">
                                    {att.fileName}
                                  </span>
                                  <span className="text-slate-400">•</span>
                                  <span>
                                    {att.pageCount} {att.pageCount === 1 ? 'صفحة' : 'صفحات'}
                                  </span>
                                  <span className="text-slate-400">•</span>
                                  <span>{formatBytes(att.byteSize)}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {att && att.mimeType.startsWith('image/') && att.base64Data && (
                              <img
                                src={`data:${att.mimeType};base64,${att.base64Data}`}
                                alt={item.title}
                                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shadow-xs"
                              />
                            )}

                            {item.canUseAppSocialForm && (
                              <button
                                type="button"
                                onClick={() => handleUseAppSocialForm(item)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                                  att?.mimeType === 'application/x-app-form'
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                                    : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                                }`}
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>تضمين استمارة الموقع</span>
                              </button>
                            )}

                            <input
                              ref={(el) => {
                                fileInputsRef.current[item.docKey] = el;
                              }}
                              type="file"
                              accept="image/*,application/pdf,.jpg,.jpeg,.png,.pdf"
                              className="hidden"
                              onChange={(e) =>
                                handleFileSelected(item, e.target.files?.[0] || null)
                              }
                            />

                            <button
                              type="button"
                              disabled={isUploading}
                              onClick={() => fileInputsRef.current[item.docKey]?.click()}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition disabled:opacity-60"
                            >
                              {isUploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : att ? (
                                <FilePlus2 className="w-3.5 h-3.5" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>{att ? 'تغيير الملف' : 'رفع صورة / PDF'}</span>
                            </button>

                            {att && (
                              <button
                                type="button"
                                onClick={() => handleRemoveAttachment(item.docKey)}
                                title="حذف المرفق"
                                className="p-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Received / Sent PDF Packages Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {isManager
                ? `ملفات الـ PDF المكتملة الواردة للمديرة (${allPackagesList.length})`
                : `ملفات الـ PDF المرسلة لحالاتك (${allPackagesList.length})`}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500">
              تصل هنا تلقائياً فور اكتمال الأوراق وإرسالها من صفحة الورق المطلوب.
            </p>
          </div>
        </div>

        {allPackagesList.length === 0 ? (
          <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
            لا توجد ملفات PDF مكتملة مرسلة حتى الآن.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-bold">الحالة</th>
                  <th className="px-4 py-2.5 font-bold">التصنيف</th>
                  <th className="px-4 py-2.5 font-bold">الصفحات / الحجم</th>
                  <th className="px-4 py-2.5 font-bold">المرسل</th>
                  <th className="px-4 py-2.5 font-bold">الإجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allPackagesList.map((pkg) => {
                  const matchedCase = cases.find((c) => c.id === pkg.caseId);
                  return (
                    <tr key={pkg.caseId} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-bold text-slate-900">
                        {matchedCase ? `#${matchedCase.serialNumber} — ` : ''}
                        {pkg.debtorName}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            pkg.caseCategory === 'health_insurance'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {pkg.caseCategory === 'health_insurance' ? 'تأمين صحي' : 'غارم / حكم'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {pkg.pageCount} صفحات • {formatBytes(pkg.byteLength)} ({pkg.requiredCount}{' '}
                        مستند)
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        <div>{pkg.sentByName || pkg.assignedToEmail}</div>
                        <div className="text-[10px] text-slate-400">
                          {pkg.sentAt ? new Date(pkg.sentAt).toLocaleString('ar-EG') : ''}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={downloadingPkgId === pkg.caseId}
                            onClick={() => handleDownloadSavedPackage(pkg)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                          >
                            {downloadingPkgId === pkg.caseId ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>تحميل PDF</span>
                          </button>
                          {matchedCase && (
                            <button
                              type="button"
                              onClick={() => onSelectCase(matchedCase)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
                            >
                              تحديد الحالة
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

async function getCaseOptionsSafe(key: string): Promise<CaseDocOptions> {
  try {
    return await getCaseDocOptions(key);
  } catch {
    return {};
  }
}

async function getCaseAttachmentsSafe(
  key: string
): Promise<Record<string, LocalDocumentAttachment>> {
  try {
    return await getCaseAttachments(key);
  } catch {
    return {};
  }
}
