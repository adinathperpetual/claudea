import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Check, X, Cake, AlertTriangle, ArrowUpRight, Coffee } from 'lucide-react';
import { useApp } from '../../components/AppContext.jsx';
import { useAsync } from '../../components/hooks.js';
import { useToast } from '../../components/Toast.jsx';
import { PageHeader, Avatar, ErrorNote, Skeleton, CountUp, EmptyState } from '../../components/ui.jsx';
import { api, friendlyError } from '../../data/api.js';
import { todayIST, addDays, fmtTime, fmtDate, dayName } from '../../lib/dates.js';
import { isWeekOff, leaveOn } from '../../lib/attendance.js';
import LateCard from '../../components/LateCard.jsx';

function Person({ e, right, sub }) {
  return (
    <li className="flex items-center gap-3 py-2.5 min-h-[52px]">
      <Avatar name={e.full_name} size={36} />
      <div className="flex-1 min-w-0"><div className="font-medium truncate">{e.full_name}</div><div className="text-[13px] text-muted truncate">{sub ?? e.designation}</div></div>
      {right}
    </li>
  );
}

function Panel({ title, count, tone, children, link }) {
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between mb-1">
        <h2 className="section-title flex items-center gap-2">{title}{count != null && <span className="num text-[13px] font-sans font-semibold rounded-full px-2 py-0.5" style={{ background: tone + '1F', color: tone }}>{count}</span>}</h2>
        {link}
      </div>
      {children}
    </section>
  );
}

export default function Today() {
  const { offices, holidays, settings, refreshPending } = useApp();
  const toast = useToast();
  const today = todayIST();
  const emps = useAsync(() => api.listEmployees(), []);
  const att = useAsync(() => api.listAttendance({ from: `${today.slice(0, 7)}-01` < addDays(today, -7) ? `${today.slice(0, 7)}-01` : addDays(today, -7), to: today }), [today]);
  const leaves = useAsync(() => api.listLeaves(), []);

  const d = useMemo(() => {
    if (!emps.data || !att.data || !leaves.data) return null;
    const active = emps.data.filter((e) => e.active && e.joining_date <= today);
    const todays = new Map(att.data.filter((a) => a.work_date === today).map((a) => [a.employee_id, a]));
    const onLeave = active.filter((e) => leaveOn(today, leaves.data.filter((l) => l.employee_id === e.id)));
    const leaveIds = new Set(onLeave.map((e) => e.id));
    const inNow = active.filter((e) => todays.get(e.id)?.in_time).sort((a, b) => todays.get(a.id).in_time.localeCompare(todays.get(b.id).in_time));
    const notIn = active.filter((e) => !todays.get(e.id)?.in_time && !leaveIds.has(e.id));
    const missed = att.data.filter((a) => a.work_date < today && a.in_time && !a.out_time && !a.override_status).map((a) => ({ a, e: emps.data.find((x) => x.id === a.employee_id) })).filter((x) => x.e).sort((x, y) => y.a.work_date.localeCompare(x.a.work_date));
    const pending = leaves.data.filter((l) => l.status === 'pending');
    const latePending = att.data.filter((a) => a.late_status === 'pending');
    const mm = today.slice(5, 7);
    const bdays = active.filter((e) => e.dob?.slice(5, 7) === mm).sort((a, b) => a.dob.slice(5).localeCompare(b.dob.slice(5)));
    return { active, todays, onLeave, inNow, notIn, missed, pending, bdays, latePending };
  }, [emps.data, att.data, leaves.data, today]);

  const holiday = holidays.find((h) => h.date === today);
  const off = holiday || isWeekOff(today, settings);
  const empName = (id) => emps.data?.find((e) => e.id === id);

  const decideLate = async (a, ok) => {
    try { await api.decideLate(a.id, ok); toast.success(ok ? 'Marked present' : 'Marked absent', { detail: `${empName(a.employee_id)?.full_name} · late on ${fmtDate(a.work_date)}` }); att.reload(); }
    catch (e) { toast.error('Couldn’t update the late arrival', { detail: friendlyError(e) }); }
  };
  const lateCount = (a) => att.data.filter((x) => x.employee_id === a.employee_id && Number(x.late_minutes) > 0 && x.work_date.slice(0, 7) === a.work_date.slice(0, 7)).length;

  const decide = async (l, ok) => {
    try { await api.decideLeave(l.id, ok); toast.success(ok ? 'Leave approved' : 'Leave rejected', { detail: `${empName(l.employee_id)?.full_name} · ${l.days} day${l.days == 1 ? '' : 's'}` }); leaves.reload(); refreshPending(); }
    catch (e) { toast.error('Couldn’t update the request', { detail: friendlyError(e) }); }
  };

  return (
    <div>
      <PageHeader title="Today" subtitle={`${dayName(today)}, ${fmtDate(today)}${holiday ? ` · ${holiday.name}` : off ? ' · Week off' : ''}`} />
      <ErrorNote error={emps.error || att.error || leaves.error} onRetry={() => { emps.reload(); att.reload(); leaves.reload(); }} />
      {!d ? <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}<Skeleton className="h-72 col-span-2" /><Skeleton className="h-72 col-span-2" /></div> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5">
            {[
              ['In today', d.inNow.length, `of ${d.active.length} people`, '#1F9D6B'],
              ['Not punched in', off ? 0 : d.notIn.length, off ? 'Office closed today' : 'working today', '#E1574C'],
              ['On leave', d.onLeave.length, 'approved for today', '#6D5EF0'],
              ['Waiting approval', d.pending.length, 'leave requests', '#E0A526'],
            ].map(([k, v, s, c], i) => (
              <div key={k} className={`${i === 0 ? 'bg-navy text-white' : 'card'} rounded-2xl p-4 sm:p-5`}>
                <div className={`text-[13px] ${i === 0 ? 'text-white/65' : 'text-muted'}`}>{k}</div>
                <div className="font-display font-extrabold text-[34px] leading-none mt-2 num" style={i === 0 ? undefined : { color: v ? c : undefined }}><CountUp value={v} /></div>
                <div className={`text-[12px] mt-1.5 ${i === 0 ? 'text-white/50' : 'text-muted'}`}>{s}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:gap-5 lg:grid-cols-2">
            <Panel title="Who’s in" count={d.inNow.length} tone="#1F9D6B">
              {d.inNow.length === 0 ? <EmptyState icon={Coffee} title={off ? 'Office is closed today' : 'Nobody has punched in yet'}>{off ? 'Enjoy the day off.' : 'Punches appear here live as people arrive.'}</EmptyState> : (
                <ul className="divide-y divide-line/60">
                  {d.inNow.map((e) => { const a = d.todays.get(e.id); return <Person key={e.id} e={e} sub={`${offices.find((o) => o.id === a.in_office_id)?.name || 'Office'} · ${a.in_distance_m ?? '?'} m`} right={<span className="text-[13px] num text-right"><b className="font-semibold">{fmtTime(a.in_time)}</b><br /><span className="text-muted">{a.out_time ? `out ${fmtTime(a.out_time)}` : 'in office'}</span></span>} />; })}
                </ul>
              )}
            </Panel>

            <div className="space-y-4 lg:space-y-5">
              <Panel title="Waiting for approval" count={d.pending.length} tone="#E0A526" link={<Link to="/hr/leave" className="text-sm text-cobalt dark:text-cobalt-300 font-medium inline-flex items-center min-h-[44px]">All<ArrowUpRight className="w-4 h-4" /></Link>}>
                {d.pending.length === 0 ? <p className="text-muted text-[15px] py-2">You’re all caught up.</p> : (
                  <ul className="divide-y divide-line/60">
                    {d.pending.slice(0, 4).map((l) => { const e = empName(l.employee_id); return e && (
                      <Person key={l.id} e={e} sub={`${fmtDate(l.from_date, { noYear: true })}${l.to_date !== l.from_date ? ' – ' + fmtDate(l.to_date, { noYear: true }) : ''} · ${l.days}d ${l.paid ? 'paid' : 'unpaid'}`}
                        right={<span className="flex gap-1"><button className="btn-icon !text-present hover:!bg-present/10" onClick={() => decide(l, true)} aria-label={`Approve ${e.full_name}`}><Check className="w-5 h-5" /></button><button className="btn-icon !text-absent hover:!bg-absent/10" onClick={() => decide(l, false)} aria-label={`Reject ${e.full_name}`}><X className="w-5 h-5" /></button></span>} />
                    ); })}
                  </ul>
                )}
              </Panel>
              {d.latePending.length > 0 && (
                <Panel title="Late arrivals to decide" count={d.latePending.length} tone="#C2410C" link={<Link to="/hr/leave" className="text-sm text-cobalt dark:text-cobalt-300 font-medium inline-flex items-center min-h-[44px]">All<ArrowUpRight className="w-4 h-4" /></Link>}>
                  <div className="divide-y divide-line/60">{d.latePending.slice(0, 3).map((a) => <LateCard key={a.id} compact row={a} employee={empName(a.employee_id)} monthCount={lateCount(a)} allowed={Number(settings.late_marks_allowed ?? 3)} onDecide={decideLate} />)}</div>
                </Panel>
              )}
              {d.missed.length > 0 && (
                <Panel title={<><AlertTriangle className="w-[18px] h-[18px] text-absent" />Missed punch-outs</>} count={d.missed.length} tone="#E1574C" link={<Link to="/hr/attendance" className="text-sm text-cobalt dark:text-cobalt-300 font-medium inline-flex items-center min-h-[44px]">Fix<ArrowUpRight className="w-4 h-4" /></Link>}>
                  <ul className="divide-y divide-line/60">{d.missed.slice(0, 4).map(({ a, e }) => <Person key={a.id} e={e} sub={`${dayName(a.work_date)}, ${fmtDate(a.work_date, { noYear: true })} · in at ${fmtTime(a.in_time)}`} right={<span className="pill bg-absent/10 text-absent">No punch-out</span>} />)}</ul>
                </Panel>
              )}
            </div>

            <Panel title="Not punched in" count={off ? 0 : d.notIn.length} tone="#E1574C">
              {off || d.notIn.length === 0 ? <p className="text-muted text-[15px] py-2">{off ? 'No one is expected in today.' : 'Everyone who’s working today has punched in.'}</p> : (
                <ul className="divide-y divide-line/60">{d.notIn.map((e) => <Person key={e.id} e={e} right={e.mobile ? <a href={`tel:${e.mobile}`} className="btn-outline !min-h-[40px] text-sm">Call</a> : null} />)}</ul>
              )}
            </Panel>

            <div className="space-y-4 lg:space-y-5">
              <Panel title="On leave today" count={d.onLeave.length} tone="#6D5EF0">
                {d.onLeave.length === 0 ? <p className="text-muted text-[15px] py-2">No one is on leave today.</p> : <ul className="divide-y divide-line/60">{d.onLeave.map((e) => <Person key={e.id} e={e} />)}</ul>}
              </Panel>
              <Panel title={<><Cake className="w-[18px] h-[18px] text-half" />Birthdays this month</>} count={d.bdays.length} tone="#E0A526">
                {d.bdays.length === 0 ? <p className="text-muted text-[15px] py-2">No birthdays this month.</p> : <ul className="divide-y divide-line/60">{d.bdays.map((e) => <Person key={e.id} e={e} right={<span className={`pill num ${e.dob.slice(5) === today.slice(5) ? 'bg-half/15 text-[#9A6A00] dark:text-half' : 'bg-ink/5 text-muted'}`}>{e.dob.slice(5) === today.slice(5) ? 'Today 🎉' : fmtDate(e.dob, { noYear: true })}</span>} />)}</ul>}
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
