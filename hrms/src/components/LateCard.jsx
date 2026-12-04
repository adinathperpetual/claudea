import { Check, X } from 'lucide-react';
import { Avatar } from './ui.jsx';
import { fmtDate, fmtTime, dayName } from '../lib/dates.js';

/** A late arrival waiting for HR. monthCount = late marks this employee has this month. */
export default function LateCard({ row, employee, monthCount, allowed, busy, onDecide, compact = false }) {
  const over = monthCount > allowed;
  const actions = (
    <div className={`grid grid-cols-2 gap-2 ${compact ? '' : 'mt-4'}`}>
      <button className="btn bg-present text-white hover:bg-present/90" disabled={busy} onClick={() => onDecide(row, true)}><Check className="w-4 h-4" />Present</button>
      <button className="btn-danger" disabled={busy} onClick={() => onDecide(row, false)}><X className="w-4 h-4" />Absent</button>
    </div>
  );
  return (
    <article className={compact ? 'py-3' : 'card p-5'}>
      <div className="flex items-start gap-3">
        <Avatar name={employee?.full_name} size={compact ? 36 : 42} />
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">{employee?.full_name}</div>
          <div className="text-[13px] text-muted num">{dayName(row.work_date)}, {fmtDate(row.work_date, { noYear: true })} · in at {fmtTime(row.in_time)} · {row.late_minutes} min late</div>
        </div>
        <span className={`pill num ${over ? 'bg-absent/10 text-absent' : 'bg-half/15 text-[#9A6A00] dark:text-half'}`}>{monthCount} late this month</span>
      </div>
      {row.late_reason && <p className="mt-2.5 text-[15px]">“{row.late_reason}”</p>}
      <div className={compact ? 'mt-3' : ''}>{actions}</div>
    </article>
  );
}

/** Late marks per employee for the month of `date`. */
export function lateCounts(attendance, date) {
  const m = date.slice(0, 7), out = new Map();
  for (const a of attendance) if (Number(a.late_minutes) > 0 && a.work_date.slice(0, 7) === m) out.set(a.employee_id, (out.get(a.employee_id) || 0) + 1);
  return out;
}
