// Built-in sample data for demo mode (and for testing the payslip job without a database).
// Deterministic: the same "today" always produces the same data.
import { addDays, eachDay, dow, todayIST, monthOf, addMonths, prevMonth } from '../lib/dates.js';
import { DEFAULT_SETTINGS, isWeekOff } from '../lib/attendance.js';
import { requestDays } from '../lib/leave.js';

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ist = (date, minutes) => new Date(`${date}T00:00:00+05:30`).getTime() + minutes * 60000;

export const DEMO_EMPLOYEE_ID = 'emp-arjun';
export const DEMO_HR_ID = 'emp-hema';

export function makeDemoData(today = todayIST()) {
  const goLive = addMonths(monthOf(today), -8) + '-01';
  const settings = { ...DEFAULT_SETTINGS, company_name: 'Perpetual Capital', company_address: 'Level 9, One BKC, Bandra Kurla Complex, Mumbai 400051', hr_email: 'careers@perpetualcapital.in', go_live_date: goLive };
  const offices = [
    { id: 1, name: 'BKC Head Office', lat: 19.0654, lng: 72.8679, radius_m: 150, active: true },
    { id: 2, name: 'Pune Branch', lat: 18.5362, lng: 73.8939, radius_m: 200, active: true },
  ];
  const y = Number(today.slice(0, 4));
  const holidays = [
    [`${y}-01-26`, 'Republic Day'], [`${y}-03-04`, 'Holi'], [`${y}-04-03`, 'Good Friday'], [`${y}-05-01`, 'Maharashtra Day'],
    [`${y}-08-15`, 'Independence Day'], [`${y}-09-14`, 'Ganesh Chaturthi'], [`${y}-10-02`, 'Gandhi Jayanti'], [`${y}-10-20`, 'Dussehra'],
    [`${y}-11-09`, 'Diwali (Balipratipada)'], [`${y}-12-25`, 'Christmas'], [`${y + 1}-01-26`, 'Republic Day'], [`${y + 1}-03-23`, 'Holi'],
    [`${y - 1}-12-25`, 'Christmas'], [`${y - 1}-11-01`, 'Diwali'],
  ].map(([date, name]) => ({ date, name })).sort((a, b) => a.date.localeCompare(b.date));

  const mmdd = (offset) => addDays(today, offset).slice(5);
  const people = [
    [DEMO_HR_ID, 'PC001', 'Hema Rao', 'Human Resources', 'HR Manager', 95000, 'hr', '2023-02-01', `1988-${mmdd(9)}`],
    [DEMO_EMPLOYEE_ID, 'PC002', 'Arjun Mehta', 'Research', 'Equity Research Analyst', 72000, 'employee', '2024-07-08', '1995-03-18'],
    ['emp-priya', 'PC003', 'Priya Nair', 'Operations', 'Operations Lead', 68000, 'employee', '2022-11-14', `1992-${mmdd(3)}`],
    ['emp-rohan', 'PC004', 'Rohan Kulkarni', 'Sales', 'Relationship Manager', 54000, 'employee', '2025-01-06', '1994-08-02'],
    ['emp-sneha', 'PC005', 'Sneha Iyer', 'Finance', 'Accounts Executive', 42000, 'employee', '2024-03-11', `1997-${mmdd(-6)}`],
    ['emp-vikram', 'PC006', 'Vikram Singh', 'Research', 'Portfolio Manager', 150000, 'employee', '2021-06-01', '1985-01-29'],
    ['emp-ananya', 'PC007', 'Ananya Desai', 'Compliance', 'Compliance Officer', 80000, 'employee', '2023-09-18', '1990-06-05'],
    ['emp-kabir', 'PC008', 'Kabir Shaikh', 'Technology', 'Software Engineer', 88000, 'employee', '2025-05-12', '1998-10-21'],
    ['emp-meera', 'PC009', 'Meera Joshi', 'Sales', 'Client Associate', 36000, 'employee', addDays(today, -40), '2000-02-14'],
    ['emp-farhan', 'PC010', 'Farhan Qureshi', 'Operations', 'Back Office Executive', 32000, 'employee', '2024-10-01', '1996-12-09'],
  ];
  const employees = people.map(([id, emp_code, full_name, department, designation, monthly_salary, role, joining_date, dob], i) => ({
    id, emp_code, full_name, department, designation, monthly_salary, role, joining_date, dob,
    email: full_name.toLowerCase().split(' ')[0] + '@perpetualcapital.in',
    mobile: '98' + String(20345678 + i * 1111111).slice(0, 8),
    aadhaar: String(4321_0000_0000 + i * 97531357).padStart(12, '7').slice(0, 12),
    pan: ['ABCPR', 'BKMPM', 'CNRPN', 'DKLPK', 'EIYPI', 'FSGPS', 'GDSPD', 'HSKPS', 'JJSPJ', 'KQRPQ'][i] + String(1234 + i * 811).slice(0, 4) + 'FGHJKLMNPQ'[i],
    address: ['Andheri West, Mumbai', 'Powai, Mumbai', 'Thane West', 'Kothrud, Pune', 'Chembur, Mumbai', 'Bandra West, Mumbai', 'Vashi, Navi Mumbai', 'Baner, Pune', 'Dadar, Mumbai', 'Kurla, Mumbai'][i],
    opening_leave: [4, 2, 6, 0, 1.5, 8, 3, 0, 0, 1][i],
    active: true,
  }));
  employees.push({ id: 'emp-old', emp_code: 'PC011', full_name: 'Nikhil Bhatt', department: 'Sales', designation: 'Relationship Manager', monthly_salary: 50000, role: 'employee', joining_date: '2022-04-04', dob: '1991-07-07', email: 'nikhil.b@perpetualcapital.in', mobile: '9811122233', aadhaar: '', pan: '', address: '', opening_leave: 0, active: false });

  const hol = new Set(holidays.map((h) => h.date));
  const leaves = [];
  let leaveId = 1;
  const addLeave = (employee_id, from, to, paid, status, reason, half_day = false) => {
    const l = { id: leaveId++, employee_id, from_date: from, to_date: to, paid, half_day, status, reason, created_at: new Date(ist(addDays(from, -7), 600)).toISOString() };
    l.days = requestDays(l, settings, holidays);
    leaves.push(l);
  };
  // Find the n-th working day offset from today (negative = past)
  const wd = (n) => { let d = today, c = 0; const step = n < 0 ? -1 : 1; while (c !== n) { d = addDays(d, step); if (!isWeekOff(d, settings) && !hol.has(d)) c += step; } return d; };
  addLeave(DEMO_EMPLOYEE_ID, wd(-38), wd(-36), true, 'approved', 'Sister’s wedding in Nashik');
  addLeave(DEMO_EMPLOYEE_ID, wd(-12), wd(-12), true, 'approved', 'Doctor’s appointment', true);
  addLeave(DEMO_EMPLOYEE_ID, wd(-70), wd(-70), false, 'approved', 'Personal work');
  addLeave(DEMO_EMPLOYEE_ID, wd(9), wd(10), true, 'pending', 'Family function in Pune');
  addLeave('emp-priya', wd(-2), wd(1), true, 'approved', 'Vacation');
  addLeave('emp-rohan', wd(3), wd(3), true, 'pending', 'Bank work');
  addLeave('emp-sneha', wd(5), wd(7), false, 'pending', 'Exam preparation');
  addLeave('emp-vikram', wd(-20), wd(-16), true, 'approved', 'Annual holiday');
  addLeave('emp-ananya', wd(-5), wd(-5), true, 'rejected', 'Quarter-end — please reschedule');
  addLeave('emp-kabir', wd(0) === today ? today : wd(1), wd(0) === today ? today : wd(1), true, 'approved', 'Moving house');
  addLeave('emp-farhan', wd(-25), wd(-24), true, 'cancelled', 'Plans changed');

  const attendance = [];
  let attId = 1;
  const r = rng(Number(today.replaceAll('-', '')) % 100000);
  const from = addMonths(monthOf(today), -7) + '-01';
  for (const e of employees.filter((e) => e.active)) {
    for (const d of eachDay(from, today)) {
      if (d < e.joining_date || isWeekOff(d, settings) || hol.has(d)) continue;
      const leave = leaves.find((l) => l.employee_id === e.id && l.status === 'approved' && l.from_date <= d && d <= l.to_date);
      if (leave && !leave.half_day) continue;
      const x = r();
      const isToday = d === today;
      if (isToday && (e.id === DEMO_EMPLOYEE_ID || e.id === DEMO_HR_ID)) continue; // let the visitor punch in themselves
      if (isToday && ['emp-farhan', 'emp-meera'].includes(e.id)) continue;            // not in yet
      if (!isToday && x < 0.035) continue;                                             // absent
      const officeId = e.address.includes('Pune') ? 2 : 1;
      const o = offices[officeId - 1];
      const inMin = 9 * 60 + 18 + Math.floor(r() * 44);
      let outMin = inMin + 8.6 * 60 + Math.floor(r() * 95);
      if (leave?.half_day || x > 0.975) outMin = inMin + 3.5 * 60 + Math.floor(r() * 50);
      const missed = !isToday && x > 0.955 && x <= 0.975;
      const jitter = () => (r() - 0.5) * 0.0012;
      const row = {
        id: attId++, employee_id: e.id, work_date: d,
        in_time: new Date(ist(d, inMin)).toISOString(), in_lat: o.lat + jitter(), in_lng: o.lng + jitter(), in_accuracy_m: 12 + Math.round(r() * 30), in_distance_m: 8 + Math.round(r() * 70), in_office_id: o.id,
        out_time: null, out_lat: null, out_lng: null, out_distance_m: null, out_office_id: null,
        override_status: null, override_reason: null, late_minutes: Math.max(0, inMin - 600), late_reason: null, late_status: null,
      };
      if (!isToday && !missed) Object.assign(row, { out_time: new Date(ist(d, outMin)).toISOString(), out_lat: o.lat + jitter(), out_lng: o.lng + jitter(), out_accuracy_m: 15, out_distance_m: 10 + Math.round(r() * 60), out_office_id: o.id });
      attendance.push(row);
    }
  }
  // Late arrivals for HR to decide: one today, one earlier this month.
  const rohanToday = attendance.find((a) => a.employee_id === 'emp-rohan' && a.work_date === today);
  if (rohanToday) Object.assign(rohanToday, { in_time: new Date(ist(today, 11 * 60 + 14)).toISOString(), late_minutes: 74, late_reason: 'Local train cancelled at Thane — took the next one', late_status: 'pending' });
  const snehaLate = attendance.filter((a) => a.employee_id === 'emp-sneha' && a.work_date < today && a.work_date.slice(0, 7) === today.slice(0, 7)).slice(0, 1);
  snehaLate.forEach((a) => Object.assign(a, { in_time: new Date(ist(a.work_date, 10 * 60 + 25)).toISOString(), late_minutes: 25 }));
  // One HR correction so the feature is visible.
  const fix = attendance.find((a) => a.employee_id === 'emp-rohan' && a.work_date < addDays(today, -10));
  if (fix) Object.assign(fix, { override_status: 'present', override_reason: 'Client meeting at Lower Parel — confirmed by manager' });

  const lm = prevMonth(monthOf(today));
  const adjustments = [
    { employee_id: 'emp-rohan', month: lm + '-01', bonus: 0, incentive: 6500, other_deduction: 0, note: 'Q3 sales incentive' },
    { employee_id: 'emp-vikram', month: lm + '-01', bonus: 25000, incentive: 0, other_deduction: 0, note: 'Performance bonus' },
    { employee_id: 'emp-farhan', month: lm + '-01', bonus: 0, incentive: 0, other_deduction: 2000, note: 'Salary advance recovery' },
  ];
  return { settings, offices, holidays, employees, attendance, leaves, adjustments, payslips: [] };
}
