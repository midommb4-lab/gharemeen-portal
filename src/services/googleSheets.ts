import { fetchWorkspaceApi } from './googleAuth';

export const VOLUNTEER_SPREADSHEET_ID = '1YLDVUl7Edx9NU1FDR9XdRlMjSHnH3cWofXEsz4Mb3fU';

export const DEFAULT_SPREADSHEET_ID =
  import.meta.env?.VITE_DEFAULT_SPREADSHEET_ID || VOLUNTEER_SPREADSHEET_ID;

export const DEFAULT_SPREADSHEET_TITLE = 'شيت تفريغ الغارمين — شيت المتطوعين';
export const DEFAULT_SHEET_TAB = import.meta.env?.VITE_DEFAULT_SHEET_TAB || 'شيت تفريغ الغارمين';

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}

export function getSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;
}

/**
 * Spreadsheet formula-injection guard (CSV/Excel injection).
 * Any text starting with = + - @ (or tab/CR) that is not a plain number is prefixed
 * with an apostrophe so Sheets/Excel treat it as literal text, never as a formula.
 */
export function neutralizeFormula(cell: unknown): string {
  const str = String(cell ?? '');
  if (/^[=+\-@\t\r]/.test(str) && !/^[+-]?\d+([.,]\d+)?$/.test(str.trim())) {
    return `'${str}`;
  }
  return str;
}

export async function getSpreadsheetMeta(
  spreadsheetId: string,
  interactive = true
): Promise<{ title: string; firstTabTitle: string }> {
  const id = encodeURIComponent(spreadsheetId);
  const meta = await fetchWorkspaceApi<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=properties.title,sheets.properties.title`,
    {},
    { interactive }
  );
  return {
    title: meta.properties?.title || DEFAULT_SPREADSHEET_TITLE,
    firstTabTitle: meta.sheets?.[0]?.properties?.title || DEFAULT_SHEET_TAB,
  };
}

export async function appendRowsToGoogleSheet(
  spreadsheetId: string,
  rows: string[][],
  preferredTabName?: string
): Promise<{ updatedRange: string; tabTitle: string }> {
  const id = encodeURIComponent(spreadsheetId);
  const meta = await getSpreadsheetMeta(spreadsheetId, true);
  const tabTitle = preferredTabName?.trim() || meta.firstTabTitle;
  const escapedTab = tabTitle.replace(/'/g, "''");
  const range = `'${escapedTab}'!A4:Z4`;

  const res = await fetchWorkspaceApi<{
    updates?: { updatedRange?: string };
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(
      range
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: rows.map((r) => r.map(neutralizeFormula)),
      }),
    },
    { interactive: true }
  );

  return {
    updatedRange: res.updates?.updatedRange || range,
    tabTitle,
  };
}

export async function readSheetDataRows(
  spreadsheetId: string,
  preferredTabName?: string
): Promise<string[][]> {
  const id = encodeURIComponent(spreadsheetId);
  const meta = await getSpreadsheetMeta(spreadsheetId, true);
  const tabTitle = preferredTabName?.trim() || meta.firstTabTitle;
  const escapedTab = tabTitle.replace(/'/g, "''");
  const range = `'${escapedTab}'!A4:Z500`;

  const res = await fetchWorkspaceApi<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(range)}`,
    {},
    { interactive: true }
  );
  return res.values || [];
}

/**
 * Generates an Excel-compatible UTF-8 BOM CSV backup matching the exact 26 columns.
 */
export function exportRowsToCsvDownload(rows: string[][], filename = 'شيت_تفريغ_الغارمين.csv'): void {
  const headers = [
    'م',
    'تاريخ البحث الميداني',
    'اسم الغارم',
    'الرقم القومي',
    'النوع (ذكر/انثي)',
    'رقم تليفون الغارم - رقم 1',
    'رقم تليفون الغارم - رقم 2',
    'المحافظه',
    'المركز',
    'الموقف القانوني (مسجون/حكم نهائي/حكم متداول/مديون)',
    'مبلغ الدين',
    'اسم الدائن',
    'موقف المطابقه',
    'الحاله الاجتماعيه',
    'عدد افراد الاسره',
    'اسم الزوج/الزوجه',
    'الرقم القومي للزوج/الزوجه',
    'الحاله الوظيفيه - تذكر الوظيفه',
    'هل الغارم لديه مشروع؟(نعم/لا)',
    'الحاله الصحيه - الغارم (مريض/غير مريض)',
    'اجمالي الدخل',
    'اجمالي الانفاق',
    'موقف الاستحقاق (يستحق/لايستحق)',
    'وصف الغرم',
    'ملاحظات المكتب',
    'اسم الباحث',
  ];

  const escapeCsv = (cell: string) => {
    const str = neutralizeFormula(cell);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + lines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
