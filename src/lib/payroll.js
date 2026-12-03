// Salary computation — the single source of truth for the Payroll screen,
// the in-app payslip download and the monthly email job.
import { monthDays, summarize } from './attendance.js';
import { parseMonth, daysInMonth, todayIST } from './dates.js';

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Net pay = monthly salary × paid days ÷ days in month + bonus + incentive − other deduction
 * Paid days = days in month − loss-of-pay days
 * Loss-of-pay days: absent = 1, half day = 0.5, unpaid leave = 1, each day before joining = 1.
 */
export function computePay({ salary, daysInMonth: dim, lopDays, bonus = 0, incentive = 0, otherDeduction = 0 }) {
  const s = Number(salary) || 0;
  const paidDays = Math.max(0, dim - lopDays);
  const earned = Math.round((s * paidDays) / dim);
  const lopAmount = s - earned;
  const b = Number(bonus) || 0, i = Number(incentive) || 0, o = Number(otherDeduction) || 0;
  return {
    salary: s, paidDays, lopDays, earned, lopAmount,
    bonus: b, incentive: i, otherDeduction: o,
    totalEarnings: r2(s + b + i),
    totalDeductions: r2(lopAmount + o),
    net: r2(earned + b + i - o),
  };
}

/** Everything needed to print or email one slip. Stored as payslips.data. */
export function buildPayslip({ employee, ym, attendance, leaves, holidays, settings, adjustment, today = todayIST() }) {
  const days = monthDays({ ym, employee, attendance, holidays, leaves, settings, today });
  const summary = summarize(days, ym);
  const { y, m } = parseMonth(ym);
  const pay = computePay({
    salary: employee.monthly_salary,
    daysInMonth: daysInMonth(y, m),
    lopDays: summary.lop_days,
    bonus: adjustment?.bonus, incentive: adjustment?.incentive, otherDeduction: adjustment?.other_deduction,
  });
  const aad = String(employee.aadhaar || '').replace(/\D/g, '');
  return {
    version: 1,
    month: ym,
    company: { name: settings.company_name || 'Perpetual Capital', address: settings.company_address || '' },
    employee: {
      id: employee.id, emp_code: employee.emp_code, full_name: employee.full_name, email: employee.email,
      designation: employee.designation || '', department: employee.department || '',
      joining_date: employee.joining_date, pan: employee.pan || '', aadhaar_last4: aad ? aad.slice(-4) : '',
    },
    days_in_month: summary.days_in_month,
    lop_days: summary.lop_days,
    paid_days: pay.paidDays,
    earnings: [
      { label: 'Monthly salary', amount: pay.salary },
      { label: 'Bonus', amount: pay.bonus },
      { label: 'Incentive', amount: pay.incentive },
    ],
    deductions: [
      { label: `Loss of pay (${summary.lop_days} day${summary.lop_days === 1 ? '' : 's'})`, amount: pay.lopAmount },
      { label: 'Other deduction', amount: pay.otherDeduction },
    ],
    total_earnings: pay.totalEarnings,
    total_deductions: pay.totalDeductions,
    net_pay: pay.net,
    note: adjustment?.note || '',
    summary, // used by the Payroll screen; deliberately NOT printed on the slip
  };
}

/** Run buildPayslip for many employees at once. */
export function buildPayroll({ employees, ym, attendance, leaves, holidays, settings, adjustments = [], today }) {
  const adj = new Map(adjustments.filter((a) => a.month?.slice(0, 7) === ym).map((a) => [a.employee_id, a]));
  return employees.map((e) => buildPayslip({ employee: e, ym, attendance, leaves, holidays, settings, adjustment: adj.get(e.id), today }));
}
