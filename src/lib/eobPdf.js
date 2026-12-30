// Opens a PDF EOB in this browser and hands its text to the reading rules (roadmap 11.5, see eobPdfCore.js).
// PHI: the PDF never leaves the computer and nothing from it is logged.
import { loadPdfjs } from './pdfjs';
import { eobTo835 } from './eobPdfCore';

const MAX_PAGES = 500;

export const isPdf = file => /\.pdf$/i.test(file.name) || file.type === 'application/pdf';

/** → { text } (835 text, in memory) or { error }. */
export async function readEobPdf(file) {
  const pdfjs = await loadPdfjs();
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (e) {
    return { error: e?.name === 'PasswordException' ? 'This PDF has a password. Save a copy without it, or use the 835 file.' : 'This PDF could not be opened.' };
  }
  try {
    if (doc.numPages > MAX_PAGES) return { error: `This PDF has more than ${MAX_PAGES} pages. Use the 835 file for it.` };
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      pages.push(items.filter(i => i.str?.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], w: i.width, str: i.str })));
      page.cleanup();
    }
    return eobTo835(pages);
  } finally {
    await doc.destroy();
  }
}
