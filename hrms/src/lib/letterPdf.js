// HR letter PDF on the company letterhead.
import { A4, M, C, newDoc, pen, letterhead, footer } from './pdfCommon.js';
import { fmtDate } from './dates.js';

/**
 * letter: { title, refNo, date, subject, body, to: { full_name, designation, emp_code, department }, signatory: { name, designation } }
 * company: { name, address }; brand: { name, logo }
 */
export async function letterPdf({ letter, company, brand }) {
  const { doc, reg, bold } = await newDoc({ title: `${letter.title} - ${letter.to.full_name}`, author: company.name, creator: brand?.name || 'Perpetual Capital HRMS' });
  const f = { reg, bold };
  let page, p, y;
  const W = A4[0] - 2 * M;
  const addPage = async () => {
    page = doc.addPage(A4); p = pen(page, f);
    await letterhead(doc, page, f, { company: company.name, logo: brand?.logo, label: letter.title, title: '', height: 84 });
    footer(page, f, company.address || company.name, `Ref ${letter.refNo}`);
    y = A4[1] - 124;
  };
  const need = async (h) => { if (y - h < 80) await addPage(); };
  await addPage();

  p.text(`Ref: ${letter.refNo}`, M, y, { size: 9.5, color: C.MUTED });
  p.right(`Date: ${fmtDate(letter.date)}`, A4[0] - M, y, { size: 9.5, color: C.MUTED });
  y -= 28;
  const t = letter.to;
  for (const [i, line] of [t.full_name, t.designation, [t.department, `Employee ID ${t.emp_code}`].filter(Boolean).join(' · ')].filter(Boolean).entries()) {
    p.text(line, M, y, { font: i === 0 ? bold : reg, size: i === 0 ? 11 : 10 }); y -= 14;
  }
  y -= 12;
  p.text(`Subject: ${letter.subject}`, M, y, { font: bold, size: 11 });
  y -= 24;

  // An "## Acknowledgement" section is for the employee to sign, so it goes after the HR signature.
  const [mainText, ack] = String(letter.body || '').split(/\n## Acknowledgement\n/);
  const paragraphs = async (txt) => { for (const para of String(txt || '').split(/\n\s*\n/)) {
    const raw = para.replace(/\s+$/, '');
    if (!raw.trim()) continue;
    const lines = raw.split('\n');
    for (const line of lines) {
      if (line.startsWith('## ')) {
        await need(30); y -= 4;
        p.text(line.slice(3), M, y, { font: bold, size: 10.5, color: C.NAVY }); y -= 16;
        continue;
      }
      for (const w of p.wrap(line, W, { size: 10.5 })) { await need(16); p.text(w, M, y, { size: 10.5 }); y -= 15.5; }
    }
    y -= 9;
  } };
  await paragraphs(mainText);

  await need(110);
  y -= 10;
  p.text('Yours sincerely,', M, y, { size: 10.5 }); y -= 15;
  p.text(`For ${company.name}`, M, y, { font: bold, size: 10.5 }); y -= 50;
  page.drawLine({ start: { x: M, y: y + 12 }, end: { x: M + 170, y: y + 12 }, thickness: 0.6, color: C.LINE });
  p.text(letter.signatory?.name || '', M, y, { font: bold, size: 10.5 }); y -= 14;
  p.text(letter.signatory?.designation || 'HR', M, y, { size: 10, color: C.MUTED });
  if (ack) {
    y -= 34; await need(90);
    page.drawRectangle({ x: M, y: y - 62, width: W, height: 78, borderColor: C.LINE, borderWidth: 0.8 });
    p.text('Acknowledgement', M + 12, y, { font: bold, size: 10.5, color: C.NAVY }); y -= 18;
    for (const line of ack.trim().split('\n')) { for (const w of p.wrap(line, W - 24, { size: 10 })) { p.text(w, M + 12, y, { size: 10 }); y -= 18; } }
  }
  return doc.save();
}
