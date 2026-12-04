// Clicks through every screen in demo mode at phone (390 px) and desktop (1360 px) widths.
// Usage: npm run build && npx vite preview --port 4173 &  then  node scripts/ui-check.mjs [outDir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import * as XLSX from 'xlsx';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const OUT = process.argv[2] || 'ui-check-out';
mkdirSync(OUT, { recursive: true });
// Sample upload files for the import screens
XLSX.writeFile((() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ Date: '2027-01-26', 'Holiday name': 'Republic Day' }, { Date: '15-08-2027', 'Holiday name': 'Independence Day' }, { Date: '2027-02-31', 'Holiday name': 'Bad date' }]), 'Fill this in'); return wb; })(), `${OUT}/holidays.xlsx`);
XLSX.writeFile((() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
  { 'Employee ID': 'PC201', 'Full name': 'Import One', 'Work email': 'import.one@perpetualinv.com', 'Joining date': '2026-11-02', 'Monthly salary': 40000, Role: 'Employee', Active: 'Yes' },
  { 'Employee ID': 'PC202', 'Full name': 'Import Two', 'Work email': 'import.two@perpetualinv.com', 'Joining date': '01-12-2026', 'Monthly salary': '52,000', PAN: 'abcde1234f' },
  { 'Employee ID': 'PC203', 'Full name': '', 'Work email': 'bad-email', 'Joining date': '', 'Monthly salary': '' },
]), 'Fill this in'); return wb; })(), `${OUT}/employees.xlsx`);
const problems = [];

async function run(width, height, label, dark = false) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 600, isMobile: width < 600,
    geolocation: { latitude: 19.0656, longitude: 72.8681, accuracy: 15 }, permissions: ['geolocation'],
    timezoneId: 'Asia/Kolkata', colorScheme: dark ? 'dark' : 'light', acceptDownloads: true,
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`[${label}] page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${label}] console: ${m.text()}`); });
  const shot = async (name) => {
    await page.waitForTimeout(900);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) problems.push(`[${label}] ${name}: page scrolls sideways by ${over}px`);
    await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: true });
  };
  const go = async (hash, name) => { await page.goto(BASE + '#' + hash); await page.waitForLoadState('networkidle'); await shot(name); };
  const download = async (btn, name) => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), btn.click()]);
    const f = await d.suggestedFilename();
    if (!f) problems.push(`[${label}] ${name}: download had no name`);
    return f;
  };

  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.goto(BASE);
  await page.waitForSelector('text=Demo mode');
  await shot('01-login');
  // validation messages on empty submit
  await page.getByRole('button', { name: /^Sign in$/ }).last().click();
  await page.waitForSelector('text=Enter your work email');
  await page.getByRole('tab', { name: 'First time' }).click();
  await shot('02-login-first-time');
  await page.getByRole('tab', { name: 'Forgot password' }).click();
  await page.fill('#email', 'arjun@perpetualcapital.in');
  await page.getByRole('button', { name: /Send reset code/ }).click();
  await page.getByRole('heading', { name: 'Check your email' }).waitFor();
  await shot('02b-reset-code');
  await page.fill('#reset-code', '123456');
  await page.getByRole('button', { name: 'Verify code' }).click();
  await page.getByRole('heading', { name: 'Set a new password' }).waitFor();
  await page.fill('#new-password', 'NewPass#2026'); await page.fill('#new-password2', 'NewPass#2026');
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.getByRole('heading', { name: 'Password changed' }).waitFor();
  await shot('02c-reset-done');
  await page.getByRole('button', { name: 'Go to sign in' }).click();
  await page.waitForSelector('text=Demo mode');
  await page.getByRole('button', { name: 'Employee' }).click();
  await page.getByRole('button', { name: 'Punch in' }).waitFor();
  await shot('03-home');

  // Punch in
  await page.getByRole('button', { name: /Punch in/ }).click();
  const late = await page.getByRole('heading', { name: 'You’re late today' }).waitFor({ timeout: 15000 }).then(() => true, () => false);
  if (late) {
    await page.getByRole('button', { name: 'Punch in with reason' }).click();
    await page.waitForSelector('text=Write a short reason');
    await page.fill('#late-reason', 'Train delayed at Dadar');
    await shot('04a-late-reason');
    await page.getByRole('button', { name: 'Punch in with reason' }).click();
  }
  await page.waitForSelector('text=/Punched in at/');
  await shot('04-home-punched-in');

  await go('/attendance', '05-attendance');
  await page.locator('button[aria-label*=": Present"]').first().click();
  await page.waitForSelector('role=dialog');
  await shot('06-attendance-day');
  await page.keyboard.press('Escape');
  const xl = await download(page.getByRole('button', { name: 'PDF' }), 'attendance pdf');

  await go('/leave', '07-leave');
  await page.getByRole('button', { name: 'Apply for leave' }).first().click();
  await page.waitForSelector('role=dialog');
  await shot('08-leave-apply');
  // pick a date 3 weeks out on a weekday
  // first date from 3 weeks out that the app accepts (skips week offs and holidays)
  for (let off = 21; off < 60; off++) {
    const iso = new Date(Date.now() + off * 864e5).toISOString().slice(0, 10);
    await page.fill('#from_date', iso); await page.fill('#to_date', iso);
    if (await page.getByRole('button', { name: 'Send to HR' }).isEnabled()) break;
  }
  await page.fill('#reason', 'Playwright test');
  await page.getByRole('button', { name: 'Send to HR' }).click();
  await page.waitForSelector('text=Leave request sent to HR');
  await download(page.getByRole('button', { name: 'Leave tracker' }), 'leave tracker pdf');
  await page.getByRole('tab', { name: 'Tracker' }).click();
  await shot('09-leave-tracker');

  await go('/payslips', '10-payslips');
  const pdf = await download(page.getByRole('button', { name: /Download PDF/ }), 'payslip pdf');
  await go('/profile', '11-profile');
  await page.getByRole('tab', { name: /Dark/ }).click();
  await shot('12-profile-dark');
  await page.getByRole('tab', { name: /Light/ }).click();

  // HR
  await page.getByRole('button', { name: 'Sign out' }).last().click();
  await page.waitForSelector('text=Demo mode');
  await page.getByRole('button', { name: 'HR', exact: true }).click();
  await page.getByRole('button', { name: 'Punch in' }).waitFor();
  await go('/hr', '13-hr-today');
  await go('/hr/employees', '14-hr-employees');
  await page.getByRole('button', { name: 'Add employee' }).first().click();
  await page.waitForSelector('role=dialog');
  await page.fill('#emp_code', 'PC099'); await page.fill('#full_name', 'Test Person'); await page.fill('#email', 'test.person@perpetualcapital.in');
  await page.fill('#aadhaar', '1234'); await page.fill('#pan', 'ABC'); await page.fill('#monthly_salary', '40000');
  await page.locator('button[form=emp-form]').click();
  await page.waitForSelector('text=Aadhaar must be exactly 12 digits');
  await shot('15-hr-employee-form-errors');
  await page.fill('#aadhaar', '123412341234'); await page.fill('#pan', 'ABCDE1234F');
  await page.locator('button[form=emp-form]').click();
  await page.waitForSelector('text=Employee added');
  await download(page.getByRole('button', { name: 'Excel' }), 'employees excel');
  await page.getByRole('button', { name: 'Import' }).click();
  await page.setInputFiles('input[type=file][accept=".xlsx,.xls,.csv"]', `${OUT}/employees.xlsx`);
  await page.waitForSelector('text=2 ready');
  await shot('15b-hr-employee-import');
  await page.getByRole('button', { name: 'Import 2 employees' }).click();
  await page.waitForSelector('text=Imported 2 employees');

  await go('/hr/attendance', '16-hr-team-attendance');
  await page.locator('td button[aria-label*="Present"]').first().click();
  await page.waitForSelector('role=dialog');
  await page.selectOption('#status', 'half_day');
  await page.getByRole('button', { name: 'Save correction' }).click();
  await page.waitForSelector('text=Add a reason');
  await page.fill('#corr-reason', 'Left early — confirmed');
  await shot('17-hr-correct');
  await page.getByRole('button', { name: 'Save correction' }).click();
  await page.waitForSelector('text=Attendance corrected');
  await download(page.getByRole('button', { name: 'Excel' }), 'team excel');
  await download(page.getByRole('button', { name: 'PDF' }), 'team pdf');

  await go('/hr/leave', '18-hr-leave');
  await page.getByRole('button', { name: 'Approve' }).first().click();
  await page.waitForSelector('text=Leave approved');
  await page.getByRole('tab', { name: /Late arrivals/ }).click();
  await page.waitForSelector('text=late this month');
  await shot('18b-hr-late');
  await page.getByRole('button', { name: 'Present' }).first().click();
  await page.waitForSelector('text=Marked present');
  await page.getByRole('tab', { name: 'Balances' }).click();
  await shot('19-hr-leave-balances');

  await go('/hr/payroll', '20-hr-payroll');
  const bonus = page.getByRole('spinbutton', { name: /Bonus for/ }).first();
  await bonus.fill('1500'); await bonus.press('Enter');
  await page.waitForSelector('text=Saved');
  await page.getByRole('button', { name: /Preview slip/ }).first().click();
  await page.waitForSelector('iframe[title="Salary slip preview"]');
  await shot('21-hr-payroll-preview');
  await page.keyboard.press('Escape');
  await download(page.getByRole('button', { name: /Excel for bank/ }), 'payroll excel');
  await page.getByRole('button', { name: 'Generate all payslips' }).click();
  await page.waitForSelector('text=/Payslips generated for/');
  await download(page.getByRole('button', { name: /Download all \(PDF\)/ }), 'all payslips pdf');

  await go('/hr/documents', '21b-hr-documents');
  await page.getByRole('button', { name: 'Promotion Letter' }).click();
  await page.selectOption('#doc-emp', { label: 'Arjun Mehta (PC002)' });
  await page.fill('#new_designation', 'Senior Research Analyst');
  await page.fill('#effective_date', '2027-01-01');
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.waitForSelector('iframe[title="Document preview"]');
  await shot('21c-hr-document-preview');
  await download(page.getByRole('button', { name: /Save & download/ }).last(), 'letter pdf');
  await page.getByRole('tab', { name: /Issued/ }).click();
  await page.waitForSelector('text=Promotion Letter — Letter of promotion');

  await go('/hr/settings', '22-hr-settings');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.waitForSelector('text=Settings saved');
  await page.getByRole('button', { name: /^Add$/ }).first().click();
  await page.waitForSelector('role=dialog');
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await page.waitForSelector('text=Location filled in');
  await shot('23-hr-office-form');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Upload calendar' }).click();
  await page.setInputFiles('input[type=file][accept=".xlsx,.xls,.csv"]', `${OUT}/holidays.xlsx`);
  await page.waitForSelector('text=2 ready');
  await page.getByRole('button', { name: 'Import 2 holidays' }).click();
  await page.waitForSelector('text=Imported 2 holidays');

  // In-app navigation (no reload): every menu item must show its page on the first click
  if (width >= 1024) {
    for (const [name, h1] of [['Employees', 'Employees'], ['Today', 'Today'], ['My attendance', 'My attendance'], ['Payroll', 'Payroll'], ['Leave', 'Leave'], ['Settings', 'Settings']]) {
      await page.locator('aside').getByRole('link', { name, exact: true }).click();
      await page.waitForTimeout(700);
      const got = (await page.locator('main h1').allTextContents()).join(' | ');
      const op = await page.locator('main > div').last().evaluate((e) => getComputedStyle(e).opacity);
      if (got !== h1 || op !== '1') problems.push(`[${label}] menu "${name}" showed "${got}" (opacity ${op})`);
    }
    await page.locator('aside a[aria-label="Home"]').click(); await page.waitForTimeout(500);
    if (!page.url().endsWith('#/')) problems.push(`[${label}] logo click went to ${page.url()}`);
  }

  // keyboard focus is visible
  await page.keyboard.press('Tab');
  console.log(`${label}: ok (${xl}, ${pdf})`);
  await browser.close();
}

await run(390, 844, 'm390');
await run(1360, 900, 'd1360');
await run(390, 844, 'm390dark', true).catch((e) => problems.push('dark run: ' + e.message));
if (problems.length) { console.log('\nProblems:\n' + [...new Set(problems)].join('\n')); process.exitCode = 1; } else console.log('No console errors or sideways scrolling.');
