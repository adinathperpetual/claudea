// Data layer. One interface, two back ends:
//   • live — Supabase (when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set at build time)
//   • demo — built-in sample data kept in this browser's localStorage
import { createClient } from '@supabase/supabase-js';
import { makeDemoData, DEMO_EMPLOYEE_ID, DEMO_HR_ID } from './demoData.js';
import { todayIST, monthOf, addMonths, prevMonth, addDays } from '../lib/dates.js';
import { nearestOffice, fmtDistance } from '../lib/geo.js';
import { validateLeaveRequest, leaveSummary } from '../lib/leave.js';
import { buildPayslip } from '../lib/payroll.js';
import { lateCheck } from '../lib/late.js';

const env = import.meta.env;
// GitHub secrets (VITE_*) win when set; otherwise hrms/.env (NEXT_PUBLIC_*) is used.
const URL_ = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const IS_DEMO = !URL_ || !KEY;

/** Turn database / network errors into sentences that say what to do. */
export function friendlyError(err) {
  const msg = err?.message || String(err || 'Something went wrong');
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Could not reach the server. Check your internet connection and try again.';
  if (/Invalid login credentials/i.test(msg)) return 'That email and password don’t match. Check both, or use “Forgot password”.';
  if (/Email not confirmed/i.test(msg)) return 'Please confirm your email first — open the link we sent you, then sign in.';
  if (/EMAIL_NOT_REGISTERED|Database error saving new user/i.test(msg)) return 'This email isn’t in the employee list yet. Ask HR to add your work email, then try again.';
  if (/User already registered/i.test(msg)) return 'You already have a password. Use “Sign in”, or “Forgot password” if you can’t remember it.';
  if (/Password should be at least/i.test(msg)) return 'Use a password of at least 8 characters.';
  if (/rate limit/i.test(msg)) return 'Too many emails sent in a short time. Wait a few minutes and try again.';
  if (/JWT expired|session.*missing/i.test(msg)) return 'Your session has expired. Sign in again.';
  if (/^LATE_REASON_REQUIRED:/.test(msg)) return msg.replace(/^LATE_REASON_REQUIRED:\s*/, '');
  if (/Token has expired|otp.*(expired|invalid)|invalid.*(otp|token)/i.test(msg)) return 'That code is wrong or has expired. Check the latest email, or send a new code.';
  if (/same.*password|different from the old/i.test(msg)) return 'Choose a password you haven’t used before.';
  if (/settings_brand_chk/i.test(msg)) return 'The app name must be 2–60 characters, and the logo must be a smaller image.';
  if (/duplicate key.*emp_code/i.test(msg)) return 'Another employee already has this employee ID.';
  if (/duplicate key.*email/i.test(msg)) return 'Another employee already uses this email.';
  if (/row-level security|permission denied/i.test(msg)) return 'You don’t have permission to do that. Only HR can make this change.';
  return msg.replace(/^ERROR:\s*/, '');
}

const blankToNull = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? null : v]));
const EMP_FIELDS = ['emp_code', 'full_name', 'email', 'mobile', 'dob', 'joining_date', 'aadhaar', 'pan', 'address', 'department', 'designation', 'monthly_salary', 'opening_leave', 'role', 'active'];

// ---------------------------------------------------------------- live
function liveApi() {
  const sb = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } });
  const unwrap = ({ data, error }) => { if (error) throw error; return data; };
  async function all(build) {
    const out = []; const size = 1000;
    for (let from = 0; ; from += size) {
      const rows = unwrap(await build().range(from, from + size - 1));
      out.push(...rows);
      if (rows.length < size) return out;
    }
  }
  const redirect = () => window.location.origin + window.location.pathname;
  return {
    mode: 'live',
    client: sb,
    async init() { await sb.auth.getSession(); },
    async getSession() { return (await sb.auth.getSession()).data.session; },
    onAuth(cb) { const { data } = sb.auth.onAuthStateChange((event, session) => cb(event, session)); return () => data.subscription.unsubscribe(); },
    async signIn(email, password) { unwrap(await sb.auth.signInWithPassword({ email: email.trim(), password })); },
    async signUp(email, password) {
      const data = unwrap(await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirect() } }));
      return { needsConfirmation: !data.session };
    },
    async sendReset(email) { unwrap(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect() })); },
    async verifyRecovery(email, code) { unwrap(await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' })); },
    async verifyTokenHash(token_hash) { unwrap(await sb.auth.verifyOtp({ token_hash, type: 'recovery' })); },
    async updatePassword(password) { unwrap(await sb.auth.updateUser({ password })); },
    async signOut() { await sb.auth.signOut(); },
    async me() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return null;
      return unwrap(await sb.from('employees').select('*').eq('user_id', user.id).maybeSingle());
    },
    async getSettings() { return unwrap(await sb.from('settings').select('*').eq('id', 1).single()); },
    async getBranding() { return unwrap(await sb.rpc('public_branding')); },
    async saveSettings(s) { const { id: _i, updated_at: _u, ...rest } = s; return unwrap(await sb.from('settings').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', 1).select().single()); },
    async listOffices() { return unwrap(await sb.from('office_locations').select('*').order('id')); },
    async saveOffice(o) {
      const row = { name: o.name, lat: Number(o.lat), lng: Number(o.lng), radius_m: Number(o.radius_m), active: o.active !== false };
      return unwrap(o.id ? await sb.from('office_locations').update(row).eq('id', o.id).select().single() : await sb.from('office_locations').insert(row).select().single());
    },
    async deleteOffice(id) { unwrap(await sb.from('office_locations').delete().eq('id', id)); },
    async listHolidays() { return unwrap(await sb.from('holidays').select('*').order('date')); },
    async saveHoliday(h) { return unwrap(await sb.from('holidays').upsert({ date: h.date, name: h.name }).select().single()); },
    async deleteHoliday(date) { unwrap(await sb.from('holidays').delete().eq('date', date)); },
    async saveHolidays(list) { return unwrap(await sb.from('holidays').upsert(list.map((h) => ({ date: h.date, name: h.name }))).select()); },
    async listEmployees() { return all(() => sb.from('employees').select('*').order('emp_code')); },
    async saveEmployee(e) {
      const row = blankToNull(Object.fromEntries(EMP_FIELDS.map((k) => [k, e[k]])));
      row.pan = row.pan ? row.pan.toUpperCase() : null;
      row.aadhaar = row.aadhaar ? String(row.aadhaar).replace(/\s/g, '') : null;
      row.email = row.email.trim().toLowerCase();
      return unwrap(e.id ? await sb.from('employees').update(row).eq('id', e.id).select().single() : await sb.from('employees').insert(row).select().single());
    },
    async listAttendance({ from, to, employeeId } = {}) {
      return all(() => { let q = sb.from('attendance').select('*').order('work_date'); if (from) q = q.gte('work_date', from); if (to) q = q.lte('work_date', to); if (employeeId) q = q.eq('employee_id', employeeId); return q; });
    },
    async punch({ lat, lng, accuracy, lateReason }) { return unwrap(await sb.rpc('punch', { p_lat: lat, p_lng: lng, p_accuracy: accuracy, p_late_reason: lateReason || null })); },
    async decideLate(id, approve) { return unwrap(await sb.rpc('decide_late', { p_id: id, p_approve: approve })); },
    async correctAttendance({ employee_id, work_date, status, reason, by }) {
      const row = { employee_id, work_date, override_status: status || null, override_reason: status ? reason : null, override_by: status ? by : null, override_at: status ? new Date().toISOString() : null };
      return unwrap(await sb.from('attendance').upsert(row, { onConflict: 'employee_id,work_date' }).select().single());
    },
    async listLeaves({ employeeId } = {}) { return all(() => { let q = sb.from('leave_requests').select('*').order('from_date', { ascending: false }); if (employeeId) q = q.eq('employee_id', employeeId); return q; }); },
    async applyLeave(r) { return unwrap(await sb.rpc('apply_leave', { p_from: r.from_date, p_to: r.to_date, p_half_day: !!r.half_day, p_paid: !!r.paid, p_reason: r.reason || '' })); },
    async cancelLeave(id) { return unwrap(await sb.rpc('cancel_leave', { p_id: id })); },
    async decideLeave(id, approve) { return unwrap(await sb.rpc('decide_leave', { p_id: id, p_approve: approve })); },
    async leaveBalance(employeeId) { const b = unwrap(await sb.rpc('leave_balance', { p_employee: employeeId })); return { earned: +b.earned, taken: +b.taken, pending: +b.pending, available: +b.available, unpaidTaken: +b.unpaid_taken }; },
    async teamBirthdays() { return unwrap(await sb.rpc('team_birthdays')); },
    async listAdjustments(ym) { return unwrap(await sb.from('salary_adjustments').select('*').eq('month', ym + '-01')); },
    async saveAdjustment(a) { return unwrap(await sb.from('salary_adjustments').upsert({ ...a, updated_at: new Date().toISOString() }).select().single()); },
    async savePayslips(ym, slips) {
      const now = new Date().toISOString();
      return unwrap(await sb.from('payslips').upsert(slips.map((d) => ({ employee_id: d.employee.id, month: ym + '-01', data: d, net_pay: d.net_pay, updated_at: now })), { onConflict: 'employee_id,month' }).select('id'));
    },
    async listDocuments() { return all(() => sb.from('hr_documents').select('*').order('created_at', { ascending: false })); },
    async saveDocument(d) { return unwrap(await sb.from('hr_documents').insert({ employee_id: d.employee_id, doc_type: d.doc_type, title: d.title, data: d.data, issued_on: d.issued_on }).select().single()); },
    async listPayslips({ employeeId } = {}) { let q = sb.from('payslips').select('*').order('month', { ascending: false }); if (employeeId) q = q.eq('employee_id', employeeId); return unwrap(await q); },
  };
}

// ---------------------------------------------------------------- demo
const STORE = 'pc-hrms-demo-v1';
const SESSION = 'pc-hrms-demo-session';
const wait = (ms = 280) => new Promise((r) => setTimeout(r, ms));
class DemoError extends Error {}

function demoApi() {
  let db;
  const load = () => {
    try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && s.createdOn === todayIST()) return s; } catch { /* ignore */ }
    const fresh = { ...makeDemoData(), createdOn: todayIST(), seq: 1000 };
    try { localStorage.setItem(STORE, JSON.stringify(fresh)); } catch { /* ignore */ }
    return fresh;
  };
  db = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch { /* private mode */ } };
  const listeners = new Set();
  const emit = (ev) => listeners.forEach((cb) => cb(ev, api.sessionObj()));
  const uid = () => { try { return localStorage.getItem(SESSION); } catch { return null; } };
  const me = () => db.employees.find((e) => e.id === uid());
  const isHr = () => me()?.role === 'hr';
  const requireHr = () => { if (!isHr()) throw new DemoError('Only HR can make this change.'); };
  const clone = (x) => JSON.parse(JSON.stringify(x));

  const api = {
    mode: 'demo',
    sessionObj() { const id = uid(); return id ? { user: { id, email: me()?.email } } : null; },
    async init() {},
    async getSession() { return api.sessionObj(); },
    onAuth(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    async quickLogin(role) { await wait(350); localStorage.setItem(SESSION, role === 'hr' ? DEMO_HR_ID : DEMO_EMPLOYEE_ID); emit('SIGNED_IN'); },
    async signIn(email) {
      await wait();
      const e = db.employees.find((x) => x.email === email.trim().toLowerCase() && x.active);
      if (!e) throw new DemoError('Invalid login credentials');
      localStorage.setItem(SESSION, e.id); emit('SIGNED_IN');
    },
    async signUp(email) { await wait(); if (!db.employees.some((x) => x.email === email.trim().toLowerCase())) throw new DemoError('EMAIL_NOT_REGISTERED'); return { needsConfirmation: true }; },
    async sendReset() { await wait(); },
    async verifyRecovery(email, code) { await wait(); if (!/^\d{6,10}$/.test(code.trim())) throw new DemoError('Token has expired or is invalid'); },
    async verifyTokenHash() { await wait(); },
    async updatePassword() { await wait(); },
    async signOut() { localStorage.removeItem(SESSION); emit('SIGNED_OUT'); },
    resetDemo() { localStorage.removeItem(STORE); db = load(); },
    async me() { await wait(120); return me() ? clone(me()) : null; },
    async getSettings() { await wait(120); return clone(db.settings); },
    async getBranding() { return { app_name: db.settings.app_name, logo_data: db.settings.logo_data }; },
    async saveSettings(s) { requireHr(); await wait(); db.settings = { ...db.settings, ...s }; save(); return clone(db.settings); },
    async listOffices() { await wait(100); return clone(db.offices); },
    async saveOffice(o) {
      requireHr(); await wait();
      const row = { ...o, lat: Number(o.lat), lng: Number(o.lng), radius_m: Number(o.radius_m), active: o.active !== false };
      if (o.id) db.offices = db.offices.map((x) => (x.id === o.id ? row : x)); else db.offices.push({ ...row, id: ++db.seq });
      save(); return row;
    },
    async deleteOffice(id) { requireHr(); await wait(); db.offices = db.offices.filter((o) => o.id !== id); save(); },
    async listHolidays() { await wait(100); return clone(db.holidays); },
    async saveHoliday(h) { requireHr(); await wait(); db.holidays = [...db.holidays.filter((x) => x.date !== h.date), h].sort((a, b) => a.date.localeCompare(b.date)); save(); return h; },
    async deleteHoliday(date) { requireHr(); await wait(); db.holidays = db.holidays.filter((h) => h.date !== date); save(); },
    async saveHolidays(list) { requireHr(); await wait(); const m = new Map(db.holidays.map((h) => [h.date, h])); list.forEach((h) => m.set(h.date, { date: h.date, name: h.name })); db.holidays = [...m.values()].sort((a, b) => a.date.localeCompare(b.date)); save(); return list; },
    async listEmployees() { await wait(); return clone(isHr() ? db.employees : db.employees.filter((e) => e.id === uid())); },
    async saveEmployee(e) {
      requireHr(); await wait();
      const row = blankToNull(Object.fromEntries(EMP_FIELDS.map((k) => [k, e[k]])));
      row.email = row.email.trim().toLowerCase(); row.pan = row.pan ? row.pan.toUpperCase() : null;
      if (db.employees.some((x) => x.id !== e.id && x.emp_code === row.emp_code)) throw new DemoError('duplicate key emp_code');
      if (db.employees.some((x) => x.id !== e.id && x.email === row.email)) throw new DemoError('duplicate key email');
      if (e.id) db.employees = db.employees.map((x) => (x.id === e.id ? { ...x, ...row } : x));
      else db.employees.push({ ...row, id: 'emp-' + ++db.seq });
      save(); return row;
    },
    async listAttendance({ from, to, employeeId } = {}) {
      await wait();
      return clone(db.attendance.filter((a) => (isHr() || a.employee_id === uid()) && (!from || a.work_date >= from) && (!to || a.work_date <= to) && (!employeeId || a.employee_id === employeeId)));
    },
    async punch({ lat, lng, accuracy, lateReason }) {
      await wait(500);
      const emp = me(); const today = todayIST();
      const existing = db.attendance.find((a) => a.employee_id === emp.id && a.work_date === today);
      let late = { late: 0, needsReason: false };
      if (!existing?.in_time) {
        late = lateCheck({ inTime: new Date().toISOString(), settings: db.settings, attendance: db.attendance, employeeId: emp.id, today });
        if (late.needsReason && (lateReason || '').trim().length < 3) throw new DemoError(`LATE_REASON_REQUIRED: You are ${late.late} min late today. Add a reason — HR will review it.`);
      }
      const lateFields = late.late ? { late_minutes: late.late, late_reason: lateReason?.trim() || null, late_status: late.needsReason ? 'pending' : null } : { late_minutes: 0 };
      let near = lat != null ? nearestOffice(lat, lng, accuracy, db.offices) : null;
      let simulated = false;
      if (!near?.inside) { // Demo: pretend you're at the office so every screen can be tried from anywhere.
        const o = db.offices[0]; near = { office: o, distance: 24, inside: true }; simulated = true; lat = o.lat; lng = o.lng;
      }
      let row = db.attendance.find((a) => a.employee_id === emp.id && a.work_date === today);
      const now = new Date().toISOString();
      let action;
      if (!row) { row = { id: ++db.seq, employee_id: emp.id, work_date: today, in_time: now, in_lat: lat, in_lng: lng, in_accuracy_m: accuracy, in_distance_m: near.distance, in_office_id: near.office.id, out_time: null, ...lateFields }; db.attendance.push(row); action = 'in'; }
      else if (!row.in_time) { Object.assign(row, { in_time: now, in_lat: lat, in_lng: lng, in_distance_m: near.distance, in_office_id: near.office.id, ...lateFields }); action = 'in'; }
      else if (!row.out_time) { Object.assign(row, { out_time: now, out_lat: lat, out_lng: lng, out_distance_m: near.distance, out_office_id: near.office.id }); action = 'out'; }
      else throw new DemoError('You have already punched out today. See you tomorrow!');
      save();
      return { action, time: now, office: near.office.name, distance_m: near.distance, simulated, late_minutes: row.late_minutes, late_status: row.late_status, row: clone(row) };
    },
    async decideLate(id, approve) {
      requireHr(); await wait();
      const a = db.attendance.find((x) => x.id === id && x.late_status === 'pending');
      if (!a) throw new DemoError('That late arrival has already been decided.');
      a.late_status = approve ? 'approved' : 'rejected'; save(); return clone(a);
    },
    async correctAttendance({ employee_id, work_date, status, reason }) {
      requireHr(); await wait();
      if (status && (!reason || reason.trim().length < 3)) throw new DemoError('Add a reason (at least 3 characters) so the change is on record.');
      let row = db.attendance.find((a) => a.employee_id === employee_id && a.work_date === work_date);
      if (!row) { row = { id: ++db.seq, employee_id, work_date, in_time: null, out_time: null }; db.attendance.push(row); }
      Object.assign(row, { override_status: status || null, override_reason: status ? reason : null, override_at: new Date().toISOString() });
      save(); return clone(row);
    },
    async listLeaves({ employeeId } = {}) {
      await wait();
      return clone(db.leaves.filter((l) => (isHr() || l.employee_id === uid()) && (!employeeId || l.employee_id === employeeId)).sort((a, b) => b.from_date.localeCompare(a.from_date)));
    },
    async applyLeave(req) {
      await wait(400);
      const emp = me();
      const v = validateLeaveRequest({ req: { ...req, employee_id: emp.id }, employee: emp, leaves: db.leaves, settings: db.settings, holidays: db.holidays });
      if (!v.ok) throw new DemoError(v.error);
      const row = { id: ++db.seq, employee_id: emp.id, from_date: req.from_date, to_date: req.to_date, half_day: !!req.half_day, paid: !!req.paid, days: v.days, reason: req.reason || '', status: 'pending', created_at: new Date().toISOString() };
      db.leaves.push(row); save(); return clone(row);
    },
    async cancelLeave(id) {
      await wait();
      const l = db.leaves.find((x) => x.id === id && x.employee_id === uid() && x.status === 'pending');
      if (!l) throw new DemoError('Only your own requests that are still waiting for HR can be cancelled.');
      l.status = 'cancelled'; save(); return clone(l);
    },
    async decideLeave(id, approve) {
      requireHr(); await wait();
      const l = db.leaves.find((x) => x.id === id && x.status === 'pending');
      if (!l) throw new DemoError('That request is no longer waiting — it may have been cancelled.');
      l.status = approve ? 'approved' : 'rejected'; l.decided_at = new Date().toISOString(); save(); return clone(l);
    },
    async leaveBalance(employeeId) {
      await wait(150);
      const emp = db.employees.find((e) => e.id === (employeeId || uid()));
      return leaveSummary({ employee: emp, leaves: db.leaves, settings: db.settings, holidays: db.holidays });
    },
    async teamBirthdays() { await wait(100); return db.employees.filter((e) => e.active && e.dob).map((e) => ({ employee_id: e.id, full_name: e.full_name, designation: e.designation, department: e.department, birthday: e.dob.slice(5) })); },
    async listAdjustments(ym) { await wait(100); return clone(db.adjustments.filter((a) => a.month === ym + '-01' && (isHr() || a.employee_id === uid()))); },
    async saveAdjustment(a) {
      requireHr(); await wait(150);
      db.adjustments = [...db.adjustments.filter((x) => !(x.employee_id === a.employee_id && x.month === a.month)), a]; save(); return a;
    },
    async savePayslips(ym, slips) { requireHr(); await wait(400); db.published = { ...(db.published || {}), [ym]: true }; save(); return slips; },
    async listDocuments() { requireHr(); await wait(); return clone(db.documents || []); },
    async saveDocument(d) { requireHr(); await wait(); const row = { ...d, id: ++db.seq, created_at: new Date().toISOString() }; db.documents = [row, ...(db.documents || [])]; save(); return row; },
    async listPayslips({ employeeId } = {}) {
      await wait();
      // Demo: slips for every finished month since go-live, as the monthly job would have made.
      const today = todayIST(); const last = prevMonth(monthOf(today));
      const out = [];
      for (const e of db.employees.filter((x) => x.active && (isHr() || x.id === uid()) && (!employeeId || x.id === employeeId))) {
        for (let m = last, i = 0; i < 6; m = addMonths(m, -1), i++) {
          if (m < monthOf(db.settings.go_live_date) || m < monthOf(e.joining_date)) break;
          const data = buildPayslip({ employee: e, ym: m, attendance: db.attendance, leaves: db.leaves, holidays: db.holidays, settings: db.settings, adjustment: db.adjustments.find((a) => a.employee_id === e.id && a.month === m + '-01'), today });
          out.push({ id: `${e.id}-${m}`, employee_id: e.id, month: m + '-01', data, net_pay: data.net_pay, emailed_at: addDays(addMonths(m, 1) + '-05', 0) + 'T03:30:00Z' });
        }
      }
      return out;
    },
  };
  return api;
}

export const api = IS_DEMO ? demoApi() : liveApi();
export { fmtDistance };
