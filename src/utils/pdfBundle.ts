import { PDFDocument, rgb } from 'pdf-lib';
import {
  computeTotalExpense,
  computeTotalIncome,
  type CaseDocument,
  type DebtorFormData,
  type HouseholdFormData,
} from '../types/forms';
import { base64ToUint8, uint8ToBase64 } from './docStorage';
import type {
  CaseDocCategory,
  LocalDocumentAttachment,
  RequiredDocumentItem,
} from './requiredDocs';

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const CANVAS_W = 1240; // ~150 DPI A4
const CANVAS_H = 1754;

export const PDF_CHUNK_CHARS = 450_000; // ~337 KB binary per Firestore doc (safely < 1 MiB)
export const MAX_PDF_CHUNKS = 24; // ~8 MB max combined PDF

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['—'];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function makeCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  canvas.dir = 'rtl';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.direction = 'rtl';
  return { canvas, ctx };
}

function renderCoverCanvas(params: {
  caseDoc: CaseDocument;
  category: CaseDocCategory;
  debtor: DebtorFormData;
  household: HouseholdFormData;
  items: RequiredDocumentItem[];
  attachments: Record<string, LocalDocumentAttachment>;
  sentByName: string;
}): HTMLCanvasElement {
  const { caseDoc, category, debtor, household, items, attachments, sentByName } = params;
  const { canvas, ctx } = makeCanvas();

  // Outer border
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, CANVAS_W - 72, CANVAS_H - 72);

  // Top Header Box
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(36, 36, CANVAS_W - 72, 130);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 36px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillText('ملف حالة غارم — مستندات مكتملة للمراجعة', CANVAS_W / 2, 92);

  ctx.font = '600 22px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(
    category === 'health_insurance'
      ? 'تصنيف الحالة: تأمين صحي'
      : 'تصنيف الحالة: غارم / حكم / دين قضائي',
    CANVAS_W / 2,
    138
  );

  // Metadata Box
  let y = 210;
  const boxX = 64;
  const boxW = CANVAS_W - 128;

  const infoRows: Array<[string, string, string, string]> = [
    ['رقم الحالة:', `#${caseDoc.serialNumber}`, 'اسم الغارم:', caseDoc.debtorName || '—'],
    ['الرقم القومي:', caseDoc.nationalId || '—', 'تاريخ الميلاد:', debtor.birthDate || '—'],
    ['رقم الهاتف 1:', caseDoc.sheetRowValues[5] || '—', 'رقم الهاتف 2:', caseDoc.sheetRowValues[6] || '—'],
    ['المحافظة / المركز:', `${caseDoc.governorate || '—'} - ${caseDoc.sheetRowValues[8] || ''}`, 'الموقف القانوني:', caseDoc.sheetRowValues[9] || '—'],
    ['مبلغ الدين:', `${caseDoc.sheetRowValues[10] || '—'} جنيه`, 'اسم الدائن:', caseDoc.sheetRowValues[11] || '—'],
    ['الحالة الاجتماعية:', caseDoc.sheetRowValues[13] || '—', 'عدد أفراد الأسرة:', caseDoc.sheetRowValues[14] || '1'],
    ['إجمالي الدخل:', `${computeTotalIncome(household) || caseDoc.sheetRowValues[20] || '0'} جنيه`, 'إجمالي الإنفاق:', `${computeTotalExpense(household) || caseDoc.sheetRowValues[21] || '0'} جنيه`],
    ['موقف الاستحقاق:', caseDoc.eligibility || caseDoc.sheetRowValues[22] || '—', 'اسم الباحث:', sentByName || household.researcherName || '—'],
  ];

  ctx.textAlign = 'right';
  const rowH = 54;
  ctx.lineWidth = 1.5;

  for (const [l1, v1, l2, v2] of infoRows) {
    ctx.strokeStyle = '#94a3b8';
    ctx.strokeRect(boxX, y, boxW, rowH);
    // Middle vertical divider
    ctx.beginPath();
    ctx.moveTo(CANVAS_W / 2, y);
    ctx.lineTo(CANVAS_W / 2, y + rowH);
    ctx.stroke();

    // Right half (RTL column 1)
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(boxX + boxW - 210, y + 1, 209, rowH - 2);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(l1, boxX + boxW - 14, y + 34);
    ctx.font = '600 20px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(v1.slice(0, 32), boxX + boxW - 225, y + 34);

    // Left half (RTL column 2)
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(CANVAS_W / 2 - 210, y + 1, 209, rowH - 2);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(l2, CANVAS_W / 2 - 14, y + 34);
    ctx.font = '600 20px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(v2.slice(0, 32), CANVAS_W / 2 - 225, y + 34);

    y += rowH;
  }

  // Checklist Title
  y += 46;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillText('فهرس المستندات المرفقة والمكتملة في هذا الملف:', boxX + boxW, y);
  y += 20;

  // Table header
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(boxX, y, boxW, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillText('م', boxX + boxW - 25, y + 30);
  ctx.fillText('المستند المطلوب', boxX + boxW - 85, y + 30);
  ctx.fillText('الحالة / عدد الصفحات', boxX + 270, y + 30);
  y += 46;

  items.forEach((item, idx) => {
    if (y > CANVAS_H - 130) return;
    const att = attachments[item.docKey];
    const rh = 46;
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    ctx.fillRect(boxX, y, boxW, rh);
    ctx.strokeStyle = '#cbd5e1';
    ctx.strokeRect(boxX, y, boxW, rh);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 19px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(String(idx + 1), boxX + boxW - 25, y + 30);
    ctx.fillText(item.title.slice(0, 48), boxX + boxW - 85, y + 30);

    ctx.fillStyle = '#047857';
    ctx.font = 'bold 18px Cairo, Tajawal, Arial, sans-serif';
    const statusLabel =
      att?.mimeType === 'application/x-app-form'
        ? 'مرفق من استمارة النظام ✓'
        : `مكتمل (${att?.pageCount || 1} صفحة) ✓`;
    ctx.fillText(statusLabel, boxX + 270, y + 30);
    y += rh;
  });

  // Footer
  ctx.fillStyle = '#475569';
  ctx.textAlign = 'center';
  ctx.font = '600 18px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillText(
    `تاريخ التجميع والإرسال للمديرة: ${new Date().toLocaleString('ar-EG')} — منظومة استمارات وتفريغ الغارمين`,
    CANVAS_W / 2,
    CANVAS_H - 64
  );

  return canvas;
}

function renderSocialResearchCanvas(params: {
  caseDoc: CaseDocument;
  debtor: DebtorFormData;
  household: HouseholdFormData;
}): HTMLCanvasElement {
  const { caseDoc, debtor, household } = params;
  const { canvas, ctx } = makeCanvas();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, CANVAS_W - 72, CANVAS_H - 72);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(36, 36, CANVAS_W - 72, 90);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillText('البحث الإجتماعى — بيانات الغارم والأسرة المعيشية', CANVAS_W / 2, 92);

  const xRight = CANVAS_W - 64;
  const maxW = CANVAS_W - 128;
  let y = 175;
  ctx.textAlign = 'right';

  const drawLine = (label: string, val: string) => {
    if (y > CANVAS_H - 95) return;
    ctx.font = 'bold 21px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillStyle = '#0f172a';
    const full = `${label} ${val || '—'}`;
    for (const line of wrapArabicLines(ctx, full, maxW)) {
      if (y > CANVAS_H - 95) break;
      ctx.fillText(line, xRight, y);
      y += 34;
    }
    y += 6;
  };

  drawLine('اسم الغارم:', caseDoc.debtorName);
  drawLine('الرقم القومي:', caseDoc.nationalId);
  drawLine('العنوان التفصيلي:', debtor.detailedAddress || household.detailedAddress);
  drawLine('الموقف القانوني والدائن:', `${caseDoc.sheetRowValues[9]} — ${caseDoc.sheetRowValues[11]} (${caseDoc.sheetRowValues[10]} جنيه)`);
  drawLine('الحالة الاجتماعية وعدد الأفراد:', `${caseDoc.sheetRowValues[13]} — ${caseDoc.sheetRowValues[14]} أفراد`);
  drawLine('الزوج/الزوجة:', `${caseDoc.sheetRowValues[15] || '—'} (${caseDoc.sheetRowValues[16] || '—'})`);
  drawLine('الحالة الوظيفية والمشروع:', `${caseDoc.sheetRowValues[17] || '—'} | مشروع: ${caseDoc.sheetRowValues[18] || '—'}`);
  drawLine('الحالة الصحية:', caseDoc.sheetRowValues[19] || '—');
  drawLine('الدخل والإنفاق الشهري:', `الدخل: ${caseDoc.sheetRowValues[20] || '0'} ج | الإنفاق: ${caseDoc.sheetRowValues[21] || '0'} ج`);
  drawLine('وصف الغرم وتفاصيل البحث:', debtor.debtDetails || caseDoc.sheetRowValues[23]);
  drawLine('رأي الباحث / ملاحظات المكتب:', debtor.researcherOpinion || caseDoc.sheetRowValues[24]);
  drawLine('نتيجة الاستحقاق:', `${caseDoc.eligibility || caseDoc.sheetRowValues[22] || '—'} — الباحث: ${household.researcherName || caseDoc.assignedToName || '—'}`);

  return canvas;
}

function renderBannerHeaderCanvas(title: string, subtitle: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = 110;
  canvas.dir = 'rtl';
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, CANVAS_W, 110);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillText(title, CANVAS_W - 40, 50);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 20px Cairo, Tajawal, Arial, sans-serif';
  ctx.fillText(subtitle, CANVAS_W - 40, 86);
  return canvas;
}

async function canvasToPdfJpegBytes(canvas: HTMLCanvasElement, quality = 0.86): Promise<Uint8Array> {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return base64ToUint8(dataUrl.split(',')[1] || '');
}

export async function generateCombinedCasePdf(params: {
  caseDoc: CaseDocument;
  category: CaseDocCategory;
  debtor: DebtorFormData;
  household: HouseholdFormData;
  items: RequiredDocumentItem[];
  attachments: Record<string, LocalDocumentAttachment>;
  sentByName: string;
}): Promise<{ pdfBytes: Uint8Array; pageCount: number; fileName: string }> {
  const { caseDoc, category, debtor, household, items, attachments, sentByName } = params;
  const pdfDoc = await PDFDocument.create();

  // 1) Cover sheet page
  const coverCanvas = renderCoverCanvas({
    caseDoc,
    category,
    debtor,
    household,
    items,
    attachments,
    sentByName,
  });
  const coverImg = await pdfDoc.embedJpg(await canvasToPdfJpegBytes(coverCanvas, 0.88));
  const coverPage = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
  coverPage.drawImage(coverImg, {
    x: 0,
    y: 0,
    width: A4_WIDTH_PT,
    height: A4_HEIGHT_PT,
  });

  // 2) Ordered attachments
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const att = attachments[item.docKey];
    if (!att) continue;

    if (att.mimeType === 'application/x-app-form') {
      const formCanvas = renderSocialResearchCanvas({ caseDoc, debtor, household });
      const formImg = await pdfDoc.embedJpg(await canvasToPdfJpegBytes(formCanvas, 0.86));
      const p = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
      p.drawImage(formImg, { x: 0, y: 0, width: A4_WIDTH_PT, height: A4_HEIGHT_PT });
      continue;
    }

    if (att.mimeType === 'application/pdf') {
      const srcBytes = base64ToUint8(att.base64Data);
      const srcPdf = await PDFDocument.load(srcBytes);
      const indices = srcPdf.getPageIndices();
      const copied = await pdfDoc.copyPages(srcPdf, indices);
      for (const cp of copied) {
        pdfDoc.addPage(cp);
      }
      continue;
    }

    // Image attachment -> A4 page with crisp banner title
    const headerCanvas = renderBannerHeaderCanvas(
      `${idx + 1}. ${item.title}`,
      `${caseDoc.debtorName || 'حالة'} (#${caseDoc.serialNumber})`
    );
    const headerImg = await pdfDoc.embedJpg(await canvasToPdfJpegBytes(headerCanvas, 0.88));

    const rawBytes = base64ToUint8(att.base64Data);
    const embedded =
      att.mimeType === 'image/png'
        ? await pdfDoc.embedPng(rawBytes)
        : await pdfDoc.embedJpg(rawBytes);

    const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
    const bannerH = 52;
    page.drawImage(headerImg, {
      x: 0,
      y: A4_HEIGHT_PT - bannerH,
      width: A4_WIDTH_PT,
      height: bannerH,
    });

    const margin = 24;
    const availW = A4_WIDTH_PT - margin * 2;
    const availH = A4_HEIGHT_PT - bannerH - margin * 2;
    const scale = Math.min(availW / embedded.width, availH / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;

    page.drawRectangle({
      x: margin - 2,
      y: margin + (availH - drawH) - 2,
      width: availW + 4,
      height: drawH + 4,
      borderColor: rgb(0.82, 0.85, 0.9),
      borderWidth: 1,
    });
    page.drawImage(embedded, {
      x: (A4_WIDTH_PT - drawW) / 2,
      y: margin + (availH - drawH),
      width: drawW,
      height: drawH,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const safeName = (caseDoc.debtorName || `case_${caseDoc.serialNumber}`)
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();

  return {
    pdfBytes,
    pageCount: pdfDoc.getPageCount(),
    fileName: `${caseDoc.serialNumber}_${safeName}_مستندات_مكتملة.pdf`,
  };
}

export function splitPdfBytesToBase64Chunks(pdfBytes: Uint8Array): string[] {
  const fullB64 = uint8ToBase64(pdfBytes);
  const chunks: string[] = [];
  for (let i = 0; i < fullB64.length; i += PDF_CHUNK_CHARS) {
    chunks.push(fullB64.slice(i, i + PDF_CHUNK_CHARS));
  }
  if (chunks.length > MAX_PDF_CHUNKS) {
    throw new Error(
      `حجم ملف PDF المجمّع كبير جداً (${Math.round(
        pdfBytes.byteLength / (1024 * 1024)
      )} MB). يرجى تقليل حجم ملفات الـ PDF المرفقة.`
    );
  }
  return chunks;
}

export function reassembleChunksToPdfBlob(chunks: string[]): Blob {
  const fullB64 = chunks.join('');
  const bytes = base64ToUint8(fullB64);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
