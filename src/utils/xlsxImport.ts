import { unzipSync, strFromU8 } from 'fflate';
import {
  buildSheetRowValues,
  createEmptyDebtorForm,
  createEmptyHouseholdForm,
  createEmptyOfficeExtras,
  extractAgeFromNationalId,
  extractBirthDateFromNationalId,
  type CaseDocument,
  type EligibilityValue,
} from '../types/forms';
import { normalizeArabicLoose } from './requiredDocs';

export interface ParsedExcelCaseRow {
  serialNumber: number;
  fieldResearchDate: string;
  debtorName: string;
  nationalId: string;
  gender: string;
  phone1: string;
  phone2: string;
  governorate: string;
  district: string;
  legalStatus: string;
  debtAmount: string;
  creditorName: string;
  matchingStatus: string;
  maritalStatus: string;
  familyMembersCount: string;
  spouseName: string;
  spouseNationalId: string;
  jobDescription: string;
  hasProject: string;
  healthStatus: string;
  totalIncome: string;
  totalExpense: string;
  eligibility: EligibilityValue;
  debtDescription: string;
  officeNotes: string;
  researcherName: string;
}

function normalizeDigits(raw: string): string {
  return String(raw || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function normalizePhone(raw: string): string {
  const cleaned = normalizeDigits(raw).replace(/\s+/g, '');
  if (/^1[0125]\d{8}$/.test(cleaned)) {
    return `0${cleaned}`;
  }
  return cleaned;
}

function normalizeEligibility(raw: string): EligibilityValue {
  const norm = normalizeArabicLoose(raw);
  if (norm.includes('لايستحق') || norm.includes('لا يستحق')) return 'لا يستحق';
  if (norm.includes('يستحق')) return 'يستحق';
  return '';
}

function mapMaritalCode(raw: string): string {
  const norm = normalizeArabicLoose(raw);
  if (norm.includes('متزوج')) return '1';
  if (norm.includes('ارمل')) return '2';
  if (norm.includes('مطلق')) return '3';
  if (norm.includes('منفصل')) return '4';
  if (norm.includes('اعزب') || norm.includes('انسه')) return '5';
  if (norm.includes('كاتب')) return '6';
  if (norm.includes('خاطب')) return '7';
  return '';
}

function colLettersToIndex(col: string): number {
  let res = 0;
  for (let i = 0; i < col.length; i++) {
    res = res * 26 + (col.charCodeAt(i) - 64);
  }
  return res - 1;
}

export function parseXlsxBuffer(buf: Uint8Array): ParsedExcelCaseRow[] {
  const files = unzipSync(buf);
  const parser = new DOMParser();

  // 1) Shared strings
  const sst: string[] = [];
  if (files['xl/sharedStrings.xml']) {
    const doc = parser.parseFromString(strFromU8(files['xl/sharedStrings.xml']), 'text/xml');
    const siList = Array.from(doc.getElementsByTagName('si'));
    for (const si of siList) {
      const tNodes = Array.from(si.getElementsByTagName('t'));
      sst.push(tNodes.map((t) => t.textContent || '').join(''));
    }
  }

  // 2) Locate first worksheet path
  let sheetPath = 'xl/worksheets/sheet1.xml';
  if (!files[sheetPath]) {
    const found = Object.keys(files).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k));
    if (!found) throw new Error('تعذر العثور على جدول البيانات داخل ملف Excel.');
    sheetPath = found;
  }

  const sheetDoc = parser.parseFromString(strFromU8(files[sheetPath]), 'text/xml');
  const rowEls = Array.from(sheetDoc.getElementsByTagName('row'));

  const parsedRows: ParsedExcelCaseRow[] = [];

  for (const rowEl of rowEls) {
    const rNum = parseInt(rowEl.getAttribute('r') || '0', 10);
    // Rows 1..3 are merged headers in the 26-column template
    if (rNum > 0 && rNum <= 3) continue;

    const cols: string[] = Array(26).fill('');
    const cEls = Array.from(rowEl.getElementsByTagName('c'));
    for (const cEl of cEls) {
      const ref = cEl.getAttribute('r') || '';
      const letters = ref.replace(/\d+/g, '').toUpperCase();
      if (!letters) continue;
      const idx = colLettersToIndex(letters);
      if (idx < 0 || idx >= 26) continue;

      const t = cEl.getAttribute('t') || '';
      let val = '';
      if (t === 's') {
        const vNode = cEl.getElementsByTagName('v')[0];
        if (vNode?.textContent) val = sst[parseInt(vNode.textContent, 10)] || '';
      } else if (t === 'inlineStr') {
        val = Array.from(cEl.getElementsByTagName('t'))
          .map((n) => n.textContent || '')
          .join('');
      } else {
        const vNode = cEl.getElementsByTagName('v')[0];
        if (vNode?.textContent) val = vNode.textContent;
      }
      cols[idx] = String(val || '').trim();
    }

    const debtorName = cols[2];
    if (!debtorName) continue;
    // Skip accidental header lines if file starts at different row
    if (normalizeArabicLoose(debtorName) === 'اسم الغارم') continue;

    const serialParsed = parseInt(normalizeDigits(cols[0]), 10);
    parsedRows.push({
      serialNumber: Number.isFinite(serialParsed) && serialParsed > 0 ? serialParsed : parsedRows.length + 1,
      fieldResearchDate: cols[1],
      debtorName,
      nationalId: normalizeDigits(cols[3]).replace(/\s+/g, ''),
      gender: cols[4],
      phone1: normalizePhone(cols[5]),
      phone2: normalizePhone(cols[6]),
      governorate: cols[7],
      district: cols[8],
      legalStatus: cols[9],
      debtAmount: normalizeDigits(cols[10]),
      creditorName: cols[11],
      matchingStatus: cols[12],
      maritalStatus: cols[13],
      familyMembersCount: normalizeDigits(cols[14]),
      spouseName: cols[15],
      spouseNationalId: normalizeDigits(cols[16]).replace(/\s+/g, ''),
      jobDescription: cols[17],
      hasProject: cols[18],
      healthStatus: cols[19],
      totalIncome: normalizeDigits(cols[20]),
      totalExpense: normalizeDigits(cols[21]),
      eligibility: normalizeEligibility(cols[22]),
      debtDescription: cols[23],
      officeNotes: cols[24],
      researcherName: cols[25],
    });
  }

  return parsedRows;
}

export function excelRowToCasePayload(
  row: ParsedExcelCaseRow,
  opts: {
    ownerId: string;
    serialNumber: number;
    assignedToEmail: string;
    assignedToName: string;
    spreadsheetId: string;
  }
): Omit<CaseDocument, 'id'> {
  const now = new Date().toISOString();
  const nid14 = row.nationalId.slice(0, 14);
  const autoBirth = extractBirthDateFromNationalId(nid14) || '';
  const autoAge = extractAgeFromNationalId(nid14) || '';

  const dForm = createEmptyDebtorForm();
  dForm.name = row.debtorName;
  dForm.caseReceiveDate = row.fieldResearchDate;
  dForm.nationalId = nid14;
  dForm.birthDate = autoBirth;
  dForm.gender = row.gender.includes('نث') ? 'أنثى' : row.gender ? 'ذكر' : '';
  dForm.phone1 = row.phone1;
  dForm.phone2 = row.phone2;
  dForm.governorate = row.governorate;
  dForm.district = row.district;
  dForm.legalStatus = row.legalStatus;
  dForm.debtDetails = row.debtDescription;
  dForm.researcherOpinion = row.officeNotes || row.debtDescription;
  dForm.eligibilityResult = row.eligibility;

  const projectNorm = normalizeArabicLoose(row.hasProject);
  const projectAsset = dForm.assets.find((a) => a.key === 'project');
  if (projectAsset) {
    projectAsset.hasAsset = projectNorm === 'نعم' ? 'نعم' : projectNorm === 'لا' ? 'لا' : '';
  }

  const hForm = createEmptyHouseholdForm();
  hForm.visitDate = row.fieldResearchDate;
  hForm.debtorFullName = row.debtorName;
  hForm.genderCode = dForm.gender === 'ذكر' ? '1' : dForm.gender === 'أنثى' ? '2' : '';
  hForm.nationalId = nid14;
  hForm.familyMembersCount = row.familyMembersCount;
  hForm.governorate = row.governorate;
  hForm.district = row.district;
  hForm.phone1 = row.phone1;
  hForm.phone2 = row.phone2;
  hForm.researcherName = row.researcherName || opts.assignedToName;

  // Populate Member 1 (الغارم نفسه)
  const maritalCode = mapMaritalCode(row.maritalStatus);
  const jobNorm = normalizeArabicLoose(row.jobDescription);
  const healthNorm = normalizeArabicLoose(row.healthStatus);

  hForm.members[0] = {
    ...hForm.members[0],
    q101_name: row.debtorName,
    q102_relation: '1',
    q103_age: autoAge,
    q104_gender: hForm.genderCode,
    q105_maritalStatus: maritalCode,
    q106_hasNationalId: nid14 ? '1' : '',
    q107_nationalId: nid14,
    q301_isWorking: jobNorm.includes('لا يعمل') || jobNorm.includes('لايعمل') ? '2' : jobNorm ? '1' : '',
    q303_jobCode: jobNorm.includes('يوميه') ? '1' : '',
    q303_jobDetail:
      jobNorm.includes('لا يعمل') || jobNorm.includes('لايعمل') ? '' : row.jobDescription,
    q306_hasPrivateProject: projectNorm === 'نعم' ? '1' : projectNorm === 'لا' ? '2' : '',
    q401_healthStatus:
      healthNorm === 'مريض' ? '2' : healthNorm.includes('غير مريض') || healthNorm === 'لا' ? '1' : '',
  };

  // Populate Member 2 (الزوج / الزوجة) if present
  if (row.spouseName || row.spouseNationalId) {
    const spNid = row.spouseNationalId.slice(0, 14);
    const spAge = extractAgeFromNationalId(spNid) || '';
    const spGender = hForm.genderCode === '1' ? '2' : hForm.genderCode === '2' ? '1' : '';
    hForm.members[1] = {
      ...hForm.members[1],
      q101_name: row.spouseName,
      q102_relation: '2',
      q103_age: spAge,
      q104_gender: spGender,
      q105_maritalStatus: '1',
      q106_hasNationalId: spNid ? '1' : '',
      q107_nationalId: spNid,
    };
  }

  // Fill Income & Expense summary in Section 6 so totals match
  if (row.totalIncome) {
    hForm.q601_otherLabel = 'إجمالي الدخل';
    hForm.q601_otherAmount = row.totalIncome;
  }
  if (row.totalExpense) {
    hForm.q602_otherLabel = 'إجمالي الإنفاق';
    hForm.q602_otherAmount = row.totalExpense;
  }

  const extras = createEmptyOfficeExtras();
  extras.debtAmount = row.debtAmount;
  extras.creditorName = row.creditorName;
  extras.matchingStatus = row.matchingStatus;
  extras.officeNotes = row.officeNotes;

  const builtRow = buildSheetRowValues(opts.serialNumber, dForm, hForm, extras);
  // Preserve exact Excel columns where form maps subtly differently (e.g. R raw job text, T raw health)
  if (row.maritalStatus && !builtRow[13]) builtRow[13] = row.maritalStatus;
  if (row.jobDescription && !builtRow[17]) builtRow[17] = row.jobDescription;
  if (row.healthStatus && !builtRow[19]) builtRow[19] = row.healthStatus;
  if (row.fieldResearchDate && !builtRow[1]) builtRow[1] = row.fieldResearchDate;

  return {
    ownerId: opts.ownerId,
    serialNumber: opts.serialNumber,
    debtorName: row.debtorName.slice(0, 160),
    nationalId: row.nationalId.slice(0, 32),
    governorate: row.governorate.slice(0, 80),
    eligibility: row.eligibility,
    assignedToEmail: opts.assignedToEmail.trim().toLowerCase().slice(0, 160),
    assignedToName: opts.assignedToName.slice(0, 120),
    contactStatus: 'جديدة',
    contactedByName: '',
    contactedAt: '',
    contactNotes: '',
    sheetRowValues: builtRow.map((v) => String(v ?? '').slice(0, 500)),
    debtorFormJson: JSON.stringify(dForm),
    householdFormJson: JSON.stringify(hForm),
    googleSheetSynced: false,
    googleSheetId: opts.spreadsheetId,
    googleSheetSyncedAt: '',
    createdAt: now,
    updatedAt: now,
  };
}
