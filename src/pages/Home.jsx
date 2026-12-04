import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, ResponsiveContainer, Tooltip, AreaChart, Area, Cell } from 'recharts';
import { LogIn, LogOut, CheckCircle2, CalendarHeart, Cake, ArrowUpRight, Plane, Navigation } from 'lucide-react';
import PunchDial from '../components/PunchDial.jsx';
import Modal from '../components/Modal.jsx';
import { Field } from '../components/ui.jsx';
import { useApp } from '../components/AppContext.jsx';
import { useAsync, useGeolocation, getFreshPosition, vibrate } from '../components/hooks.js';
import { useToast } from '../components/Toast.jsx';
import { Donut, CountUp, SegmentBar, Skeleton, ErrorNote, Avatar } from '../components/ui.jsx';
import { api, friendlyError, IS_DEMO } from '../data/api.js';
import { todayIST, monthOf, addMonths, monthStart, monthEnd, monthShort, fmtTime, fmtDate, addDays, dow, hoursBetween, DAY_SHORT, dayName } from '../lib/dates.js';
import { monthDays, attendancePercent, summarize } from '../lib/attendance.js';
import { nearestOffice, fmtDistance } from '../lib/geo.js';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function LocationPill({ geo, near }) {
  let tone = 'bg-white/10 text-white/75', dot = 'bg-white/50', text = 'Finding your location…', pulse = true;
  if (geo.status === 'denied') { tone = 'bg-half/20 text-[#F6CF6B]'; dot = 'bg-half'; text = 'Location is blocked — allow it to punch'; pulse = false; }
  else if (geo.status === 'unavailable') { tone = 'bg-half/20 text-[#F6CF6B]'; dot = 'bg-half'; text = 'Location unavailable — turn on GPS'; pulse = false; }
  else if (near?.inside) { tone = 'bg-present/20 text-[#7FE0B5]'; dot = 'bg-present'; text = `At ${near.office.name} · ${fmtDistance(near.distance)}`; }
  else if (near) { tone = 'bg-half/20 text-[#F6CF6B]'; dot = 'bg-half'; text = `${fmtDistance(near.distance)} from ${near.office.name}`; }
  else if (geo.status === 'ok') { text = 'No office location set up yet'; pulse = false; }
  return (
    <span className={`pill !text-[13px] !py-1.5 !px-3 ${tone}`} aria-live="polite">
      <span className="relative flex w-2 h-2">
        {pulse && <span className={`absolute inset-0 rounded-full ${dot} animate-ping opacity-60`} />}
        <span className={`relative w-2 h-2 rounded-full ${dot}`} />
      </span>
      {text}
    </span>
  );
}

function PunchHero({ me, settings, offices, today, row, onPunched }) {
  const toast = useToast();
  const geo = useGeolocation(true);
  const near = geo.status === 'ok' ? nearestOffice(geo.lat, geo.lng, geo.accuracy, offices) : null;
  const [busy, setBusy] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [lateAsk, setLateAsk] = useState(null);   // { message } when a late reason is needed
  const [lateReason, setLateReason] = useState('');
  const [lateErr, setLateErr] = useState('');
  const state = !row?.in_time ? 'in' : !row?.out_time ? 'out' : 'done';

  const punch = async (reason) => {
    vibrate(10);
    setBusy(true);
    try {
      let pos;
      try { pos = await getFreshPosition(geo); } catch (e) { if (!IS_DEMO) throw e; pos = { lat: null, lng: null, accuracy: 0 }; }
      const r = await api.punch({ ...pos, lateReason: reason });
      setPulse((p) => p + 1);
      vibrate([25, 50, 25]);
      setLateAsk(null); setLateReason('');
      const where = r.simulated ? `Demo: location simulated at ${r.office}` : `${r.office} · ${fmtDistance(r.distance_m)} away`;
      const lateNote = r.action === 'in' && r.late_minutes > 0 ? (r.late_status === 'pending' ? ' · Late — sent to HR for approval' : ' · Late mark recorded') : '';
      toast.success(`Punched ${r.action} at ${fmtTime(r.time)}`, { detail: where + lateNote });
      onPunched();
    } catch (e) {
      const msg = e?.message || '';
      if (/^LATE_REASON_REQUIRED:/.test(msg)) { setLateAsk({ message: friendlyError(e) }); setLateErr(''); return; }
      vibrate(120);
      if (lateAsk) setLateErr(friendlyError(e));
      else toast.error(state === 'out' ? 'Couldn’t punch out' : 'Couldn’t punch in', { detail: friendlyError(e) });
    } finally { setBusy(false); }
  };
  const submitLate = (e) => {
    e.preventDefault();
    if (lateReason.trim().length < 3) { setLateErr('Write a short reason, e.g. “Train delayed at Dadar”.'); return; }
    punch(lateReason.trim());
  };

  const officeName = offices.find((o) => o.id === row?.in_office_id)?.name;
  return (
    <section className="relative overflow-hidden rounded-3xl bg-navy text-white shadow-hero">
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(120% 80% at 50% 0%, rgba(47,95,227,0.22), transparent 60%)' }} />
      <div className="relative p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-white/60 text-sm">{dayName(today)}, {fmtDate(today)}</div>
            <div className="font-display font-bold text-lg mt-0.5">{state === 'in' ? 'Ready to start?' : state === 'out' ? 'You’re in' : 'Done for today'}</div>
          </div>
          <LocationPill geo={geo} near={near} />
        </div>
        <div className="py-5 sm:py-6"><PunchDial inTime={row?.in_time} outTime={row?.out_time} fullDayHours={Number(settings.full_day_hours)} halfDayHours={Number(settings.half_day_hours)} pulse={pulse} /></div>
        <div className="flex flex-col items-center gap-3">
          {state !== 'done' ? (
            <motion.button whileTap={{ scale: 0.97 }} onClick={() => punch()} disabled={busy}
              className={`btn !min-h-[54px] w-full max-w-xs !rounded-2xl text-[16px] font-semibold ${state === 'in' ? 'bg-cobalt hover:bg-cobalt-500 text-white shadow-[0_10px_30px_-8px_rgba(29,78,216,0.8)]' : 'bg-white text-navy hover:bg-white/90'}`}>
              {state === 'in' ? <LogIn className="w-5 h-5" /> : <LogOut className="w-5 h-5" />}
              {busy ? 'Checking your location…' : state === 'in' ? 'Punch in' : 'Punch out'}
            </motion.button>
          ) : (
            <div className="flex items-center gap-2 text-[#7FE0B5] font-medium min-h-[54px]"><CheckCircle2 className="w-5 h-5" />See you tomorrow, {me.full_name.split(' ')[0]}</div>
          )}
          <p className="text-white/60 text-[14px] text-center min-h-[20px]">
            {row?.in_time
              ? <>In at <b className="text-white font-semibold num">{fmtTime(row.in_time)}</b>{row.out_time && <> · out at <b className="text-white font-semibold num">{fmtTime(row.out_time)}</b></>}{officeName && <> · {officeName}</>}</>
              : near?.inside ? <>You’re at {near.office.name} ({fmtDistance(near.distance)} away)</>
              : near ? <>Move within {near.office.radius_m} m of {near.office.name} to punch in</>
              : <><Navigation className="inline w-3.5 h-3.5 -mt-0.5" /> Location is checked when you punch</>}
          </p>
        </div>
      </div>
      <Modal open={!!lateAsk} onClose={() => setLateAsk(null)} title="You’re late today" subtitle={lateAsk?.message}
        footer={<><button type="button" className="btn-ghost" onClick={() => setLateAsk(null)}>Cancel</button><button form="late-form" className="btn-primary" disabled={busy}>{busy ? 'Punching in…' : 'Punch in with reason'}</button></>}>
        <form id="late-form" onSubmit={submitLate} className="pb-2">
          <Field label="Reason for coming late" htmlFor="late-reason" error={lateErr} hint="HR will decide whether today counts as present.">
            <textarea id="late-reason" className="input py-2.5 min-h-[88px]" value={lateReason} onChange={(e) => setLateReason(e.target.value)} placeholder="e.g. Train delayed at Dadar" />
          </Field>
        </form>
      </Modal>
    </section>
  );
}

const tip = { contentStyle: { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 13, color: 'rgb(var(--ink))' }, cursor: { fill: 'rgb(var(--line) / 0.4)' } };

export default function Home() {
  const { me, settings, offices, holidays } = useApp();
  const today = todayIST();
  const thisMonth = monthOf(today);
  const from = monthStart(addMonths(thisMonth, -5));
  const att = useAsync(() => api.listAttendance({ from, to: monthEnd(thisMonth), employeeId: me.id }), [me.id, from]);
  const leaves = useAsync(() => api.listLeaves({ employeeId: me.id }), [me.id]);
  const bal = useAsync(() => api.leaveBalance(me.id), [me.id]);
  const bdays = useAsync(() => api.teamBirthdays(), []);

  const todayRow = att.data?.find((a) => a.work_date === today);

  const stats = useMemo(() => {
    if (!att.data || !leaves.data) return null;
    const months = Array.from({ length: 6 }, (_, i) => addMonths(thisMonth, i - 5));
    const per = months.map((m) => {
      const days = monthDays({ ym: m, employee: me, attendance: att.data, holidays, leaves: leaves.data, settings, today });
      return { m, label: monthShort(m), pct: attendancePercent(days), days, sum: summarize(days, m) };
    });
    const cur = per[per.length - 1];
    // this week Mon..Sun
    const monday = addDays(today, -((dow(today) + 6) % 7));
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(monday, i);
      const r = att.data.find((a) => a.work_date === d);
      const h = r?.in_time ? hoursBetween(r.in_time, r.out_time || (d === today ? new Date() : r.in_time)) : 0;
      return { d, label: DAY_SHORT[dow(d)][0], hours: Math.round(h * 10) / 10 };
    });
    return { per, cur, week, weekTotal: week.reduce((a, w) => a + w.hours, 0) };
  }, [att.data, leaves.data, me, holidays, settings, thisMonth, today]);

  const upcoming = holidays.filter((h) => h.date >= today).slice(0, 4);
  const birthdays = useMemo(() => {
    if (!bdays.data) return null;
    const mm = today.slice(5, 7);
    return bdays.data.filter((b) => b.birthday.slice(0, 2) === mm).sort((a, b) => a.birthday.localeCompare(b.birthday));
  }, [bdays.data, today]);

  return (
    <div>
      <div className="mb-5 sm:mb-7">
        <h1 className="page-title">{greeting()}, {me.full_name.split(' ')[0]}</h1>
        <p className="text-muted mt-1 text-[15px]">{me.designation}{me.department ? ` · ${me.department}` : ''}</p>
      </div>
      <ErrorNote error={att.error || leaves.error} onRetry={() => { att.reload(); leaves.reload(); }} />

      <div className="grid gap-4 lg:gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 lg:row-span-2">
          {att.loading && !att.data ? <Skeleton className="h-[560px] !rounded-3xl" /> : <PunchHero me={me} settings={settings} offices={offices} today={today} row={todayRow} onPunched={att.reload} />}
        </div>

        {/* This month */}
        <section className="lg:col-span-5 card p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="section-title">This month</h2>
            <Link to="/attendance" className="text-sm text-cobalt dark:text-cobalt-300 font-medium inline-flex items-center gap-0.5 min-h-[44px] -my-2">Calendar<ArrowUpRight className="w-4 h-4" /></Link>
          </div>
          {!stats ? <div className="flex gap-5 mt-4"><Skeleton className="w-[124px] h-[124px] !rounded-full" /><div className="flex-1 space-y-3"><Skeleton className="h-4" /><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></div></div> : (
            <div className="flex items-center gap-5 sm:gap-6 mt-3">
              <Donut value={stats.cur.pct ?? 0} size={124}>
                <span className="font-display font-extrabold text-[28px] leading-none"><CountUp value={stats.cur.pct ?? 0} />%</span>
                <span className="text-xs text-muted mt-1">attendance</span>
              </Donut>
              <dl className="flex-1 grid grid-cols-2 gap-x-4 gap-y-3 text-[14px]">
                {[['Present', stats.cur.sum.present, '#1F9D6B'], ['Half days', stats.cur.sum.half_day, '#E0A526'], ['On leave', stats.cur.sum.paid_leave + stats.cur.sum.unpaid_leave, '#6D5EF0'], ['Absent', stats.cur.sum.absent, '#E1574C']].map(([k, v, c]) => (
                  <div key={k}><dt className="text-muted flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: c }} />{k}</dt><dd className="font-display font-bold text-xl num mt-0.5"><CountUp value={v} format={(x) => (Math.round(x * 2) / 2).toString()} /></dd></div>
                ))}
              </dl>
            </div>
          )}
        </section>

        {/* Leave balance */}
        <section className="lg:col-span-5 card-flat p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Paid leave</h2>
            <Link to="/leave" className="text-sm text-cobalt dark:text-cobalt-300 font-medium inline-flex items-center gap-0.5 min-h-[44px] -my-2">Apply<ArrowUpRight className="w-4 h-4" /></Link>
          </div>
          {!bal.data ? <div className="space-y-3 mt-3"><Skeleton className="h-10 w-24" /><Skeleton className="h-2.5" /></div> : (
            <>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="font-display font-extrabold text-[40px] leading-none"><CountUp value={bal.data.available} format={(v) => (Math.round(v * 2) / 2).toString()} /></span>
                <span className="text-muted">days available</span>
              </div>
              <div className="mt-4"><SegmentBar total={Math.max(bal.data.earned, 0.0001)} parts={[{ label: 'Taken', value: bal.data.taken, color: '#6D5EF0' }, { label: 'Pending', value: bal.data.pending, color: '#B7AEF8' }, { label: 'Available', value: Math.max(bal.data.available, 0), color: '#1F9D6B' }]} /></div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[13px] text-muted num">
                <span><span className="inline-block w-2 h-2 rounded-full bg-paid mr-1.5" />{bal.data.taken} taken</span>
                <span><span className="inline-block w-2 h-2 rounded-full bg-[#B7AEF8] mr-1.5" />{bal.data.pending} pending</span>
                <span><span className="inline-block w-2 h-2 rounded-full bg-present mr-1.5" />{bal.data.earned} earned in total</span>
              </div>
            </>
          )}
        </section>

        {/* Trend */}
        <section className="lg:col-span-7 card p-5 sm:p-6">
          <h2 className="section-title">Attendance, last 6 months</h2>
          <p className="text-[13px] text-muted mt-0.5">Share of working days you were present</p>
          <div className="h-[170px] mt-3 -mx-2">
            {!stats ? <Skeleton className="h-full mx-2" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.per.map((p) => ({ name: p.label, pct: p.pct ?? 0, cur: p.m === thisMonth }))} margin={{ top: 18, right: 8, left: 8, bottom: 0 }}>
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} />
                  <Tooltip {...tip} formatter={(v) => [`${v}%`, 'Attendance']} />
                  <Bar dataKey="pct" radius={[8, 8, 4, 4]} maxBarSize={44} label={{ position: 'top', fill: 'rgb(var(--muted))', fontSize: 12, formatter: (v) => (v ? `${v}%` : '') }} animationDuration={900}>
                    {stats.per.map((p) => <Cell key={p.m} fill={p.m === thisMonth ? '#8FB0F7' : '#1D4ED8'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Weekly hours */}
        <section className="lg:col-span-5 card p-5 sm:p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="section-title">Hours this week</h2>
            {stats && <span className="font-display font-extrabold text-2xl num"><CountUp value={stats.weekTotal} format={(v) => v.toFixed(1)} /><span className="text-muted text-sm font-sans font-normal ml-1">h</span></span>}
          </div>
          <div className="h-[110px] mt-2 -mx-1">
            {!stats ? <Skeleton className="h-full" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.week} margin={{ top: 8, right: 6, left: 6, bottom: 0 }}>
                  <defs><linearGradient id="spark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1D4ED8" stopOpacity={0.28} /><stop offset="1" stopColor="#1D4ED8" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} />
                  <Tooltip {...tip} cursor={false} formatter={(v) => [`${v} h`, 'Worked']} labelFormatter={(_, p) => (p?.[0] ? fmtDate(p[0].payload.d) : '')} />
                  <Area type="monotone" dataKey="hours" stroke="#1D4ED8" strokeWidth={2.2} fill="url(#spark)" dot={{ r: 2.5, fill: '#1D4ED8' }} animationDuration={900} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Holidays */}
        <section className="lg:col-span-7 card-flat p-5 sm:p-6">
          <h2 className="section-title flex items-center gap-2"><CalendarHeart className="w-[18px] h-[18px] text-holiday" />Upcoming holidays</h2>
          {upcoming.length === 0 ? <p className="text-muted text-[15px] mt-3">No holidays are scheduled yet. HR adds them in Settings.</p> : (
            <ul className="mt-3 grid sm:grid-cols-2 gap-2">
              {upcoming.map((h) => (
                <li key={h.date} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2.5">
                  <div className="w-11 text-center shrink-0"><div className="text-[11px] text-holiday font-semibold">{monthShort(monthOf(h.date))}</div><div className="font-display font-extrabold text-xl leading-none num">{Number(h.date.slice(8))}</div></div>
                  <div className="min-w-0"><div className="font-medium truncate">{h.name}</div><div className="text-[13px] text-muted">{dayName(h.date)}</div></div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Birthdays */}
        <section className="lg:col-span-5 card p-5 sm:p-6">
          <h2 className="section-title flex items-center gap-2"><Cake className="w-[18px] h-[18px] text-half" />Birthdays this month</h2>
          {!birthdays ? <div className="mt-3"><Skeleton className="h-12" /></div> : birthdays.length === 0 ? <p className="text-muted text-[15px] mt-3">No team birthdays this month.</p> : (
            <ul className="mt-2 divide-y divide-line/60">
              {birthdays.slice(0, 5).map((b) => {
                const isToday = b.birthday === today.slice(5);
                return (
                  <li key={b.employee_id} className="flex items-center gap-3 py-2.5">
                    <Avatar name={b.full_name} size={36} />
                    <div className="flex-1 min-w-0"><div className="font-medium truncate">{b.full_name}{b.employee_id === me.id && ' (you)'}</div><div className="text-[13px] text-muted truncate">{b.designation}</div></div>
                    <span className={`pill num ${isToday ? 'bg-half/15 text-[#9A6A00] dark:text-half' : 'bg-ink/5 text-muted'}`}>{isToday ? 'Today 🎉' : fmtDate(`2000-${b.birthday}`, { noYear: true })}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      {leaves.data?.some((l) => l.status === 'pending') && (
        <p className="mt-5 text-[14px] text-muted flex items-center gap-2"><Plane className="w-4 h-4" />You have a leave request waiting for HR. <Link to="/leave" className="text-cobalt dark:text-cobalt-300 font-medium">View</Link></p>
      )}
    </div>
  );
}
