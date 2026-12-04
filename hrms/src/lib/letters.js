// HR letter templates. Each builds editable letter text from a few fields.
// In the text, a line starting with "## " is a section heading; blank lines separate paragraphs.
import { fmtDate, monthLabel } from './dates.js';
import { amountInWords } from './money.js';

const rs = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const first = (e) => e.full_name.split(' ')[0];

export const LETTER_TYPES = [
  {
    id: 'performance', name: 'Performance Report', subject: 'Performance review',
    fields: [
      { key: 'period_from', label: 'Review period from', type: 'date' },
      { key: 'period_to', label: 'Review period to', type: 'date' },
      { key: 'rating', label: 'Overall rating', type: 'select', options: ['Outstanding', 'Exceeds expectations', 'Meets expectations', 'Needs improvement', 'Unsatisfactory'], default: 'Meets expectations' },
      { key: 'strengths', label: 'Key strengths', type: 'textarea', placeholder: 'e.g. Accurate research notes, strong client communication' },
      { key: 'improvements', label: 'Areas to improve', type: 'textarea', placeholder: 'e.g. Meeting report deadlines' },
      { key: 'goals', label: 'Goals for the next period', type: 'textarea', placeholder: 'e.g. Cover 5 new mid-cap companies' },
    ],
    body: (e, f, co) => `Dear ${first(e)},

This report summarises your performance as ${e.designation || 'a member of the team'}${e.department ? ` in ${e.department}` : ''} for the period ${fmtDate(f.period_from)} to ${fmtDate(f.period_to)}.

## Overall rating
${f.rating || '—'}

## Key strengths
${f.strengths || '—'}

## Areas to improve
${f.improvements || '—'}

## Goals for the next period
${f.goals || '—'}

We appreciate your contribution to ${co} and look forward to your continued growth. Please speak to your manager or HR if you would like to discuss this review.`,
  },
  {
    id: 'promotion', name: 'Promotion Letter', subject: 'Letter of promotion',
    fields: [
      { key: 'effective_date', label: 'Effective from', type: 'date' },
      { key: 'new_designation', label: 'New designation', type: 'text' },
      { key: 'new_department', label: 'New department (optional)', type: 'text' },
      { key: 'new_salary', label: 'New monthly salary (optional)', type: 'number' },
    ],
    body: (e, f, co) => `Dear ${first(e)},

We are pleased to inform you that, in recognition of your performance and commitment, you have been promoted to the position of ${f.new_designation || '[new designation]'}${f.new_department ? ` in ${f.new_department}` : ''}, effective ${fmtDate(f.effective_date)}.
${f.new_salary ? `
With this promotion, your monthly salary will be revised to ${rs(f.new_salary)} (${amountInWords(f.new_salary)}), effective from the same date.
` : ''}
All other terms and conditions of your employment remain unchanged.

Congratulations on this well-deserved promotion. We look forward to your continued success with ${co}.`,
  },
  {
    id: 'increment', name: 'Increment Letter', subject: 'Salary increment',
    fields: [
      { key: 'effective_date', label: 'Effective from', type: 'date' },
      { key: 'current_salary', label: 'Current monthly salary', type: 'number', fromEmployee: 'monthly_salary' },
      { key: 'new_salary', label: 'New monthly salary', type: 'number' },
    ],
    body: (e, f, co) => {
      const cur = Number(f.current_salary || 0), nw = Number(f.new_salary || 0);
      const pct = cur ? Math.round(((nw - cur) / cur) * 1000) / 10 : 0;
      return `Dear ${first(e)},

We are pleased to inform you that your monthly salary has been revised from ${rs(cur)} to ${rs(nw)}${cur ? `, an increase of ${pct}%` : ''}, effective ${fmtDate(f.effective_date)}.

Your revised monthly salary is ${rs(nw)} (${amountInWords(nw)}).

This increment reflects your contribution to ${co}. All other terms and conditions of your employment remain unchanged.

We thank you for your efforts and wish you continued success.`;
    },
  },
  {
    id: 'bonus', name: 'Bonus / Incentive Letter', subject: 'Bonus / incentive',
    fields: [
      { key: 'kind', label: 'Type', type: 'select', options: ['Bonus', 'Incentive'], default: 'Bonus' },
      { key: 'amount', label: 'Amount (Rs.)', type: 'number' },
      { key: 'reason', label: 'For', type: 'text', placeholder: 'e.g. outstanding performance in Q3' },
      { key: 'payout_month', label: 'Paid with salary for', type: 'month' },
    ],
    subjectFn: (f) => `${f.kind || 'Bonus'} letter`,
    body: (e, f, co) => `Dear ${first(e)},

We are pleased to award you a ${(f.kind || 'bonus').toLowerCase()} of ${rs(f.amount)} (${amountInWords(f.amount)})${f.reason ? ` for ${f.reason}` : ''}.

The amount will be paid with your salary for ${f.payout_month ? monthLabel(f.payout_month) : '[month]'}, subject to applicable taxes.

Thank you for your hard work and dedication to ${co}.`,
  },
  {
    id: 'warning', name: 'Warning Letter', subject: 'Warning letter',
    fields: [
      { key: 'level', label: 'Warning', type: 'select', options: ['First warning', 'Second warning', 'Final warning'], default: 'First warning' },
      { key: 'incident_date', label: 'Date of incident', type: 'date' },
      { key: 'issue', label: 'What happened', type: 'textarea', placeholder: 'e.g. Repeated late arrival without prior information' },
      { key: 'expectation', label: 'What we expect', type: 'textarea', placeholder: 'e.g. Arrive by 10:00 am every working day' },
    ],
    subjectFn: (f) => f.level || 'Warning letter',
    body: (e, f, co) => `Dear ${first(e)},

This letter is a ${(f.level || 'first warning').toLowerCase()} regarding the following matter${f.incident_date ? `, observed on ${fmtDate(f.incident_date)}` : ''}:

${f.issue || '[describe the issue]'}

This conduct does not meet the standards expected at ${co}. We expect the following from you going forward:

${f.expectation || '[describe the expected improvement]'}

Please treat this letter seriously. ${f.level === 'Final warning' ? 'Any further recurrence may lead to disciplinary action, up to and including termination of employment.' : 'Any recurrence may lead to further disciplinary action.'}

If you would like to discuss this letter, please contact HR.

## Acknowledgement
I have received and read this letter.

Signature: ____________________          Date: ______________`,
  },
  {
    id: 'closure', name: 'Closure Documents', subject: 'Relieving letter',
    fields: [
      { key: 'kind', label: 'Document', type: 'select', options: ['Relieving letter', 'Experience certificate', 'Full and final settlement'], default: 'Relieving letter' },
      { key: 'resignation_date', label: 'Resignation date', type: 'date' },
      { key: 'last_working_day', label: 'Last working day', type: 'date' },
      { key: 'settlement_amount', label: 'Settlement amount (for full and final)', type: 'number' },
    ],
    subjectFn: (f) => f.kind || 'Relieving letter',
    body: (e, f, co) => {
      if (f.kind === 'Experience certificate') return `To whom it may concern,

This is to certify that ${e.full_name} (Employee ID ${e.emp_code}) worked with ${co} from ${fmtDate(e.joining_date)} to ${fmtDate(f.last_working_day)}. At the time of leaving, ${first(e)} held the position of ${e.designation || '[designation]'}${e.department ? ` in ${e.department}` : ''}.

During this period, ${first(e)} carried out their responsibilities sincerely and professionally.

We wish ${first(e)} every success in the future.`;
      if (f.kind === 'Full and final settlement') return `Dear ${first(e)},

This letter confirms the full and final settlement of your dues with ${co}, following your resignation dated ${fmtDate(f.resignation_date)} and your last working day on ${fmtDate(f.last_working_day)}.

The total amount payable to you is ${rs(f.settlement_amount)} (${amountInWords(f.settlement_amount)}). This covers your salary up to your last working day, encashment of eligible leave and any other dues, less applicable deductions.

With this payment, all dues between you and ${co} stand settled.

## Acknowledgement
I confirm that I have received the above amount in full and final settlement.

Signature: ____________________          Date: ______________`;
      return `Dear ${first(e)},

This is to confirm that your resignation dated ${fmtDate(f.resignation_date)} has been accepted, and you are relieved from your duties as ${e.designation || '[designation]'} with ${co} at the close of business on ${fmtDate(f.last_working_day)}.

You have handed over your responsibilities and company property. We thank you for your contribution during your time with us (${fmtDate(e.joining_date)} to ${fmtDate(f.last_working_day)}) and wish you the very best for the future.`;
    },
  },
];

export const letterType = (id) => LETTER_TYPES.find((t) => t.id === id);

export function letterSubject(type, f) { return type.subjectFn ? type.subjectFn(f) : type.subject; }

export function refNo(type, employee, date) {
  return `${(type.id || 'HR').toUpperCase().slice(0, 4)}/${date.slice(0, 4)}/${employee.emp_code}/${date.slice(5, 7)}${date.slice(8, 10)}`;
}
