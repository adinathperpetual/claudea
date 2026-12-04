import { useMemo, useState } from 'react';
import { Check, X, Inbox } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../../components/AppContext.jsx';
import { useAsync } from '../../components/hooks.js';
import { useToast } from '../../components/Toast.jsx';
import { PageHeader, Segmented, Avatar, LeaveStatus, ErrorNote, SkeletonRows, EmptyState, Select } from '../../components/ui.jsx';
import { api, friendlyError } from '../../data/api.js';
import { leaveSummary } from '../../lib/leave.js';
import LateCard from '../../components/LateCard.jsx';
import { todayIST, addDays } from '../../lib/dates.js';
import { fmtDate } from '../../lib/dates.js';

const range = (l) => (l.from_date === l.to_date ? fmtDate(l.from_date) : `${fmtDate(l.from_date, { noYear: true })} – ${fmtDate(l.to_date)}`);

export default function LeaveApprovals() {
  const { settings, holidays, refreshPending } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState('waiting');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(null);
  const emps = useAsync(() => api.listEmployees(), []);
  const leaves = useAsync(() => api.listLeaves(), []);
  const late = useAsync(() => api.listAttendance({ from: addDays(todayIST(), -62), to: todayIST() }), []);
  const latePending = (late.data || []).filter((a) => a.late_status === 'pending').sort((a, b) => a.work_date.localeCompare(b.work_date));
  const lateCount = (a) => (late.data || []).filter((x) => x.employee_id === a.employee_id && Number(x.late_minutes) > 0 && x.work_date.slice(0, 7) === a.work_date.slice(0, 7)).length;
  const decideLate = async (a, ok) => {
    setBusy(a.id);
    try {
      await api.decideLate(a.id, ok);
      toast.success(ok ? 'Marked present' : 'Marked absent', { detail: `${byId.get(a.employee_id)?.full_name} · late on ${fmtDate(a.work_date)}` });
      late.reload();
    } catch (e) { toast.error('Couldn’t update the late arrival', { detail: friendlyError(e) }); } finally { setBusy(null); }
  };

  const byId = useMemo(() => new Map((emps.data || []).map((e) => [e.id, e])), [emps.data]);
  const balances = useMemo(() => {
    if (!emps.data || !leaves.data) return null;
    return new Map(emps.data.map((e) => [e.id, leaveSummary({ employee: e, leaves: leaves.data, settings, holidays })]));
  }, [emps.data, leaves.data, settings, holidays]);
  const waiting = leaves.data?.filter((l) => l.status === 'pending').sort((a, b) => a.from_date.localeCompare(b.from_date)) || [];

  const decide = async (l, ok) => {
    setBusy(l.id);
    try {
      await api.decideLeave(l.id, ok);
      toast.success(ok ? 'Leave approved' : 'Leave rejected', { detail: `${byId.get(l.employee_id)?.full_name} · ${range(l)}` });
      leaves.reload(); refreshPending();
    } catch (e) { toast.error('Couldn’t update the request', { detail: friendlyError(e) }); } finally { setBusy(null); }
  };

  const loading = !emps.data || !leaves.data;
  return (
    <div>
      <PageHeader title="Leave approvals" subtitle="Approve leave and late arrivals with one tap. The employee’s balance is shown with each request." />
      <Segmented id="la-tab" value={tab} onChange={setTab} className="mb-4" options={[{ value: 'waiting', label: 'Waiting', badge: waiting.length || null }, { value: 'late', label: 'Late arrivals', badge: latePending.length || null }, { value: 'all', label: 'All' }, { value: 'balances', label: 'Balances' }]} />
      <ErrorNote error={emps.error || leaves.error} onRetry={leaves.reload} />

      {loading ? <div className="card p-5"><SkeletonRows rows={5} /></div> : tab === 'waiting' ? (
        waiting.length === 0 ? <div className="card"><EmptyState icon={Inbox} title="You’re all caught up">New leave requests will appear here. Employees apply from their Leave screen.</EmptyState></div> : (
          <div className="grid gap-3 md:grid-cols-2">
            <AnimatePresence initial={false}>
              {waiting.map((l) => {
                const e = byId.get(l.employee_id); const b = balances.get(l.employee_id);
                const short = l.paid && b && b.available < 0;
                return (
                  <motion.article key={l.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} className="card p-5">
                    <div className="flex items-start gap-3">
                      <Avatar name={e?.full_name} size={42} />
                      <div className="flex-1 min-w-0"><div className="font-semibold truncate">{e?.full_name}</div><div className="text-[13px] text-muted truncate">{e?.designation}</div></div>
                      <span className={`pill ${l.paid ? 'bg-paid/10 text-paid' : 'bg-unpaid/10 text-unpaid'}`}>{l.paid ? 'Paid' : 'Unpaid'}</span>
                    </div>
                    <div className="mt-4 font-display font-bold text-lg num">{range(l)}</div>
                    <div className="text-[14px] text-muted">{l.days} working day{Number(l.days) === 1 ? '' : 's'}{l.half_day ? ' (half day)' : ''}</div>
                    {l.reason && <p className="mt-2 text-[15px]">“{l.reason}”</p>}
                    <div className={`mt-4 rounded-xl px-3.5 py-2.5 text-[14px] num ${short ? 'bg-absent/[0.07]' : 'bg-surface-2'}`}>
                      Balance: <b>{b.available + (l.paid ? Number(l.days) : 0)}</b> available before this · {b.taken} taken · {b.earned} earned
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-4">
                      <button className="btn bg-present text-white hover:bg-present/90" disabled={busy === l.id} onClick={() => decide(l, true)}><Check className="w-4 h-4" />Approve</button>
                      <button className="btn-danger" disabled={busy === l.id} onClick={() => decide(l, false)}><X className="w-4 h-4" />Reject</button>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        )
      ) : tab === 'late' ? (
        !late.data ? <div className="card p-5"><SkeletonRows rows={3} /></div> : latePending.length === 0 ? (
          <div className="card"><EmptyState icon={Inbox} title="No late arrivals to review">When someone is more than an hour late, or late more than {settings.late_marks_allowed ?? 3} times in a month, they give a reason and it appears here.</EmptyState></div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {latePending.map((a) => <LateCard key={a.id} row={a} employee={byId.get(a.employee_id)} monthCount={lateCount(a)} allowed={Number(settings.late_marks_allowed ?? 3)} busy={busy === a.id} onDecide={decideLate} />)}
          </div>
        )
      ) : tab === 'all' ? (
        <section className="card overflow-hidden">
          <div className="p-4 border-b border-line/70 max-w-xs"><Select aria-label="Filter by status" name="status-filter" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">All statuses</option><option value="pending">Waiting</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></Select></div>
          <ul className="divide-y divide-line/60">
            {leaves.data.filter((l) => !filter || l.status === filter).map((l) => {
              const e = byId.get(l.employee_id);
              return (
                <li key={l.id} className="flex items-center gap-3 px-5 py-3 min-h-[64px]">
                  <Avatar name={e?.full_name} size={36} />
                  <div className="flex-1 min-w-0"><div className="font-medium truncate">{e?.full_name}</div><div className="text-[13px] text-muted truncate num">{range(l)} · {l.days}d {l.paid ? 'paid' : 'unpaid'}{l.reason ? ` · ${l.reason}` : ''}</div></div>
                  <LeaveStatus status={l.status} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <section className="card overflow-x-auto">
          <table className="w-full text-[15px] num">
            <thead><tr className="text-left text-[13px] text-muted bg-surface-2 border-b border-line/70"><th className="font-medium px-5 py-3">Employee</th><th className="font-medium px-3 text-right">Earned</th><th className="font-medium px-3 text-right">Taken</th><th className="font-medium px-3 text-right">Pending</th><th className="font-medium px-3 text-right">Available</th><th className="font-medium px-5 text-right">Unpaid taken</th></tr></thead>
            <tbody className="divide-y divide-line/60">
              {emps.data.filter((e) => e.active).map((e) => { const b = balances.get(e.id); return (
                <tr key={e.id}><td className="px-5 py-3"><div className="font-medium">{e.full_name}</div><div className="text-[12px] text-muted">{e.emp_code}</div></td><td className="px-3 text-right">{b.earned}</td><td className="px-3 text-right">{b.taken}</td><td className="px-3 text-right">{b.pending}</td><td className={`px-3 text-right font-semibold ${b.available < 0 ? 'text-absent' : 'text-present'}`}>{b.available}</td><td className="px-5 text-right text-muted">{b.unpaidTaken}</td></tr>
              ); })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
