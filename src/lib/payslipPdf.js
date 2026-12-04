// Salary slip PDF (pdf-lib). Used by the app ("Download PDF") and scripts/payslips.mjs.
import { PDFDocument, StandardFonts, rgb, LineCapStyle } from 'pdf-lib';
import { amountInWords } from './money.js';
import { monthLabel, fmtDate } from './dates.js';

export const PRODUCT_NAME = 'Perpetual Capital HRMS';

const hex = (h) => { const n = parseInt(h.slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const NAVY = hex('#15233F'), COBALT = hex('#1D4ED8'), INK = hex('#1B2233'), MUTED = hex('#5B6475'), LINE = hex('#DDE2EA'), SOFT = hex('#F4F6FA'), WHITE = rgb(1, 1, 1), MINT = hex('#E8F5EF'), GREEN = hex('#14724D');

// Standard PDF fonts cannot draw "₹", so amounts are printed as "Rs. 12,345.00".
const money = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clean = (s) => String(s ?? '').replace(/[^\x20-\x7E -ÿ]/g, '');

export function payslipFileName(slip) {
  return `Salary-slip-${slip.employee.emp_code}-${slip.month}.pdf`;
}

/**
 * @param {object} slip     data from buildPayslip()
 * @param {object} [brand]  { name, logo } — app name and PNG/JPEG data URL from Settings → Branding
 * @returns {Promise<Uint8Array>}
 */
export async function payslipPdf(slip, brand = {}) {
  const appName = (brand.name || PRODUCT_NAME).trim();
  const nameWords = appName.split(/\s+/);
  const [nameMain, nameLast] = nameWords.length > 1 ? [nameWords.slice(0, -1).join(' '), nameWords.at(-1)] : [appName, ''];
  const doc = await PDFDocument.create();
  doc.setTitle(`${appName} — Salary slip ${monthLabel(slip.month)} — ${slip.employee.full_name}`);
  doc.setAuthor(slip.company.name);
  doc.setCreator(appName);
  doc.setProducer(appName);
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const M = 40;
  const text = (s, x, y, { font = reg, size = 10, color = INK } = {}) => page.drawText(clean(s), { x, y, font, size, color });
  const right = (s, x, y, o = {}) => { const f = o.font || reg, sz = o.size || 10; text(s, x - f.widthOfTextAtSize(clean(s), sz), y, o); };

  // Header band
  const bandH = 104;
  page.drawRectangle({ x: 0, y: height - bandH, width, height: bandH, color: NAVY });
  page.drawRectangle({ x: 0, y: height - bandH - 4, width, height: 4, color: COBALT });
  // "PC" monogram in a rounded square — the same artwork as the app icon
  const mx = M, my = height - 72, ms = 40, k = ms / 512;
  const square = (color) => page.drawSvgPath('M116 0 H396 A116 116 0 0 1 512 116 V396 A116 116 0 0 1 396 512 H116 A116 116 0 0 1 0 396 V116 A116 116 0 0 1 116 0 Z', { x: mx, y: my + ms, scale: k, color });
  let custom = null;
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(brand.logo || '');
  if (m) { try { custom = m[1] === 'png' ? await doc.embedPng(m[2]) : await doc.embedJpg(m[2]); } catch { custom = null; } }
  if (custom) {
    square(WHITE);
    const pad = 3, box = ms - 2 * pad, sc = Math.min(box / custom.width, box / custom.height);
    page.drawImage(custom, { x: mx + (ms - custom.width * sc) / 2, y: my + (ms - custom.height * sc) / 2, width: custom.width * sc, height: custom.height * sc });
  } else {
    square(hex('#2A4170'));
    const g = 0.74 * k, gx = mx + (256 - 0.74 * 286) * k, gy = my + ms - (256 - 0.74 * 256) * k;
    page.drawSvgPath('M103 362 V170 H190 a52 52 0 0 1 0 104 H103', { x: gx, y: gy, scale: g, borderColor: WHITE, borderWidth: 40, borderLineCap: LineCapStyle.Butt });
    page.drawSvgPath('M444.8 195.2 A86 86 0 1 0 444.8 316.8', { x: gx, y: gy, scale: g, borderColor: hex('#8FB0F7'), borderWidth: 40, borderLineCap: LineCapStyle.Round });
  }
  const nx = mx + ms + 12;
  text(nameMain, nx, height - 48, { font: bold, size: 17, color: WHITE });
  if (nameLast) text(nameLast, nx + bold.widthOfTextAtSize(clean(nameMain), 17) + 6, height - 48, { font: reg, size: 17, color: hex('#AFC3F5') });
  text(slip.company.address || slip.company.name, nx, height - 66, { size: 9, color: hex('#C9D3E6') });
  right('SALARY SLIP', width - M, height - 44, { font: bold, size: 10, color: hex('#AFC3F5') });
  right(monthLabel(slip.month), width - M, height - 64, { font: bold, size: 18, color: WHITE });

  // Employee details grid
  let y = height - bandH - 40;
  text(slip.employee.full_name, M, y, { font: bold, size: 15 });
  y -= 16;
  text([slip.employee.designation, slip.employee.department].filter(Boolean).join(' · '), M, y, { size: 10, color: MUTED });
  y -= 22;
  const details = [
    ['Employee ID', slip.employee.emp_code],
    ['Designation', slip.employee.designation || '—'],
    ['Department', slip.employee.department || '—'],
    ['Date of joining', fmtDate(slip.employee.joining_date)],
    ['PAN', slip.employee.pan || '—'],
    ['Aadhaar', slip.employee.aadhaar_last4 ? 'XXXX XXXX ' + slip.employee.aadhaar_last4 : '—'],
    ['Days in month', String(slip.days_in_month)],
    ['Days paid', String(slip.paid_days)],
  ];
  const colW = (width - 2 * M) / 2, rowH = 24;
  const gridTop = y;
  page.drawRectangle({ x: M, y: gridTop - rowH * 4 + 6, width: width - 2 * M, height: rowH * 4 + 4, color: SOFT });
  details.forEach(([k, v], i) => {
    const cx = M + 14 + (i % 2) * colW, cy = gridTop - Math.floor(i / 2) * rowH - 8;
    text(k, cx, cy, { size: 9, color: MUTED });
    text(v, cx + 104, cy, { font: bold, size: 10 });
  });
  y = gridTop - rowH * 4 - 26;

  // Earnings vs deductions
  const tableW = width - 2 * M, half = tableW / 2;
  page.drawRectangle({ x: M, y: y - 6, width: tableW, height: 24, color: NAVY });
  text('Earnings', M + 12, y + 2, { font: bold, size: 10, color: WHITE });
  right('Amount', M + half - 12, y + 2, { font: bold, size: 10, color: WHITE });
  text('Deductions', M + half + 12, y + 2, { font: bold, size: 10, color: WHITE });
  right('Amount', M + tableW - 12, y + 2, { font: bold, size: 10, color: WHITE });
  y -= 26;
  const rows = Math.max(slip.earnings.length, slip.deductions.length);
  for (let i = 0; i < rows; i++) {
    const e = slip.earnings[i], d = slip.deductions[i];
    if (e) { text(e.label, M + 12, y, { size: 10 }); right(money(e.amount), M + half - 12, y, { size: 10 }); }
    if (d) { text(d.label, M + half + 12, y, { size: 10 }); right(money(d.amount), M + tableW - 12, y, { size: 10 }); }
    page.drawLine({ start: { x: M, y: y - 9 }, end: { x: M + tableW, y: y - 9 }, thickness: 0.6, color: LINE });
    y -= 24;
  }
  text('Total earnings', M + 12, y, { font: bold, size: 10 });
  right(money(slip.total_earnings), M + half - 12, y, { font: bold, size: 10 });
  text('Total deductions', M + half + 12, y, { font: bold, size: 10 });
  right(money(slip.total_deductions), M + tableW - 12, y, { font: bold, size: 10 });
  page.drawLine({ start: { x: M + half, y: y - 9 }, end: { x: M + half, y: y + 24 * (rows + 1) - 4 }, thickness: 0.6, color: LINE });
  page.drawRectangle({ x: M, y: y - 9, width: tableW, height: 24 * (rows + 2) + 5, borderColor: LINE, borderWidth: 0.8 });
  y -= 46;

  // Net pay box
  page.drawRectangle({ x: M, y: y - 34, width: tableW, height: 64, color: MINT, borderColor: hex('#1F9D6B'), borderWidth: 1 });
  text('Net pay', M + 16, y + 4, { font: bold, size: 11, color: GREEN });
  text(`for ${slip.paid_days} of ${slip.days_in_month} days`, M + 16, y - 12, { size: 9, color: MUTED });
  right(money(slip.net_pay), M + tableW - 16, y - 10, { font: bold, size: 22, color: GREEN });
  y -= 60;
  text('Amount in words', M, y, { size: 9, color: MUTED });
  y -= 15;
  // wrap words
  const words = amountInWords(slip.net_pay).split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (bold.widthOfTextAtSize(t, 11) > tableW) { text(line, M, y, { font: bold, size: 11 }); y -= 15; line = w; } else line = t;
  }
  if (line) text(line, M, y, { font: bold, size: 11 });
  if (slip.note) { y -= 24; text('Note: ' + slip.note, M, y, { size: 9, color: MUTED }); }

  // Footer
  page.drawLine({ start: { x: M, y: 64 }, end: { x: width - M, y: 64 }, thickness: 0.6, color: LINE });
  text('This is a computer-generated salary slip and does not require a signature.', M, 48, { size: 8.5, color: MUTED });
  text(`Generated by ${appName}`, M, 36, { size: 8.5, color: MUTED });
  right(slip.company.name, width - M, 48, { font: bold, size: 8.5, color: MUTED });
  return doc.save();
}
