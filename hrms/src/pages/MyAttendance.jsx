import { useMemo, useState } from 'react';
import { Download, CalendarX2 } from 'lucide-react';
import { useApp } from '../components/AppContext.jsx';
import { useAsync } from '../components/hooks.js';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, MonthSwitcher, StatusPill, ErrorNote, Skeleton, EmptyState } from '../components/ui.jsx';
import AttendanceCalendar, { Legend, DayDetail } from '../components/AttendanceCalendar.jsx';
import Modal from '../components/Modal.jsx';
import { api } from '../data/api.js';
import { todayIST, monthOf, monthStart, monthEnd, fmtTime, fmtHours, dayName, fmtDate, monthLabel } from '../lib/dates.js';
import { monthDays, summarize } from '../lib/attendance.js';
import { saveBytes } from '../components/download.js';
import { useBrand } from '../components/Brand.jsx';

export default function MyAttendance() {
  const { me, settings, holidays, offices } = useApp();
  const brand = useBrand();
  const toast = useToast();
  const today = todayIST();
  const [ym, setYm] = useState(monthOf(today));
  const [pick, setPick] = useState(null);
  const att = useAsync(() => api.listAttendance({ from: monthStart(ym), to: monthEnd(ym), employeeId: me.id }), [ym, me.id]);
  const leaves = useAsync(() => api.listLeaves({ employeeId: me.id }), [me.id]);

  const days = useMemo(() => (att.data && leaves.data ? monthDays({ ym, employee: me, attendance: att.data, holidays, leaves: leaves.data, settings, today }) : null), [att.data, leaves.data, ym, me, holidays, settings, today]);
  const sum = days && summarize(days, ym);
  const log = days?.filter((d) => !['upcoming', 'week_off'].includes(d.status) && d.date <= today).reverse();
  const minMonth = monthOf(me.joining_date > settings.go_live_date ? me.joining_date : settings.go_live_date);

  const download = async () => {
    const { attendancePdf } = await import('../lib/reportPdf.js');
    saveBytes(await attendancePdf({ ym, offices, settings, brand, company: settings.company_name, people: [{ employee: me, days, summary: sum }] }), `Attendance-${me.emp_code}-${ym}.pdf`);
    toast.success('Attendance report downloaded', { detail: `${monthLabel(ym)} · summary and daily log (PDF)` });
  };

  return (
    <div>
      <PageHeader title="My attendance" subtitle="Tap a day to see punch times and distance from the office."
        actions={<><MonthSwitcher value={ym} onChange={setYm} max={monthOf(today)} min={minMonth < monthOf(today) ? minMonth : undefined} /><button className="btn-outline" onClick={download} disabled={!days}><Download className="w-4 h-4" />PDF</button></>} />
      <ErrorNote error={att.error || leaves.error} onRetry={att.reload} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="card p-4 sm:p-6">
          {!days ? <Skeleton className="h-[360px]" /> : <AttendanceCalendar days={days} today={today} onPick={setPick} />}
          <div className="mt-5"><Legend compact /></div>
        </section>
        <div className="space-y-5">
          <section className="card-flat p-5 grid grid-cols-3 gap-4">
            {sum ? [['Present', sum.present], ['Half days', sum.half_day], ['Leave', sum.paid_leave + sum.unpaid_leave], ['Absent', sum.absent], ['Hours', Math.round(sum.hours)], ['Loss of pay', sum.lop_days]].map(([k, v]) => (
              <div key={k}><div className="text-[13px] text-muted">{k}</div><div className={`font-display font-extrabold text-[22px] num ${k === 'Absent' && v ? 'text-absent' : ''}`}>{v}</div></div>
            )) : Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
          </section>
          <section className="card">
            <h2 className="section-title px-5 pt-5 pb-2">Daily log</h2>
            {!log ? <div className="p-5"><Skeleton className="h-40" /></div> : log.length === 0 ? (
              <EmptyState icon={CalendarX2} title="Nothing logged yet">Your punches for {monthLabel(ym)} will appear here once you punch in from the Home screen.</EmptyState>
            ) : (
              <ul className="divide-y divide-line/60 max-h-[520px] overflow-y-auto">
                {log.map((d) => (
                  <li key={d.date}>
                    <button className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-surface-2 min-h-[56px]" onClick={() => setPick(d)}>
                      <div className="w-10 shrink-0 text-center"><div className="font-display font-bold text-lg leading-none num">{Number(d.date.slice(8))}</div><div className="text-[11px] text-muted mt-0.5">{dayName(d.date).slice(0, 3)}</div></div>
                      <div className="flex-1 min-w-0"><StatusPill status={d.status} /></div>
                      <div className="text-right text-[13px] text-muted num leading-tight">
                        {d.row?.in_time ? <>{fmtTime(d.row.in_time)} – {d.row.out_time ? fmtTime(d.row.out_time) : '?'}<br /><span className="text-ink font-medium">{d.hours != null ? fmtHours(d.hours) : ''}</span></> : '—'}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      <Modal open={!!pick} onClose={() => setPick(null)} title={pick ? fmtDate(pick.date) : ''} subtitle={pick ? dayName(pick.date) : ''}>
        <div className="pb-4"><DayDetail day={pick} offices={offices} /></div>
      </Modal>
    </div>
  );
}
