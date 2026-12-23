import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import {
  computeTotalExpense,
  computeTotalIncome,
  extractAgeFromNationalId,
  type HouseholdFormData,
  type HouseholdMemberRow,
} from '../types/forms';
import { DigitBoxes } from './DigitBoxes';
import { triggerSingleSheetPrint } from '../utils/printFit';

interface HouseholdFormProps {
  data: HouseholdFormData;
  onChange: (updater: (prev: HouseholdFormData) => HouseholdFormData) => void;
  onSyncShared?: (field: string, value: string) => void;
}

const Q803_804_OPTIONS = [
  { code: 'أ', label: 'أ. تسديد ديون' },
  { code: 'ب', label: 'ب. إعانة شهريه' },
  { code: 'ج', label: 'ج. مشروع صغير' },
  { code: 'د', label: 'د. وصلة مياه' },
  { code: 'هـ', label: 'هـ. توصيل صرف صحي' },
  { code: 'و', label: 'و. تسقيف المنزل' },
  { code: 'ز', label: 'ز. ترميم المنزل' },
  { code: 'ح', label: 'ح. مصروفات دراسيه' },
  { code: 'ط', label: 'ط. منحة تعليميه' },
  { code: 'ي', label: 'ي. محو أميه' },
  { code: 'ك', label: 'ك. بطاطين للشتاء' },
  { code: 'ل', label: 'ل. تدريب على مهنه' },
  { code: 'م', label: 'م. فرصة عمل' },
  { code: 'ن', label: 'ن. خدمه طبيه' },
  { code: 'س', label: 'س. جهاز عروسه' },
  { code: '98', label: '98. أخرى تذكر' },
];

const Q805_OPTIONS = [
  { code: 'أ', label: 'أ. البطالة' },
  { code: 'ب', label: 'ب. الفقر' },
  { code: 'ج', label: 'ج. عدم وجود مدارس' },
  { code: 'د', label: 'د. الأميه' },
  { code: 'هـ', label: 'هـ. عدم وجود وحده صحيه' },
  { code: 'و', label: 'و. عدم توافر المرافق الأساسيه (صرف صحي-مياه شرب-كهرباء)' },
  { code: 'ز', label: 'ز. المياه غير صالحه للشرب' },
  { code: 'ح', label: 'ح. تراكم وإنتشار القمامه' },
  { code: 'ط', label: 'ط. عدم توافر المواصلات' },
  { code: 'ي', label: 'ي. لا أعرف' },
  { code: '98', label: '98. أخرى تذكر' },
];

const Choice12: React.FC<{
  value: '' | '1' | '2';
  onChange: (v: '' | '1' | '2') => void;
}> = ({ value, onChange }) => (
  <div className="choice-12-wrap flex items-center justify-center gap-2 text-xs font-bold">
    <button
      type="button"
      onClick={() => onChange(value === '1' ? '' : '1')}
      className={`choice-12-btn h-6 w-6 rounded-full border transition ${
        value === '1'
          ? 'border-slate-900 bg-slate-900 text-white'
          : 'border-transparent text-slate-800 hover:border-slate-400'
      }`}
      title="1 (نعم / ذكر)"
    >
      1
    </button>
    <button
      type="button"
      onClick={() => onChange(value === '2' ? '' : '2')}
      className={`choice-12-btn h-6 w-6 rounded-full border transition ${
        value === '2'
          ? 'border-slate-900 bg-slate-900 text-white'
          : 'border-transparent text-slate-800 hover:border-slate-400'
      }`}
      title="2 (لا / أنثى)"
    >
      2
    </button>
  </div>
);

export const HouseholdForm: React.FC<HouseholdFormProps> = ({
  data,
  onChange,
  onSyncShared,
}) => {
  const [singlePrintPage, setSinglePrintPage] = useState<string | null>(null);

  useEffect(() => {
    const clearSingle = () => setSinglePrintPage(null);
    window.addEventListener('afterprint', clearSingle);
    return () => window.removeEventListener('afterprint', clearSingle);
  }, []);

  const printOnlyPage = (pageId: string) => {
    setSinglePrintPage(pageId);
    window.setTimeout(() => {
      triggerSingleSheetPrint();
    }, 60);
  };

  const pageClass = (pageId: string, isFirst = false) =>
    `paper-outer-frame print-fit-page print-hh-page ${isFirst ? '' : 'print-page-break'} ${
      singlePrintPage && singlePrintPage !== pageId ? 'print-hidden-section' : ''
    }`;

  const PagePrintFooter: React.FC<{ pageNum: number; pageId: string }> = ({
    pageNum,
    pageId,
  }) => (
    <div className="print-page-footer flex items-center justify-between pt-1">
      <div className="w-28 no-print" />
      <div className="text-center text-xs font-bold text-slate-500">{pageNum}</div>
      <button
        type="button"
        onClick={() => printOnlyPage(pageId)}
        className="no-print inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-900 hover:text-white transition"
        title={`طباعة صفحة ${pageNum} فقط على ورقة واحدة`}
      >
        <Printer className="h-3 w-3" />
        <span>طباعة صفحة {pageNum} فقط</span>
      </button>
    </div>
  );

  const setField = <K extends keyof HouseholdFormData>(
    key: K,
    value: HouseholdFormData[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
    if (typeof value === 'string' && onSyncShared) {
      onSyncShared(String(key), value);
    }
  };

  const updateMember = (idx: number, patch: Partial<HouseholdMemberRow>) => {
    onChange((prev) => {
      const enrichedPatch = { ...patch };
      if (typeof patch.q107_nationalId === 'string') {
        const autoAge = extractAgeFromNationalId(patch.q107_nationalId);
        if (autoAge) {
          enrichedPatch.q103_age = autoAge;
        }
      }
      const members = prev.members.map((m, i) =>
        i === idx ? { ...m, ...enrichedPatch } : m
      );
      return { ...prev, members };
    });
  };

  const toggleMultiOption = (
    key: 'q803_benefitedIn' | 'q804_neededForFamily' | 'q805_villageProblems',
    code: string
  ) => {
    onChange((prev) => {
      const curr = prev[key];
      const next = curr.includes(code)
        ? curr.filter((x) => x !== code)
        : [...curr, code];
      return { ...prev, [key]: next };
    });
  };

  const totalIncome = computeTotalIncome(data);
  const totalExpense = computeTotalExpense(data);

  const sectionLinks = [
    { id: 'sec-id', label: 'البيانات التعريفية' },
    { id: 'sec-1', label: 'القسم 1: الأسرة' },
    { id: 'sec-2', label: 'القسم 2: التعليم' },
    { id: 'sec-3', label: 'القسم 3: الوظيفة' },
    { id: 'sec-4', label: 'القسم 4: الصحة' },
    { id: 'sec-5', label: 'القسم 5: المسكن' },
    { id: 'sec-6', label: 'القسم 6: الدخل والإنفاق' },
    { id: 'sec-7', label: 'القسم 7: الأصول' },
    { id: 'sec-8', label: 'القسم 8: المساعدات' },
  ];

  return (
    <div
      className={`hh-pages-wrapper space-y-6 mx-auto max-w-[1160px] ${
        singlePrintPage ? 'print-single-mode' : ''
      }`}
    >
      {/* Quick Section Jump Bar */}
      <div className="no-print sticky top-[62px] z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur">
        <span className="text-xs font-bold text-slate-500 ml-1">الانتقال السريع:</span>
        {sectionLinks.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-900 hover:text-white transition"
          >
            {s.label}
          </a>
        ))}
      </div>

      {/* ==================== PAGE 1: البيانات التعريفيه + القسم الأول ==================== */}
      <section id="sec-id" className={pageClass('sec-id', true)}>
        <div className="print-fit-content">
        <div className="print-hh-inner border border-slate-900 p-4 sm:p-5 space-y-4">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between border-b-2 border-slate-900 pb-2 gap-3">
            <div className="w-32 hidden sm:block" />
            <h2 className="text-lg font-extrabold underline underline-offset-4 text-center flex-1">
              البيانات التعريفيه
            </h2>
            <div className="flex items-center gap-2 text-sm font-bold">
              <span>تاريخ الزياره:</span>
              <input
                type="text"
                placeholder="   /   /   "
                value={data.visitDate}
                onChange={(e) => setField('visitDate', e.target.value)}
                className="dotted-input w-32 text-center font-mono"
              />
            </div>
          </div>

          {/* Identification Lines */}
          <div className="print-hh-id-lines space-y-3 text-sm font-bold">
            {/* Line 1: Name, Nickname, Gender */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 flex-1 min-w-[260px]">
                <span className="whitespace-nowrap">إسم الغارم (رباعي):</span>
                <input
                  type="text"
                  value={data.debtorFullName}
                  onChange={(e) => setField('debtorFullName', e.target.value)}
                  className="dotted-input flex-1 font-bold"
                />
              </div>
              <div className="flex items-center gap-1.5 min-w-[170px]">
                <span className="whitespace-nowrap">(إسم الشهرة):</span>
                <input
                  type="text"
                  value={data.nickname}
                  onChange={(e) => setField('nickname', e.target.value)}
                  className="dotted-input w-32"
                />
              </div>
              <div className="flex items-center gap-2">
                <span>النوع/</span>
                <button
                  type="button"
                  onClick={() =>
                    setField('genderCode', data.genderCode === '1' ? '' : '1')
                  }
                  className={`px-2 py-0.5 rounded border text-xs ${
                    data.genderCode === '1'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  ذكر...1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setField('genderCode', data.genderCode === '2' ? '' : '2')
                  }
                  className={`px-2 py-0.5 rounded border text-xs ${
                    data.genderCode === '2'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  أنثى...2
                </button>
              </div>
            </div>

            {/* Line 2: 14-digit National ID + Family Members Count */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span>الرقم القومي:</span>
                <DigitBoxes
                  value={data.nationalId}
                  length={14}
                  onChange={(v) => setField('nationalId', v)}
                  boxClassName="w-6 h-7 text-xs"
                  ariaLabel="الرقم القومي للغارم"
                />
              </div>
              <div className="flex items-center gap-2">
                <span>عدد أفراد الأسره:</span>
                <DigitBoxes
                  value={data.familyMembersCount}
                  length={2}
                  onChange={(v) => setField('familyMembersCount', v)}
                  boxClassName="w-8 h-7 text-xs"
                  ariaLabel="عدد أفراد الأسرة"
                />
              </div>
            </div>

            {/* Line 3: Governorate, District, Village + Codes */}
            <div className="print-cols-3 grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="flex items-center gap-1.5">
                <span>المحافظه:</span>
                <input
                  type="text"
                  value={data.governorate}
                  onChange={(e) => setField('governorate', e.target.value)}
                  className="dotted-input flex-1 min-w-0"
                />
                <span className="text-xs">الكود (</span>
                <input
                  type="text"
                  value={data.governorateCode}
                  onChange={(e) => setField('governorateCode', e.target.value)}
                  className="dotted-input w-12 text-center text-xs"
                />
                <span className="text-xs">)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>المركز/القسم:</span>
                <input
                  type="text"
                  value={data.district}
                  onChange={(e) => setField('district', e.target.value)}
                  className="dotted-input flex-1 min-w-0"
                />
                <span className="text-xs">الكود (</span>
                <input
                  type="text"
                  value={data.districtCode}
                  onChange={(e) => setField('districtCode', e.target.value)}
                  className="dotted-input w-12 text-center text-xs"
                />
                <span className="text-xs">)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>القريه:</span>
                <input
                  type="text"
                  value={data.village}
                  onChange={(e) => setField('village', e.target.value)}
                  className="dotted-input flex-1 min-w-0"
                />
                <span className="text-xs">الكود (</span>
                <input
                  type="text"
                  value={data.villageCode}
                  onChange={(e) => setField('villageCode', e.target.value)}
                  className="dotted-input w-12 text-center text-xs"
                />
                <span className="text-xs">)</span>
              </div>
            </div>

            {/* Line 4: Detailed Address */}
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap">العنوان التفصيل:</span>
              <input
                type="text"
                value={data.detailedAddress}
                onChange={(e) => setField('detailedAddress', e.target.value)}
                className="dotted-input flex-1"
              />
            </div>

            {/* Line 5: Two 11-digit Phone Number Grids */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="whitespace-nowrap">رقم الهاتف:</span>
              <DigitBoxes
                value={data.phone1}
                length={11}
                onChange={(v) => setField('phone1', v)}
                boxClassName="w-6 h-7 text-xs"
                ariaLabel="رقم الهاتف 1"
              />
              <DigitBoxes
                value={data.phone2}
                length={11}
                onChange={(v) => setField('phone2', v)}
                boxClassName="w-6 h-7 text-xs"
                ariaLabel="رقم الهاتف 2"
              />
            </div>

            {/* Line 6: Researcher, Supervisor, Data Entry */}
            <div className="print-cols-3 grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="flex items-center gap-1">
                <span className="text-xs whitespace-nowrap">إسم الباحث/الباحثه:</span>
                <input
                  type="text"
                  value={data.researcherName}
                  onChange={(e) => setField('researcherName', e.target.value)}
                  className="dotted-input flex-1 min-w-0 text-xs"
                />
                <span className="text-xs">الكود:</span>
                <input
                  type="text"
                  value={data.researcherCode}
                  onChange={(e) => setField('researcherCode', e.target.value)}
                  className="dotted-input w-11 text-center text-xs"
                />
              </div>
              <div className="flex items-center gap-1">
                <span className="text-xs whitespace-nowrap">إسم المشرف:</span>
                <input
                  type="text"
                  value={data.supervisorName}
                  onChange={(e) => setField('supervisorName', e.target.value)}
                  className="dotted-input flex-1 min-w-0 text-xs"
                />
                <span className="text-xs">الكود:</span>
                <input
                  type="text"
                  value={data.supervisorCode}
                  onChange={(e) => setField('supervisorCode', e.target.value)}
                  className="dotted-input w-11 text-center text-xs"
                />
              </div>
              <div className="flex items-center gap-1">
                <span className="text-xs whitespace-nowrap">إسم مدخل البيانات:</span>
                <input
                  type="text"
                  value={data.dataEntryName}
                  onChange={(e) => setField('dataEntryName', e.target.value)}
                  className="dotted-input flex-1 min-w-0 text-xs"
                />
                <span className="text-xs">الكود:</span>
                <input
                  type="text"
                  value={data.dataEntryCode}
                  onChange={(e) => setField('dataEntryCode', e.target.value)}
                  className="dotted-input w-11 text-center text-xs"
                />
              </div>
            </div>
          </div>

          {/* القسم الأول: جدول الأسره المعيشيه */}
          <div id="sec-1" className="pt-2 space-y-2">
            <h3 className="text-center text-base font-extrabold underline underline-offset-4">
              القسم الأول: جدول الأسره المعيشيه
            </h3>
            <p className="text-xs font-bold text-slate-800">
              ملحوظه: في حالة الزواج العرفي يرفق وثيقة الزواج العرفي
            </p>

            <div className="overflow-x-auto">
              <table className="form-table text-[11px] min-w-[960px]">
                <colgroup>
                  <col style={{ width: '3.5%' }} />
                  <col style={{ width: '18.5%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '7%' }} />
                  <col style={{ width: '6.5%' }} />
                  <col style={{ width: '9.5%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '29%' }} />
                </colgroup>
                <thead>
                  <tr className="bg-slate-100 text-center font-extrabold">
                    <th>م</th>
                    <th>101</th>
                    <th>102</th>
                    <th>103</th>
                    <th>104</th>
                    <th>105</th>
                    <th>106</th>
                    <th>107</th>
                  </tr>
                  <tr className="align-top text-center bg-white leading-snug">
                    <th></th>
                    <th className="font-bold">إسم الفرد بدأ برب الأسره</th>
                    <th className="text-right font-semibold text-[10px]">
                      <div className="text-center font-bold mb-1">صلة القرابه</div>
                      1-رب الأسره<br />
                      2-زوج/زوجه<br />
                      3-إبن/إبنه<br />
                      4-زوجه الإبن/زوج الإبنه<br />
                      5-حفيد/حفيدة<br />
                      6-الأب/الأم<br />
                      7-الحما/الحماه<br />
                      98-أخرى تذكر
                    </th>
                    <th className="font-bold">العمر بالسنوات الكاملة</th>
                    <th className="font-semibold">
                      <div className="font-bold mb-2">النوع</div>
                      1.ذكر<br />
                      2.انثي
                    </th>
                    <th className="text-right font-semibold text-[10px]">
                      <div className="text-center font-bold mb-1">الحاله الاجتماعيه؟</div>
                      1.متزوج<br />
                      2.ارمل<br />
                      3.مطلق<br />
                      4.منفصل<br />
                      5.أعزب<br />
                      6.كاتب كتابه<br />
                      7.خاطب
                    </th>
                    <th className="font-semibold text-[10px]">
                      <div className="font-bold mb-1">
                        هل الاسم عنده رقم قومي (16سنة فأكثر)
                      </div>
                      <div className="skip-badge mb-2">
                        في حاله الاجابه بنعم اسئل 107 وفي حاله الاجابه بلا انتقل لـ201
                      </div>
                      <div className="flex justify-around font-bold mt-1">
                        <span>نعم</span>
                        <span>لا</span>
                      </div>
                    </th>
                    <th className="font-extrabold text-sm align-top pt-2">
                      الرقم القومي (14 رقم)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.members.map((m, idx) => (
                    <tr key={m.index} className="hover:bg-blue-50/40">
                      <td className="text-center font-bold bg-slate-50">{m.index}</td>
                      <td>
                        <input
                          type="text"
                          value={m.q101_name}
                          onChange={(e) => updateMember(idx, { q101_name: e.target.value })}
                          className="form-input-clean text-xs font-semibold"
                        />
                      </td>
                      <td className="text-center">
                        <DigitBoxes
                          value={m.q102_relation}
                          length={2}
                          onChange={(v) => updateMember(idx, { q102_relation: v })}
                          boxClassName="w-6 h-6 text-xs"
                          ariaLabel={`صلة القرابة صف ${m.index}`}
                        />
                      </td>
                      <td className="text-center">
                        <DigitBoxes
                          value={m.q103_age}
                          length={2}
                          onChange={(v) => updateMember(idx, { q103_age: v })}
                          boxClassName="w-6 h-6 text-xs"
                          ariaLabel={`العمر صف ${m.index}`}
                        />
                      </td>
                      <td className="text-center">
                        <Choice12
                          value={m.q104_gender}
                          onChange={(v) => updateMember(idx, { q104_gender: v })}
                        />
                      </td>
                      <td className="text-center">
                        <DigitBoxes
                          value={m.q105_maritalStatus}
                          length={1}
                          onChange={(v) => updateMember(idx, { q105_maritalStatus: v })}
                          boxClassName="w-7 h-6 text-xs"
                          ariaLabel={`الحالة الاجتماعية صف ${m.index}`}
                        />
                      </td>
                      <td className="text-center">
                        <Choice12
                          value={m.q106_hasNationalId}
                          onChange={(v) => updateMember(idx, { q106_hasNationalId: v })}
                        />
                      </td>
                      <td className="text-center">
                        <DigitBoxes
                          value={m.q107_nationalId}
                          length={14}
                          onChange={(v) => updateMember(idx, { q107_nationalId: v })}
                          boxClassName="w-[19px] h-6 text-[11px]"
                          ariaLabel={`الرقم القومي صف ${m.index}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PagePrintFooter pageNum={1} pageId="sec-id" />
          </div>
        </div>
        </div>
      </section>

      {/* ==================== PAGE 2: القسم الثاني (الحالة التعليمية) ==================== */}
      <section id="sec-2" className={pageClass('sec-2')}>
        <div className="print-fit-content">
        <div className="print-hh-inner border border-slate-900 p-4 sm:p-5 space-y-3">
          <h3 className="text-center text-base font-extrabold underline underline-offset-4">
            القسم الثاني: الحاله التعليميه لأفراد الأسره من سن 6 سنوات وأكثر
          </h3>

          <div className="overflow-x-auto">
            <table className="form-table text-[11px] min-w-[920px]">
              <colgroup>
                <col style={{ width: '4%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '13%' }} />
              </colgroup>
              <thead>
                <tr className="bg-slate-100 text-center font-extrabold">
                  <th>م</th>
                  <th>201</th>
                  <th>202</th>
                  <th>203</th>
                  <th>204</th>
                  <th>205</th>
                  <th>206</th>
                  <th>207</th>
                </tr>
                <tr className="align-top text-center bg-white leading-snug text-[10px]">
                  <th></th>
                  <th>
                    <div className="font-bold mb-1">هل (الإسم) سبق له الذهاب للمدرسه؟</div>
                    <div className="skip-badge mb-2">إذا كانت الإجابه بنعم إسأل 203</div>
                    <div className="flex justify-around font-bold">
                      <span>نعم</span>
                      <span>لا</span>
                    </div>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">لماذا (الإسم) لم يذهب للمدرسه؟</div>
                    1.عدم رغبه الأهل في التعليم<br />
                    2.عدم القدره الماديه<br />
                    3.عدم وجود مدارس قريبه من المنطقه<br />
                    4.العمل لمساعده الاسره في المصاريف<br />
                    5.عادات وتقاليد خاصه بتعليم البنات<br />
                    98.أخرى تذكر<br />
                    <span className="skip-badge mt-1">إنتقل لـ 206</span>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      ما آخر مرحله تعليميه خلصها (الاسم) بنجاح؟
                    </div>
                    1.ابتدائي<br />
                    2.اعدادي<br />
                    3.دبلوم<br />
                    4.ثانوى عام<br />
                    5.معهد فوق متوسط<br />
                    6.جامعه<br />
                    7.فوق الجامعه
                  </th>
                  <th>
                    <div className="font-bold mb-1">هل الاسم منتظم في الدراسه السنه دي؟</div>
                    <div className="skip-badge mb-2">إذا كان(نعم) إنتقل لسؤال 207</div>
                    <div className="flex justify-around font-bold">
                      <span>نعم</span>
                      <span>لا</span>
                    </div>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      في حاله التسرب: ما هي أسباب عدم الذهاب للمدرسة لهذا العام ؟
                    </div>
                    1.عدم الرغبه في التعليم<br />
                    2.عدم القدره الماديه<br />
                    3.عدم وجود مدارس قريبه من المنطقه<br />
                    4.العمل لمساعده الاسره في المصاريف<br />
                    5.عادات وتقاليد خاصه بتعليم البنات<br />
                    6.أنتها من دراسته<br />
                    98.أخرى تذكر(...........)
                  </th>
                  <th>
                    <div className="font-bold mb-1">
                      هل (الإسم) حاصل على شهادة محو الأميه؟
                    </div>
                    <div className="mb-2">(من 16 سنه فأكثر)</div>
                    <div className="flex justify-around font-bold">
                      <span>نعم</span>
                      <span>لا</span>
                    </div>
                  </th>
                  <th>
                    <div className="font-bold mb-1">هل (الإسم) يجيد القراءه والكتابه؟</div>
                    <div className="skip-badge mb-2">
                      راجع سؤال 203 إذا كانت الإجابه(1،2،3) إسأل و سؤال 206 إسأل
                    </div>
                    <div className="flex justify-around font-bold">
                      <span>نعم</span>
                      <span>لا</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m, idx) => (
                  <tr key={m.index} className="hover:bg-blue-50/40">
                    <td className="text-center font-bold bg-slate-50" title={m.q101_name}>
                      {m.index}
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q201_everAttendedSchool}
                        onChange={(v) => updateMember(idx, { q201_everAttendedSchool: v })}
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q202_whyNotAttended}
                        length={2}
                        onChange={(v) => updateMember(idx, { q202_whyNotAttended: v })}
                        boxClassName="w-7 h-6 text-xs"
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q203_lastCompletedStage}
                        length={2}
                        onChange={(v) => updateMember(idx, { q203_lastCompletedStage: v })}
                        boxClassName="w-7 h-6 text-xs"
                      />
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q204_enrolledThisYear}
                        onChange={(v) => updateMember(idx, { q204_enrolledThisYear: v })}
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q205_dropoutReason}
                        length={2}
                        onChange={(v) => updateMember(idx, { q205_dropoutReason: v })}
                        boxClassName="w-7 h-6 text-xs"
                      />
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q206_literacyCertificate}
                        onChange={(v) => updateMember(idx, { q206_literacyCertificate: v })}
                      />
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q207_canReadWrite}
                        onChange={(v) => updateMember(idx, { q207_canReadWrite: v })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PagePrintFooter pageNum={2} pageId="sec-2" />
        </div>
        </div>
      </section>

      {/* ==================== PAGE 3: القسم الثالث (الحالة الوظيفية) ==================== */}
      <section id="sec-3" className={pageClass('sec-3')}>
        <div className="print-fit-content">
        <div className="print-hh-inner border border-slate-900 p-4 sm:p-5 space-y-3">
          <h3 className="text-center text-base font-extrabold underline underline-offset-4">
            القسم الثالث: الحاله الوظيفيه لأفراد الأسره
          </h3>

          <div className="overflow-x-auto">
            <table className="form-table text-[10px] min-w-[1060px]">
              <colgroup>
                <col style={{ width: '3%' }} />
                <col style={{ width: '7%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '6%' }} />
                <col style={{ width: '6%' }} />
                <col style={{ width: '7%' }} />
                <col style={{ width: '9.5%' }} />
                <col style={{ width: '8.5%' }} />
                <col style={{ width: '10.5%' }} />
                <col style={{ width: '7%' }} />
                <col style={{ width: '10.5%' }} />
              </colgroup>
              <thead>
                <tr className="bg-slate-100 text-center font-extrabold text-[11px]">
                  <th>م</th>
                  <th>301</th>
                  <th>302</th>
                  <th>303</th>
                  <th>304</th>
                  <th>305</th>
                  <th>306</th>
                  <th>307</th>
                  <th>308</th>
                  <th>309</th>
                  <th>310</th>
                  <th>311</th>
                </tr>
                <tr className="align-top text-center bg-white leading-snug">
                  <th></th>
                  <th>
                    <div className="font-bold mb-1">هل (الإسم) يعمل</div>
                    <div className="skip-badge mb-2">اذا كانت نعم انتقل لسؤال 303</div>
                    <div className="flex justify-around font-bold"><span>نعم</span><span>لا</span></div>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">لماذا (الإسم) لايعمل؟</div>
                    1.ما زال صغير<br />2.مريض<br />3.بنت وممنوع تشتغل<br />4.مسن<br />
                    5.مازال بالتعليم<br />6.ربه منزل<br />7.بالمعاش<br />8.مسجون<br />98.أخرى تذكر<br />
                    <span className="skip-badge mt-1">إنتقل لسؤال308</span>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      ما العمل الذي يقوم (الاسم)؟ إكتب العمل الحالي بالتفصيل
                    </div>
                    1.عامل يوميه | 2.عامل معماري<br />
                    3.عامل حرفي | 4.تاجر<br />
                    5.سائق توكتوك | 6.سائق<br />
                    7.عامل زراعي | 8.حارس عقار<br />
                    9.بائع متجول | 10.موظف<br />
                    11.مدرس | 12.محاسب<br />
                    13.ممرض | 14.بقال<br />
                    15.صاحب عمل | 98.أخرى تذكر
                  </th>
                  <th className="font-semibold">
                    <div className="font-bold mb-2">ما نوع القطاع</div>
                    1.حكومي<br />2.خاص
                  </th>
                  <th className="font-semibold">
                    <div className="font-bold mb-2">ما هي طبيعه العمل؟</div>
                    1.دائم<br />2.مؤقت<br />3.موسمي
                  </th>
                  <th>
                    <div className="font-bold mb-1">هل لديك مشروع خاص؟</div>
                    <div className="skip-badge mb-2">لو الإجابة لا إنتقل لـ308</div>
                    <div className="flex justify-around font-bold"><span>نعم</span><span>لا</span></div>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">ما هو المشروع ؟</div>
                    1.توكتوك<br />2.تربية طيور<br />3.تربية مواشي<br />4.بقاله<br />
                    5.ورشه<br />6.بيع خضروات<br />7.قهوه<br />8.ماكينة قهوه<br />
                    9.كوافير<br />10.خياطه<br />98.أخرى
                  </th>
                  <th>
                    <div className="font-bold mb-1">هل الاسم لديه مهارة أو حرفه ولا يمارسها؟</div>
                    <div className="skip-badge mb-1">(من 15 سنه فأكثر)</div>
                    <div className="skip-badge mb-2">لو الإجابة بـ (لا) إنتقل لسؤال 310</div>
                    <div className="flex justify-around font-bold"><span>نعم</span><span>لا</span></div>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">ماهي المهاره أو الحرفه التي يمتلكها ؟</div>
                    1.خياطه | 2.تريكو<br />3.نجاره | 4.سباكه<br />5.كهرباء | 6.لحام<br />
                    7.حداده | 8.نقاشه<br />9.الزراعه | 10.الفخار<br />11.سجاد يدوي<br />
                    12.صيانه كمبيوتر<br />13.برمجة | 98.أخرى
                  </th>
                  <th>
                    <div className="font-bold mb-1">هل لديك إستعداد للتدرب على مهنة معينه أو مجال معين؟</div>
                    <div className="skip-badge mb-2">لو الإجابة بـ (لا) إنتقل لـ401</div>
                    <div className="flex justify-around font-bold"><span>نعم</span><span>لا</span></div>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">ما هي المهنة أو المجال الذي يرغب في الدريب عليه؟</div>
                    1.خياطه | 2.تريكو<br />3.نجاره | 4.سباكه<br />5.كهرباء | 6.لحام<br />
                    7.حداده | 8.نقاشه<br />9.الزراعه | 10.الفخار<br />11.سجاد يدوي<br />
                    12.صيانه كمبيوتر<br />13.برمجة | 98.أخرى
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m, idx) => (
                  <tr key={m.index} className="hover:bg-blue-50/40">
                    <td className="text-center font-bold bg-slate-50" title={m.q101_name}>
                      {m.index}
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q301_isWorking}
                        onChange={(v) => updateMember(idx, { q301_isWorking: v })}
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q302_whyNotWorking}
                        length={2}
                        onChange={(v) => updateMember(idx, { q302_whyNotWorking: v })}
                        boxClassName="w-6 h-6 text-xs"
                      />
                    </td>
                    <td className="space-y-1 text-center">
                      <DigitBoxes
                        value={m.q303_jobCode}
                        length={2}
                        onChange={(v) => updateMember(idx, { q303_jobCode: v })}
                        boxClassName="w-6 h-5 text-[11px]"
                      />
                      <input
                        type="text"
                        placeholder="تفصيل العمل..."
                        value={m.q303_jobDetail}
                        onChange={(e) => updateMember(idx, { q303_jobDetail: e.target.value })}
                        className="dotted-input w-full text-[11px] text-center"
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q304_sector}
                        length={1}
                        onChange={(v) =>
                          updateMember(idx, {
                            q304_sector: (v === '1' || v === '2' ? v : '') as '' | '1' | '2',
                          })
                        }
                        boxClassName="w-6 h-6 text-xs"
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q305_workNature}
                        length={1}
                        onChange={(v) =>
                          updateMember(idx, {
                            q305_workNature: (v === '1' || v === '2' || v === '3' ? v : '') as
                              | ''
                              | '1'
                              | '2'
                              | '3',
                          })
                        }
                        boxClassName="w-6 h-6 text-xs"
                      />
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q306_hasPrivateProject}
                        onChange={(v) => updateMember(idx, { q306_hasPrivateProject: v })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={m.q307_projectType}
                        onChange={(e) => updateMember(idx, { q307_projectType: e.target.value })}
                        className="dotted-input w-full text-center text-xs"
                      />
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q308_hasUnusedSkill}
                        onChange={(v) => updateMember(idx, { q308_hasUnusedSkill: v })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={m.q309_skillType}
                        onChange={(e) => updateMember(idx, { q309_skillType: e.target.value })}
                        className="dotted-input w-full text-center text-xs"
                      />
                    </td>
                    <td className="text-center">
                      <Choice12
                        value={m.q310_willingToTrain}
                        onChange={(v) => updateMember(idx, { q310_willingToTrain: v })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={m.q311_desiredTraining}
                        onChange={(e) => updateMember(idx, { q311_desiredTraining: e.target.value })}
                        className="dotted-input w-full text-center text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PagePrintFooter pageNum={3} pageId="sec-3" />
        </div>
        </div>
      </section>

      {/* ==================== PAGE 4: القسم الرابع (الحالة الصحية) ==================== */}
      <section id="sec-4" className={pageClass('sec-4')}>
        <div className="print-fit-content">
        <div className="print-hh-inner border border-slate-900 p-4 sm:p-5 space-y-3">
          <h3 className="text-center text-base font-extrabold underline underline-offset-4">
            القسم الرابع: الحاله الصحيه لأفراد الأسره
          </h3>

          <div className="overflow-x-auto">
            <table className="form-table text-[10px] min-w-[980px]">
              <colgroup>
                <col style={{ width: '3.5%' }} />
                <col style={{ width: '11.5%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '13.5%' }} />
                <col style={{ width: '11.5%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '17%' }} />
              </colgroup>
              <thead>
                <tr className="bg-slate-100 text-center font-extrabold text-[11px]">
                  <th>م</th>
                  <th>401</th>
                  <th>402</th>
                  <th>403</th>
                  <th>404</th>
                  <th>405</th>
                  <th>406</th>
                  <th>407</th>
                </tr>
                <tr className="align-top text-center bg-white leading-snug">
                  <th></th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      هل (الاسم) بيعاني من مرض مزمن أو إعاقه أو الاثنين معاً؟
                    </div>
                    <span className="skip-badge mb-1">1.سليم (إنتقل للفرد التالي)</span><br />
                    2.مرض مزمن<br />
                    <span className="skip-badge my-0.5">3.إعاقه فقط انتقل لـ 404</span><br />
                    4.مرض وإعاقه
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      ما هو المرض الذي يعاني منه(الاسم)؟
                    </div>
                    أ.ضغط | ب.سكر<br />
                    ج.أمراض قلب | د.فيرس سي<br />
                    هـ.سرطان | و.إنزلاق غضروفي<br />
                    ز.أمراض الكلى | 98.أخرى تذكر<br />
                    <span className="skip-badge mt-1">يسمح بتعدد الإجابات</span>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      (مكان تلقى العلاج) ما اسم المكان(يتلقى) العلاج فيه؟
                    </div>
                    <div className="skip-badge mb-1">راجع 401 لا يوجد اعاقه انتقل 406</div>
                    1.مستشفي عام<br />
                    2.مستشفي جامعي<br />
                    3.وحده صحيه<br />
                    4.مستوصف<br />
                    5.عياده خاصه<br />
                    98.أخرى تذكر
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      ما هي نوع الإعاقة اللي بيعاني منها (الاسم)؟
                    </div>
                    أ.سمعيه<br />
                    ب.حركيه<br />
                    ج.بصريه<br />
                    د.ذهنيه<br />
                    هـ.نفسيه<br />
                    98.أخرى تذكر<br />
                    <span className="skip-badge mt-1">يسمح بتعددالإجابات</span>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      (مكان تلقى العلاج) ما اسم الجهه التي يتلقي بها العلاج ؟
                    </div>
                    1.مستشفي عام<br />
                    2.مستشفي جامعي<br />
                    3.وحده صحيه<br />
                    4.مستوصف<br />
                    5.عياده خاصه<br />
                    98.أخرى تذكر
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      كيف بتغطى تكاليف العلاج ( الاسره)؟
                    </div>
                    أ.الأسره بتغطي التكاليف<br />
                    ب.مساعدات من أهل الخير<br />
                    ج.علاج علي نفقه الدوله<br />
                    د.تأمين صحي<br />
                    هـ.مساعدات أقارب<br />
                    و.الجمعيات الأهليه<br />
                    98.أخرى..........<br />
                    <span className="skip-badge mt-1">يسمح بتعدد الإجابات</span>
                  </th>
                  <th className="text-right font-semibold">
                    <div className="text-center font-bold mb-1">
                      ما هي احتياجات من المؤسسه للمساعده في للمشكله الصحيه التي بيعاني منها (الاسم)؟
                    </div>
                    أ.علاج شهري | ب.إجراء عمليه جراحيه<br />
                    ج.كرسي متحرك | د.تركيب طرف صناعي<br />
                    هـ.سماعة أذن | و.إشاعات وتحاليل<br />
                    ز.علاج طبيعي | 98.أخرى..........<br />
                    <span className="skip-badge mt-1">يسمح بتعدد الإجابات</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m, idx) => (
                  <tr key={m.index} className="hover:bg-blue-50/40">
                    <td className="text-center font-bold bg-slate-50" title={m.q101_name}>
                      {m.index}
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q401_healthStatus}
                        length={1}
                        onChange={(v) =>
                          updateMember(idx, {
                            q401_healthStatus: (['1', '2', '3', '4'].includes(v) ? v : '') as
                              | ''
                              | '1'
                              | '2'
                              | '3'
                              | '4',
                          })
                        }
                        boxClassName="w-7 h-6 text-xs"
                      />
                    </td>
                    <td className="space-y-1">
                      <input
                        type="text"
                        placeholder="أ، ب، ..."
                        value={m.q402_diseases}
                        onChange={(e) => updateMember(idx, { q402_diseases: e.target.value })}
                        className="form-input-clean border border-slate-300 text-center text-xs"
                      />
                      <input
                        type="text"
                        placeholder="أخرى..."
                        value={m.q402_other}
                        onChange={(e) => updateMember(idx, { q402_other: e.target.value })}
                        className="dotted-input w-full text-[11px]"
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q403_diseaseTreatmentPlace}
                        length={2}
                        onChange={(v) => updateMember(idx, { q403_diseaseTreatmentPlace: v })}
                        boxClassName="w-7 h-6 text-xs"
                      />
                    </td>
                    <td className="space-y-1">
                      <input
                        type="text"
                        placeholder="أ، ب، ..."
                        value={m.q404_disabilities}
                        onChange={(e) => updateMember(idx, { q404_disabilities: e.target.value })}
                        className="form-input-clean border border-slate-300 text-center text-xs"
                      />
                      <input
                        type="text"
                        placeholder="أخرى..."
                        value={m.q404_other}
                        onChange={(e) => updateMember(idx, { q404_other: e.target.value })}
                        className="dotted-input w-full text-[11px]"
                      />
                    </td>
                    <td className="text-center">
                      <DigitBoxes
                        value={m.q405_disabilityTreatmentPlace}
                        length={2}
                        onChange={(v) => updateMember(idx, { q405_disabilityTreatmentPlace: v })}
                        boxClassName="w-7 h-6 text-xs"
                      />
                    </td>
                    <td className="space-y-1">
                      <input
                        type="text"
                        placeholder="أ، ب، ..."
                        value={m.q406_treatmentCostCoverage}
                        onChange={(e) =>
                          updateMember(idx, { q406_treatmentCostCoverage: e.target.value })
                        }
                        className="form-input-clean border border-slate-300 text-center text-xs"
                      />
                      <input
                        type="text"
                        placeholder="أخرى..."
                        value={m.q406_other}
                        onChange={(e) => updateMember(idx, { q406_other: e.target.value })}
                        className="dotted-input w-full text-[11px]"
                      />
                    </td>
                    <td className="space-y-1">
                      <input
                        type="text"
                        placeholder="أ، ب، ..."
                        value={m.q407_foundationNeeds}
                        onChange={(e) => updateMember(idx, { q407_foundationNeeds: e.target.value })}
                        className="form-input-clean border border-slate-300 text-center text-xs"
                      />
                      <input
                        type="text"
                        placeholder="أخرى..."
                        value={m.q407_other}
                        onChange={(e) => updateMember(idx, { q407_other: e.target.value })}
                        className="dotted-input w-full text-[11px]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PagePrintFooter pageNum={4} pageId="sec-4" />
        </div>
        </div>
      </section>

      {/* ==================== PAGE 5: القسم الخامس (وصف المسكن) + القسم السادس (الدخل والإنفاق) ==================== */}
      <section id="sec-5" className={pageClass('sec-5')}>
        <div className="print-fit-content">
        <div className="print-hh-inner border border-slate-900 p-4 sm:p-5 space-y-6">
          {/* القسم الخامس */}
          <div className="space-y-2">
            <h3 className="text-center text-base font-extrabold underline underline-offset-4">
              القسم الخامس: وصف المسكن
            </h3>
            <table className="form-table text-sm">
              <colgroup>
                <col style={{ width: '9%' }} />
                <col style={{ width: '36%' }} />
                <col style={{ width: '37%' }} />
                <col style={{ width: '18%' }} />
              </colgroup>
              <thead>
                <tr className="form-header-cell">
                  <th>م</th>
                  <th>السؤال</th>
                  <th>الاجابه</th>
                  <th>الانتقالات</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="text-center font-bold">501</td>
                  <td className="font-bold">ما نوع السكن المقيم فيه؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'أوضه'],
                      ['2', 'شقه'],
                      ['3', 'منزل باكمله'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q501"
                            checked={data.q501_dwellingType === code}
                            onChange={() => setField('q501_dwellingType', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                  </td>
                  <td className="text-center">
                    <DigitBoxes
                      value={data.q501_dwellingType}
                      length={1}
                      onChange={(v) => setField('q501_dwellingType', v)}
                      boxClassName="w-7 h-7 text-xs"
                    />
                  </td>
                </tr>

                <tr>
                  <td className="text-center font-bold">502</td>
                  <td className="font-bold">ما هي طبيعة السكن ؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'ملك'],
                      ['2', 'ايجار قديم'],
                      ['3', 'ايجار جديد'],
                      ['98', 'اخرى تذكر'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q502"
                            checked={data.q502_tenureType === code}
                            onChange={() => setField('q502_tenureType', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                    {data.q502_tenureType === '98' && (
                      <input
                        type="text"
                        placeholder="اذكر طبيعة السكن..."
                        value={data.q502_other}
                        onChange={(e) => setField('q502_other', e.target.value)}
                        className="dotted-input w-full text-xs mt-1"
                      />
                    )}
                  </td>
                  <td className="text-center">
                    <DigitBoxes
                      value={data.q502_tenureType}
                      length={2}
                      onChange={(v) => setField('q502_tenureType', v)}
                      boxClassName="w-7 h-7 text-xs"
                    />
                  </td>
                </tr>

                <tr>
                  <td className="text-center font-bold">503</td>
                  <td className="font-bold">نوع سقف المنزل؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'بوص'],
                      ['2', 'عروش/خشب'],
                      ['3', 'صفيح'],
                      ['4', 'اسمنت'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q503"
                            checked={data.q503_roofType === code}
                            onChange={() => setField('q503_roofType', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                  </td>
                  <td className="text-center">
                    <DigitBoxes
                      value={data.q503_roofType}
                      length={1}
                      onChange={(v) => setField('q503_roofType', v)}
                      boxClassName="w-7 h-7 text-xs"
                    />
                  </td>
                </tr>

                <tr>
                  <td className="text-center font-bold">504</td>
                  <td className="font-bold">ما هي الماده المستخدمه في بناء جدران المنزل؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'الطوب اللبن'],
                      ['2', 'الدبش الابيض'],
                      ['3', 'الطوب الاحمر'],
                      ['98', 'أخرى تذكر'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q504"
                            checked={data.q504_wallMaterial === code}
                            onChange={() => setField('q504_wallMaterial', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                    {data.q504_wallMaterial === '98' && (
                      <input
                        type="text"
                        placeholder="اذكر المادة..."
                        value={data.q504_other}
                        onChange={(e) => setField('q504_other', e.target.value)}
                        className="dotted-input w-full text-xs mt-1"
                      />
                    )}
                  </td>
                  <td className="text-center">
                    <DigitBoxes
                      value={data.q504_wallMaterial}
                      length={2}
                      onChange={(v) => setField('q504_wallMaterial', v)}
                      boxClassName="w-7 h-7 text-xs"
                    />
                  </td>
                </tr>

                <tr>
                  <td className="text-center font-bold">505</td>
                  <td className="font-bold">هل المنزل متصل بمياه الشرب؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'نعم'],
                      ['2', 'لا'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q505"
                            checked={data.q505_waterConnected === code}
                            onChange={() => setField('q505_waterConnected', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                  </td>
                  <td className="text-center">
                    <DigitBoxes
                      value={data.q505_waterConnected}
                      length={1}
                      onChange={(v) => setField('q505_waterConnected', v)}
                      boxClassName="w-7 h-7 text-xs"
                    />
                  </td>
                </tr>

                <tr>
                  <td className="text-center font-bold">506</td>
                  <td className="font-bold">هل المنزل متصل بالكهرباء؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'نعم'],
                      ['2', 'لا'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q506"
                            checked={data.q506_electricityConnected === code}
                            onChange={() => setField('q506_electricityConnected', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                  </td>
                  <td className="text-center">
                    <DigitBoxes
                      value={data.q506_electricityConnected}
                      length={1}
                      onChange={(v) => setField('q506_electricityConnected', v)}
                      boxClassName="w-7 h-7 text-xs"
                    />
                  </td>
                </tr>

                <tr>
                  <td className="text-center font-bold">507</td>
                  <td className="font-bold">هل المسكن متصل بالصرف الصحي (الشبكه العامه)</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'متصل'],
                      ['2', 'غير متصل'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q507"
                            checked={data.q507_sewageConnected === code}
                            onChange={() => setField('q507_sewageConnected', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                  </td>
                  <td className="text-center">
                    <DigitBoxes
                      value={data.q507_sewageConnected}
                      length={1}
                      onChange={(v) => setField('q507_sewageConnected', v)}
                      boxClassName="w-7 h-7 text-xs"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* القسم السادس: مصادر الدخل والإنفاق الشهرى */}
          <div id="sec-6" className="space-y-4">
            <h3 className="text-center text-base font-extrabold underline underline-offset-4">
              القسم السادس: مصادر الدخل والإنفاق الشهرى
            </h3>

            {/* 601 مصادر الدخل */}
            <div className="space-y-1">
              <div className="font-bold underline text-sm">مصادر الدخل</div>
              <table className="form-table text-sm">
                <colgroup>
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '55%' }} />
                  <col style={{ width: '35%' }} />
                </colgroup>
                <thead>
                  <tr className="form-header-cell">
                    <th>م</th>
                    <th>601. مصادر الدخل الشهرى</th>
                    <th>المبلغ بالجنيه</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="text-center font-bold">1</td>
                    <td className="font-semibold">مرتبات من عمل (الزوج.الزوجه.االبناء)</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q601_salaries}
                        onChange={(e) => setField('q601_salaries', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">2</td>
                    <td className="font-semibold">معاش حكومي /تأمينات</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q601_pension}
                        onChange={(e) => setField('q601_pension', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">3</td>
                    <td className="font-semibold">ضمان اجتماعي</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q601_socialSecurity}
                        onChange={(e) => setField('q601_socialSecurity', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">98</td>
                    <td className="font-semibold">
                      <div className="flex items-center gap-2">
                        <span>أخرى تذكر(</span>
                        <input
                          type="text"
                          value={data.q601_otherLabel}
                          onChange={(e) => setField('q601_otherLabel', e.target.value)}
                          className="dotted-input flex-1 text-xs"
                        />
                        <span>)</span>
                      </div>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q601_otherAmount}
                        onChange={(e) => setField('q601_otherAmount', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr className="bg-slate-100 font-extrabold">
                    <td></td>
                    <td className="text-center tracking-wider">إجــــمـــــالـــــي الــــدخــل</td>
                    <td className="text-center font-mono text-base text-emerald-800">
                      {totalIncome} جنيه
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 602 الإنفاق الشهري */}
            <div className="space-y-1">
              <div className="font-bold underline text-sm">الإنفاق الشهرى</div>
              <table className="form-table text-sm">
                <colgroup>
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '55%' }} />
                  <col style={{ width: '35%' }} />
                </colgroup>
                <thead>
                  <tr className="form-header-cell">
                    <th>م</th>
                    <th>602. بنود الانفاق الشهرى</th>
                    <th>المبلغ بالجنيه</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="text-center font-bold">1</td>
                    <td className="font-semibold">تكلفه الطعام</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q602_food}
                        onChange={(e) => setField('q602_food', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">2</td>
                    <td className="font-semibold">تعليم (مصروفات دراسيه/دروس)</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q602_education}
                        onChange={(e) => setField('q602_education', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">3</td>
                    <td className="font-semibold">علاج</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q602_medical}
                        onChange={(e) => setField('q602_medical', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">4</td>
                    <td className="font-semibold">أقساط شهريه</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q602_installments}
                        onChange={(e) => setField('q602_installments', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">5</td>
                    <td className="font-semibold">ايجار شقه</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q602_rent}
                        onChange={(e) => setField('q602_rent', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="text-center font-bold">98</td>
                    <td className="font-semibold">
                      <div className="flex items-center gap-2">
                        <span>اخرى تذكر(</span>
                        <input
                          type="text"
                          value={data.q602_otherLabel}
                          onChange={(e) => setField('q602_otherLabel', e.target.value)}
                          className="dotted-input flex-1 text-xs"
                        />
                        <span>)</span>
                      </div>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={data.q602_otherAmount}
                        onChange={(e) => setField('q602_otherAmount', e.target.value)}
                        className="form-input-clean text-center font-mono font-bold"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                  <tr className="bg-slate-100 font-extrabold">
                    <td></td>
                    <td className="text-center">إجمالي الانفاق</td>
                    <td className="text-center font-mono text-base text-rose-800">
                      {totalExpense} جنيه
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <PagePrintFooter pageNum={5} pageId="sec-5" />
        </div>
        </div>
      </section>

      {/* ==================== PAGE 6: القسم السابع (أصول الأسرة) + القسم الثامن (المساعدات والتكافل) ==================== */}
      <section id="sec-7" className={pageClass('sec-7')}>
        <div className="print-fit-content">
        <div className="print-hh-inner border border-slate-900 p-4 sm:p-5 space-y-6">
          {/* القسم السابع: أصول الأسره */}
          <div className="space-y-2">
            <h3 className="text-center text-base font-extrabold underline underline-offset-4">
              القسم السابع: أصول الأسره
            </h3>
            <table className="form-table text-sm">
              <colgroup>
                <col style={{ width: '9%' }} />
                <col style={{ width: '43%' }} />
                <col style={{ width: '48%' }} />
              </colgroup>
              <tbody>
                <tr>
                  <td className="text-center font-bold">701</td>
                  <td className="font-bold">ياترى في حد في الاسره بيمتلك ارض زراعيه؟</td>
                  <td>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                          <input
                            type="radio"
                            name="q701"
                            checked={data.q701_hasAgriLand === '1'}
                            onChange={() => setField('q701_hasAgriLand', '1')}
                            className="accent-slate-900"
                          />
                          <span>1..نعم</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                          <input
                            type="radio"
                            name="q701"
                            checked={data.q701_hasAgriLand === '2'}
                            onChange={() => setField('q701_hasAgriLand', '2')}
                            className="accent-slate-900"
                          />
                          <span>2..لا</span>
                        </label>
                      </div>
                      <span className="skip-badge">(لو لا إنتقل إلي 703)</span>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="text-center font-bold">702</td>
                  <td className="font-bold">اذكر مساحه الارض الملك</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-6 px-2 font-bold">
                      <label className="flex items-center gap-2">
                        <span>قيراط=</span>
                        <input
                          type="text"
                          value={data.q702_qirat}
                          onChange={(e) => setField('q702_qirat', e.target.value)}
                          className="dotted-input w-24 text-center"
                        />
                      </label>
                      <label className="flex items-center gap-2">
                        <span>فدان=</span>
                        <input
                          type="text"
                          value={data.q702_feddan}
                          onChange={(e) => setField('q702_feddan', e.target.value)}
                          className="dotted-input w-24 text-center"
                        />
                      </label>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="text-center font-bold">703</td>
                  <td className="font-bold">ياترى عندكم مواشي</td>
                  <td>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                          <input
                            type="radio"
                            name="q703"
                            checked={data.q703_hasLivestock === '1'}
                            onChange={() => setField('q703_hasLivestock', '1')}
                            className="accent-slate-900"
                          />
                          <span>1..نعم</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                          <input
                            type="radio"
                            name="q703"
                            checked={data.q703_hasLivestock === '2'}
                            onChange={() => setField('q703_hasLivestock', '2')}
                            className="accent-slate-900"
                          />
                          <span>2..لا</span>
                        </label>
                      </div>
                      <span className="skip-badge">(لو لا انتقل الي 801)</span>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="text-center font-bold">704</td>
                  <td className="font-bold">عدد المواشي كام؟</td>
                  <td>
                    <div className="flex items-center gap-2 px-2 font-bold">
                      <span>العدد (</span>
                      <input
                        type="text"
                        value={data.q704_livestockCount}
                        onChange={(e) => setField('q704_livestockCount', e.target.value)}
                        className="dotted-input w-28 text-center"
                      />
                      <span>)</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* القسم الثامن: المساعدات والتكافل الإجتماعي */}
          <div id="sec-8" className="space-y-2">
            <h3 className="text-center text-base font-extrabold underline underline-offset-4">
              القسم الثامن: المساعدات والتكافل الإجتماعي
            </h3>
            <table className="form-table text-xs sm:text-sm">
              <colgroup>
                <col style={{ width: '7%' }} />
                <col style={{ width: '25%' }} />
                <col style={{ width: '58%' }} />
                <col style={{ width: '10%' }} />
              </colgroup>
              <thead>
                <tr className="form-header-cell">
                  <th>م</th>
                  <th>السؤال</th>
                  <th>الاجابه</th>
                  <th>الانتقال</th>
                </tr>
              </thead>
              <tbody>
                {/* 801 */}
                <tr>
                  <td className="text-center font-bold">801</td>
                  <td className="font-bold">ياترى سمعت عن مؤسسة مصر الخير منين؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'الراديو'],
                      ['2', 'التليفزيون'],
                      ['3', 'الجيران/الاقارب'],
                      ['4', 'اداره السجن'],
                      ['98', 'اخرى تذكر'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q801"
                            checked={data.q801_heardFrom === code}
                            onChange={() => setField('q801_heardFrom', code)}
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                    {data.q801_heardFrom === '98' && (
                      <input
                        type="text"
                        placeholder="اذكر المصدر..."
                        value={data.q801_other}
                        onChange={(e) => setField('q801_other', e.target.value)}
                        className="dotted-input w-full text-xs"
                      />
                    )}
                  </td>
                  <td></td>
                </tr>

                {/* 802 */}
                <tr>
                  <td className="text-center font-bold">802</td>
                  <td className="font-bold">هل استفدت من مشروعات مصر الخير قبل كده؟</td>
                  <td className="space-y-1">
                    {[
                      ['1', 'نعم'],
                      ['2', 'لا'],
                    ].map(([code, label]) => (
                      <label key={code} className="flex items-center justify-between cursor-pointer px-2 py-0.5 hover:bg-slate-50 rounded">
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="q802"
                            checked={data.q802_benefitedBefore === code}
                            onChange={() =>
                              setField('q802_benefitedBefore', code as '1' | '2')
                            }
                            className="accent-slate-900"
                          />
                          <span>{label}</span>
                        </span>
                        <span className="font-bold">{code}</span>
                      </label>
                    ))}
                  </td>
                  <td className="text-center">
                    <span className="skip-badge">(لا) انتقل لسؤال 804</span>
                  </td>
                </tr>

                {/* 803 */}
                <tr>
                  <td className="text-center font-bold">803</td>
                  <td className="font-bold">
                    <div>إستفدت من مصر الخير في إيه؟</div>
                    <div className="text-xs font-normal mt-1">(يسمح بتعدد الإجابات)</div>
                  </td>
                  <td>
                    <div className="print-cols-3 grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs">
                      {Q803_804_OPTIONS.map((opt) => (
                        <label
                          key={opt.code}
                          className="flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 p-1 rounded"
                        >
                          <input
                            type="checkbox"
                            checked={data.q803_benefitedIn.includes(opt.code)}
                            onChange={() => toggleMultiOption('q803_benefitedIn', opt.code)}
                            className="h-3.5 w-3.5 accent-slate-900"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="print-cols-2 mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span>ن. خدمه طبيه:</span>
                        <input
                          type="text"
                          value={data.q803_medicalDetail}
                          onChange={(e) => setField('q803_medicalDetail', e.target.value)}
                          className="dotted-input flex-1 text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span>98. أخرى تذكر:</span>
                        <input
                          type="text"
                          value={data.q803_other}
                          onChange={(e) => setField('q803_other', e.target.value)}
                          className="dotted-input flex-1 text-xs"
                        />
                      </div>
                    </div>
                  </td>
                  <td></td>
                </tr>

                {/* 804 */}
                <tr>
                  <td className="text-center font-bold">804</td>
                  <td className="font-bold">
                    <div>طب ايه إللي إنت محتاجه من مصرالخير لتنميه أسرتك؟</div>
                    <div className="skip-badge mt-1">(يسمح بتعدد الاجابات)</div>
                  </td>
                  <td>
                    <div className="print-cols-3 grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs">
                      {Q803_804_OPTIONS.map((opt) => (
                        <label
                          key={opt.code}
                          className="flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 p-1 rounded"
                        >
                          <input
                            type="checkbox"
                            checked={data.q804_neededForFamily.includes(opt.code)}
                            onChange={() => toggleMultiOption('q804_neededForFamily', opt.code)}
                            className="h-3.5 w-3.5 accent-slate-900"
                          />
                          <span>
                            {opt.label}
                            {opt.code === 'ل' && (
                              <span className="skip-badge mr-1 text-[9px]">(راجع سؤال311)</span>
                            )}
                            {opt.code === 'ن' && (
                              <span className="skip-badge mr-1 text-[9px]">(راجع سؤال 407)</span>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-xs">
                      <span>98. أخرى تذكر:</span>
                      <input
                        type="text"
                        value={data.q804_other}
                        onChange={(e) => setField('q804_other', e.target.value)}
                        className="dotted-input flex-1 text-xs"
                      />
                    </div>
                  </td>
                  <td></td>
                </tr>

                {/* 805 */}
                <tr>
                  <td className="text-center font-bold">805</td>
                  <td className="font-bold">
                    <div>في رأيك إنت شايف إيه أهم مشكله بتعاني منها قريتك أو منطقتك؟</div>
                    <div className="skip-badge mt-1">(يسمح بتعدد الاجابات)</div>
                  </td>
                  <td>
                    <div className="print-cols-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {Q805_OPTIONS.map((opt) => (
                        <label
                          key={opt.code}
                          className="flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 p-1 rounded"
                        >
                          <input
                            type="checkbox"
                            checked={data.q805_villageProblems.includes(opt.code)}
                            onChange={() => toggleMultiOption('q805_villageProblems', opt.code)}
                            className="h-3.5 w-3.5 accent-slate-900"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-xs">
                      <span>98. أخرى تذكر:</span>
                      <input
                        type="text"
                        value={data.q805_other}
                        onChange={(e) => setField('q805_other', e.target.value)}
                        className="dotted-input flex-1 text-xs"
                      />
                    </div>
                  </td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
          <PagePrintFooter pageNum={6} pageId="sec-7" />
        </div>
        </div>
      </section>
    </div>
  );
};
