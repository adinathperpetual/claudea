// Paid-leave accrual, working-day counting and the month-by-month ledger.
// Mirrors leave_balance() / working_days() in supabase/schema.sql — keep them in step.
import { eachDay, parseISO, monthOf, addMonths, todayIST, monthStart, monthEnd } from './dates.js';
import { isWeekOff } from './attendance.js';

const r2 = (n) => Math.round(n * 100) / 100;

/** Working days between two dates (inclusive): excludes weekly offs and holidays. */
export function workingDays(from, to, settings, holidays) {
  const hol = holidays instanceof Set || holidays instanceof Map ? holidays : new Set(holidays.map((h) => h.date ?? h));
  return eachDay(from, to).filter((d) => !isWeekOff(d, settings) && !hol.has(d)).length;
}

/** Days a request uses: 0.5 for a half day, else working days in the range. */
export function requestDays(req, settings, holidays) {
  if (req.half_day) return 0.5;
  return workingDays(req.from_date, req.to_date, settings, holidays);
}

/**
 * First month that earns leave, or null if none yet.
 * Accrual starts from the later of joining date and go-live date. If the person joined
 * after go-live, the joining month counts only when they joined on or before the 15th.
 * When they joined before go-live, the go-live month always counts.
 */
export function accrualStartMonth(employee, settings) {
  const join = employee.joining_date;
  const goLive = settings.go_live_date;
  if (!join && !goLive) return null;
  if (!goLive || (join && join >= goLive)) {
    const { d } = parseISO(join);
    return d <= 15 ? monthOf(join) : addMonths(monthOf(join), 1);
  }
  return monthOf(goLive);
}

/** Number of months credited up to and including `asOfMonth` (leave is credited on the 1st). */
export function monthsAccrued(employee, settings, asOfMonth) {
  const start = accrualStartMonth(employee, settings);
  if (!start || start > asOfMonth) return 0;
  const [sy, sm] = start.split('-').map(Number);
  const [ay, am] = asOfMonth.split('-').map(Number);
  return (ay * 12 + am) - (sy * 12 + sm) + 1;
}

/**
 * Leave summary for one employee.
 * earned    = opening balance + months accrued × leave per month
 * taken     = approved paid-leave days
 * pending   = paid-leave days awaiting approval (held against the balance)
 * available = earned − taken − pending
 */
export function leaveSummary({ employee, leaves, settings, holidays, today = todayIST() }) {
  const mine = leaves.filter((l) => l.employee_id === employee.id);
  const days = (l) => Number(l.days ?? requestDays(l, settings, holidays));
  const sum = (f) => r2(mine.filter(f).reduce((a, l) => a + days(l), 0));
  const accrued = monthsAccrued(employee, settings, monthOf(today)) * Number(settings.leave_per_month);
  const earned = r2(Number(employee.opening_leave || 0) + accrued);
  const taken = sum((l) => l.paid && l.status === 'approved');
  const pending = sum((l) => l.paid && l.status === 'pending');
  const unpaidTaken = sum((l) => !l.paid && l.status === 'approved');
  return { earned, taken, pending, available: r2(earned - taken - pending), unpaidTaken };
}

/**
 * Month-by-month ledger (opening, added, used, closing) from the accrual start to today.
 * "Used" is approved paid leave, split across months by the working days that fall in each.
 */
export function leaveLedger({ employee, leaves, settings, holidays, today = todayIST() }) {
  const start = accrualStartMonth(employee, settings);
  const end = monthOf(today);
  const hol = new Set(holidays.map((h) => h.date ?? h));
  const used = new Map();
  for (const l of leaves) {
    if (l.employee_id !== employee.id || !l.paid || l.status !== 'approved') continue;
    if (l.half_day) { used.set(monthOf(l.from_date), (used.get(monthOf(l.from_date)) || 0) + 0.5); continue; }
    for (const d of eachDay(l.from_date, l.to_date)) {
      if (isWeekOff(d, settings) || hol.has(d)) continue;
      used.set(monthOf(d), (used.get(monthOf(d)) || 0) + 1);
    }
  }
  const rows = [];
  if (!start) return rows;
  let bal = Number(employee.opening_leave || 0);
  // Leave used before accrual starts (rare) is charged to the first month.
  let carry = 0;
  for (const [m, v] of used) if (m < start) carry += v;
  for (let m = start; m <= end; m = addMonths(m, 1)) {
    const added = Number(settings.leave_per_month);
    const u = r2((used.get(m) || 0) + carry);
    carry = 0;
    const row = { month: m, opening: r2(bal), added, used: u, closing: r2(bal + added - u) };
    bal = row.closing;
    rows.push(row);
  }
  return rows.reverse();
}

/**
 * Validates a new request the same way apply_leave() does on the server.
 * Returns { ok: true, days } or { ok: false, error }.
 */
export function validateLeaveRequest({ req, employee, leaves, settings, holidays, today = todayIST() }) {
  if (!req.from_date || !req.to_date) return { ok: false, error: 'Pick a start and end date.' };
  if (req.to_date < req.from_date) return { ok: false, error: 'The end date is before the start date.' };
  if (req.half_day && req.from_date !== req.to_date) return { ok: false, error: 'A half day must start and end on the same date.' };
  const days = requestDays(req, settings, holidays);
  if (days === 0) return { ok: false, error: 'Those dates are all holidays or week offs — no leave is needed.' };
  if (req.half_day && workingDays(req.from_date, req.from_date, settings, holidays) === 0) return { ok: false, error: 'That date is a holiday or week off.' };
  const clash = leaves.find((l) => l.employee_id === employee.id && ['pending', 'approved'].includes(l.status) && l.from_date <= req.to_date && req.from_date <= l.to_date);
  if (clash) return { ok: false, error: `You already have a ${clash.status} request for ${clash.from_date === clash.to_date ? clash.from_date : clash.from_date + ' to ' + clash.to_date}. Cancel it first or pick other dates.` };
  if (req.paid) {
    const { available } = leaveSummary({ employee, leaves, settings, holidays, today });
    if (days > available) return { ok: false, error: `You have ${available} paid leave day${available === 1 ? '' : 's'} available but asked for ${days}. Apply the rest as unpaid leave.` };
  }
  return { ok: true, days };
}

export { monthStart, monthEnd };
