// Daily attendance status engine. Shared by the app (calendar, reports, payroll screen)
// and by scripts/payslips.mjs, so the same rules decide what an employee is paid for.
import { eachDay, dow, hoursBetween, todayIST, monthStart, monthEnd, parseMonth, daysInMonth, dateOfTs } from './dates.js';

export const STATUS = {
  present: { label: 'Present', short: 'P', color: '#1F9D6B' },
  half_day: { label: 'Half day', short: 'HD', color: '#E0A526' },
  paid_leave: { label: 'Paid leave', short: 'PL', color: '#6D5EF0' },
  half_paid_leave: { label: 'Half-day paid leave', short: '½PL', color: '#6D5EF0' },
  unpaid_leave: { label: 'Unpaid leave', short: 'UL', color: '#B4532A' },
  half_unpaid_leave: { label: 'Half-day unpaid leave', short: '½UL', color: '#B4532A' },
  absent: { label: 'Absent', short: 'A', color: '#E1574C' },
  holiday: { label: 'Holiday', short: 'H', color: '#4FB3D9' },
  week_off: { label: 'Week off', short: 'WO', color: '#8B93A1' },
  missed_punch: { label: 'Missed punch-out', short: 'MP', color: '#1F9D6B' },
  late_pending: { label: 'Late — waiting for HR', short: 'L?', color: '#C2410C' },
  in_progress: { label: 'Working', short: '•', color: '#1D4ED8' },
  not_joined: { label: 'Before joining', short: '–', color: '#B8BEC9' },
  upcoming: { label: '', short: '', color: 'transparent' },
  pending_today: { label: 'Not punched in yet', short: '', color: '#B8BEC9' },
};

/** Statuses HR may set by hand when correcting a day. */
export const CORRECTABLE = ['present', 'half_day', 'paid_leave', 'half_paid_leave', 'unpaid_leave', 'half_unpaid_leave', 'absent', 'holiday', 'week_off'];

/** Loss-of-pay weight per status. */
export const LOP = { absent: 1, half_day: 0.5, unpaid_leave: 1, half_unpaid_leave: 0.5, not_joined: 1 };

export const DEFAULT_SETTINGS = {
  app_name: 'Perpetual Capital HRMS',
  logo_data: '',
  company_name: 'Perpetual Capital',
  company_address: '',
  hr_email: '',
  leave_per_month: 1.5,
  go_live_date: '2026-04-01',
  half_day_hours: 4.5,
  full_day_hours: 9,
  week_offs: [0],
  office_start: '10:00',
  office_end: '19:00',
  late_buffer_minutes: 60,
  late_marks_allowed: 3,
};

/** "10:00:00" → 600 (minutes after midnight). */
export const toMinutes = (t) => { const [h, m] = String(t || '10:00').split(':').map(Number); return h * 60 + (m || 0); };
export const officeHours = (settings) => Math.max(0, (toMinutes(settings.office_end || '19:00') - toMinutes(settings.office_start || '10:00')) / 60);

/**
 * Attendance is tracked from the later of the go-live date and the day the employee was added.
 * Working days before that count as present for normal office hours (10 am – 7 pm by default)
 * unless HR records leave or corrects the day.
 */
export function trackingFrom(employee, settings) {
  const added = employee.created_at ? dateOfTs(employee.created_at) : null;
  const goLive = settings.go_live_date || null;
  return [added, goLive].filter(Boolean).sort().at(-1) || null;
}

export function isWeekOff(iso, settings) { return (settings.week_offs ?? [0]).includes(dow(iso)); }

/**
 * Leave covering a date → { paid, half }.
 * Only approved requests count; working-day filtering is done by the caller.
 */
export function leaveOn(iso, leaves) {
  for (const l of leaves) {
    if (l.status === 'approved' && l.from_date <= iso && iso <= l.to_date) return l;
  }
  return null;
}

/**
 * Compute one day.
 * @param {object} p
 * @param {string} p.date ISO date
 * @param {object} p.employee { joining_date }
 * @param {object|null} p.row attendance row { in_time, out_time, override_status, ... }
 * @param {Set<string>|Map<string,string>} p.holidays dates (Map → name)
 * @param {Array} p.leaves leave requests of this employee
 * @param {object} p.settings
 * @param {string} p.today ISO date in IST
 */
export function dayStatus({ date, employee, row, holidays, leaves, settings, today }) {
  const hours = row?.in_time && row?.out_time ? hoursBetween(row.in_time, row.out_time) : null;
  const base = { date, row: row || null, hours, flagged: false };
  if (row?.override_status) return { ...base, status: row.override_status, corrected: true, reason: row.override_reason };
  if (employee.joining_date && date < employee.joining_date) return { ...base, status: date > today ? 'upcoming' : 'not_joined' };
  if (holidays.has(date)) return { ...base, status: 'holiday', holiday: holidays.get?.(date) };
  if (isWeekOff(date, settings)) return { ...base, status: 'week_off' };
  const leave = leaveOn(date, leaves);
  if (leave) {
    const status = leave.paid ? (leave.half_day ? 'half_paid_leave' : 'paid_leave') : (leave.half_day ? 'half_unpaid_leave' : 'unpaid_leave');
    return { ...base, status, leave };
  }
  if (row?.late_status === 'rejected') return { ...base, status: 'absent', late: true, reason: 'Late arrival not approved by HR' };
  if (row?.in_time) {
    const late = Number(row.late_minutes) > 0;
    if (row.late_status === 'pending') return { ...base, status: 'late_pending', late, flagged: true };
    if (row.late_status === 'approved') return { ...base, status: 'present', late };
    if (!row.out_time) {
      if (date === today) return { ...base, status: 'in_progress', late };
      return { ...base, status: 'missed_punch', flagged: true, late };
    }
    return { ...base, status: hours >= Number(settings.half_day_hours) ? 'present' : 'half_day', late };
  }
  const from = trackingFrom(employee, settings);
  if (from && date < from) return { ...base, status: 'present', assumed: true, hours: officeHours(settings) };
  if (date > today) return { ...base, status: 'upcoming' };
  if (date === today) return { ...base, status: 'pending_today' };
  return { ...base, status: 'absent' };
}

export function holidayMap(holidays) { return new Map(holidays.map((h) => [h.date, h.name])); }

/** All days of a month for one employee. */
export function monthDays({ ym, employee, attendance, holidays, leaves, settings, today = todayIST() }) {
  const byDate = new Map(attendance.filter((a) => a.employee_id === employee.id).map((a) => [a.work_date, a]));
  const hol = holidays instanceof Map ? holidays : holidayMap(holidays);
  const myLeaves = leaves.filter((l) => l.employee_id === employee.id);
  return eachDay(monthStart(ym), monthEnd(ym)).map((date) =>
    dayStatus({ date, employee, row: byDate.get(date), holidays: hol, leaves: myLeaves, settings, today }));
}

/** Counts used by the dashboard, Excel summary and payslip. */
export function summarize(days, ym) {
  const { y, m } = parseMonth(ym);
  const s = { late_marks: 0, late_pending: 0, present: 0, half_day: 0, paid_leave: 0, unpaid_leave: 0, absent: 0, holiday: 0, week_off: 0, missed_punch: 0, not_joined: 0, hours: 0, lop_days: 0, days_in_month: daysInMonth(y, m) };
  for (const d of days) {
    switch (d.status) {
      case 'present': s.present++; break;
      case 'missed_punch': s.present++; s.missed_punch++; break;
      case 'in_progress': s.present++; break;
      case 'late_pending': s.present++; s.late_pending++; break;
      case 'half_day': s.half_day++; break;
      case 'paid_leave': s.paid_leave++; break;
      case 'half_paid_leave': s.paid_leave += 0.5; s.present += 0.5; break;
      case 'unpaid_leave': s.unpaid_leave++; break;
      case 'half_unpaid_leave': s.unpaid_leave += 0.5; s.present += 0.5; break;
      case 'absent': s.absent++; break;
      case 'holiday': s.holiday++; break;
      case 'week_off': s.week_off++; break;
      case 'not_joined': s.not_joined++; break;
      default: break;
    }
    if (d.late) s.late_marks++;
    s.lop_days += LOP[d.status] ?? 0;
    if (d.hours) s.hours += d.hours;
  }
  s.paid_days = s.days_in_month - s.lop_days;
  s.hours = Math.round(s.hours * 100) / 100;
  return s;
}

/** Attendance % = days attended ÷ working days elapsed (holidays, week offs, future excluded). */
export function attendancePercent(days) {
  let worked = 0, total = 0;
  for (const d of days) {
    if (['holiday', 'week_off', 'upcoming', 'pending_today', 'not_joined', 'in_progress'].includes(d.status)) continue;
    total++;
    if (['present', 'missed_punch', 'paid_leave', 'late_pending'].includes(d.status)) worked += 1;
    else if (d.status === 'half_day' || d.status === 'half_paid_leave' || d.status === 'half_unpaid_leave') worked += 0.5;
  }
  return total ? Math.round((worked / total) * 100) : null;
}
