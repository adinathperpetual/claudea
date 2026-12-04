// Shared pdf-lib pieces: colours, letterhead band with the company logo and name, tables and footer.
// Used by salary slips, attendance and leave reports, and HR letters (browser and Node).
import { PDFDocument, StandardFonts, rgb, LineCapStyle } from 'pdf-lib';

export const A4 = [595.28, 841.89];
export const M = 40;
export const hex = (h) => { const n = parseInt(h.slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
export const C = {
  NAVY: hex('#15233F'), COBALT: hex('#1D4ED8'), INK: hex('#1B2233'), MUTED: hex('#5B6475'), LINE: hex('#DDE2EA'),
  SOFT: hex('#F4F6FA'), WHITE: rgb(1, 1, 1), MINT: hex('#E8F5EF'), GREEN: hex('#14724D'), RED: hex('#C2413A'), AMBER: hex('#9A6A00'), LIGHT: hex('#AFC3F5'),
};
// Standard PDF fonts only cover Latin-1: drop anything else (e.g. ₹ → caller prints "Rs.").
export const clean = (s) => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7E -ÿ]/g, '');
export const money = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function newDoc({ title, author, creator }) {
  const doc = await PDFDocument.create();
  doc.setTitle(clean(title)); doc.setAuthor(clean(author)); doc.setCreator(clean(creator)); doc.setProducer(clean(creator));
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ital = await doc.embedFont(StandardFonts.HelveticaOblique);
  return { doc, reg, bold, ital };
}

/** Text helpers bound to a page. */
export function pen(page, f) {
  const text = (s, x, y, { font = f.reg, size = 10, color = C.INK } = {}) => page.drawText(clean(s), { x, y, font, size, color });
  const right = (s, x, y, o = {}) => { const font = o.font || f.reg, size = o.size || 10; text(s, x - font.widthOfTextAtSize(clean(s), size), y, o); };
  const width = (s, { font = f.reg, size = 10 } = {}) => font.widthOfTextAtSize(clean(s), size);
  /** Wrap text to a width; returns the lines. */
  const wrap = (s, maxW, { font = f.reg, size = 10 } = {}) => {
    const out = [];
    for (const para of clean(s).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/)) {
        const t = line ? line + ' ' + w : w;
        if (font.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t;
      }
      out.push(line);
    }
    return out;
  };
  return { text, right, width, wrap };
}

const SQUARE = 'M116 0 H396 A116 116 0 0 1 512 116 V396 A116 116 0 0 1 396 512 H116 A116 116 0 0 1 0 396 V116 A116 116 0 0 1 116 0 Z';

/** Company logo (uploaded PNG/JPEG data URL) or the default "PC" mark, in a rounded square. */
export async function drawLogo(doc, page, x, y, size, logo) {
  const k = size / 512;
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(logo || '');
  let img = null;
  if (m) { try { img = m[1] === 'png' ? await doc.embedPng(m[2]) : await doc.embedJpg(m[2]); } catch { img = null; } }
  if (img) {
    page.drawSvgPath(SQUARE, { x, y: y + size, scale: k, color: C.WHITE });
    const pad = size * 0.08, box = size - 2 * pad, sc = Math.min(box / img.width, box / img.height);
    page.drawImage(img, { x: x + (size - img.width * sc) / 2, y: y + (size - img.height * sc) / 2, width: img.width * sc, height: img.height * sc });
    return;
  }
  page.drawSvgPath(SQUARE, { x, y: y + size, scale: k, color: hex('#2A4170') });
  const g = 0.74 * k, gx = x + (256 - 0.74 * 286) * k, gy = y + size - (256 - 0.74 * 256) * k;
  page.drawSvgPath('M103 362 V170 H190 a52 52 0 0 1 0 104 H103', { x: gx, y: gy, scale: g, borderColor: C.WHITE, borderWidth: 40, borderLineCap: LineCapStyle.Butt });
  page.drawSvgPath('M444.8 195.2 A86 86 0 1 0 444.8 316.8', { x: gx, y: gy, scale: g, borderColor: hex('#8FB0F7'), borderWidth: 40, borderLineCap: LineCapStyle.Round });
}

/**
 * Navy band across the top: logo + company name on the left, a label and title on the right.
 * Returns the y coordinate just below the band.
 */
export async function letterhead(doc, page, f, { company, logo, label, title, height: bandH = 96 }) {
  const { width, height } = page.getSize();
  const p = pen(page, f);
  page.drawRectangle({ x: 0, y: height - bandH, width, height: bandH, color: C.NAVY });
  page.drawRectangle({ x: 0, y: height - bandH - 4, width, height: 4, color: C.COBALT });
  const size = 42, ly = height - bandH / 2 - size / 2;
  await drawLogo(doc, page, M, ly, size, logo);
  p.text(company || 'Perpetual Capital', M + size + 12, height - bandH / 2 - 6, { font: f.bold, size: 18, color: C.WHITE });
  if (label) p.right(label.toUpperCase(), width - M, height - bandH / 2 + (title ? 8 : -4), { font: f.bold, size: title ? 9 : 11, color: C.LIGHT });
  if (title) p.right(title, width - M, height - bandH / 2 - 12, { font: f.bold, size: 16, color: C.WHITE });
  return height - bandH - 4;
}

export function footer(page, f, left, right = '') {
  const { width } = page.getSize();
  const p = pen(page, f);
  page.drawLine({ start: { x: M, y: 56 }, end: { x: width - M, y: 56 }, thickness: 0.6, color: C.LINE });
  p.text(left, M, 40, { size: 8.5, color: C.MUTED });
  if (right) p.right(right, width - M, 40, { size: 8.5, color: C.MUTED });
}

/**
 * Draws a table that flows onto new pages. cols: [{ label, w, align }]; rows: arrays of strings.
 * rowStyle(i) may return { color, bold, fill }. Returns { page, y } where drawing stopped.
 */
export async function table(ctx, { y, cols, rows, rowH = 18, size = 8.5, rowStyle }) {
  let { page } = ctx;
  const f = ctx.f;
  const head = (yy) => {
    const p = pen(page, f);
    page.drawRectangle({ x: M, y: yy - 6, width: page.getSize().width - 2 * M, height: rowH + 2, color: C.NAVY });
    let x = M + 6;
    for (const c of cols) {
      if (c.align === 'right') p.right(c.label, x + c.w - 10, yy, { font: f.bold, size, color: C.WHITE });
      else p.text(c.label, x, yy, { font: f.bold, size, color: C.WHITE });
      x += c.w;
    }
    return yy - rowH - 2;
  };
  y = head(y);
  for (let i = 0; i < rows.length; i++) {
    if (y < 80) { page = await ctx.newPage(); y = head(ctx.top); }
    const p = pen(page, f);
    const st = rowStyle?.(i) || {};
    if (st.fill) page.drawRectangle({ x: M, y: y - 5, width: page.getSize().width - 2 * M, height: rowH, color: st.fill });
    let x = M + 6;
    rows[i].forEach((cell, j) => {
      const c = cols[j];
      let s = String(cell ?? '');
      const font = st.bold ? f.bold : f.reg;
      while (s && font.widthOfTextAtSize(clean(s), size) > c.w - 8) s = s.slice(0, -2) + '…';
      const color = (j === st.colorCol ? st.color : null) || C.INK;
      if (c.align === 'right') p.right(s, x + c.w - 10, y, { font, size, color }); else p.text(s, x, y, { font, size, color });
      x += c.w;
    });
    page.drawLine({ start: { x: M, y: y - 6 }, end: { x: page.getSize().width - M, y: y - 6 }, thickness: 0.4, color: C.LINE });
    y -= rowH;
  }
  ctx.page = page;
  return { page, y };
}
