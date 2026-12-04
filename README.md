# Perpetual Capital HRMS

Attendance with GPS punch-in, leave, payslips and payroll for Perpetual Capital. It runs in any browser and installs on Android and iPhone like an app.

- **Employees** punch in and out from the office, see their attendance calendar, apply for leave and download payslips.
- **HR users** see who's in today, manage employees, correct attendance, approve leave, enter bonuses and incentives, and change company settings.
- **On the 5th of every month at 9:00 am IST**, last month's salary slips are created and emailed to everyone automatically.

Without a database connected, the app runs in **demo mode** with sample data. The sign-in screen then has **Employee** and **HR** buttons so anyone can look around.

---

## Setup guide (no coding needed)

Allow about 45 minutes. You'll need:

- the GitHub account that owns this repository;
- a Microsoft 365 admin login, to allow the careers mailbox to send email;
- the careers mailbox's password.

### Step 1 — Create the database (Supabase)

1. Go to <https://supabase.com>, sign up (free) and click **New project**.
2. Name it `perpetual-capital-hrms`. Choose a strong database password and save it in your password manager.
3. For **Region**, choose **South Asia (Mumbai)**. Click **Create new project** and wait about 2 minutes.
4. In the left menu, open **SQL Editor** → **New query**.
5. Open the file [`supabase/schema.sql`](supabase/schema.sql) in this repository, copy **all** of it, paste it into the editor and click **Run**. You should see "Success. No rows returned".
   - Running it again later is safe. Do that whenever this file is updated.

### Step 2 — Add the first HR user

Still in **SQL Editor**, open a new query, paste the following, **change the details to your own**, and click **Run**:

```sql
insert into employees (emp_code, full_name, email, joining_date, role, monthly_salary, department, designation)
values ('PC001', 'Your Name', 'you@perpetualcapital.in', '2024-01-01', 'hr', 0, 'Human Resources', 'HR Manager');

-- The date you start using Perpetual Capital HRMS (leave starts accruing from here)
update settings set go_live_date = '2026-12-01', company_name = 'Perpetual Capital',
       company_address = 'Your office address', hr_email = 'careers@perpetualcapital.in' where id = 1;
```

Only emails in the employee list can create a login. That includes this first HR user. Add everyone else from inside the app (**HR desk → Employees → Add employee**).

### Step 3 — Configure Supabase sign-in

1. In Supabase, open **Authentication → URL Configuration**.
   - **Site URL:** your app address from Step 5, for example `https://<your-github-name>.github.io/<repo-name>/hrms/`.
   - **Redirect URLs:** add the same address.
2. Open **Authentication → Sign In / Providers → Email**:
   - **Enable email provider:** on.
   - **Confirm email:** on (recommended). New users confirm their address with a link before they can sign in.
3. Optional but recommended: Supabase's built-in email only sends a few emails per hour. To send sign-up and password-reset emails from your own mailbox, open **Authentication → Emails → SMTP Settings** and enter:

   | Field | Value |
   |---|---|
   | Host | `smtp.office365.com` |
   | Port | `587` |
   | Username | the careers mailbox |
   | Password | its password |
   | Sender name | `Perpetual Capital HRMS` |

4. Open **Project Settings → API** and keep this page open. You need three values in Step 4:
   - **Project URL**;
   - the **anon public** key;
   - the **service_role** key. Keep the service_role key secret: it can read everything.

### Step 3b — Password reset email (code + link)

So that "Forgot password" sends a 6-digit code and a link that opens the app's own reset screen:

1. In Supabase, open **Authentication → Emails → Reset Password**.
2. Set **Subject** to `Reset your Perpetual Capital HRMS password`.
3. Replace the message body with the contents of [`supabase/email-templates/reset-password.html`](supabase/email-templates/reset-password.html), and click **Save**.

Employees can then reset their password in four steps: enter email → enter the code (or tap the link) → choose a new password → back to sign in.

### Step 4 — Add the GitHub secrets

In this repository on GitHub, open **Settings → Secrets and variables → Actions → New repository secret** and add each of these:

| Name | Value |
|---|---|
| `SUPABASE_URL` | Project URL from Supabase (used by the monthly payslip job) |
| `SUPABASE_ANON_KEY` | optional — the web app already reads the URL and publishable key from `hrms/.env`; set this only to override it |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
| `SMTP_USER` | the careers mailbox address, e.g. `careers@perpetualcapital.in` |
| `SMTP_PASS` | that mailbox's password (or app password) |

Optional: to send payslips from a different address than `SMTP_USER`, open the **Variables** tab and add a variable named `MAIL_FROM`. The `SMTP_USER` mailbox must have **Send As** permission for that address.

### Step 5 — Turn on GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Merge or push to the `main` branch. The **Deploy Perpetual Capital HRMS** workflow builds the app and publishes it. Watch it in the **Actions** tab; it takes about 2 minutes.
4. Your app is at `https://<your-github-name>.github.io/<repo-name>/hrms/`. The Contract Note Extractor stays at the root of the site.

> The web app's Supabase project is set in [`hrms/.env`](.env) (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). The publishable key is meant to be public. If you open the app and see **Demo mode**, that file is missing or empty. Fix it, then re-run the deploy workflow (**Actions → Deploy Perpetual Capital HRMS → Run workflow**).

### Step 6 — Allow the careers mailbox to send email (Microsoft 365)

Microsoft 365 blocks apps from sending mail until you allow it for the mailbox.

1. Go to <https://admin.microsoft.com> → **Users → Active users** and click the careers mailbox.
2. Open the **Mail** tab → **Manage email apps**.
3. Tick **Authenticated SMTP** and click **Save changes**. It can take up to an hour to apply.
4. If **Security defaults** are on for your organisation, SMTP sign-in may still be blocked.
   - Ask your IT admin to allow SMTP AUTH for this mailbox, or
   - use a dedicated sending mailbox without multi-factor sign-in.

### Step 7 — Sign in and set up

1. Open the app and choose **First time**. Enter the HR email from Step 2 and choose a password.
2. Confirm your email from the link you receive, then sign in.
3. Go to **HR desk → Settings**:
   - **Branding:** upload your logo and set the app name. They appear in the menu, sign-in screen, browser tab, payslips and payslip emails. Click the logo anywhere to return to Home. (The phone home-screen icon stays the default "PC" icon.)
   - **Office locations:** stand in the office, tap **Add**, then **Use my current location**. Check the pin with the Google Maps link. A radius of 100–200 m suits most offices.
   - **Holidays:** add this year's holidays.
   - **Leave and attendance policy:** check leave per month (default 1.5), half-day hours (default 4.5), full-day hours and weekly offs (default Sunday).
4. Go to **HR desk → Employees** and add everyone. Each person then opens the app, taps **First time** and creates their own password with their work email.

### Step 7b — Bulk uploads, documents and reports

- **Holiday calendar:** Settings → Holidays → **Upload calendar** → download the template, fill it in, upload it. You see every row (with any errors) before it's saved.
- **Employees:** Employees → **Import** → same steps. Rows with errors are skipped so you can fix them and upload again.
- **Documents** (HR desk → Documents): Performance Report, Promotion Letter, Increment Letter, Bonus / Incentive Letter, Warning Letter and Closure Documents (relieving letter, experience certificate, full and final settlement). Pick the employee, fill in a few fields, edit the text if you like, then **Save & download PDF**. Every letter is kept under **Issued**.
- **Reports:** employees download their attendance report and leave tracker as PDF. HR downloads the team attendance report as Excel or PDF.

### Step 8 — Test the payslip email with a dry run

1. In GitHub, open **Actions → Monthly salary slips (Perpetual Capital HRMS) → Run workflow**.
2. Leave **Dry run** ticked and click **Run workflow**.
3. When it finishes, open the run.
   - The summary lists each person and their net pay.
   - Download the **salary-slips** artifact to check the PDFs.
   - A dry run saves nothing and emails nobody.
4. To send for real to one person first, run it again with these options:
   - **Employee ID:** your own, e.g. `PC001`;
   - **Dry run:** unticked.
5. From then on, it runs by itself on the **5th of every month at 9:00 am IST** for the previous month.
   - Anyone who has already been emailed that month is skipped.
   - To send again, run it by hand with **Email again** ticked.
   - Emails go out 2.5 seconds apart.

HR can also click **Generate all payslips** in **HR desk → Payroll** at any time: every employee's slip for that month is saved and appears on their **Payslips** screen straight away, and **Download all (PDF)** gives HR every slip in one file. The emails still go out on the 5th (or when the workflow is run by hand).

Before the 5th, HR should open **HR desk → Payroll**, choose last month and enter any **Bonus**, **Incentive** or **Other deduction**. Each box saves as you leave it.

### Step 9 — Install on phones

- **iPhone:** open the app link in **Safari**, tap the **Share** button, then **Add to Home Screen**.
- **Android:** open the link in **Chrome**, tap the **⋮** menu, then **Install app** (or **Add to Home screen**).

It opens full-screen with the **PC HRMS** icon. The first time someone punches in, the phone asks to share location. They must tap **Allow**.

---

## How the rules work

**Punch in / out.** The phone sends its GPS position to the database function `punch()`. It finds the nearest active office and accepts the punch if the distance is within that office's radius, plus up to 100 m for GPS accuracy. The time, coordinates and distance are stored. The check runs on the server, so it can't be bypassed from the browser.

**Daily status:**

| Status | When |
|---|---|
| Holiday | The date is in the holiday list. |
| Week off | The day is a weekly off (default Sunday). |
| Paid leave / half-day paid leave | Approved paid leave covers the day. |
| Unpaid leave | Approved unpaid leave covers the day. |
| Present | Worked hours ≥ half-day hours (default 4.5). |
| Half day | Worked hours below that. |
| Missed punch-out | Punched in but never out. Counts as present and is flagged red for HR. |
| Absent | A working day with no punch and no leave. |

HR can correct any day from **Team attendance**. A reason is required, and the employee sees it.

**Days before tracking started.** Attendance is tracked from the later of the go-live date and the day the employee was added. Working days before that count as **present for normal office hours (10:00 am – 7:00 pm by default)**, unless HR records leave or corrects the day.

**Late arrivals** (office opens at 10:00 am by default; all numbers are in Settings):

| Situation | What happens |
|---|---|
| Punch in after opening time | A **late mark** is recorded. |
| Up to 3 late marks in a month, each within 1 hour | Accepted. The day counts normally. |
| The 4th late mark in a month, or more than 1 hour late | The employee must type a reason. The day shows **Late — waiting for HR** (counted as present until decided). |
| HR taps **Present** | The day counts as present. |
| HR taps **Absent** | The day counts as absent (1 loss-of-pay day). |

HR decides from **Leave approvals → Late arrivals**, the **Today** screen, or by tapping the day in **Team attendance**. Reports show the number of late marks and flag "more than 3 this month"; the 1-hour allowance is not shown.

**Salary:**

```
Net pay = monthly salary × paid days ÷ days in month + bonus + incentive − other deduction
Paid days = days in month − loss-of-pay days
```

| Loss-of-pay day | Counts as |
|---|---|
| Absent | 1 |
| Half day | 0.5 |
| Unpaid leave | 1 (half-day unpaid leave 0.5) |
| Each day before the joining date | 1 |

Example: November has 30 days. Someone earns ₹60,000 and was absent 2 days, worked 1 half day and took 1 unpaid leave.

- Loss of pay = 2 + 0.5 + 1 = 3.5 days, so paid days = 26.5.
- Earned salary = 60,000 × 26.5 ÷ 30 = ₹53,000.
- With a ₹5,000 bonus, ₹2,000 incentive and ₹1,500 other deduction, net pay is **₹58,500**.

In short, each day is worth `monthly salary ÷ days in month`. A **half day costs half a day's pay**, an absence or unpaid leave costs a full day, and paid leave, holidays and week offs cost nothing. For a ₹30,000 salary in a 30-day month, one day is ₹1,000: a half day deducts ₹500, an absence ₹1,000.

**Paid leave:**

- Leave accrues every month (default 1.5 days), credited on the 1st.
- It counts from the later of the joining date and the go-live date.
- The joining month counts only if the person joined on or before the 15th.
- The opening balance is added on top.
- **Available = earned − taken − waiting for approval.**
- `apply_leave()` counts only working days. It rejects overlapping requests and paid leave beyond the available balance.

---

## For developers

```
hrms/
├── src/lib/          pure logic shared by the app and the email job
│   ├── attendance.js   daily status engine, monthly summary
│   ├── leave.js        accrual, ledger, working days, request validation
│   ├── payroll.js      net pay and payslip data
│   ├── payslipPdf.js   salary slip PDF (pdf-lib)
│   ├── report.js       Excel reports (SheetJS)
│   └── dates.js, money.js, geo.js, validate.js
├── src/data/         api.js (Supabase or demo), demoData.js
├── src/components/   layout, punch dial, modal/bottom sheet, toasts, UI kit
├── src/pages/        employee screens; src/pages/admin/ HR screens
├── supabase/         schema.sql (+ tests/ for local Postgres)
├── scripts/          payslips.mjs (monthly job), tests, UI check, icon maker
└── public/           PWA manifest, service worker, icons
../.github/workflows/ hrms-deploy.yml, hrms-payslips.yml
```

```bash
cd hrms
npm install
npm run dev                        # demo mode at http://localhost:5173
npm run build                      # production build in dist/
npm run test:calc                  # pay and leave worked examples
npm run test:sql                   # schema + RLS tests (needs local Postgres: createdb/psql)
DRY_RUN=true npm run payslips      # payslip PDFs from demo data into payslips-out/
```

`npm run dev` connects to the Supabase project in `hrms/.env`. To use demo mode instead, create `hrms/.env.local` with `NEXT_PUBLIC_SUPABASE_URL=` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=` (both blank). `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` override them when set.

**Security model.** Every table has row-level security.

- Employees can read only their own rows. HR users (`role = 'hr'`) can read and write everything.
- Employees can't write to attendance or leave tables directly. They go through `punch()`, `apply_leave()` and `cancel_leave()`, which run the checks on the server.
- A trigger on `auth.users` rejects sign-ups whose email isn't an active employee, and links the login to the employee record by email.
- The anon key in the web app is public by design. The service_role key is used only by the monthly GitHub Action.
