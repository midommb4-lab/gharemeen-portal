import {
  extractAgeFromNationalId,
  MARITAL_STATUS_MAP,
  type CaseDocument,
  type DebtorFormData,
  type HouseholdFormData,
  type OfficeSheetExtras,
} from '../types/forms';

export type CaseDocCategory = 'health_insurance' | 'debtor_verdict';

export type MemberDocKind = 'national_id' | 'birth_cert';

export interface CaseDocOptions {
  categoryOverride?: CaseDocCategory | 'auto';
  bridePreparing?: boolean;
  memberDocModes?: Record<number, MemberDocKind>; // 1-based member index
  includeAppSocialResearch?: boolean; // auto-include form data as البحث الإجتماعى
}

export interface LocalDocumentAttachment {
  docKey: string;
  title: string;
  fileName: string;
  mimeType: string; // 'image/jpeg' | 'application/pdf' | 'application/x-app-form'
  base64Data: string; // empty if mimeType === 'application/x-app-form'
  pageCount: number;
  byteSize: number;
  addedAt: string;
}

export interface RequiredDocumentItem {
  docKey: string;
  title: string;
  subtitle: string;
  group: 'identity' | 'core' | 'marital';
  memberIndex?: number;
  memberDocKind?: MemberDocKind;
  canToggleMemberKind?: boolean;
  canUseAppSocialForm?: boolean;
}

export interface CasePdfPackageMeta {
  caseId: string;
  ownerId: string;
  assignedToEmail: string;
  debtorName: string;
  caseCategory: CaseDocCategory;
  fileName: string;
  pageCount: number;
  byteLength: number;
  chunkCount: number;
  requiredCount: number;
  checklistSummaryJson: string;
  sentByName: string;
  sentAt: string;
  updatedAt: string;
}

export function normalizeArabicLoose(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function detectCaseCategory(
  debtor: Pick<DebtorFormData, 'debtReason' | 'debtDetails' | 'legalStatus'>,
  extras: Pick<OfficeSheetExtras, 'creditorName'>,
  override?: CaseDocCategory | 'auto'
): CaseDocCategory {
  if (override && override !== 'auto') return override;
  const hay = normalizeArabicLoose(
    `${extras.creditorName || ''} ${debtor.debtReason || ''} ${debtor.debtDetails || ''}`
  );
  if (hay.includes('تامين صحي') || hay.includes('التامين الصحي')) {
    return 'health_insurance';
  }
  return 'debtor_verdict';
}

export function detectBridePreparingHint(
  debtor: Pick<DebtorFormData, 'debtReason' | 'debtDetails' | 'gender'>
): boolean {
  const hay = normalizeArabicLoose(`${debtor.debtReason || ''} ${debtor.debtDetails || ''}`);
  return (
    hay.includes('عروس') ||
    hay.includes('بتجهز نفسها') ||
    hay.includes('تجهيز نفسها') ||
    hay.includes('جهاز عروسه') ||
    hay.includes('زواجها')
  );
}

export type NormalizedMarital = 'married' | 'divorced' | 'separated' | 'widowed' | 'single' | 'other';

export function detectNormalizedMarital(
  household: HouseholdFormData,
  sheetMaritalText?: string
): NormalizedMarital {
  const code = household.members[0]?.q105_maritalStatus?.trim() || '';
  const rawLabel =
    (code ? MARITAL_STATUS_MAP[code] || code : '') || sheetMaritalText || '';
  const norm = normalizeArabicLoose(rawLabel);

  if (norm.includes('متزوج')) return 'married';
  if (norm.includes('مطلق')) return 'divorced';
  if (norm.includes('منفصل')) return 'separated';
  if (norm.includes('ارمل')) return 'widowed';
  if (norm.includes('اعزب') || norm.includes('انسه') || norm.includes('غير متزوج')) return 'single';
  return 'other';
}

export function buildRequiredDocumentsList(params: {
  debtor: DebtorFormData;
  household: HouseholdFormData;
  extras: OfficeSheetExtras;
  sheetRowValues?: string[];
  options?: CaseDocOptions;
}): {
  category: CaseDocCategory;
  marital: NormalizedMarital;
  familyCount: number;
  bridePreparing: boolean;
  items: RequiredDocumentItem[];
} {
  const { debtor, household, extras, sheetRowValues = [], options = {} } = params;
  const category = detectCaseCategory(debtor, extras, options.categoryOverride);
  const marital = detectNormalizedMarital(household, sheetRowValues[13]);
  const bridePreparing =
    options.bridePreparing !== undefined
      ? options.bridePreparing
      : category === 'debtor_verdict' && detectBridePreparingHint(debtor);

  const filledMembersCount = household.members.filter(
    (m) => m.q101_name.trim() !== '' || m.q107_nationalId.trim() !== ''
  ).length;
  const parsedCount = parseInt(
    (household.familyMembersCount || sheetRowValues[14] || '').replace(/[^\d]/g, ''),
    10
  );
  const familyCount = Math.max(
    1,
    Math.min(13, Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : filledMembersCount || 1)
  );

  const items: RequiredDocumentItem[] = [];

  // 1) البطاقات وشهادات الميلاد حسب عدد أفراد الأسرة
  for (let idx = 0; idx < familyCount; idx++) {
    const memberNum = idx + 1;
    const member = household.members[idx];
    const overrideKind = options.memberDocModes?.[memberNum];

    const memberAgeStr =
      member?.q103_age?.trim() ||
      (member?.q107_nationalId ? extractAgeFromNationalId(member.q107_nationalId) || '' : '');
    const memberAge = memberAgeStr ? parseInt(memberAgeStr, 10) : NaN;

    let inferredKind: MemberDocKind = 'birth_cert';
    if (memberNum === 1) {
      inferredKind = 'national_id';
    } else if (member?.q106_hasNationalId === '1') {
      inferredKind = 'national_id';
    } else if (member?.q106_hasNationalId === '2') {
      inferredKind = 'birth_cert';
    } else if (member?.q107_nationalId?.trim()) {
      inferredKind = Number.isFinite(memberAge) && memberAge < 16 ? 'birth_cert' : 'national_id';
    } else if (Number.isFinite(memberAge)) {
      inferredKind = memberAge >= 16 ? 'national_id' : 'birth_cert';
    } else if (memberNum === 2 && (marital === 'married' || Boolean(sheetRowValues[15]?.trim()))) {
      inferredKind = 'national_id';
    }

    const kind: MemberDocKind = memberNum === 1 ? 'national_id' : overrideKind || inferredKind;
    const fallbackName =
      memberNum === 1
        ? debtor.name || household.debtorFullName || sheetRowValues[2] || 'الغارم'
        : memberNum === 2 && (marital === 'married' || sheetRowValues[15]?.trim())
        ? member?.q101_name.trim() || sheetRowValues[15]?.trim() || 'الزوج / الزوجة'
        : member?.q101_name.trim() || `فرد الأسرة رقم ${memberNum}`;

    const isId = kind === 'national_id';
    items.push({
      docKey: `member_${memberNum}_doc`,
      title: isId ? `صورة البطاقة الشخصية (${fallbackName})` : `شهادة الميلاد (${fallbackName})`,
      subtitle:
        memberNum === 1
          ? 'صورة واضحة لبطاقة الغارم (الوجهين)'
          : isId
          ? `فرد #${memberNum} من ${familyCount} — لديه بطاقة رقم قومي`
          : `فرد #${memberNum} من ${familyCount} — بدون بطاقة / أقل من 16 سنة`,
      group: 'identity',
      memberIndex: memberNum,
      memberDocKind: kind,
      canToggleMemberKind: memberNum > 1,
    });
  }

  // 2) الأوراق الأساسية حسب نوع الحالة
  if (category === 'health_insurance') {
    items.push({
      docKey: 'social_research',
      title: 'البحث الإجتماعى',
      subtitle: 'إرفاق صورة/PDF البحث الإجتماعى أو تضمين استمارتي الموقع تلقائياً',
      group: 'core',
      canUseAppSocialForm: true,
    });
    items.push({
      docKey: 'medical_report',
      title: 'التقرير الطبي',
      subtitle: 'التقرير الطبي المعتمد من التأمين الصحي / المستشفى',
      group: 'core',
    });
  } else {
    items.push({
      docKey: 'court_verdict',
      title: 'صورة الحكم',
      subtitle: 'صورة واضحة من الحكم القضائي / أوراق القضية',
      group: 'core',
    });
    items.push({
      docKey: 'court_schedule',
      title: 'صورة من واقع الجدول',
      subtitle: 'صورة رسمية من واقع جدول الجنح / التنفيذ',
      group: 'core',
    });
    items.push({
      docKey: 'social_research',
      title: 'البحث الإجتماعى',
      subtitle: 'إرفاق صورة/PDF البحث الإجتماعى أو تضمين استمارتي الموقع تلقائياً',
      group: 'core',
      canUseAppSocialForm: true,
    });
  }

  // 3) أوراق الحالة الاجتماعية
  if (marital === 'divorced') {
    items.push({
      docKey: 'divorce_certificate',
      title: 'شهادة الطلاق',
      subtitle: 'مطلوبة لأن الحالة الاجتماعية: مطلق / مطلقة',
      group: 'marital',
    });
  } else if (marital === 'married') {
    items.push({
      docKey: 'marriage_certificate',
      title: 'شهادة الزواج',
      subtitle: 'مطلوبة لأن الحالة الاجتماعية: متزوج / متزوجة',
      group: 'marital',
    });
  }

  if (category === 'debtor_verdict' && bridePreparing && marital !== 'married') {
    items.push({
      docKey: 'bride_marriage_contract',
      title: 'قسيمة الجواز',
      subtitle: 'مطلوبة لحالة العروسة التي تجهز نفسها وتعثرت في السداد',
      group: 'marital',
    });
  }

  return {
    category,
    marital,
    familyCount,
    bridePreparing,
    items,
  };
}

export function buildRequiredDocsForCaseDoc(
  caseDoc: CaseDocument,
  options?: CaseDocOptions
) {
  let debtor: DebtorFormData;
  let household: HouseholdFormData;
  try {
    debtor = JSON.parse(caseDoc.debtorFormJson) as DebtorFormData;
    household = JSON.parse(caseDoc.householdFormJson) as HouseholdFormData;
  } catch {
    return null;
  }
  const extras: OfficeSheetExtras = {
    debtAmount: caseDoc.sheetRowValues[10] || '',
    creditorName: caseDoc.sheetRowValues[11] || '',
    matchingStatus: caseDoc.sheetRowValues[12] || '',
    officeNotes: caseDoc.sheetRowValues[24] || '',
  };
  return {
    debtor,
    household,
    extras,
    ...buildRequiredDocumentsList({
      debtor,
      household,
      extras,
      sheetRowValues: caseDoc.sheetRowValues,
      options,
    }),
  };
}
