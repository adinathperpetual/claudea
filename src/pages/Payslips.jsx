import { useState } from 'react';
import { Download, FileText, Wallet, Mail } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '../components/AppContext.jsx';
import { useAsync } from '../components/hooks.js';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, ErrorNote, Skeleton, EmptyState, CountUp } from '../components/ui.jsx';
import { api, friendlyError } from '../data/api.js';
import { monthLabel, fmtDate } from '../lib/dates.js';
import { inr } from '../lib/money.js';
import { saveBytes } from '../components/download.js';
import { useBrand } from '../components/Brand.jsx';

export async function downloadSlip(slip, brand) {
  const { payslipPdf, payslipFileName } = await import('../lib/payslipPdf.js');
  saveBytes(await payslipPdf(slip, brand), payslipFileName(slip));
}

export default function Payslips() {
  const { me } = useApp();
  const toast = useToast();
  const brand = useBrand();
  const slips = useAsync(() => api.listPayslips({ employeeId: me.id }), [me.id]);
  const [busy, setBusy] = useState(null);
  const latest = slips.data?.[0];

  const dl = async (p) => {
    setBusy(p.id);
    try { await downloadSlip(p.data, brand); toast.success('Payslip downloaded', { detail: monthLabel(p.data.month) }); }
    catch (e) { toast.error('Couldn’t create the PDF', { detail: friendlyError(e) }); } finally { setBusy(null); }
  };

  return (
    <div>
      <PageHeader title="Payslips" subtitle="Your salary slip is emailed to you on the 5th of every month." />
      <ErrorNote error={slips.error} onRetry={slips.reload} />
      {!slips.data ? <div className="space-y-4"><Skeleton className="h-52 !rounded-3xl" /><Skeleton className="h-64" /></div> : !latest ? (
        <div className="card"><EmptyState icon={Wallet} title="No payslips yet">Your first salary slip will appear here after the 5th of next month, once payroll has run.</EmptyState></div>
      ) : (
        <>
          <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl bg-surface border border-line/70 p-6 sm:p-8 mb-6">
            <div className="absolute right-0 top-0 h-full w-1.5 bg-present" />
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div>
                <div className="text-muted text-[15px]">Net pay for {monthLabel(latest.data.month)}</div>
                <div className="font-display font-extrabold text-[44px] sm:text-[56px] leading-none mt-2 tracking-tight"><CountUp value={latest.data.net_pay} format={(v) => inr(v)} /></div>
                <div className="text-muted text-[14px] mt-3 num">{latest.data.paid_days} of {latest.data.days_in_month} days paid{latest.data.lop_days ? ` · ${latest.data.lop_days} loss of pay` : ''}{latest.emailed_at ? ` · emailed ${fmtDate(latest.emailed_at.slice(0, 10))}` : ''}</div>
              </div>
              <button className="btn-navy" onClick={() => dl(latest)} disabled={busy === latest.id}><Download className="w-4 h-4" />{busy === latest.id ? 'Preparing…' : 'Download PDF'}</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-x-8 gap-y-1 mt-6 pt-5 border-t border-line/70 text-[14px] num">
              {[...latest.data.earnings.filter((e) => e.amount), ...latest.data.deductions.filter((d) => d.amount).map((d) => ({ ...d, neg: true }))].map((r) => (
                <div key={r.label} className="flex justify-between py-1.5"><span className="text-muted">{r.label}</span><span className={r.neg ? 'text-absent' : ''}>{r.neg ? '−' : ''}{inr(r.amount)}</span></div>
              ))}
            </div>
          </motion.section>
          <section className="card overflow-hidden">
            <h2 className="section-title px-5 pt-5 pb-2">History</h2>
            <ul className="divide-y divide-line/60">
              {slips.data.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3 min-h-[64px]">
                  <div className="w-10 h-10 rounded-xl bg-cobalt-50 dark:bg-cobalt/15 text-cobalt dark:text-cobalt-300 flex items-center justify-center shrink-0"><FileText className="w-5 h-5" /></div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{monthLabel(p.data.month)}</div>
                    <div className="text-[13px] text-muted num flex items-center gap-1.5">{p.data.paid_days}/{p.data.days_in_month} days{p.emailed_at && <><span>·</span><Mail className="w-3.5 h-3.5" />emailed</>}</div>
                  </div>
                  <div className="font-display font-bold num text-right">{inr(p.net_pay)}</div>
                  <button className="btn-icon" onClick={() => dl(p)} aria-label={`Download ${monthLabel(p.data.month)} payslip`} disabled={busy === p.id}><Download className="w-5 h-5" /></button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
