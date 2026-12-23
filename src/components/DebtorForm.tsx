import React from 'react';
import {
  extractBirthDateFromNationalId,
  type ConditionValue,
  type DebtorFormData,
  type EligibilityValue,
  type YesNoValue,
} from '../types/forms';

interface DebtorFormProps {
  data: DebtorFormData;
  onChange: (updater: (prev: DebtorFormData) => DebtorFormData) => void;
  onSyncShared?: (field: string, value: string) => void;
}

export const DebtorForm: React.FC<DebtorFormProps> = ({
  data,
  onChange,
  onSyncShared,
}) => {
  const setField = <K extends keyof DebtorFormData>(
    key: K,
    value: DebtorFormData[K]
  ) => {
    onChange((prev) => {
      if (key === 'nationalId' && typeof value === 'string') {
        const autoBirthDate = extractBirthDateFromNationalId(value);
        return {
          ...prev,
          nationalId: value,
          ...(autoBirthDate ? { birthDate: autoBirthDate } : {}),
        };
      }
      return { ...prev, [key]: value };
    });
    if (typeof value === 'string' && onSyncShared) {
      onSyncShared(String(key), value);
    }
  };

  const setAssetField = (
    idx: number,
    patch: Partial<DebtorFormData['assets'][number]>
  ) => {
    onChange((prev) => {
      const assets = prev.assets.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      );
      return { ...prev, assets };
    });
  };

  const setReputationAnswer = (idx: number, answer: YesNoValue) => {
    onChange((prev) => {
      const reputation = prev.reputation.map((row, i) =>
        i === idx
          ? { ...row, answer: row.answer === answer ? '' : answer }
          : row
      );
      return { ...prev, reputation };
    });
  };

  const toggleEligibility = (val: EligibilityValue) => {
    setField('eligibilityResult', data.eligibilityResult === val ? '' : val);
  };

  const CheckCell: React.FC<{
    checked: boolean;
    onToggle: () => void;
    ariaLabel: string;
  }> = ({ checked, onToggle, ariaLabel }) => (
    <button
      type="button"
      onClick={onToggle}
      aria-label={ariaLabel}
      aria-pressed={checked}
      className={`debtor-check-btn w-full h-7 flex items-center justify-center text-base font-extrabold transition ${
        checked
          ? 'bg-slate-900 text-white'
          : 'bg-transparent text-transparent hover:bg-blue-50'
      }`}
    >
      ✓
    </button>
  );

  return (
    <div className="print-fit-page print-debtor-page mx-auto max-w-[960px] paper-sheet p-4 sm:p-6">
      <div className="print-fit-content">
      {/* أولاً : بيانات الغارم */}
      <table className="form-table text-sm">
        <colgroup>
          <col style={{ width: '28%' }} />
          <col style={{ width: '36%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '25%' }} />
        </colgroup>
        <tbody>
          <tr>
            <td colSpan={4} className="form-header-cell py-2 text-base">
              أولاً : بيانات الغارم
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">المصدر</td>
            <td colSpan={3}>
              <input
                type="text"
                value={data.source}
                onChange={(e) => setField('source', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">تاريخ استلام الحالة</td>
            <td colSpan={3}>
              <input
                type="text"
                placeholder="يوم / شهر / سنة"
                value={data.caseReceiveDate}
                onChange={(e) => setField('caseReceiveDate', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">الاسم</td>
            <td>
              <input
                type="text"
                value={data.name}
                onChange={(e) => setField('name', e.target.value)}
                className="form-input-clean font-semibold"
              />
            </td>
            <td className="form-label-cell text-center">اسم الشهرة</td>
            <td>
              <input
                type="text"
                value={data.nickname}
                onChange={(e) => setField('nickname', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">النوع</td>
            <td colSpan={3}>
              <div className="flex items-center gap-6 px-1">
                {(['ذكر', 'أنثى'] as const).map((g) => (
                  <label key={g} className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="radio"
                      name="debtor_gender"
                      checked={data.gender === g}
                      onChange={() => setField('gender', g)}
                      className="h-4 w-4 accent-slate-900"
                    />
                    <span>{g}</span>
                  </label>
                ))}
              </div>
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">الرقم القومى / جواز السفر</td>
            <td colSpan={3}>
              <input
                type="text"
                dir="ltr"
                maxLength={14}
                value={data.nationalId}
                onChange={(e) => setField('nationalId', e.target.value)}
                className="form-input-clean text-right font-mono tracking-wider"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">تاريخ الميلاد</td>
            <td colSpan={3}>
              <input
                type="text"
                placeholder="يوم / شهر / سنة"
                value={data.birthDate}
                onChange={(e) => setField('birthDate', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">رقم الهاتف</td>
            <td colSpan={3}>
              <input
                type="tel"
                dir="ltr"
                value={data.phone1}
                onChange={(e) => setField('phone1', e.target.value)}
                className="form-input-clean text-right font-mono"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">رقم الهاتف 2</td>
            <td colSpan={3}>
              <input
                type="tel"
                dir="ltr"
                value={data.phone2}
                onChange={(e) => setField('phone2', e.target.value)}
                className="form-input-clean text-right font-mono"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">رقم الهاتف 3 ( واتس أب )</td>
            <td colSpan={3}>
              <input
                type="tel"
                dir="ltr"
                value={data.phone3Whatsapp}
                onChange={(e) => setField('phone3Whatsapp', e.target.value)}
                className="form-input-clean text-right font-mono"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">الموقف القانونى</td>
            <td colSpan={3}>
              <div className="flex flex-wrap items-center gap-3 px-1">
                {['مسجون', 'حكم نهائي', 'حكم متداول', 'مديون'].map((st) => (
                  <label key={st} className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold">
                    <input
                      type="radio"
                      name="legal_status"
                      checked={data.legalStatus === st}
                      onChange={() => setField('legalStatus', st)}
                      className="h-3.5 w-3.5 accent-slate-900"
                    />
                    <span>{st}</span>
                  </label>
                ))}
                <input
                  type="text"
                  placeholder="أو اكتب الموقف القانوني..."
                  value={data.legalStatus}
                  onChange={(e) => setField('legalStatus', e.target.value)}
                  className="dotted-input flex-1 min-w-[140px] text-xs"
                />
              </div>
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">المحافظة</td>
            <td colSpan={3}>
              <input
                type="text"
                value={data.governorate}
                onChange={(e) => setField('governorate', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">المركز</td>
            <td colSpan={3}>
              <input
                type="text"
                value={data.district}
                onChange={(e) => setField('district', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">القريه / الحى</td>
            <td colSpan={3}>
              <input
                type="text"
                value={data.villageOrNeighborhood}
                onChange={(e) => setField('villageOrNeighborhood', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">العنوان تفصلى</td>
            <td colSpan={3}>
              <input
                type="text"
                value={data.detailedAddress}
                onChange={(e) => setField('detailedAddress', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">سبب الغرم</td>
            <td colSpan={3}>
              <input
                type="text"
                value={data.debtReason}
                onChange={(e) => setField('debtReason', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell align-middle">تفصيل الغرم</td>
            <td colSpan={3}>
              <textarea
                rows={4}
                value={data.debtDetails}
                onChange={(e) => setField('debtDetails', e.target.value)}
                className="debtor-debt-details form-input-clean resize-y leading-relaxed"
              />
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">هل الغارم هو العائل الوحيد للاسرة</td>
            <td colSpan={3}>
              <div className="flex items-center gap-6 px-1">
                {['نعم', 'لا'].map((opt) => (
                  <label key={opt} className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="radio"
                      name="sole_breadwinner"
                      checked={data.isSoleBreadwinner === opt}
                      onChange={() => setField('isSoleBreadwinner', opt)}
                      className="h-4 w-4 accent-slate-900"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">هل لديه اولاد</td>
            <td colSpan={3}>
              <div className="flex items-center gap-4 px-1">
                {['نعم', 'لا'].map((opt) => (
                  <label key={opt} className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="radio"
                      name="has_children"
                      checked={data.hasChildren === opt}
                      onChange={() => setField('hasChildren', opt)}
                      className="h-4 w-4 accent-slate-900"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
                <input
                  type="text"
                  placeholder="أو اذكر العدد..."
                  value={data.hasChildren}
                  onChange={(e) => setField('hasChildren', e.target.value)}
                  className="dotted-input flex-1 text-xs"
                />
              </div>
            </td>
          </tr>

          <tr>
            <td className="form-label-cell">تاريخ استلام الحالة</td>
            <td colSpan={3}>
              <input
                type="text"
                placeholder="يوم / شهر / سنة"
                value={data.caseReceiveDate2}
                onChange={(e) => setField('caseReceiveDate2', e.target.value)}
                className="form-input-clean"
              />
            </td>
          </tr>
        </tbody>
      </table>

      {/* ثانيا : البحث الاجتماعى - وصف المنزل */}
      <table className="form-table text-xs -mt-[1px]">
        <tbody>
          <tr>
            <td colSpan={12} className="form-header-cell py-1.5 text-sm">
              ثانيا : البحث الاجتماعى
            </td>
          </tr>
          <tr>
            <td colSpan={12} className="bg-slate-50 font-bold text-center py-1 text-sm">
              وصف المنزل
            </td>
          </tr>
          <tr>
            <td colSpan={6} className="form-header-cell py-1">
              نوع العقار
            </td>
            <td colSpan={6} className="form-header-cell py-1">
              نوع السكن
            </td>
          </tr>
          <tr className="text-center font-bold bg-slate-50">
            <td style={{ width: '13%' }}>عمارة</td>
            <td style={{ width: '6%' }}>بلوك</td>
            <td style={{ width: '6%' }}>فيلا</td>
            <td style={{ width: '8%' }}>مساكن عشوائيه</td>
            <td style={{ width: '7%' }}>بيت شعبى</td>
            <td style={{ width: '11%' }}>رقم الطابق الذى فيه الشقه</td>
            <td style={{ width: '9%' }}>عدد الغرف</td>
            <td style={{ width: '6%' }}>ملك</td>
            <td style={{ width: '7%' }}>مشترك</td>
            <td style={{ width: '6%' }}>ق.ق</td>
            <td style={{ width: '6%' }}>ق.ج</td>
            <td style={{ width: '15%' }}>مبلغ الإيجار</td>
          </tr>
          <tr className="debtor-housing-row h-9">
            <td className="p-0">
              <CheckCell
                checked={data.buildingType_emara}
                onToggle={() => setField('buildingType_emara', !data.buildingType_emara)}
                ariaLabel="عمارة"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.buildingType_block}
                onToggle={() => setField('buildingType_block', !data.buildingType_block)}
                ariaLabel="بلوك"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.buildingType_villa}
                onToggle={() => setField('buildingType_villa', !data.buildingType_villa)}
                ariaLabel="فيلا"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.buildingType_slums}
                onToggle={() => setField('buildingType_slums', !data.buildingType_slums)}
                ariaLabel="مساكن عشوائيه"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.buildingType_popularHouse}
                onToggle={() =>
                  setField('buildingType_popularHouse', !data.buildingType_popularHouse)
                }
                ariaLabel="بيت شعبى"
              />
            </td>
            <td>
              <input
                type="text"
                value={data.apartmentFloor}
                onChange={(e) => setField('apartmentFloor', e.target.value)}
                className="form-input-clean text-center"
              />
            </td>
            <td>
              <input
                type="text"
                value={data.roomsCount}
                onChange={(e) => setField('roomsCount', e.target.value)}
                className="form-input-clean text-center"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.housingType_owned}
                onToggle={() => setField('housingType_owned', !data.housingType_owned)}
                ariaLabel="ملك"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.housingType_shared}
                onToggle={() => setField('housingType_shared', !data.housingType_shared)}
                ariaLabel="مشترك"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.housingType_oldRent}
                onToggle={() => setField('housingType_oldRent', !data.housingType_oldRent)}
                ariaLabel="ق.ق"
              />
            </td>
            <td className="p-0">
              <CheckCell
                checked={data.housingType_newRent}
                onToggle={() => setField('housingType_newRent', !data.housingType_newRent)}
                ariaLabel="ق.ج"
              />
            </td>
            <td>
              <input
                type="text"
                value={data.rentAmount}
                onChange={(e) => setField('rentAmount', e.target.value)}
                className="form-input-clean text-center"
              />
            </td>
          </tr>
        </tbody>
      </table>

      {/* وصف لممتلكات الحالة */}
      <table className="form-table text-xs -mt-[1px]">
        <colgroup>
          <col style={{ width: '30%' }} />
          <col style={{ width: '6%' }} />
          <col style={{ width: '6%' }} />
          <col style={{ width: '8%' }} />
          <col style={{ width: '9%' }} />
          <col style={{ width: '8%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '11%' }} />
        </colgroup>
        <tbody>
          <tr>
            <td colSpan={9} className="form-header-cell py-1.5 text-sm">
              وصف لممتلكات الحالة
            </td>
          </tr>
          <tr className="text-center font-bold bg-slate-50">
            <td>البيان</td>
            <td>نعم</td>
            <td>لا</td>
            <td>جيدة</td>
            <td>متوسطة</td>
            <td>رديئه</td>
            <td></td>
            <td></td>
            <td></td>
          </tr>
          {data.assets.map((row, idx) => (
            <tr key={row.key}>
              <td className="font-bold pr-2">{row.label}</td>
              {(['نعم', 'لا'] as const).map((yn) => (
                <td key={yn} className="p-0">
                  <CheckCell
                    checked={row.hasAsset === yn}
                    onToggle={() =>
                      setAssetField(idx, {
                        hasAsset: row.hasAsset === yn ? '' : yn,
                      })
                    }
                    ariaLabel={`${row.label} - ${yn}`}
                  />
                </td>
              ))}
              {(['جيدة', 'متوسطة', 'رديئه'] as ConditionValue[]).map((cond) => (
                <td key={cond} className="p-0">
                  <CheckCell
                    checked={row.condition === cond}
                    onToggle={() =>
                      setAssetField(idx, {
                        condition: row.condition === cond ? '' : cond,
                      })
                    }
                    ariaLabel={`${row.label} - ${cond}`}
                  />
                </td>
              ))}
              <td>
                <input
                  type="text"
                  value={row.extra1}
                  onChange={(e) => setAssetField(idx, { extra1: e.target.value })}
                  className="form-input-clean text-center text-xs"
                />
              </td>
              <td>
                <input
                  type="text"
                  value={row.extra2}
                  onChange={(e) => setAssetField(idx, { extra2: e.target.value })}
                  className="form-input-clean text-center text-xs"
                />
              </td>
              <td>
                <input
                  type="text"
                  value={row.extra3}
                  onChange={(e) => setAssetField(idx, { extra3: e.target.value })}
                  className="form-input-clean text-center text-xs"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* الجزء السفلي: بيان السمعة والسيرة الذاتية (يمين) + رأي الباحث ونتائج البحث الاجتماعي (يسار) */}
      <div className="debtor-bottom-grid grid grid-cols-1 md:grid-cols-12 border-x border-b border-slate-900 -mt-[1px]">
        {/* اليمين: بيان السمعة و السيرة الذاتيه */}
        <div className="debtor-bottom-right md:col-span-6 border-b md:border-b-0 md:border-l border-slate-900">
          <table className="form-table text-xs border-0 h-full">
            <colgroup>
              <col style={{ width: '74%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '13%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td colSpan={3} className="form-header-cell py-1.5 text-sm border-t-0 border-r-0 border-l-0">
                  بيان السمعة و السيرة الذاتيه
                </td>
              </tr>
              <tr className="text-center font-bold bg-slate-50">
                <td className="border-r-0">البيان</td>
                <td>نعم</td>
                <td className="border-l-0">لا</td>
              </tr>
              {data.reputation.map((item, idx) => (
                <tr key={item.key}>
                  <td className="font-bold py-2 pr-2 leading-snug border-r-0">
                    {item.question}
                  </td>
                  <td className="p-0">
                    <CheckCell
                      checked={item.answer === 'نعم'}
                      onToggle={() => setReputationAnswer(idx, 'نعم')}
                      ariaLabel={`${item.question} - نعم`}
                    />
                  </td>
                  <td className="p-0 border-l-0">
                    <CheckCell
                      checked={item.answer === 'لا'}
                      onToggle={() => setReputationAnswer(idx, 'لا')}
                      ariaLabel={`${item.question} - لا`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* اليسار: رأي الباحث + نتائج البحث الإجتماعى */}
        <div className="md:col-span-6 flex flex-col justify-between bg-white">
          <div className="debtor-opinion-wrap p-3 flex-1 flex flex-col">
            <div className="text-center font-bold text-sm text-slate-900 mb-2">
              رأي الباحث
            </div>
            <div className="debtor-opinion-box flex-1 rounded-[28px] border-2 border-slate-700 p-3 bg-white min-h-[210px] flex">
              <textarea
                value={data.researcherOpinion}
                onChange={(e) => setField('researcherOpinion', e.target.value)}
                placeholder="اكتب رأي الباحث الاجتماعي بالتفصيل هنا..."
                className="debtor-opinion-textarea w-full h-full min-h-[180px] resize-none border-none outline-none text-sm leading-relaxed bg-transparent"
              />
            </div>
          </div>

          <table className="form-table text-sm">
            <tbody>
              <tr>
                <td colSpan={4} className="form-header-cell py-1.5">
                  نتائج البحث الإجتماعى
                </td>
              </tr>
              <tr className="debtor-elig-row h-10 text-center font-bold">
                <td className="w-[25%] bg-slate-50">يستحق</td>
                <td className="w-[25%] p-0">
                  <button
                    type="button"
                    onClick={() => toggleEligibility('يستحق')}
                    className={`debtor-elig-btn w-full h-10 font-extrabold text-base transition ${
                      data.eligibilityResult === 'يستحق'
                        ? 'bg-emerald-700 text-white'
                        : 'hover:bg-emerald-50 text-slate-400'
                    }`}
                  >
                    {data.eligibilityResult === 'يستحق' ? '✓ يستحق' : ''}
                  </button>
                </td>
                <td className="w-[25%] bg-slate-50">لا يستحق</td>
                <td className="w-[25%] p-0">
                  <button
                    type="button"
                    onClick={() => toggleEligibility('لا يستحق')}
                    className={`debtor-elig-btn w-full h-10 font-extrabold text-base transition ${
                      data.eligibilityResult === 'لا يستحق'
                        ? 'bg-rose-700 text-white'
                        : 'hover:bg-rose-50 text-slate-400'
                    }`}
                  >
                    {data.eligibilityResult === 'لا يستحق' ? '✓ لا يستحق' : ''}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </div>
  );
};
