// Excel reports (SheetJS). Pure: returns workbooks; the caller writes the file.
import * as XLSX from 'xlsx';
import { STATUS } from './attendance.js';
import { dayName, fmtTime, fmtDate, monthLabel } from './dates.js';
import { dayRemarks, lateNote } from './reportPdf.js';

const hm = (t) => { const [h, m] = String(t || '10:00').split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`; };

const hrs = (h) => (h == null ? '' : Math.round(h * 100) / 100);

function summaryRow(emp, s, settings) {
  return {
    'Employee ID': emp.emp_code, Name: emp.full_name, Department: emp.department || '',
    Present: s.present, 'Half days': s.half_day, 'Paid leave': s.paid_leave, 'Unpaid leave': s.unpaid_leave,
    Absent: s.absent, Holidays: s.holiday, 'Week offs': s.week_off, 'Missed punch-outs': s.missed_punch, 'Late marks': lateNote(s, settings),
    Hours: s.hours, 'Loss-of-pay days': s.lop_days, 'Paid days': s.paid_days,
  };
}

function logRows(emp, days, offices, settings) {
  const officeName = (id) => offices.find((o) => o.id === id)?.name || '';
  return days.filter((d) => d.status !== 'upcoming').map((d) => ({
    'Employee ID': emp.emp_code, Name: emp.full_name,
    Date: d.date, Day: dayName(d.date), Status: STATUS[d.status]?.label || d.status,
    'Punch in': d.row?.in_time ? fmtTime(d.row.in_time) : d.assumed ? hm(settings?.office_start) : '',
    'Punch out': d.row?.out_time ? fmtTime(d.row.out_time) : d.assumed ? hm(settings?.office_end) : '',
    Hours: hrs(d.hours),
    'Distance in (m)': d.row?.in_distance_m ?? '', 'Distance out (m)': d.row?.out_distance_m ?? '',
    Office: officeName(d.row?.in_office_id),
    Remarks: dayRemarks(d),
  }));
}

function sheet(rows, widths) {
  const ws = XLSX.utils.json_to_sheet(rows);
  if (rows.length) ws['!cols'] = Object.keys(rows[0]).map((k) => ({ wch: widths?.[k] ?? Math.max(10, k.length + 2) }));
  return ws;
}

/**
 * @param {Array<{employee, days, summary}>} people
 */
export function attendanceWorkbook({ ym, people, offices = [], settings }) {
  const wb = XLSX.utils.book_new();
  const single = people.length === 1;
  const summary = single
    ? Object.entries(summaryRow(people[0].employee, people[0].summary, settings)).map(([Item, Value]) => ({ Item, Value }))
    : people.map((p) => summaryRow(p.employee, p.summary, settings));
  const head = [{ Item: 'Perpetual Capital HRMS — Attendance report', Value: monthLabel(ym) }];
  XLSX.utils.book_append_sheet(wb, sheet(single ? [...head, ...summary] : summary, { Name: 24, Item: 40, Value: 20 }), 'Summary');
  const log = people.flatMap((p) => logRows(p.employee, p.days, offices, settings));
  const cols = single ? log.map(({ 'Employee ID': _a, Name: _b, ...r }) => r) : log;
  XLSX.utils.book_append_sheet(wb, sheet(cols, { Name: 24, Remarks: 40, Status: 18 }), 'Daily log');
  return wb;
}

export function employeesWorkbook(employees) {
  const rows = employees.map((e) => ({
    'Employee ID': e.emp_code, 'Full name': e.full_name, 'Work email': e.email, Mobile: e.mobile || '',
    'Date of birth': e.dob || '', 'Joining date': e.joining_date || '', Aadhaar: e.aadhaar || '', PAN: e.pan || '',
    Address: e.address || '', Department: e.department || '', Designation: e.designation || '',
    'Monthly salary': Number(e.monthly_salary || 0), 'Opening paid leave': Number(e.opening_leave || 0),
    Role: e.role === 'hr' ? 'HR' : 'Employee', Active: e.active ? 'Yes' : 'No',
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet(rows, { 'Full name': 24, 'Work email': 30, Address: 40 }), 'Employees');
  return wb;
}

export function payrollWorkbook({ ym, slips }) {
  const rows = slips.map((s) => ({
    'Employee ID': s.employee.emp_code, Name: s.employee.full_name, Department: s.employee.department,
    PAN: s.employee.pan, 'Monthly salary': s.earnings[0].amount, 'Days in month': s.days_in_month,
    'LOP days': s.lop_days, 'Paid days': s.paid_days, 'Earned salary': s.earnings[0].amount - s.deductions[0].amount,
    Bonus: s.earnings[1].amount, Incentive: s.earnings[2].amount, 'Other deduction': s.deductions[1].amount,
    'Net pay': s.net_pay,
  }));
  rows.push({ 'Employee ID': '', Name: 'Total', 'Net pay': rows.reduce((a, r) => a + r['Net pay'], 0) });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet(rows, { Name: 24 }), `Payroll ${ym}`);
  return wb;
}

export { XLSX, fmtDate };
