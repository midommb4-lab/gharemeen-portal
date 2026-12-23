import React from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileEdit,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { CaseDocument } from '../types/forms';
import { exportRowsToCsvDownload, getSpreadsheetUrl } from '../services/googleSheets';
import { CONTACT_BADGE_STYLES } from './ManagerDashboard';

interface DischargeSheetViewProps {
  cases: CaseDocument[];
  activeCaseId: string | null;
  isManager: boolean;
  spreadsheetId: string;
  spreadsheetTitle: string;
  remoteRows: string[][] | null;
  loadingRemote: boolean;
  onSelectCase: (c: CaseDocument) => void;
  onDeleteCase: (c: CaseDocument) => void;
  onRequestSyncSingle: (c: CaseDocument) => void;
  onRequestSyncAllUnsynced: () => void;
  onPullFromGoogleSheet: () => void;
  onOpenSettings: () => void;
}

export const DischargeSheetView: React.FC<DischargeSheetViewProps> = ({
  cases,
  activeCaseId,
  isManager,
  spreadsheetId,
  spreadsheetTitle,
  remoteRows,
  loadingRemote,
  onSelectCase,
  onDeleteCase,
  onRequestSyncSingle,
  onRequestSyncAllUnsynced,
  onPullFromGoogleSheet,
  onOpenSettings,
}) => {
  const unsyncedCount = cases.filter((c) => !c.googleSheetSynced).length;

  return (
    <div className="space-y-4">
      {/* Control banner — Master Google Sheet controls visible ONLY to Manager */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            {isManager
              ? 'شيت تفريغ الغارمين المركزي — حساب المديرة (26 عمود)'
              : 'حالاتي المسندة إليّ فقط (معزولة عن باقي الباحثين)'}
          </h2>
          {isManager ? (
            <p className="text-xs text-slate-600 mt-0.5">
              يستقبل تلقائياً كل تحديثات الباحثين ويرحّلها إلى شيت Google Sheets الخاص بالمديرة:{' '}
              <span className="font-bold text-emerald-800">{spreadsheetTitle}</span>
            </p>
          ) : (
            <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>
                كل ما تحفظه هنا يظهر تلقائياً في شيت المديرة المركزي دون أن يراه أو يتداخل مع باقي الباحثين.
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManager && (
            <>
              <a
                href={getSpreadsheetUrl(spreadsheetId)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>فتح شيت المديرة الأونلاين</span>
              </a>

              {unsyncedCount > 0 && (
                <button
                  type="button"
                  onClick={onRequestSyncAllUnsynced}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>ترحيل الكل لشيت المديرة ({unsyncedCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={onPullFromGoogleSheet}
                disabled={loadingRemote}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingRemote ? 'animate-spin' : ''}`} />
                <span>قراءة من شيت المديرة</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                تغيير رابط الشيت
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => exportRowsToCsvDownload(cases.map((c) => c.sheetRowValues))}
            disabled={cases.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تحميل نسخة Excel/CSV</span>
          </button>
        </div>
      </div>

      {/* Exact 26-column merged header table mirroring شيت_تفريغ_الغارمين_(_فاضى_).xlsx */}
      <div className="overflow-x-auto rounded-xl border-2 border-slate-800 bg-white shadow-sm">
        <table className="sheet-grid-table">
          <thead>
            <tr>
              <th rowSpan={3} className="w-12">م</th>
              <th rowSpan={3} className="min-w-[115px]">تاريخ البحث الميداني</th>
              <th rowSpan={3} className="min-w-[180px]">اسم الغارم</th>
              <th rowSpan={3} className="min-w-[140px]">الرقم القومي</th>
              <th className="min-w-[80px]">النوع</th>
              <th colSpan={2} rowSpan={2} className="min-w-[220px]">رقم تليفون الغارم</th>
              <th rowSpan={3} className="min-w-[95px]">المحافظه</th>
              <th rowSpan={3} className="min-w-[95px]">المركز</th>
              <th className="min-w-[145px]">الموقف القانوني</th>
              <th rowSpan={3} className="min-w-[95px]">مبلغ الدين</th>
              <th rowSpan={3} className="min-w-[125px]">اسم الدائن</th>
              <th rowSpan={3} className="min-w-[110px]">موقف المطابقه</th>
              <th colSpan={4}>البيانات الاجتماعية والأسرية</th>
              <th colSpan={2}>الحاله الوظيفيه</th>
              <th>الحاله الصحيه</th>
              <th colSpan={2}>الدخل والانفاق</th>
              <th colSpan={2}>موقف الاستحقاق</th>
              <th rowSpan={3} className="min-w-[200px]">ملاحظات المكتب</th>
              <th rowSpan={3} className="min-w-[125px]">اسم الباحث</th>
              <th rowSpan={3} className="min-w-[145px] bg-blue-100">موقف التواصل</th>
              <th rowSpan={3} className="min-w-[175px] bg-slate-200">
                {isManager ? 'شيت المديرة / إجراءات' : 'الحالة / إجراءات'}
              </th>
            </tr>
            <tr>
              <th rowSpan={2} className="text-[11px]">ذكر/انثي</th>
              <th rowSpan={2} className="text-[11px]">مسجون/حكم نهائي /حكم متداول/مديون</th>
              <th rowSpan={2} className="min-w-[155px] text-[11px]">
                الحاله الاجتماعيه(متزوج-ارمل -مطلق-منفصل -اعزب-كاتب كتابه-خاطب)
              </th>
              <th rowSpan={2} className="min-w-[85px] text-[11px]">عدد افراد الاسره</th>
              <th rowSpan={2} className="min-w-[145px] text-[11px]">اسم الزوج/الزوجه</th>
              <th rowSpan={2} className="min-w-[135px] text-[11px]">الرقم القومي</th>
              <th rowSpan={2} className="min-w-[130px] text-[11px]">تذكر الوظيفه</th>
              <th rowSpan={2} className="min-w-[110px] text-[11px]">هل الغارم لديه مشروع؟(نعم/لا)</th>
              <th rowSpan={2} className="min-w-[115px] text-[11px]">الغارم (مريض /غير مريض)</th>
              <th rowSpan={2} className="min-w-[95px] text-[11px]">اجمالي الدخل</th>
              <th rowSpan={2} className="min-w-[95px] text-[11px]">اجمالي الانفاق</th>
              <th rowSpan={2} className="min-w-[105px] text-[11px]">يستحق/لايستحق</th>
              <th rowSpan={2} className="min-w-[180px] text-[11px]">وصف الغرم</th>
            </tr>
            <tr>
              <th className="min-w-[110px] text-[11px]">رقم 1</th>
              <th className="min-w-[110px] text-[11px]">رقم 2</th>
            </tr>
          </thead>

          <tbody>
            {cases.length === 0 ? (
              <tr>
                <td colSpan={28} className="py-10 text-center text-slate-500 text-sm">
                  {isManager
                    ? 'لا توجد حالات مسجلة بعد. يمكنك إضافة الحالات وتوزيعها من «لوحة المديرة» أو إدخالها مباشرة في الاستمارات.'
                    : 'لا توجد حالات مسندة إليك حالياً. بمجرد إسناد حالات من المديرة أو إضافة حالة جديدة ستظهر هنا.'}
                </td>
              </tr>
            ) : (
              cases.map((c) => {
                const isSelected = c.id === activeCaseId;
                const status = c.contactStatus || 'جديدة';
                return (
                  <tr
                    key={c.id}
                    className={
                      isSelected
                        ? 'bg-blue-50/90'
                        : 'hover:bg-slate-50 odd:bg-white even:bg-slate-50/40'
                    }
                  >
                    {Array.from({ length: 26 }, (_, colIdx) => {
                      const val = c.sheetRowValues[colIdx] || '';
                      const isEligibilityCol = colIdx === 22;
                      return (
                        <td
                          key={colIdx}
                          className={`text-center ${
                            colIdx === 2 ? 'font-bold text-right' : ''
                          } ${colIdx === 3 || colIdx === 5 || colIdx === 6 || colIdx === 16 ? 'font-mono' : ''} ${
                            isEligibilityCol && val === 'يستحق'
                              ? 'bg-emerald-50 font-bold text-emerald-800'
                              : isEligibilityCol && val === 'لا يستحق'
                              ? 'bg-rose-50 font-bold text-rose-800'
                              : ''
                          }`}
                        >
                          {val}
                        </td>
                      );
                    })}
                    <td className="text-center">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          CONTACT_BADGE_STYLES[status] || CONTACT_BADGE_STYLES['جديدة']
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="bg-slate-50">
                      <div className="flex items-center justify-center gap-1.5">
                        {isManager ? (
                          c.googleSheetSynced ? (
                            <span
                              title="تم ترحيله إلى شيت المديرة في Google Sheets"
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>مرحّل</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRequestSyncSingle(c)}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-200"
                            >
                              <Clock className="h-3.5 w-3.5" />
                              <span>ترحيل الآن</span>
                            </button>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>مسجّل لدى المديرة</span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectCase(c)}
                          title="فتح وتعديل الاستمارة"
                          className="rounded p-1 text-blue-700 hover:bg-blue-100"
                        >
                          <FileEdit className="h-4 w-4" />
                        </button>
                        {isManager && (
                          <button
                            type="button"
                            onClick={() => onDeleteCase(c)}
                            title="حذف من السجل"
                            className="rounded p-1 text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Live remote rows preview (Manager only) */}
      {isManager && remoteRows !== null && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-emerald-900">
              الصفوف المقروءة حالياً من شيت المديرة الأونلاين ({remoteRows.length} صف)
            </h3>
            <a
              href={getSpreadsheetUrl(spreadsheetId)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              فتح الملف في Google Sheets ↗
            </a>
          </div>
          {remoteRows.length === 0 ? (
            <p className="text-xs text-emerald-800">
              الشيت الأونلاين جاهز وفارغ حالياً (الصفوف تبدأ من الصف رقم 4 أسفل الترويسات).
            </p>
          ) : (
            <div className="overflow-x-auto bg-white rounded-lg border border-emerald-200">
              <table className="sheet-grid-table">
                <tbody>
                  {remoteRows.map((row, idx) => (
                    <tr key={idx}>
                      {Array.from({ length: 26 }, (_, ci) => (
                        <td key={ci} className="text-center text-xs">
                          {row[ci] || ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
