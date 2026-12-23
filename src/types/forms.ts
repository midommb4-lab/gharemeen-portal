export type YesNoValue = '' | 'نعم' | 'لا';
export type ConditionValue = '' | 'جيدة' | 'متوسطة' | 'رديئه';
export type EligibilityValue = '' | 'يستحق' | 'لا يستحق';

export interface AssetRowData {
  key: string;
  label: string;
  hasAsset: YesNoValue;
  condition: ConditionValue;
  extra1: string;
  extra2: string;
  extra3: string;
}

export interface ReputationRowData {
  key: string;
  question: string;
  answer: YesNoValue;
}

export interface DebtorFormData {
  // أولاً : بيانات الغارم
  source: string;
  caseReceiveDate: string;
  name: string;
  nickname: string;
  gender: string; // ذكر | أنثى
  nationalId: string;
  birthDate: string;
  phone1: string;
  phone2: string;
  phone3Whatsapp: string;
  legalStatus: string; // مسجون | حكم نهائي | حكم متداول | مديون
  governorate: string;
  district: string;
  villageOrNeighborhood: string;
  detailedAddress: string;
  debtReason: string;
  debtDetails: string;
  isSoleBreadwinner: string;
  hasChildren: string;
  caseReceiveDate2: string;

  // ثانيا : البحث الاجتماعى - وصف المنزل
  // نوع العقار
  buildingType_emara: boolean;
  buildingType_block: boolean;
  buildingType_villa: boolean;
  buildingType_slums: boolean;
  buildingType_popularHouse: boolean;
  apartmentFloor: string;
  // نوع السكن
  roomsCount: string;
  housingType_owned: boolean;
  housingType_shared: boolean;
  housingType_oldRent: boolean; // ق.ق
  housingType_newRent: boolean; // ق.ج
  rentAmount: string;

  // وصف لممتلكات الحالة
  assets: AssetRowData[];

  // بيان السمعة و السيرة الذاتيه
  reputation: ReputationRowData[];

  // رأي الباحث ونتائج البحث
  researcherOpinion: string;
  eligibilityResult: EligibilityValue;
}

export interface HouseholdMemberRow {
  index: number; // 1..13
  // القسم الأول (101 - 107)
  q101_name: string;
  q102_relation: string; // 1..7, 98
  q102_other: string;
  q103_age: string;
  q104_gender: '' | '1' | '2'; // 1 ذكر, 2 انثي
  q105_maritalStatus: string; // 1..7
  q106_hasNationalId: '' | '1' | '2'; // 1 نعم, 2 لا
  q107_nationalId: string; // 14 digits

  // القسم الثاني: الحالة التعليمية (201 - 207)
  q201_everAttendedSchool: '' | '1' | '2';
  q202_whyNotAttended: string; // 1..5, 98
  q203_lastCompletedStage: string; // 1..7
  q204_enrolledThisYear: '' | '1' | '2';
  q205_dropoutReason: string; // 1..6, 98
  q206_literacyCertificate: '' | '1' | '2';
  q207_canReadWrite: '' | '1' | '2';

  // القسم الثالث: الحالة الوظيفية (301 - 311)
  q301_isWorking: '' | '1' | '2';
  q302_whyNotWorking: string; // 1..8, 98
  q303_jobCode: string; // 1..15, 98
  q303_jobDetail: string;
  q304_sector: '' | '1' | '2'; // 1 حكومي, 2 خاص
  q305_workNature: '' | '1' | '2' | '3'; // 1 دائم, 2 مؤقت, 3 موسمي
  q306_hasPrivateProject: '' | '1' | '2';
  q307_projectType: string; // 1..10, 98 or text
  q308_hasUnusedSkill: '' | '1' | '2';
  q309_skillType: string; // 1..13, 98 or text
  q310_willingToTrain: '' | '1' | '2';
  q311_desiredTraining: string; // 1..13, 98 or text

  // القسم الرابع: الحالة الصحية (401 - 407)
  q401_healthStatus: '' | '1' | '2' | '3' | '4';
  q402_diseases: string; // multi codes + other
  q402_other: string;
  q403_diseaseTreatmentPlace: string; // 1..5, 98
  q404_disabilities: string; // multi codes + other
  q404_other: string;
  q405_disabilityTreatmentPlace: string; // 1..5, 98
  q406_treatmentCostCoverage: string; // multi codes + other
  q406_other: string;
  q407_foundationNeeds: string; // multi codes + other
  q407_other: string;
}

export interface HouseholdFormData {
  // البيانات التعريفيه
  visitDate: string;
  debtorFullName: string;
  nickname: string;
  genderCode: '' | '1' | '2'; // 1 ذكر, 2 أنثى
  nationalId: string; // 14 digits
  familyMembersCount: string; // 2 digits
  governorate: string;
  governorateCode: string;
  district: string;
  districtCode: string;
  village: string;
  villageCode: string;
  detailedAddress: string;
  phone1: string; // 11 digits
  phone2: string; // 11 digits
  researcherName: string;
  researcherCode: string;
  supervisorName: string;
  supervisorCode: string;
  dataEntryName: string;
  dataEntryCode: string;

  // الأقسام 1 - 4 (13 فرد)
  members: HouseholdMemberRow[];

  // القسم الخامس: وصف المسكن (501 - 507)
  q501_dwellingType: string; // 1,2,3
  q502_tenureType: string; // 1,2,3,98
  q502_other: string;
  q503_roofType: string; // 1,2,3,4
  q504_wallMaterial: string; // 1,2,3,98
  q504_other: string;
  q505_waterConnected: string; // 1,2
  q506_electricityConnected: string; // 1,2
  q507_sewageConnected: string; // 1,2

  // القسم السادس: مصادر الدخل والإنفاق الشهري (601 - 602)
  q601_salaries: string;
  q601_pension: string;
  q601_socialSecurity: string;
  q601_otherLabel: string;
  q601_otherAmount: string;

  q602_food: string;
  q602_education: string;
  q602_medical: string;
  q602_installments: string;
  q602_rent: string;
  q602_otherLabel: string;
  q602_otherAmount: string;

  // القسم السابع: أصول الأسرة (701 - 704)
  q701_hasAgriLand: '' | '1' | '2';
  q702_qirat: string;
  q702_feddan: string;
  q703_hasLivestock: '' | '1' | '2';
  q704_livestockCount: string;

  // القسم الثامن: المساعدات والتكافل الاجتماعي (801 - 805)
  q801_heardFrom: string; // 1..4, 98
  q801_other: string;
  q802_benefitedBefore: '' | '1' | '2';
  q803_benefitedIn: string[]; // أ..س, 98
  q803_medicalDetail: string;
  q803_other: string;
  q804_neededForFamily: string[]; // أ..س, 98
  q804_other: string;
  q805_villageProblems: string[]; // أ..ي, 98
  q805_other: string;
}

export interface OfficeSheetExtras {
  debtAmount: string; // K: مبلغ الدين
  creditorName: string; // L: اسم الدائن
  matchingStatus: string; // M: موقف المطابقه
  officeNotes: string; // Y: ملاحظات المكتب
}

export type ContactStatus =
  | 'جديدة'
  | 'تم التواصل وجاري البحث'
  | 'تم النزول الميداني'
  | 'مكتملة للمراجعة'
  | 'تعذر التواصل';

export const CONTACT_STATUS_OPTIONS: ContactStatus[] = [
  'جديدة',
  'تم التواصل وجاري البحث',
  'تم النزول الميداني',
  'مكتملة للمراجعة',
  'تعذر التواصل',
];

export interface ResearcherProfile {
  id: string;
  name: string;
  email: string;
  code: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CaseDocument {
  id: string;
  ownerId: string;
  serialNumber: number;
  debtorName: string;
  nationalId: string;
  governorate: string;
  eligibility: EligibilityValue;
  assignedToEmail: string;
  assignedToName: string;
  contactStatus: ContactStatus;
  contactedByName: string;
  contactedAt: string;
  contactNotes: string;
  sheetRowValues: string[]; // exactly 26 columns A..Z
  debtorFormJson: string;
  householdFormJson: string;
  googleSheetSynced: boolean;
  googleSheetId: string;
  googleSheetSyncedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SheetSettings {
  ownerId: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTabName: string;
  updatedAt: string;
}

export const DEFAULT_ASSET_ITEMS: Array<{ key: string; label: string }> = [
  { key: 'agri_land', label: 'ارض زراعيه ( مع ذكر المساحة )' },
  { key: 'livestock', label: 'مواشى ( مع ذكر العدد )' },
  { key: 'car', label: 'سيارة' },
  { key: 'tuktuk', label: 'توك توك' },
  { key: 'tricycle', label: 'تروسكل' },
  { key: 'project', label: 'مشروع قائم' },
  { key: 'owned_house', label: 'منزل ملك او اكثر' },
];

export const DEFAULT_REPUTATION_QUESTIONS: Array<{ key: string; question: string }> = [
  { key: 'habitual_borrowing', question: 'هل الحاله معتادة الاقتراض من البنوك و الاشخاص ؟' },
  { key: 'financial_disputes', question: 'هل الحاله لديها خلافات علي اموال مع اشخاص أو جهات داخل المجتمع؟' },
  { key: 'moral_prison', question: 'هل الحاله لديها سابقة سجن اوحبس في قضايا اخلاقيه او مخله بالشرف ؟' },
  { key: 'drugs_history', question: 'هل الحاله لديه سابقه في تناول او بيع المواد المخدره؟' },
  { key: 'paid_guarantor', question: 'هل الحاله اعتادت ان تقوم بضمان الافراد مقابل مبلغ من المال ؟' },
];

export const MARITAL_STATUS_MAP: Record<string, string> = {
  '1': 'متزوج',
  '2': 'أرمل',
  '3': 'مطلق',
  '4': 'منفصل',
  '5': 'أعزب',
  '6': 'كاتب كتابه',
  '7': 'خاطب',
};

export const JOB_CODE_MAP: Record<string, string> = {
  '1': 'عامل يوميه',
  '2': 'عامل معماري',
  '3': 'عامل حرفي',
  '4': 'تاجر',
  '5': 'سائق توكتوك',
  '6': 'سائق',
  '7': 'عامل زراعي',
  '8': 'حارس عقار',
  '9': 'بائع متجول',
  '10': 'موظف',
  '11': 'مدرس',
  '12': 'محاسب',
  '13': 'ممرض',
  '14': 'بقال',
  '15': 'صاحب عمل',
  '98': 'أخرى',
};

export const WHY_NOT_WORKING_MAP: Record<string, string> = {
  '1': 'ما زال صغير',
  '2': 'مريض',
  '3': 'بنت وممنوع تشتغل',
  '4': 'مسن',
  '5': 'مازال بالتعليم',
  '6': 'ربه منزل',
  '7': 'بالمعاش',
  '8': 'مسجون',
  '98': 'أخرى',
};

export function createEmptyDebtorForm(): DebtorFormData {
  return {
    source: '',
    caseReceiveDate: '',
    name: '',
    nickname: '',
    gender: '',
    nationalId: '',
    birthDate: '',
    phone1: '',
    phone2: '',
    phone3Whatsapp: '',
    legalStatus: '',
    governorate: '',
    district: '',
    villageOrNeighborhood: '',
    detailedAddress: '',
    debtReason: '',
    debtDetails: '',
    isSoleBreadwinner: '',
    hasChildren: '',
    caseReceiveDate2: '',
    buildingType_emara: false,
    buildingType_block: false,
    buildingType_villa: false,
    buildingType_slums: false,
    buildingType_popularHouse: false,
    apartmentFloor: '',
    roomsCount: '',
    housingType_owned: false,
    housingType_shared: false,
    housingType_oldRent: false,
    housingType_newRent: false,
    rentAmount: '',
    assets: DEFAULT_ASSET_ITEMS.map((item) => ({
      key: item.key,
      label: item.label,
      hasAsset: '',
      condition: '',
      extra1: '',
      extra2: '',
      extra3: '',
    })),
    reputation: DEFAULT_REPUTATION_QUESTIONS.map((q) => ({
      key: q.key,
      question: q.question,
      answer: '',
    })),
    researcherOpinion: '',
    eligibilityResult: '',
  };
}

export function createEmptyMemberRow(index: number): HouseholdMemberRow {
  return {
    index,
    q101_name: '',
    q102_relation: '',
    q102_other: '',
    q103_age: '',
    q104_gender: '',
    q105_maritalStatus: '',
    q106_hasNationalId: '',
    q107_nationalId: '',
    q201_everAttendedSchool: '',
    q202_whyNotAttended: '',
    q203_lastCompletedStage: '',
    q204_enrolledThisYear: '',
    q205_dropoutReason: '',
    q206_literacyCertificate: '',
    q207_canReadWrite: '',
    q301_isWorking: '',
    q302_whyNotWorking: '',
    q303_jobCode: '',
    q303_jobDetail: '',
    q304_sector: '',
    q305_workNature: '',
    q306_hasPrivateProject: '',
    q307_projectType: '',
    q308_hasUnusedSkill: '',
    q309_skillType: '',
    q310_willingToTrain: '',
    q311_desiredTraining: '',
    q401_healthStatus: '',
    q402_diseases: '',
    q402_other: '',
    q403_diseaseTreatmentPlace: '',
    q404_disabilities: '',
    q404_other: '',
    q405_disabilityTreatmentPlace: '',
    q406_treatmentCostCoverage: '',
    q406_other: '',
    q407_foundationNeeds: '',
    q407_other: '',
  };
}

export function createEmptyHouseholdForm(): HouseholdFormData {
  return {
    visitDate: '',
    debtorFullName: '',
    nickname: '',
    genderCode: '',
    nationalId: '',
    familyMembersCount: '',
    governorate: '',
    governorateCode: '',
    district: '',
    districtCode: '',
    village: '',
    villageCode: '',
    detailedAddress: '',
    phone1: '',
    phone2: '',
    researcherName: '',
    researcherCode: '',
    supervisorName: '',
    supervisorCode: '',
    dataEntryName: '',
    dataEntryCode: '',
    members: Array.from({ length: 13 }, (_, i) => createEmptyMemberRow(i + 1)),
    q501_dwellingType: '',
    q502_tenureType: '',
    q502_other: '',
    q503_roofType: '',
    q504_wallMaterial: '',
    q504_other: '',
    q505_waterConnected: '',
    q506_electricityConnected: '',
    q507_sewageConnected: '',
    q601_salaries: '',
    q601_pension: '',
    q601_socialSecurity: '',
    q601_otherLabel: '',
    q601_otherAmount: '',
    q602_food: '',
    q602_education: '',
    q602_medical: '',
    q602_installments: '',
    q602_rent: '',
    q602_otherLabel: '',
    q602_otherAmount: '',
    q701_hasAgriLand: '',
    q702_qirat: '',
    q702_feddan: '',
    q703_hasLivestock: '',
    q704_livestockCount: '',
    q801_heardFrom: '',
    q801_other: '',
    q802_benefitedBefore: '',
    q803_benefitedIn: [],
    q803_medicalDetail: '',
    q803_other: '',
    q804_neededForFamily: [],
    q804_other: '',
    q805_villageProblems: [],
    q805_other: '',
  };
}

export function createEmptyOfficeExtras(): OfficeSheetExtras {
  return {
    debtAmount: '',
    creditorName: '',
    matchingStatus: '',
    officeNotes: '',
  };
}

export function toNumber(val: string): number {
  const cleaned = String(val || '').replace(/[^\d.]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Extracts formatted birth date (DD / MM / YYYY) from an Egyptian National ID.
 * Format: C YY MM DD ... where C=2 (1900s) or C=3 (2000s).
 */
export function extractBirthDateFromNationalId(raw: string): string | null {
  const normalized = String(raw || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s-]+/g, '');
  if (!/^[23]\d{6,13}$/.test(normalized)) return null;

  const century = normalized[0] === '2' ? 1900 : 2000;
  const year = century + parseInt(normalized.slice(1, 3), 10);
  const month = parseInt(normalized.slice(3, 5), 10);
  const day = parseInt(normalized.slice(5, 7), 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  if (date > new Date()) return null;

  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return `${dd} / ${mm} / ${year}`;
}

/**
 * Computes full completed years of age from an Egyptian National ID.
 */
export function extractAgeFromNationalId(raw: string): string | null {
  const normalized = String(raw || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s-]+/g, '');
  if (!/^[23]\d{6,13}$/.test(normalized)) return null;

  const century = normalized[0] === '2' ? 1900 : 2000;
  const year = century + parseInt(normalized.slice(1, 3), 10);
  const month = parseInt(normalized.slice(3, 5), 10);
  const day = parseInt(normalized.slice(5, 7), 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return null;
  }

  const today = new Date();
  if (birth > today) return null;

  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  if (age < 0 || age > 99) return null;
  return String(age);
}

export function computeTotalIncome(h: HouseholdFormData): number {
  return (
    toNumber(h.q601_salaries) +
    toNumber(h.q601_pension) +
    toNumber(h.q601_socialSecurity) +
    toNumber(h.q601_otherAmount)
  );
}

export function computeTotalExpense(h: HouseholdFormData): number {
  return (
    toNumber(h.q602_food) +
    toNumber(h.q602_education) +
    toNumber(h.q602_medical) +
    toNumber(h.q602_installments) +
    toNumber(h.q602_rent) +
    toNumber(h.q602_otherAmount)
  );
}

/**
 * Builds the exact 26-column row (A-Z) matching شيت_تفريغ_الغارمين_(_فاضى_).xlsx
 */
export function buildSheetRowValues(
  serialNumber: number,
  debtor: DebtorFormData,
  household: HouseholdFormData,
  extras: OfficeSheetExtras
): string[] {
  const debtorName = (debtor.name || household.debtorFullName || '').trim();
  const nationalId = (debtor.nationalId || household.nationalId || '').trim();
  const gender =
    debtor.gender ||
    (household.genderCode === '1' ? 'ذكر' : household.genderCode === '2' ? 'أنثى' : '');
  const phone1 = (debtor.phone1 || household.phone1 || '').trim();
  const phone2 = (debtor.phone2 || household.phone2 || '').trim();
  const governorate = (debtor.governorate || household.governorate || '').trim();
  const district = (debtor.district || household.district || '').trim();
  const fieldResearchDate = (household.visitDate || debtor.caseReceiveDate || '').trim();

  // Locate head of household / debtor row (member 1 or matching nationalId/name)
  const headRow =
    household.members.find(
      (m) =>
        (nationalId && m.q107_nationalId.trim() === nationalId) ||
        (debtorName && m.q101_name.trim() === debtorName)
    ) || household.members[0];

  // Locate spouse row (relation code '2')
  const spouseRow = household.members.find((m) => m.q102_relation.trim() === '2');

  const maritalStatus = headRow?.q105_maritalStatus
    ? MARITAL_STATUS_MAP[headRow.q105_maritalStatus.trim()] || headRow.q105_maritalStatus
    : '';

  const filledMembersCount = household.members.filter((m) => m.q101_name.trim() !== '').length;
  const familyCount =
    household.familyMembersCount.trim() || (filledMembersCount > 0 ? String(filledMembersCount) : '');

  // Job description (R)
  let jobDescription = '';
  if (headRow) {
    if (headRow.q301_isWorking === '1') {
      const codeLabel = JOB_CODE_MAP[headRow.q303_jobCode.trim()] || headRow.q303_jobCode.trim();
      jobDescription = [codeLabel, headRow.q303_jobDetail.trim()].filter(Boolean).join(' - ');
    } else if (headRow.q301_isWorking === '2') {
      const reason = WHY_NOT_WORKING_MAP[headRow.q302_whyNotWorking.trim()] || headRow.q302_whyNotWorking.trim();
      jobDescription = reason ? `لا يعمل (${reason})` : 'لا يعمل';
    } else if (headRow.q303_jobDetail.trim()) {
      jobDescription = headRow.q303_jobDetail.trim();
    }
  }

  // Has project? (S)
  const projectAsset = debtor.assets.find((a) => a.key === 'project');
  let hasProject = '';
  if (headRow?.q306_hasPrivateProject === '1') hasProject = 'نعم';
  else if (headRow?.q306_hasPrivateProject === '2') hasProject = 'لا';
  else if (projectAsset?.hasAsset) hasProject = projectAsset.hasAsset;

  // Health status (T)
  let healthStatus = '';
  if (headRow?.q401_healthStatus === '1') healthStatus = 'غير مريض';
  else if (
    headRow?.q401_healthStatus === '2' ||
    headRow?.q401_healthStatus === '3' ||
    headRow?.q401_healthStatus === '4'
  ) {
    healthStatus = 'مريض';
  }

  const totalIncome = computeTotalIncome(household);
  const totalExpense = computeTotalExpense(household);

  const debtDescription = [debtor.debtReason.trim(), debtor.debtDetails.trim()]
    .filter(Boolean)
    .join(' - ');

  const officeNotes = (extras.officeNotes || debtor.researcherOpinion || '').trim();
  const researcherName = household.researcherName.trim();

  return [
    String(serialNumber), // A: م
    fieldResearchDate, // B: تاريخ البحث الميداني
    debtorName, // C: اسم الغارم
    nationalId, // D: الرقم القومي
    gender, // E: النوع (ذكر/انثي)
    phone1, // F: رقم 1
    phone2, // G: رقم 2
    governorate, // H: المحافظه
    district, // I: المركز
    debtor.legalStatus.trim(), // J: الموقف القانوني
    extras.debtAmount.trim(), // K: مبلغ الدين
    extras.creditorName.trim(), // L: اسم الدائن
    extras.matchingStatus.trim(), // M: موقف المطابقه
    maritalStatus, // N: الحاله الاجتماعيه
    familyCount, // O: عدد افراد الاسره
    spouseRow?.q101_name.trim() || '', // P: اسم الزوج/الزوجه
    spouseRow?.q107_nationalId.trim() || '', // Q: الرقم القومي (للزوج/الزوجه)
    jobDescription, // R: تذكر الوظيفه
    hasProject, // S: هل الغارم لديه مشروع؟(نعم/لا)
    healthStatus, // T: الغارم (مريض /غير مريض)
    totalIncome > 0 ? String(totalIncome) : '', // U: اجمالي الدخل
    totalExpense > 0 ? String(totalExpense) : '', // V: اجمالي الانفاق
    debtor.eligibilityResult, // W: يستحق/لايستحق
    debtDescription, // X: وصف الغرم
    officeNotes, // Y: ملاحظات المكتب
    researcherName, // Z: اسم الباحث
  ];
}
