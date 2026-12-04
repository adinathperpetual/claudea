// Worked examples for the pay and leave rules, run with: npm run test:calc
// Uses the same src/lib modules as the app and the monthly payslip job.
import assert from 'node:assert/strict';
import { buildPayslip, computePay } from '../src/lib/payroll.js';
import { monthDays, summarize, DEFAULT_SETTINGS } from '../src/lib/attendance.js';
import { leaveSummary, leaveLedger, validateLeaveRequest, workingDays, accrualStartMonth } from '../src/lib/leave.js';
import { amountInWords, numberToWordsIndian } from '../src/lib/money.js';
import { eachDay, dow } from '../src/lib/dates.js';
import { nearestOffice } from '../src/lib/geo.js';
import { lateCheck } from '../src/lib/late.js';
import { isPAN, isAadhaar, isMobile, maskAadhaar } from '../src/lib/validate.js';

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };
const settings = { ...DEFAULT_SETTINGS, go_live_date: '2026-04-01', week_offs: [0], half_day_hours: 4.5, leave_per_month: 1.5 };
const ts = (date, hhmm) => new Date(`${date}T${hhmm}:00+05:30`).toISOString();

/** Full attendance for every working day of a month, with per-date overrides. */
function fixture(empId, ym, special = {}) {
  const days = eachDay(`${ym}-01`, `${ym}-30`).filter((d) => dow(d) !== 0);
  const rows = [];
  for (const d of days) {
    const s = special[d];
    if (s === 'absent' || s === 'leave') continue;
    if (s === 'half') rows.push({ employee_id: empId, work_date: d, in_time: ts(d, '09:30'), out_time: ts(d, '13:00') });
    else if (s === 'nopunchout') rows.push({ employee_id: empId, work_date: d, in_time: ts(d, '09:30'), out_time: null });
    else rows.push({ employee_id: empId, work_date: d, in_time: ts(d, '09:30'), out_time: ts(d, '18:30') });
  }
  return rows;
}

console.log('\nPay — worked examples (November 2026: 30 days, Sundays off)');

ok('Example 1: ₹60,000, 2 absent + 1 half day + 1 unpaid leave + 1 missed punch-out', () => {
  const emp = { id: 'e1', emp_code: 'PC002', full_name: 'Arjun Mehta', joining_date: '2025-01-01', monthly_salary: 60000, aadhaar: '123412349876' };
  const attendance = fixture('e1', '2026-11', { '2026-11-03': 'absent', '2026-11-04': 'absent', '2026-11-10': 'half', '2026-11-17': 'leave', '2026-11-20': 'nopunchout' });
  const leaves = [{ employee_id: 'e1', from_date: '2026-11-17', to_date: '2026-11-17', paid: false, half_day: false, status: 'approved', days: 1 }];
  const slip = buildPayslip({ employee: emp, ym: '2026-11', attendance, leaves, holidays: [], settings, adjustment: { bonus: 5000, incentive: 2000, other_deduction: 1500 }, today: '2026-12-05' });
  // LOP = 1 + 1 + 0.5 + 1 = 3.5 → paid days 26.5 → 60,000 × 26.5 ÷ 30 = 53,000
  assert.equal(slip.lop_days, 3.5);
  assert.equal(slip.paid_days, 26.5);
  assert.equal(slip.summary.missed_punch, 1);           // counted as present, flagged
  assert.equal(slip.earnings[0].amount - slip.deductions[0].amount, 53000);
  assert.equal(slip.net_pay, 53000 + 5000 + 2000 - 1500); // 58,500
  assert.equal(slip.employee.aadhaar_last4, '9876');
  assert.equal(amountInWords(slip.net_pay), 'Rupees Fifty Eight Thousand Five Hundred Only');
});

ok('Example 2: joined 18 Nov on ₹45,000 — 17 days before joining are loss of pay', () => {
  const emp = { id: 'e2', emp_code: 'PC009', full_name: 'New Joiner', joining_date: '2026-11-18', monthly_salary: 45000 };
  const attendance = fixture('e2', '2026-11').filter((r) => r.work_date >= '2026-11-18');
  const slip = buildPayslip({ employee: emp, ym: '2026-11', attendance, leaves: [], holidays: [], settings, today: '2026-12-05' });
  assert.equal(slip.lop_days, 17);
  assert.equal(slip.paid_days, 13);
  assert.equal(slip.net_pay, 19500);                     // 45,000 × 13 ÷ 30
});

ok('Example 3: holiday + paid leave + half-day paid leave cost nothing', () => {
  const emp = { id: 'e3', emp_code: 'PC003', full_name: 'Bina', joining_date: '2024-01-01', monthly_salary: 31000 };
  const attendance = fixture('e3', '2026-11', { '2026-11-09': 'leave', '2026-11-12': 'absent', '2026-11-24': 'half' });
  const leaves = [
    { employee_id: 'e3', from_date: '2026-11-09', to_date: '2026-11-09', paid: true, half_day: false, status: 'approved', days: 1 },
    { employee_id: 'e3', from_date: '2026-11-24', to_date: '2026-11-24', paid: true, half_day: true, status: 'approved', days: 0.5 },
  ];
  const holidays = [{ date: '2026-11-12', name: 'Diwali' }];
  const slip = buildPayslip({ employee: emp, ym: '2026-11', attendance, leaves, holidays, settings, today: '2026-12-05' });
  assert.equal(slip.lop_days, 0);
  assert.equal(slip.net_pay, 31000);
  assert.equal(slip.summary.holiday, 1);
  assert.equal(slip.summary.paid_leave, 1.5);
});

ok('Example 4: half-day threshold — 4h 29m is a half day, 4h 30m is present', () => {
  const emp = { id: 'e4', joining_date: '2024-01-01' };
  const att = [
    { employee_id: 'e4', work_date: '2026-11-02', in_time: ts('2026-11-02', '09:00'), out_time: ts('2026-11-02', '13:29') },
    { employee_id: 'e4', work_date: '2026-11-03', in_time: ts('2026-11-03', '09:00'), out_time: ts('2026-11-03', '13:30') },
  ];
  const days = monthDays({ ym: '2026-11', employee: emp, attendance: att, holidays: [], leaves: [], settings, today: '2026-12-01' });
  assert.equal(days[1].status, 'half_day');
  assert.equal(days[2].status, 'present');
  assert.equal(days[0].status, 'week_off');            // 1 Nov 2026 is a Sunday
  assert.equal(days[3].status, 'absent');
});

ok('Example 5: HR correction overrides the computed status', () => {
  const emp = { id: 'e5', joining_date: '2024-01-01' };
  const att = [{ employee_id: 'e5', work_date: '2026-11-02', override_status: 'present', override_reason: 'Client visit' }];
  const days = monthDays({ ym: '2026-11', employee: emp, attendance: att, holidays: [], leaves: [], settings, today: '2026-12-01' });
  assert.equal(days[1].status, 'present');
  assert.equal(days[1].corrected, true);
});

ok('computePay rounds to whole rupees and keeps the table balanced', () => {
  const p = computePay({ salary: 50000, daysInMonth: 31, lopDays: 1 });
  assert.equal(p.earned, 48387);                          // 50,000 × 30 ÷ 31 = 48,387.10
  assert.equal(p.totalEarnings - p.totalDeductions, p.net);
});

ok('Example 6: added to the system on 20 Nov — earlier working days count as present (10 am–7 pm)', () => {
  const emp = { id: 'e6', joining_date: '2024-01-01', created_at: '2026-11-20T06:00:00Z', monthly_salary: 30000 };
  const st = { ...settings, go_live_date: '2026-11-01' };
  const att = fixture('e6', '2026-11').filter((r) => r.work_date >= '2026-11-20');
  const days = monthDays({ ym: '2026-11', employee: emp, attendance: att, holidays: [], leaves: [], settings: st, today: '2026-12-01' });
  assert.equal(days[1].status, 'present'); assert.equal(days[1].assumed, true); assert.equal(days[1].hours, 9);
  const slip = buildPayslip({ employee: emp, ym: '2026-11', attendance: att, leaves: [], holidays: [], settings: st, today: '2026-12-01' });
  assert.equal(slip.lop_days, 0); assert.equal(slip.net_pay, 30000);
});

ok('Example 7: late arrivals — waiting for HR counts present; rejected counts absent', () => {
  const emp = { id: 'e7', joining_date: '2024-01-01', monthly_salary: 30000 };
  const att = fixture('e7', '2026-11').map((r) => (
    r.work_date === '2026-11-02' ? { ...r, late_minutes: 20 } :
    r.work_date === '2026-11-03' ? { ...r, late_minutes: 75, late_status: 'pending' } :
    r.work_date === '2026-11-04' ? { ...r, late_minutes: 15, late_status: 'rejected' } :
    r.work_date === '2026-11-05' ? { ...r, late_minutes: 30, late_status: 'approved' } : r));
  const days = monthDays({ ym: '2026-11', employee: emp, attendance: att, holidays: [], leaves: [], settings, today: '2026-12-01' });
  assert.equal(days[1].status, 'present'); assert.equal(days[2].status, 'late_pending'); assert.equal(days[3].status, 'absent'); assert.equal(days[4].status, 'present');
  const sum = summarize(days, '2026-11');
  assert.equal(sum.late_marks, 4); assert.equal(sum.late_pending, 1); assert.equal(sum.lop_days, 1);
  const slip = buildPayslip({ employee: emp, ym: '2026-11', attendance: att, leaves: [], holidays: [], settings, today: '2026-12-01' });
  assert.equal(slip.net_pay, 29000);                    // 30,000 × 29 ÷ 30
});

ok('Example 8: a half day costs half a day\'s salary', () => {
  const p = computePay({ salary: 30000, daysInMonth: 30, lopDays: 0.5 });
  assert.equal(p.lopAmount, 500); assert.equal(p.net, 29500);   // one day = 1,000; half day = 500
});

ok('late rule: 3 late marks a month within 1 hour are fine; the 4th, or over an hour, needs a reason', () => {
  const at = (hhmm) => ts('2026-11-10', hhmm);
  const prior = (n) => Array.from({ length: n }, (_, i) => ({ employee_id: 'e', work_date: `2026-11-0${i + 2}`, late_minutes: 10 }));
  assert.deepEqual(lateCheck({ inTime: at('09:58'), settings, attendance: [], employeeId: 'e', today: '2026-11-10' }), { late: 0, needsReason: false, prior: 0 });
  assert.equal(lateCheck({ inTime: at('10:40'), settings, attendance: prior(2), employeeId: 'e', today: '2026-11-10' }).needsReason, false);
  assert.equal(lateCheck({ inTime: at('10:40'), settings, attendance: prior(3), employeeId: 'e', today: '2026-11-10' }).needsReason, true);
  assert.equal(lateCheck({ inTime: at('11:05'), settings, attendance: [], employeeId: 'e', today: '2026-11-10' }).needsReason, true);
});

console.log('\nAmount in words (Indian system)');
ok('lakh and crore', () => {
  assert.equal(numberToWordsIndian(1234567), 'Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven');
  assert.equal(numberToWordsIndian(100000000), 'Ten Crore');
  assert.equal(numberToWordsIndian(250005), 'Two Lakh Fifty Thousand Five');
  assert.equal(amountInWords(1050.5), 'Rupees One Thousand Fifty and Fifty Paise Only');
});

console.log('\nLeave — same scenario as supabase/tests/10_tests.sql (today = 3 Dec 2026)');
const hol = [{ date: '2026-12-25', name: 'Christmas' }];
const HR = { id: 'h', joining_date: '2025-01-10', opening_leave: 2 };
const A = { id: 'a', joining_date: '2026-06-10', opening_leave: 0 };
const B = { id: 'b', joining_date: '2026-06-20', opening_leave: 0 };
const today = '2026-12-03';

ok('accrual start: later of joining and go-live; joining month counts only on/before the 15th', () => {
  assert.equal(accrualStartMonth(HR, settings), '2026-04');
  assert.equal(accrualStartMonth(A, settings), '2026-06');
  assert.equal(accrualStartMonth(B, settings), '2026-07');
  assert.equal(leaveSummary({ employee: HR, leaves: [], settings, holidays: hol, today }).earned, 15.5);
  assert.equal(leaveSummary({ employee: A, leaves: [], settings, holidays: hol, today }).earned, 10.5);
  assert.equal(leaveSummary({ employee: B, leaves: [], settings, holidays: hol, today }).earned, 9);
});

ok('working days skip Sundays and holidays', () => {
  assert.equal(workingDays('2026-12-01', '2026-12-31', settings, hol), 26);
  assert.equal(workingDays('2026-12-21', '2026-12-27', settings, hol), 5);
});

ok('apply / overlap / balance checks match the server', () => {
  const leaves = [];
  const apply = (req) => {
    const r = validateLeaveRequest({ req, employee: A, leaves, settings, holidays: hol, today });
    if (r.ok) leaves.push({ ...req, id: leaves.length + 1, employee_id: 'a', status: 'pending', days: r.days });
    return r;
  };
  assert.equal(apply({ from_date: '2026-12-07', to_date: '2026-12-11', paid: true }).days, 5);
  assert.equal(apply({ from_date: '2026-12-21', to_date: '2026-12-27', paid: true }).days, 5);
  assert.match(apply({ from_date: '2026-12-14', to_date: '2026-12-14', paid: true }).error, /0.5 paid leave day/);
  assert.equal(apply({ from_date: '2026-12-14', to_date: '2026-12-14', paid: true, half_day: true }).days, 0.5);
  assert.match(apply({ from_date: '2026-12-10', to_date: '2026-12-15', paid: false }).error, /already have a pending/);
  assert.match(apply({ from_date: '2026-12-13', to_date: '2026-12-13', paid: false }).error, /holidays or week offs/);
  assert.equal(apply({ from_date: '2026-12-15', to_date: '2026-12-16', paid: false }).days, 2);
  leaves[0].status = 'approved';   // HR approves the first
  leaves[1].status = 'cancelled';  // employee cancels the second
  const s = leaveSummary({ employee: A, leaves, settings, holidays: hol, today });
  assert.deepEqual(s, { earned: 10.5, taken: 5, pending: 0.5, available: 5, unpaidTaken: 0 });
  const ledger = leaveLedger({ employee: A, leaves, settings, holidays: hol, today });
  assert.equal(ledger.length, 7);                                    // Jun → Dec
  assert.deepEqual(ledger[0], { month: '2026-12', opening: 9, added: 1.5, used: 5, closing: 5.5 });
  assert.equal(ledger.at(-1).opening, 0);
});

console.log('\nLocation check');
ok('radius + GPS accuracy, tolerance capped at 100 m', () => {
  const offices = [{ id: 1, name: 'Head Office', lat: 19.076, lng: 72.8777, radius_m: 150 }, { id: 2, name: 'Pune', lat: 18.5204, lng: 73.8567, radius_m: 200 }];
  const near = nearestOffice(19.077, 72.8777, 20, offices);
  assert.equal(near.office.name, 'Head Office'); assert.equal(near.inside, true);
  assert.equal(nearestOffice(19.079, 72.8777, 500, offices).inside, false);   // 334 m > 150 + 100
  assert.equal(nearestOffice(19.07807, 72.8777, 90, offices).inside, true);  // 230 m ≤ 150 + 90
});

console.log('\nValidation');
ok('Aadhaar, PAN, mobile', () => {
  assert.ok(isAadhaar('1234 5678 9012')); assert.ok(!isAadhaar('12345678901'));
  assert.ok(isPAN('ABCDE1234F')); assert.ok(!isPAN('ABCD1234F5'));
  assert.ok(isMobile('9876543210')); assert.ok(!isMobile('+919876543210'));
  assert.equal(maskAadhaar('123456789012'), 'XXXX XXXX 9012');
});

console.log(`\nAll ${n} calculation checks passed.\n`);
