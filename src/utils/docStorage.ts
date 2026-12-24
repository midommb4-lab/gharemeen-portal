import { PDFDocument } from 'pdf-lib';
import type { CaseDocOptions, LocalDocumentAttachment } from './requiredDocs';

const DB_NAME = 'gharemeen_docs_cache';
const DB_VERSION = 1;
const STORE_ATTACHMENTS = 'attachments';
const STORE_OPTIONS = 'options';

function openDocsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ATTACHMENTS)) {
        db.createObjectStore(STORE_ATTACHMENTS, { keyPath: 'storageKey' });
      }
      if (!db.objectStoreNames.contains(STORE_OPTIONS)) {
        db.createObjectStore(STORE_OPTIONS, { keyPath: 'caseId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCaseAttachments(
  caseId: string
): Promise<Record<string, LocalDocumentAttachment>> {
  const db = await openDocsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTACHMENTS, 'readonly');
    const store = tx.objectStore(STORE_ATTACHMENTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const out: Record<string, LocalDocumentAttachment> = {};
      const prefix = `${caseId}::`;
      for (const row of req.result as Array<{ storageKey: string } & LocalDocumentAttachment>) {
        if (row.storageKey.startsWith(prefix)) {
          const { storageKey: _ignored, ...rest } = row;
          out[rest.docKey] = rest;
        }
      }
      resolve(out);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveCaseAttachment(
  caseId: string,
  attachment: LocalDocumentAttachment
): Promise<void> {
  const db = await openDocsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTACHMENTS, 'readwrite');
    const store = tx.objectStore(STORE_ATTACHMENTS);
    store.put({ storageKey: `${caseId}::${attachment.docKey}`, ...attachment });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCaseAttachment(caseId: string, docKey: string): Promise<void> {
  const db = await openDocsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTACHMENTS, 'readwrite');
    const store = tx.objectStore(STORE_ATTACHMENTS);
    store.delete(`${caseId}::${docKey}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCaseDocOptions(caseId: string): Promise<CaseDocOptions> {
  const db = await openDocsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_OPTIONS, 'readonly');
    const req = tx.objectStore(STORE_OPTIONS).get(caseId);
    req.onsuccess = () => {
      const res = req.result as ({ caseId: string } & CaseDocOptions) | undefined;
      if (!res) return resolve({});
      const { caseId: _ignored, ...opts } = res;
      resolve(opts);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveCaseDocOptions(caseId: string, opts: CaseDocOptions): Promise<void> {
  const db = await openDocsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_OPTIONS, 'readwrite');
    tx.objectStore(STORE_OPTIONS).put({ caseId, ...opts });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressImageToJpeg(file: File): Promise<{ base64: string; byteSize: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
      el.src = url;
    });
    const maxDim = 1280;
    let w = img.naturalWidth || 1000;
    let h = img.naturalHeight || 1000;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const base64 = dataUrl.split(',')[1] || '';
    const byteSize = Math.floor((base64.length * 3) / 4);
    return { base64, byteSize };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function fileToLocalAttachment(
  docKey: string,
  title: string,
  file: File
): Promise<LocalDocumentAttachment> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/');

  if (isPdf) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const parsed = await PDFDocument.load(buf);
    const pageCount = parsed.getPageCount();
    const base64 = uint8ToBase64(buf);
    return {
      docKey,
      title,
      fileName: file.name,
      mimeType: 'application/pdf',
      base64Data: base64,
      pageCount,
      byteSize: buf.byteLength,
      addedAt: new Date().toISOString(),
    };
  }

  if (isImage) {
    const { base64, byteSize } = await compressImageToJpeg(file);
    return {
      docKey,
      title,
      fileName: file.name,
      mimeType: 'image/jpeg',
      base64Data: base64,
      pageCount: 1,
      byteSize,
      addedAt: new Date().toISOString(),
    };
  }

  throw new Error('يرجى رفع صورة (JPG / PNG) أو ملف PDF فقط.');
}
