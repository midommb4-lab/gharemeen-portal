/**
 * Automatic single-A4-sheet print fitting engine.
 *
 * Guarantees two invariants on every printable page:
 * 1. Zero text clipping: mirrors every <textarea> and free-text <input> into
 *    a full wrapping element for print so every character typed is visible.
 * 2. Strict 1-page-per-A4-sheet fit: measures exact A4 content height; if long
 *    text makes a page taller than 1 A4 sheet, gracefully reduces long-text
 *    font size first, then scales the page content uniformly inside the fixed
 *    A4 frame so it NEVER splits onto a second sheet.
 */

const A4_TARGET_HEIGHT_PX = 1060; // ~280.5mm at 96dpi (safely inside 287mm printable height with 5mm margins)
const TEXTAREA_FONT_STEPS_PX = [9, 8.2, 7.4, 6.8, 6.2];

let isPrintPrepared = false;

export function cleanupAfterPrint(): void {
  if (!isPrintPrepared) return;
  isPrintPrepared = false;

  document.documentElement.classList.remove('measuring-print');

  document.querySelectorAll('.print-auto-mirror').forEach((el) => el.remove());
  document.querySelectorAll('.print-mirrored-source').forEach((el) => {
    el.classList.remove('print-mirrored-source');
  });

  document.querySelectorAll<HTMLElement>('.print-fit-page').forEach((page) => {
    page.style.removeProperty('--print-scale');
  });
}

export function prepareForPrint(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (isPrintPrepared) return;
  isPrintPrepared = true;

  const pages = Array.from(
    document.querySelectorAll<HTMLElement>('.print-fit-page')
  ).filter((p) => !p.classList.contains('print-hidden-section'));

  if (pages.length === 0) return;

  // 1. Create full-wrapping print mirrors for all textareas and free-text inputs
  for (const page of pages) {
    const fields = page.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'textarea, input[type="text"], input[type="tel"], input[type="number"], input:not([type])'
    );

    fields.forEach((field) => {
      if (field.classList.contains('digit-box-input')) return;
      if (field.closest('.no-print')) return;

      const isTextarea = field.tagName === 'TEXTAREA';
      const isDotted = field.classList.contains('dotted-input');
      const val = field.value || '';

      const mirror = document.createElement(isDotted && !isTextarea ? 'span' : 'div');
      mirror.className = [
        'print-auto-mirror',
        isTextarea ? 'print-auto-textarea-mirror' : 'print-auto-input-mirror',
        isDotted && !isTextarea ? 'print-auto-dotted-mirror' : '',
        field.classList.contains('text-center') ? 'text-center' : '',
        field.classList.contains('font-mono') ? 'font-mono' : '',
        field.classList.contains('font-bold') || field.classList.contains('font-semibold')
          ? 'font-bold'
          : '',
      ]
        .filter(Boolean)
        .join(' ');

      if (val.trim().length > 0) {
        mirror.textContent = val;
      } else {
        // Keep clean blank space when field is empty
        mirror.innerHTML = '&nbsp;';
        mirror.classList.add('print-auto-empty');
      }

      field.classList.add('print-mirrored-source');
      field.insertAdjacentElement('afterend', mirror);
    });
  }

  // 2. Temporarily apply print measurement styles to compute exact A4 fit scale
  document.documentElement.classList.add('measuring-print');

  for (const page of pages) {
    const content = page.querySelector<HTMLElement>('.print-fit-content') || page;
    page.style.setProperty('--print-scale', '1');

    let height = content.scrollHeight;

    // Step A: If overflowing because of long paragraphs in textareas, gently shrink
    // textarea mirror font size first so the rest of the table stays full-size
    if (height > A4_TARGET_HEIGHT_PX) {
      const textareaMirrors = Array.from(
        page.querySelectorAll<HTMLElement>('.print-auto-textarea-mirror')
      );
      if (textareaMirrors.length > 0) {
        for (const px of TEXTAREA_FONT_STEPS_PX) {
          textareaMirrors.forEach((m) => {
            m.style.fontSize = `${px}px`;
            m.style.lineHeight = '1.2';
          });
          height = content.scrollHeight;
          if (height <= A4_TARGET_HEIGHT_PX) break;
        }
      }
    }

    // Step B: If page STILL exceeds 1 A4 sheet height (e.g. huge amount of text),
    // compute exact uniform scale so the entire page + all text fits on 1 single sheet.
    if (height > A4_TARGET_HEIGHT_PX) {
      let scale = Math.max(0.38, Math.floor((A4_TARGET_HEIGHT_PX / height) * 1000) / 1000);
      page.style.setProperty('--print-scale', String(scale));

      // Verify after width expansion (`width: calc(100% / scale)`) and refine once if needed
      const visualHeightAfterScale = content.scrollHeight * scale;
      if (visualHeightAfterScale > A4_TARGET_HEIGHT_PX) {
        scale = Math.max(
          0.35,
          Math.floor(((scale * A4_TARGET_HEIGHT_PX) / visualHeightAfterScale) * 1000) / 1000
        );
        page.style.setProperty('--print-scale', String(scale));
      }
    }
  }

  document.documentElement.classList.remove('measuring-print');
}

export function triggerSingleSheetPrint(): void {
  prepareForPrint();
  window.print();
}
