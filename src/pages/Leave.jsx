import { useMemo, useState } from 'react';
import { Plus, Plane, X, Download } from 'lucide-react';
import { saveBytes } from '../components/download.js';
import { useBrand } from '../components/Brand.jsx';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../components/AppContext.jsx';
import { useAsync } from '../components/hooks.js';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Segmented, LeaveStatus, ErrorNote, Skeleton, EmptyState, CountUp, SegmentBar } from '../components/ui.jsx';
import LeaveForm from '../components/LeaveForm.jsx';
import { api, friendlyError } from '../data/api.js';
import { leaveLedger } from '../lib/leave.js';
import { fmtDate, monthLabel } from '../lib/dates.js';

export function LeaveRow({ l, action }) {
  const range = l.from_date === l.to_date ? fmtDate(l.from_date) : `${fmtDate(l.from_date, { noYear: l.from_date.slice(0, 4) === l.to_date.slice(0, 4) })} – ${fmtDate(l.to_date)}`;
  return (
    <div className="flex items-center gap-3 px-5 py-3.5 min-h-[64px]">
      <div className={`w-1 self-stretch rounded-full ${l.paid ? 'bg-paid' : 'bg-unpaid'}`} />
      <div className="flex-1 min-w-0">
        <div className="font-medium num">{range}</div>
        <div className="text-[13px] text-muted truncate">{l.days} day{Number(l.days) === 1 ? '' : 's'} · {l.paid ? 'Paid' : 'Unpaid'}{l.half_day ? ' · half day' : ''}{l.reason ? ` · ${l.reason}` : ''}</div>
      </div>
      <LeaveStatus status={l.status} />
      {action}
    </div>
  );
}

export default function Leave() {
  const { me, settings, holidays, refreshPending } = useApp();
  const toast = useToast();
  const brand = useBrand();
  const [tab, setTab] = useState('requests');
  const [open, setOpen] = useState(false);
  const leaves = useAsync(() => api.listLeaves({ employeeId: me.id }), [me.id]);
  const bal = useAsync(() => api.leaveBalance(me.id), [me.id]);
  const ledger = useMemo(() => (leaves.data ? leaveLedger({ employee: me, leaves: leaves.data, settings, holidays }) : null), [leaves.data, me, settings, holidays]);
  const reload = () => { leaves.reload(); bal.reload(); refreshPending?.(); };

  const cancel = async (l) => {
    try { await api.cancelLeave(l.id); toast.success('Leave request cancelled'); reload(); }
    catch (e) { toast.error('Couldn’t cancel', { detail: friendlyError(e) }); }
  };

  const downloadTracker = async () => {
    const { leavePdf } = await import('../lib/reportPdf.js');
    saveBytes(await leavePdf({ employee: me, summary: bal.data, ledger, leaves: leaves.data, brand, company: settings.company_name, settings }), `Leave-tracker-${me.emp_code}.pdf`);
    toast.success('Leave tracker downloaded', { detail: 'Balance, monthly ledger and requests (PDF)' });
  };

  const b = bal.data;
  return (
    <div>
      <PageHeader title="Leave" subtitle={`You earn ${settings.leave_per_month} paid leave days every month.`}
        actions={<><button className="btn-outline" onClick={downloadTracker} disabled={!bal.data || !ledger}><Download className="w-4 h-4" />Leave tracker</button><button className="btn-primary" onClick={() => setOpen(true)}><Plus className="w-4 h-4" />Apply for leave</button></>} />
      <ErrorNote error={leaves.error || bal.error} onRetry={reload} />

      <section className="card p-5 sm:p-7 mb-5">
        {!b ? <Skeleton className="h-28" /> : (
          <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
            <div className="md:pr-8 md:border-r md:border-line/70">
              <div className="text-[13px] text-muted">Available now</div>
              <div className="font-display font-extrabold text-[52px] leading-none mt-1 text-present"><CountUp value={b.available} format={(v) => (Math.round(v * 2) / 2).toString()} /></div>
              <div className="text-[13px] text-muted mt-1">paid leave days</div>
            </div>
            <div>
              <SegmentBar height={12} total={Math.max(b.earned, 0.0001)} parts={[{ label: 'Taken', value: b.taken, color: '#6D5EF0' }, { label: 'Pending', value: b.pending, color: '#B7AEF8' }, { label: 'Available', value: Math.max(b.available, 0), color: '#1F9D6B' }]} />
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5">
                {[['Earned', b.earned, 'incl. opening balance'], ['Taken', b.taken, 'approved paid leave'], ['Pending', b.pending, 'waiting for HR'], ['Unpaid taken', b.unpaidTaken, 'approved unpaid']].map(([k, v, s]) => (
                  <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="font-display font-bold text-xl num">{v}</dd><dd className="text-[12px] text-muted">{s}</dd></div>
                ))}
              </dl>
            </div>
          </div>
        )}
      </section>

      <Segmented id="leave-tab" value={tab} onChange={setTab} className="mb-4" options={[{ value: 'requests', label: 'My requests' }, { value: 'tracker', label: 'Tracker' }]} />

      {tab === 'requests' ? (
        <section className="card overflow-hidden">
          {!leaves.data ? <div className="p-5"><Skeleton className="h-40" /></div> : leaves.data.length === 0 ? (
            <EmptyState icon={Plane} title="No leave requests yet" action={<button className="btn-primary" onClick={() => setOpen(true)}><Plus className="w-4 h-4" />Apply for leave</button>}>
              When you need time off, apply here. HR is notified and you’ll see the decision on this page.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line/60">
              <AnimatePresence initial={false}>
                {leaves.data.map((l) => (
                  <motion.li key={l.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <LeaveRow l={l} action={l.status === 'pending' ? <button className="btn-icon" onClick={() => cancel(l)} aria-label="Cancel request" title="Cancel request"><X className="w-4 h-4" /></button> : <span className="w-11" />} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>
      ) : (
        <section className="card overflow-hidden">
          <div className="px-5 pt-5 pb-3"><h2 className="section-title">Month-by-month ledger</h2><p className="text-[13px] text-muted mt-0.5">Leave is added on the 1st of each month. Used = approved paid leave in that month.</p></div>
          {!ledger ? <div className="p-5"><Skeleton className="h-40" /></div> : ledger.length === 0 ? <EmptyState title="No accrual yet">Paid leave starts accruing from your joining month (if you joined on or before the 15th) or the next month.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="w-full text-[15px] num">
                <thead><tr className="text-left text-[13px] text-muted border-y border-line/70 bg-surface-2"><th className="font-medium px-5 py-2.5">Month</th><th className="font-medium px-3 text-right">Opening</th><th className="font-medium px-3 text-right">Added</th><th className="font-medium px-3 text-right">Used</th><th className="font-medium px-5 text-right">Closing</th></tr></thead>
                <tbody className="divide-y divide-line/60">
                  {ledger.map((r) => (
                    <tr key={r.month}><td className="px-5 py-3 font-medium whitespace-nowrap">{monthLabel(r.month)}</td><td className="px-3 text-right text-muted">{r.opening}</td><td className="px-3 text-right text-present">+{r.added}</td><td className="px-3 text-right text-paid">{r.used ? `−${r.used}` : '0'}</td><td className="px-5 text-right font-semibold">{r.closing}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <LeaveForm open={open} onClose={() => setOpen(false)} leaves={leaves.data} onDone={reload} />
    </div>
  );
}
