// Late-arrival rules. Mirrors punch() in supabase/schema.sql.
import { toMinutes } from './attendance.js';
import { IST, monthOf } from './dates.js';

/** Minutes after office start (IST) for a punch-in timestamp; 0 if on time. */
export function lateMinutes(inTime, settings) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(inTime)).split(':').map(Number);
  return Math.max(0, parts[0] * 60 + parts[1] - toMinutes(settings.office_start));
}

/**
 * Up to `late_marks_allowed` late arrivals a month, each within `late_buffer_minutes`, are accepted.
 * Beyond that (or more than the buffer late) a reason is needed and HR decides.
 */
export function lateCheck({ inTime, settings, attendance, employeeId, today }) {
  const late = lateMinutes(inTime, settings);
  if (!late) return { late: 0, needsReason: false, prior: 0 };
  const prior = attendance.filter((a) => a.employee_id === employeeId && Number(a.late_minutes) > 0 && a.work_date < today && monthOf(a.work_date) === monthOf(today)).length;
  return { late, prior, needsReason: late > Number(settings.late_buffer_minutes) || prior >= Number(settings.late_marks_allowed) };
}
