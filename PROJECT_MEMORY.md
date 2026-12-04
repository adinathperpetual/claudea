# Perpetual Capital HRMS — project memory

Hand-off notes for anyone (person or AI) continuing this project. Read this first, then `README.md`.

## What it is
HR management web app for Perpetual Capital (India): GPS punch-in attendance, leave, payroll, payslips, HR letters. Works on desktop and as a phone app (PWA, "Add to Home Screen").

| | |
|---|---|
| Live app | https://adinathperpetual.github.io/claudea/hrms/ |
| Repository | github.com/adinathperpetual/claudea — app in `hrms/`, workflows in `.github/workflows/` |
| Branches | `main` deploys the site. Work branch: `claude/sleepy-wozniak-rmnanc` (same as `main`). Repo default branch is still `claude/contract-note-extractor-38t401` (should be switched to `main`). |
| Database | Supabase project "Perpetual HRMS", ref `luryogipuwmcyfdxaajt`, region ap-southeast-2 (Sydney), Postgres 17 |
| First HR user | PC001, Adinath Chavhan (role `hr`). Joining date and salary are placeholders to correct in the app. |
| Repo root also has | an unrelated "Contract Note Extractor" (`index.html`, `docs/`, `desktop/`). It is kept at the root of the Pages site. |

## Tech stack
React 19 + Vite 6, Tailwind 3, Framer Motion, Recharts, lucide-react, HashRouter with `base: './'`. Supabase (Postgres + Auth + RLS). pdf-lib for PDFs. SheetJS `xlsx` 0.18.5 for Excel. nodemailer (Microsoft 365 SMTP) in the monthly job. Fonts: Manrope (headings, numbers) and Inter (body), bundled with @fontsource.

## Configuration
- `hrms/.env` (committed): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The publishable key is public by design. `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` override it if set. If both are empty, the app runs in **demo mode** with sample data.
- GitHub secrets needed by the payslip job (not yet added): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SMTP_USER`, `SMTP_PASS`. Optional variable `MAIL_FROM`.
- Claude Code: `.mcp.json` (Supabase MCP server), `.claude/skills/` (Supabase agent skills), `.claude/settings.json` (humanizer plugin).

## Folder map (`hrms/`)
- `src/lib/` — pure logic shared by the app and the Node job. **Keep JS and SQL rules in step.**
  - `attendance.js`: daily status engine, `summarize`, `trackingFrom`, `STATUS`, `DEFAULT_SETTINGS`
  - `late.js`: late-mark rules (mirror `punch()` in SQL)
  - `leave.js`: accrual, ledger, working days, request validation (mirror `leave_balance()` / `apply_leave()`)
  - `payroll.js`: `computePay`, `buildPayslip`, `buildPayroll`
  - `payslipPdf.js`, `reportPdf.js` (attendance and leave PDFs), `letterPdf.js` + `letters.js` (HR letters), `pdfCommon.js` (letterhead, tables)
  - `report.js` (Excel), `importers.js` (Excel templates and parsers), `dates.js`, `money.js` (Indian words), `geo.js`, `validate.js`
- `src/data/api.js` — one API with two back ends: Supabase (live) and demo (localStorage). `demoData.js` holds the sample data.
- `src/components/` — Layout (sidebar, tab bar), PunchDial, Modal (bottom sheet on phones), Toast, Brand (name and logo context, favicon), Logo, ImportDialog, LateCard, AttendanceCalendar, LeaveForm, ui.jsx (shared UI pieces)
- `src/pages/` — Login, ResetPassword, Home, MyAttendance, Leave, Payslips, Profile
- `src/pages/admin/` — Today, Employees, TeamAttendance, LeaveApprovals (includes a "Late arrivals" tab), Payroll, Documents, Settings
- `supabase/schema.sql` — full schema, safe to re-run. `supabase/tests/` (local Postgres tests). `supabase/email-templates/reset-password.html`
- `scripts/` — `payslips.mjs` (monthly job), `test-calculations.mjs`, `test-sql.sh`, `ui-check.mjs` (Playwright), `make-icons.mjs`

## Database
- **Tables:**
  - `settings` (single row id=1): company name and address, HR email, leave per month, go-live date, half and full-day hours, `week_offs` int[], `office_start` / `office_end`, `late_buffer_minutes`, `late_marks_allowed`, `app_name`, `logo_data` (PNG data URL)
  - `office_locations`, `employees`, `holidays`
  - `attendance`: punches, override (HR correction plus reason), late fields `late_minutes` / `late_reason` / `late_status` (pending, approved, rejected)
  - `leave_requests`, `salary_adjustments`, `payslips` (`data` jsonb = everything on the slip), `hr_documents`
- **Functions:** `punch(lat, lng, accuracy, late_reason)`, `apply_leave`, `cancel_leave`, `decide_leave`, `decide_late`, `leave_balance`, `working_days`, `team_birthdays`, `public_branding` (the only one callable before sign-in). Helpers: `is_hr`, `current_employee_id`, `today_ist`, `haversine_m`.
- **Auth triggers:** sign-up is rejected unless the email is an active employee; the login is linked to `employees.user_id` by email.
- **RLS on every table:** employees see their own rows, HR sees everything. `hr_documents` is HR only. Signed-out visitors get nothing except `public_branding`.
- **Migrations applied to the live project (via Supabase MCP):** `hrms_schema`, `hrms_harden_functions`, `hrms_branding`, `hrms_late_marks_and_documents`. For future changes, edit `schema.sql` **and** apply a migration.

## Business rules
- **Attendance status, in priority order:** HR override → before joining → holiday → week off → approved leave → late rejected (absent) → punched (late pending, missed punch-out, present, or half day by hours) → before tracking start (present, default office hours) → absent.
- **Tracking start:** the later of the go-live date and the date the employee was added. Days before it count as present for 10:00–19:00 unless HR records leave.
- **Punch:** server-side check of distance to the nearest active office, within its radius plus GPS accuracy (capped at 100 m).
- **Late:**
  - Punching in after `office_start` is a late mark.
  - Up to 3 a month, each within 60 minutes, are accepted.
  - Otherwise a reason is required and HR decides: Present (approved) or Absent (rejected).
  - A late arrival waiting for a decision counts as present.
  - Reports show the late-mark count and "more than 3 this month". They never mention the buffer.
- **Leave:**
  - 1.5 paid days a month, credited on the 1st.
  - Accrual starts from the later of joining and go-live. The joining month counts only if they joined on or before the 15th.
  - Opening balance is added on top.
  - Available = earned − taken − pending.
  - Requests count working days only. Overlaps are rejected, and so is paid leave beyond the balance.
- **Salary:** net = salary × paid days ÷ days in month + bonus + incentive − other deduction.
  - Loss-of-pay days: absent 1, half day 0.5, unpaid leave 1, half-day unpaid 0.5, before joining 1.
  - Pay is rounded to whole rupees.
- **Payslip PDF:** logo and company name in the header (no address), employee details with Aadhaar masked, earnings and deductions, net pay, amount in words (lakh and crore), "computer-generated" footer. No attendance section. Amounts print as "Rs." because the PDF fonts have no ₹.

## Features (all done)
- **Employee:** Home (punch dial, location pill, charts), My attendance (calendar and log, PDF), Leave (apply, cancel, ledger, tracker PDF), Payslips, Profile (dark mode, change password).
- **HR desk:**
  - Today (who's in, late arrivals, approvals, birthdays)
  - Employees (add, edit, Excel export, Excel import with template)
  - Team attendance (grid, corrections, Excel and PDF)
  - Leave approvals (Waiting, Late arrivals, All, Balances)
  - Payroll (inputs, Generate all payslips, Download all PDF, Excel for the bank)
  - Documents (Performance Report, Promotion, Increment, Bonus/Incentive, Warning, Closure)
  - Settings (Branding with logo, name and favicon; company; policy; office hours and late rules; offices; holidays with Excel upload)
- **Login:** Sign in, First time (sign-up for registered emails), Forgot password. Forgot password shows "Check your email" (a link only, no code). The link opens the "Set a new password" screen, then "Password changed", then Back to sign in.
- **Monthly job:** `.github/workflows/hrms-payslips.yml` runs on the 5th at 09:00 IST (cron `30 3 5 * *`). Manual options: month, employee ID, resend, dry run (PDFs uploaded as an artifact). 2.5 s between emails; anyone already emailed is skipped.
- **Deploy:** `.github/workflows/hrms-deploy.yml` runs on push to `main`. It builds `hrms/` and publishes at `/hrms/`. Pages source is GitHub Actions, and the `github-pages` environment allows `main`.

## Still to do (owner actions)
1. Supabase → Authentication → URL Configuration: Site URL and Redirect URL = `https://adinathperpetual.github.io/claudea/hrms/`. It is still the default `localhost:3000`, so emailed links go to localhost.
2. Supabase → Authentication → Emails → Reset Password: paste `supabase/email-templates/reset-password.html` (subject "Reset your Perpetual Capital HRMS password").
3. Add the GitHub secrets for the payslip job. Enable Authenticated SMTP for the sending mailbox in Microsoft 365. Test with a dry run.
4. Make `main` the repository's default branch.
5. In the app: add office locations, holidays, company address and HR email; correct PC001's details; add employees (Employees → Import).

## How to work on it
```bash
cd hrms && npm install
npm run dev            # uses hrms/.env (live). For demo mode, blank the NEXT_PUBLIC_* values in .env.local
npm run build
npm run test:calc      # pay, leave and late worked examples
npm run test:sql       # schema + RLS on local Postgres (run as the postgres user)
DRY_RUN=true npm run payslips   # demo-data payslip PDFs into payslips-out/
node scripts/ui-check.mjs out   # Playwright click-through; needs a demo build served on BASE_URL
```
Conventions:
- Plain, helpful error messages: say what went wrong and how to fix it.
- 44 px touch targets; 16 px inputs.
- No purple gradients and no all-caps eyebrow labels.
- The product name "Perpetual Capital HRMS" is the default brand. HR can rename it in Settings → Branding.
- Role label in the UI is "HR" (the database value is `hr`).
