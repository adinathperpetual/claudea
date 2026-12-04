#!/usr/bin/env node
// Perpetual Capital HRMS — monthly salary slip job.
// Generates last month's slip for every active employee, saves it to the payslips table,
// and emails the PDF through Microsoft 365 (smtp.office365.com:587, STARTTLS).
//
// Environment:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   database (service role bypasses RLS)
//   SMTP_USER, SMTP_PASS                      Microsoft 365 mailbox used to send
//   MAIL_FROM        optional "From" address (defaults to SMTP_USER; needs Send As rights)
//   MONTH            optional YYYY-MM (defaults to last month, India time)
//   EMPLOYEE_ID      optional employee ID (e.g. PC002) to run for one person
//   RESEND=true      email again even if this month's slip was already emailed
//   DRY_RUN=true     write PDFs to OUT_DIR only — no database writes, no emails
//   OUT_DIR          folder for dry-run PDFs (default ./payslips-out)
// With DRY_RUN=true and no SUPABASE_URL, the built-in demo data is used.

import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { buildPayslip } from '../src/lib/payroll.js';
import { payslipPdf, payslipFileName, PRODUCT_NAME } from '../src/lib/payslipPdf.js';
import { todayIST, monthOf, prevMonth, monthStart, monthEnd, monthLabel } from '../src/lib/dates.js';
import { DEFAULT_SETTINGS } from '../src/lib/attendance.js';
import { inr, amountInWords } from '../src/lib/money.js';

const env = process.env;
const flag = (v) => /^(1|true|yes)$/i.test(String(v || '').trim());
const DRY = flag(env.DRY_RUN);
const RESEND = flag(env.RESEND);
const ONLY = (env.EMPLOYEE_ID || '').trim();
const MONTH = (env.MONTH || '').trim() || prevMonth(monthOf(todayIST()));
const OUT = env.OUT_DIR || 'payslips-out';
const GAP_MS = 2500;

if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(MONTH)) fail(`MONTH must look like 2026-11 (got "${MONTH}").`);
if (MONTH >= monthOf(todayIST())) console.warn(`⚠ ${monthLabel(MONTH)} has not finished yet — days still to come count as not worked.`);

function fail(msg) { console.error(`✖ ${msg}`); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
async function summary(md) { if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, md + '\n'); }

// ------------------------------------------------------------------ data
async function loadFromSupabase() {
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const all = async (build) => {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await build().range(from, from + 999);
      if (error) throw new Error(`${error.message}${error.hint ? ` (${error.hint})` : ''}`);
      out.push(...data);
      if (data.length < 1000) return out;
    }
  };
  const one = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
  const [settings, employees, attendance, leaves, holidays, adjustments, payslips] = await Promise.all([
    one(sb.from('settings').select('*').eq('id', 1).single()),
    all(() => sb.from('employees').select('*').order('emp_code')),
    all(() => sb.from('attendance').select('*').gte('work_date', monthStart(MONTH)).lte('work_date', monthEnd(MONTH))),
    all(() => sb.from('leave_requests').select('*').eq('status', 'approved').lte('from_date', monthEnd(MONTH)).gte('to_date', monthStart(MONTH))),
    all(() => sb.from('holidays').select('*')),
    all(() => sb.from('salary_adjustments').select('*').eq('month', monthStart(MONTH))),
    all(() => sb.from('payslips').select('id, employee_id, emailed_at').eq('month', monthStart(MONTH))),
  ]);
  return {
    settings, employees, attendance, leaves, holidays, adjustments, payslips,
    async save(slip, emp) {
      const { data, error } = await sb.from('payslips').upsert({ employee_id: emp.id, month: monthStart(MONTH), data: slip, net_pay: slip.net_pay, updated_at: new Date().toISOString() }, { onConflict: 'employee_id,month' }).select('id').single();
      if (error) throw new Error(`Saving payslip failed: ${error.message}`);
      return data.id;
    },
    async markEmailed(id, err) {
      const patch = err ? { email_error: String(err).slice(0, 500) } : { emailed_at: new Date().toISOString(), email_error: null };
      const { error } = await sb.from('payslips').update(patch).eq('id', id);
      if (error) console.warn(`  ⚠ could not record email status: ${error.message}`);
    },
  };
}

async function loadDemo() {
  const { makeDemoData } = await import('../src/data/demoData.js');
  const d = makeDemoData();
  return { ...d, payslips: [], save: async () => 0, markEmailed: async () => {} };
}

// ------------------------------------------------------------------ email
async function makeMailer() {
  if (!env.SMTP_USER || !env.SMTP_PASS) fail('SMTP_USER and SMTP_PASS are required to send email. Add them as GitHub secrets, or run with DRY_RUN=true.');
  const nodemailer = (await import('nodemailer')).default;
  const t = nodemailer.createTransport({
    host: 'smtp.office365.com', port: 587, secure: false, requireTLS: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    tls: { minVersion: 'TLSv1.2' },
  });
  try { await t.verify(); } catch (e) {
    fail(`Could not sign in to smtp.office365.com as ${env.SMTP_USER}: ${e.message}\n` +
      '  • Check SMTP_USER / SMTP_PASS.\n  • In Microsoft 365 admin → Users → this mailbox → Mail → Manage email apps, tick "Authenticated SMTP".\n' +
      '  • If the account uses MFA, create an app password or use a mailbox without MFA for sending.');
  }
  return t;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function emailBody(slip, settings, app) {
  const [appMain, appLast] = app.split(/\s+/).length > 1 ? [app.split(/\s+/).slice(0, -1).join(' '), app.split(/\s+/).at(-1)] : [app, ''];
  const first = slip.employee.full_name.split(' ')[0];
  const month = monthLabel(slip.month);
  const company = settings.company_name || 'Perpetual Capital';
  const text = `Dear ${first},

Please find attached your salary slip for ${month}.

Net pay: ${inr(slip.net_pay, { symbol: 'Rs. ' })} (${amountInWords(slip.net_pay)})
Days paid: ${slip.paid_days} of ${slip.days_in_month}

You can also download it any time from ${app} → Payslips.
If anything looks wrong, just reply to this email.

Warm regards,
HR Team, ${company}
—
Sent by ${app}`;
  const html = `<!doctype html><html><body style="margin:0;background:#F3F5F9;font-family:Segoe UI,Arial,sans-serif;color:#121A2B">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F3F5F9;padding:24px 12px"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E3E7EE">
<tr><td style="background:#15233F;padding:20px 28px;color:#fff;font-size:17px"><b>${esc(appMain)}</b> <span style="color:#AFC3F5">${esc(appLast)}</span></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 14px;font-size:15px">Dear ${esc(first)},</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5">Please find attached your salary slip for <b>${esc(month)}</b>.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#E8F5EF;border:1px solid #1F9D6B;border-radius:12px"><tr><td style="padding:16px 18px">
<div style="font-size:13px;color:#14724D">Net pay</div>
<div style="font-size:26px;font-weight:700;color:#14724D;margin-top:2px">${esc(inr(slip.net_pay))}</div>
<div style="font-size:13px;color:#5B6475;margin-top:4px">${slip.paid_days} of ${slip.days_in_month} days paid</div>
</td></tr></table>
<p style="margin:20px 0 0;font-size:14px;color:#5B6475;line-height:1.5">You can also download it any time from ${esc(app)} → Payslips. If anything looks wrong, just reply to this email.</p>
<p style="margin:24px 0 0;font-size:15px">Warm regards,<br>HR Team, ${esc(company)}</p>
</td></tr>
<tr><td style="padding:14px 28px;border-top:1px solid #E3E7EE;font-size:12px;color:#8B93A1">Sent by ${esc(app)} · This is an automated email with your confidential salary details.</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}

// ------------------------------------------------------------------ run
const live = !!(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
if (!live && !DRY) fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required. Add them as GitHub secrets, or run with DRY_RUN=true to test with demo data.');

log(`${PRODUCT_NAME} — salary slips for ${monthLabel(MONTH)}`);
log(`Mode: ${DRY ? 'DRY RUN (PDFs only, nothing saved or emailed)' : 'LIVE'} · data: ${live ? 'Supabase' : 'built-in demo data'}${ONLY ? ` · only ${ONLY}` : ''}${RESEND ? ' · resend' : ''}\n`);

const db = live ? await loadFromSupabase() : await loadDemo();
const settings = { ...DEFAULT_SETTINGS, ...db.settings };
const APP = (settings.app_name || PRODUCT_NAME).trim();
const BRAND = { name: APP, logo: settings.logo_data || '' };
const today = todayIST();
let people = db.employees.filter((e) => e.active && e.joining_date <= monthEnd(MONTH));
if (ONLY) {
  people = people.filter((e) => e.emp_code.toLowerCase() === ONLY.toLowerCase());
  if (!people.length) fail(`No active employee with ID "${ONLY}" who had joined by the end of ${monthLabel(MONTH)}.`);
}
if (!people.length) fail('No active employees to pay for this month.');

const already = new Map(db.payslips.map((p) => [p.employee_id, p]));
const mailer = DRY ? null : await makeMailer();
const from = env.MAIL_FROM || env.SMTP_USER;
if (DRY) await mkdir(OUT, { recursive: true });

const results = [];
let sentCount = 0;
for (const emp of people) {
  const prev = already.get(emp.id);
  if (!DRY && prev?.emailed_at && !RESEND) {
    log(`– ${emp.emp_code} ${emp.full_name}: already emailed ${prev.emailed_at.slice(0, 10)}, skipped (set RESEND=true to send again)`);
    results.push({ emp, status: 'skipped' });
    continue;
  }
  try {
    const adjustment = db.adjustments.find((a) => a.employee_id === emp.id && String(a.month).slice(0, 7) === MONTH);
    const slip = buildPayslip({ employee: emp, ym: MONTH, attendance: db.attendance, leaves: db.leaves, holidays: db.holidays, settings, adjustment, today });
    const pdf = await payslipPdf(slip, BRAND);
    const file = payslipFileName(slip);
    if (DRY) {
      await writeFile(path.join(OUT, file), pdf);
      log(`✓ ${emp.emp_code} ${emp.full_name.padEnd(22)} ${String(slip.paid_days).padStart(4)}/${slip.days_in_month} days  net ${inr(slip.net_pay, { symbol: 'Rs. ' }).padStart(14)}  → ${path.join(OUT, file)}`);
      results.push({ emp, slip, status: 'written' });
      continue;
    }
    const id = await db.save(slip, emp);
    if (!emp.email) throw new Error('no email address on file');
    if (sentCount > 0) await sleep(GAP_MS);
    const { text, html } = emailBody(slip, settings, APP);
    try {
      await mailer.sendMail({
        from: { name: APP, address: from },
        to: { name: emp.full_name, address: emp.email },
        replyTo: settings.hr_email || undefined,
        subject: `${APP} — Salary slip for ${monthLabel(MONTH)}`,
        text, html,
        attachments: [{ filename: file, content: Buffer.from(pdf), contentType: 'application/pdf' }],
      });
      sentCount++;
      await db.markEmailed(id, null);
      log(`✓ ${emp.emp_code} ${emp.full_name}: net ${inr(slip.net_pay, { symbol: 'Rs. ' })}, emailed to ${emp.email}`);
      results.push({ emp, slip, status: 'emailed' });
    } catch (e) {
      sentCount++;
      await db.markEmailed(id, e.message);
      throw new Error(`email failed: ${e.message}`);
    }
  } catch (e) {
    console.error(`✖ ${emp.emp_code} ${emp.full_name}: ${e.message}`);
    results.push({ emp, status: 'failed', error: e.message });
  }
}

const count = (s) => results.filter((r) => r.status === s).length;
const total = results.filter((r) => r.slip).reduce((a, r) => a + r.slip.net_pay, 0);
log(`\nDone. ${DRY ? `${count('written')} PDFs written` : `${count('emailed')} emailed`}, ${count('skipped')} skipped, ${count('failed')} failed. Total net pay ${inr(total, { symbol: 'Rs. ' })}.`);
await summary([
  `### ${APP} — salary slips for ${monthLabel(MONTH)}${DRY ? ' (dry run)' : ''}`,
  '', '| Employee | Days paid | Net pay | Result |', '|---|---:|---:|---|',
  ...results.map((r) => `| ${r.emp.emp_code} ${r.emp.full_name} | ${r.slip ? `${r.slip.paid_days}/${r.slip.days_in_month}` : ''} | ${r.slip ? inr(r.slip.net_pay, { symbol: 'Rs. ' }) : ''} | ${r.status}${r.error ? `: ${r.error}` : ''} |`),
  '', `**Total:** ${inr(total, { symbol: 'Rs. ' })}`,
].join('\n'));
if (count('failed')) process.exit(1);
