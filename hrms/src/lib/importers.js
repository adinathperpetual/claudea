// Excel templates and importers for the holiday calendar and the employee list.
import * as XLSX from 'xlsx';
import { validateEmployee } from './validate.js';
import { pad } from './dates.js';

/** Excel cell → "YYYY-MM-DD" (accepts real dates, 2026-01-26, 26-01-2026, 26/01/2026, 26 Jan 2026). */
export function toISODate(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date && !Number.isNaN(v)) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; } // Excel serial date
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s); if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s); if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  const t = Date.parse(s); if (!Number.isNaN(t)) { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  return '';
}
const valid = (iso) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false; const d = new Date(iso + 'T00:00:00Z'); return !Number.isNaN(d) && d.toISOString().slice(0, 10) === iso; };

function sheetWithNotes(rows, notes, widths) {
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = widths.map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Fill this in');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(notes.map((n) => [n])), 'How to fill');
  return wb;
}

export async function readFirstSheet(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true });
}

// ------------------------------------------------------------------ holidays
export const HOLIDAY_COLS = ['Date', 'Holiday name'];
export function holidayTemplate(year = new Date().getFullYear()) {
  return sheetWithNotes(
    [{ Date: `${year}-01-26`, 'Holiday name': 'Republic Day' }, { Date: `${year}-08-15`, 'Holiday name': 'Independence Day' }, { Date: `${year}-10-02`, 'Holiday name': 'Gandhi Jayanti' }],
    ['Holiday calendar template', '', 'One holiday per row. Keep the two column headings as they are.', 'Date: YYYY-MM-DD (e.g. 2027-01-26) or DD-MM-YYYY. Excel dates work too.', 'Holiday name: e.g. Diwali.', 'Replace the example rows with your own, save, then upload in Settings → Holidays.', 'A date that already exists is updated with the new name.'],
    [14, 32]);
}
export function parseHolidays(rows) {
  return rows.map((r, i) => {
    const date = toISODate(r.Date ?? r.date ?? r['Date (YYYY-MM-DD)']);
    const name = String(r['Holiday name'] ?? r.Holiday ?? r.Name ?? r.name ?? '').trim();
    const errors = [];
    if (!valid(date)) errors.push('Date is missing or not a real date');
    if (!name) errors.push('Holiday name is missing');
    return { line: i + 2, data: { date, name }, errors };
  }).filter((r) => r.data.date || r.data.name);
}

// ------------------------------------------------------------------ employees
const EMP_MAP = [
  ['Employee ID', 'emp_code'], ['Full name', 'full_name'], ['Work email', 'email'], ['Mobile', 'mobile'], ['Date of birth', 'dob'],
  ['Joining date', 'joining_date'], ['Aadhaar', 'aadhaar'], ['PAN', 'pan'], ['Address', 'address'], ['Department', 'department'],
  ['Designation', 'designation'], ['Monthly salary', 'monthly_salary'], ['Opening paid leave', 'opening_leave'], ['Role', 'role'], ['Active', 'active'],
];
export function employeeTemplate() {
  const ex = { 'Employee ID': 'PC014', 'Full name': 'Riya Sharma', 'Work email': 'riya.sharma@perpetualinv.com', Mobile: '9876543210', 'Date of birth': '1996-05-14', 'Joining date': '2026-12-01', Aadhaar: '123412341234', PAN: 'ABCDE1234F', Address: 'Andheri West, Mumbai', Department: 'Research', Designation: 'Research Associate', 'Monthly salary': 45000, 'Opening paid leave': 0, Role: 'Employee', Active: 'Yes' };
  return sheetWithNotes([ex],
    ['Employee import template', '', 'One employee per row. Keep the column headings as they are.', 'Required: Employee ID, Full name, Work email, Joining date, Monthly salary.',
      'Work email: the email they will sign in with.', 'Dates: YYYY-MM-DD or DD-MM-YYYY. Mobile: 10 digits. Aadhaar: 12 digits. PAN: ABCDE1234F.',
      'Role: Employee or HR. Active: Yes or No (blank = Yes).', 'Replace the example row, save, then upload in HR desk → Employees → Import.', 'Rows with errors are shown before anything is saved, so you can fix them and upload again.'],
    [12, 22, 32, 13, 13, 13, 15, 13, 30, 16, 22, 15, 18, 10, 8]);
}
export function parseEmployees(rows, existing = []) {
  const codes = new Set(existing.map((e) => e.emp_code.toLowerCase()));
  const emails = new Set(existing.map((e) => e.email.toLowerCase()));
  const seenCode = new Set(), seenEmail = new Set();
  return rows.map((r, i) => {
    const d = {};
    for (const [col, key] of EMP_MAP) d[key] = r[col] ?? '';
    for (const k of ['emp_code', 'full_name', 'email', 'mobile', 'aadhaar', 'pan', 'address', 'department', 'designation']) d[k] = String(d[k] ?? '').trim();
    d.email = d.email.toLowerCase(); d.pan = d.pan.toUpperCase(); d.aadhaar = d.aadhaar.replace(/\s/g, ''); d.mobile = d.mobile.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '');
    d.dob = toISODate(d.dob); d.joining_date = toISODate(d.joining_date);
    d.monthly_salary = d.monthly_salary === '' ? '' : Number(String(d.monthly_salary).replace(/[,₹\s]/g, ''));
    d.opening_leave = Number(d.opening_leave || 0);
    d.role = /^hr/i.test(String(d.role)) ? 'hr' : 'employee';
    d.active = !/^(no|n|false|0|inactive)$/i.test(String(d.active).trim());
    const err = Object.values(validateEmployee(d));
    if (d.dob && !valid(d.dob)) err.push('Date of birth is not a real date.');
    if (Number.isNaN(d.monthly_salary)) err.push('Monthly salary must be a number.');
    const c = d.emp_code.toLowerCase(), e = d.email;
    if (c && (codes.has(c) || seenCode.has(c))) err.push(`Employee ID ${d.emp_code} already exists.`);
    if (e && (emails.has(e) || seenEmail.has(e))) err.push(`${d.email} is already in the list.`);
    seenCode.add(c); seenEmail.add(e);
    return { line: i + 2, data: d, errors: err };
  }).filter((r) => r.data.emp_code || r.data.full_name || r.data.email);
}
