import { motion } from 'framer-motion';
import { STATUS } from '../lib/attendance.js';
import { dow, fmtTime, fmtHours, fmtDate, dayName } from '../lib/dates.js';
import { fmtDistance } from '../lib/geo.js';
import { StatusPill } from './ui.jsx';
import { AlertTriangle, PencilLine } from 'lucide-react';

const HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function Legend({ compact = false }) {
  const items = ['present', 'half_day', 'paid_leave', 'unpaid_leave', 'absent', 'holiday', 'week_off'];
  return (
    <div className={`flex flex-wrap gap-x-4 gap-y-2 ${compact ? 'text-[12px]' : 'text-[13px]'} text-muted`}>
      {items.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[4px]" style={{ background: STATUS[k].color }} />{STATUS[k].label}</span>)}
      <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[4px] ring-2 ring-absent ring-inset" />Missed punch-out</span>
    </div>
  );
}

export default function AttendanceCalendar({ days, today, onPick }) {
  const lead = (dow(days[0].date) + 6) % 7;
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-1.5">
        {HEAD.map((h) => <div key={h} className="text-center text-[12px] text-muted font-medium py-1">{h}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: lead }).map((_, i) => <div key={`b${i}`} />)}
        {days.map((d, i) => {
          const s = STATUS[d.status];
          const filled = !['upcoming', 'pending_today', 'not_joined'].includes(d.status);
          const isToday = d.date === today;
          const muted = d.status === 'week_off';
          return (
            <motion.button key={d.date} type="button" onClick={() => onPick?.(d)}
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.008, duration: 0.2 }}
              className={`relative aspect-square min-h-[44px] rounded-xl flex flex-col items-center justify-center text-[14px] sm:text-[15px] font-semibold num transition-transform hover:scale-[1.04] ${isToday ? 'ring-2 ring-cobalt ring-offset-2 ring-offset-surface' : ''} ${d.flagged ? 'ring-2 ring-absent ring-inset' : ''}`}
              style={filled ? { background: muted ? 'rgb(var(--line) / 0.55)' : s.color + (d.status === 'present' || d.status === 'missed_punch' ? '' : 'E6'), color: muted ? 'rgb(var(--muted))' : '#fff' } : { background: 'rgb(var(--surface-2))', color: 'rgb(var(--muted))' }}
              aria-label={`${fmtDate(d.date)}: ${s?.label || 'No record'}`}>
              {Number(d.date.slice(8))}
              {d.status.startsWith('half') && <span className="absolute bottom-1 text-[9px] font-bold opacity-90">½</span>}
              {d.corrected && <PencilLine className="absolute top-1 right-1 w-2.5 h-2.5 opacity-90" />}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

export function DayDetail({ day, offices }) {
  if (!day) return null;
  const r = day.row;
  const office = (id) => offices.find((o) => o.id === id)?.name;
  const items = [
    ['Punch in', r?.in_time ? `${fmtTime(r.in_time)}${r.in_distance_m != null ? ` · ${fmtDistance(r.in_distance_m)} from ${office(r.in_office_id) || 'office'}` : ''}` : '—'],
    ['Punch out', r?.out_time ? `${fmtTime(r.out_time)}${r.out_distance_m != null ? ` · ${fmtDistance(r.out_distance_m)} from ${office(r.out_office_id) || 'office'}` : ''}` : '—'],
    ['Hours', day.hours != null ? fmtHours(day.hours) : '—'],
  ];
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap"><StatusPill status={day.status} />{day.holiday && <span className="text-sm text-muted">{day.holiday}</span>}</div>
      {day.flagged && <p className="flex gap-2 items-start text-[14px] rounded-xl bg-absent/[0.07] p-3"><AlertTriangle className="w-4 h-4 text-absent mt-0.5 shrink-0" />No punch-out was recorded. The day counts as present, and HR has been flagged to check it.</p>}
      {day.corrected && <p className="text-[14px] rounded-xl bg-cobalt-50 dark:bg-cobalt/15 p-3"><b>Corrected by HR:</b> {day.reason}</p>}
      {day.late && <p className="text-[14px] rounded-xl bg-half/10 p-3"><b>Late arrival</b>{r?.late_reason ? ` — “${r.late_reason}”` : ''}{r?.late_status === 'pending' ? ' · waiting for HR' : r?.late_status === 'approved' ? ' · approved by HR' : r?.late_status === 'rejected' ? ' · not approved by HR (absent)' : ''}</p>}
      {day.assumed && <p className="text-[14px] text-muted">Counted as present for normal office hours — attendance tracking started after this day.</p>}
      {day.leave && <p className="text-[14px] text-muted">Leave: {day.leave.reason || (day.leave.paid ? 'Paid leave' : 'Unpaid leave')}</p>}
      <dl className="divide-y divide-line/60 rounded-2xl border border-line/70">
        {items.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-3 text-[15px]"><dt className="text-muted">{k}</dt><dd className="font-medium text-right num">{v}</dd></div>)}
      </dl>
      <p className="text-[13px] text-muted">{dayName(day.date)}, {fmtDate(day.date)}</p>
    </div>
  );
}
