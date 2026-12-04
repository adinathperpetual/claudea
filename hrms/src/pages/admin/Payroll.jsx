import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Banknote, FileStack, Send } from 'lucide-react';
import { useApp } from '../../components/AppContext.jsx';
import { useAsync } from '../../components/hooks.js';
import { useToast } from '../../components/Toast.jsx';
import { PageHeader, MonthSwitcher, ErrorNote, Skeleton, EmptyState, CountUp, Avatar } from '../../components/ui.jsx';
import Modal from '../../components/Modal.jsx';
import { api, friendlyError } from '../../data/api.js';
import { todayIST, monthOf, prevMonth, monthStart, monthEnd, monthLabel } from '../../lib/dates.js';
import { buildPayroll } from '../../lib/payroll.js';
import { inr } from '../../lib/money.js';
import { saveWorkbook, pdfUrl, saveBytes } from '../../components/download.js';
import { useBrand } from '../../components/Brand.jsx';

function MoneyInput({ value, onCommit, label }) {
  const [v, setV] = useState(value ? String(value) : '');
  useEffect(() => { setV(value ? String(value) : ''); }, [value]);
  const commit = () => { const n = Number(v || 0); if (Number.isFinite(n) && n !== Number(value || 0)) onCommit(n); };
  return (
    <input className="input !min-h-[40px] w-[108px] text-right num !px-2.5" inputMode="decimal" type="number" min="0" placeholder="0" aria-label={label}
      value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  );
}

export default function Payroll() {
  const { settings, holidays } = useApp();
  const toast = useToast();
  const brand = useBrand();
  const today = todayIST();
  const [ym, setYm] = useState(prevMonth(monthOf(today)));
  const [preview, setPreview] = useState(null);
  const emps = useAsync(() => api.listEmployees(), []);
  const att = useAsync(() => api.listAttendance({ from: monthStart(ym), to: monthEnd(ym) }), [ym]);
  const leaves = useAsync(() => api.listLeaves(), []);
  const adj = useAsync(() => api.listAdjustments(ym), [ym]);
  const urlRef = useRef(null);
  const [gen, setGen] = useState('');

  const slips = useMemo(() => {
    if (!emps.data || !att.data || !leaves.data || !adj.data) return null;
    const people = emps.data.filter((e) => e.active && e.joining_date <= monthEnd(ym));
    return buildPayroll({ employees: people, ym, attendance: att.data, leaves: leaves.data, holidays, settings, adjustments: adj.data, today });
  }, [emps.data, att.data, leaves.data, adj.data, ym, holidays, settings, today]);
  const total = slips?.reduce((a, s) => a + s.net_pay, 0) ?? 0;

  const saveAdj = async (s, field, value) => {
    const cur = adj.data.find((a) => a.employee_id === s.employee.id) || { bonus: 0, incentive: 0, other_deduction: 0, note: '' };
    try {
      await api.saveAdjustment({ employee_id: s.employee.id, month: ym + '-01', bonus: cur.bonus, incentive: cur.incentive, other_deduction: cur.other_deduction, note: cur.note || '', [field]: value });
      toast.success('Saved', { detail: `${s.employee.full_name} · ${field.replace('_', ' ')} ${inr(value)}` });
      adj.reload();
    } catch (e) { toast.error('Couldn’t save', { detail: friendlyError(e) }); }
  };

  const openPreview = async (s) => {
    const { payslipPdf } = await import('../../lib/payslipPdf.js');
    const bytes = await payslipPdf(s, brand);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = pdfUrl(bytes);
    setPreview({ s, url: urlRef.current, bytes });
  };

  const generateAll = async () => {
    setGen('save');
    try {
      await api.savePayslips(ym, slips);
      toast.success(`Payslips generated for ${slips.length} employees`, { detail: `${monthLabel(ym)} · employees can now see them in Payslips. Emails go out on the 5th.` });
    } catch (e) { toast.error('Couldn’t generate payslips', { detail: friendlyError(e) }); } finally { setGen(''); }
  };
  const downloadAll = async () => {
    setGen('pdf');
    try {
      const { payslipsCombinedPdf } = await import('../../lib/payslipPdf.js');
      saveBytes(await payslipsCombinedPdf(slips, brand), `Salary-slips-${ym}.pdf`);
      toast.success('All payslips downloaded', { detail: `${slips.length} slips in one PDF` });
    } catch (e) { toast.error('Couldn’t create the PDF', { detail: friendlyError(e) }); } finally { setGen(''); }
  };

  const exportX = async () => { await saveWorkbook((await import('../../lib/report.js')).payrollWorkbook({ ym, slips }), `Payroll-${ym}.xlsx`); toast.success('Payroll exported for the bank', { detail: `${monthLabel(ym)} · ${inr(total)}` }); };

  const loading = !slips;
  return (
    <div>
      <PageHeader title="Payroll" subtitle="Bonus, incentive and other deduction save as you leave each box. Slips are emailed on the 5th."
        actions={<><MonthSwitcher value={ym} onChange={setYm} max={monthOf(today)} /><button className="btn-outline" onClick={exportX} disabled={!slips?.length}><Download className="w-4 h-4" />Excel for bank</button></>} />
      <ErrorNote error={emps.error || att.error || leaves.error || adj.error} onRetry={() => { att.reload(); adj.reload(); }} />

      <section className="rounded-3xl bg-navy text-white p-5 sm:p-7 mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-white/60 text-[15px]">Total payout · {monthLabel(ym)}</div>
          <div className="font-display font-extrabold text-[38px] sm:text-[48px] leading-none mt-2 tracking-tight">{loading ? <Skeleton className="h-12 w-56 !bg-white/10" /> : <CountUp value={total} format={(v) => inr(v)} />}</div>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-3">
          {slips && <div className="text-white/60 text-[14px] num">{slips.length} people · {slips.reduce((a, s) => a + s.lop_days, 0)} loss-of-pay days{ym === monthOf(today) ? ' · month in progress' : ''}</div>}
          <div className="flex flex-wrap gap-2">
            <button className="btn bg-white text-navy hover:bg-white/90" onClick={generateAll} disabled={!slips?.length || !!gen}><Send className="w-4 h-4" />{gen === 'save' ? 'Generating…' : 'Generate all payslips'}</button>
            <button className="btn border border-white/25 text-white hover:bg-white/10" onClick={downloadAll} disabled={!slips?.length || !!gen}><FileStack className="w-4 h-4" />{gen === 'pdf' ? 'Preparing…' : 'Download all (PDF)'}</button>
          </div>
        </div>
      </section>

      <section className="card overflow-hidden">
        {loading ? <div className="p-5"><Skeleton className="h-72" /></div> : slips.length === 0 ? <EmptyState icon={Banknote} title="No one to pay this month">Add employees with a joining date on or before the end of {monthLabel(ym)}.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] num">
              <thead><tr className="text-left text-[13px] text-muted bg-surface-2 border-b border-line/70">
                <th className="font-medium px-5 py-3 min-w-[200px]">Employee</th><th className="font-medium px-3 text-right">Salary</th><th className="font-medium px-3 text-right">Paid days</th><th className="font-medium px-3 text-right">LOP</th><th className="font-medium px-3 text-right">Earned</th>
                <th className="font-medium px-2 text-right">Bonus</th><th className="font-medium px-2 text-right">Incentive</th><th className="font-medium px-2 text-right">Other deduction</th><th className="font-medium px-3 text-right">Net pay</th><th className="px-3" />
              </tr></thead>
              <tbody className="divide-y divide-line/60">
                {slips.map((s) => {
                  const earned = s.earnings[0].amount - s.deductions[0].amount;
                  return (
                    <tr key={s.employee.id} className="hover:bg-surface-2/60">
                      <td className="px-5 py-2.5"><div className="flex items-center gap-3"><Avatar name={s.employee.full_name} size={32} /><div className="min-w-0"><div className="font-medium truncate">{s.employee.full_name}</div><div className="text-[12px] text-muted">{s.employee.emp_code}</div></div></div></td>
                      <td className="px-3 text-right">{inr(s.earnings[0].amount)}</td>
                      <td className="px-3 text-right">{s.paid_days}<span className="text-muted">/{s.days_in_month}</span></td>
                      <td className={`px-3 text-right ${s.lop_days ? 'text-absent font-semibold' : 'text-muted'}`}>{s.lop_days}</td>
                      <td className="px-3 text-right">{inr(earned)}</td>
                      <td className="px-2 text-right"><MoneyInput label={`Bonus for ${s.employee.full_name}`} value={s.earnings[1].amount} onCommit={(v) => saveAdj(s, 'bonus', v)} /></td>
                      <td className="px-2 text-right"><MoneyInput label={`Incentive for ${s.employee.full_name}`} value={s.earnings[2].amount} onCommit={(v) => saveAdj(s, 'incentive', v)} /></td>
                      <td className="px-2 text-right"><MoneyInput label={`Other deduction for ${s.employee.full_name}`} value={s.deductions[1].amount} onCommit={(v) => saveAdj(s, 'other_deduction', v)} /></td>
                      <td className="px-3 text-right font-display font-bold text-[15px] whitespace-nowrap">{inr(s.net_pay)}</td>
                      <td className="px-3 text-right"><button className="btn-icon" onClick={() => openPreview(s)} aria-label={`Preview slip for ${s.employee.full_name}`} title="Preview slip"><Eye className="w-5 h-5" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="bg-surface-2 border-t border-line/70"><td className="px-5 py-3 font-semibold" colSpan={8}>Total payout</td><td className="px-3 text-right font-display font-extrabold text-[16px] whitespace-nowrap">{inr(total)}</td><td /></tr></tfoot>
            </table>
          </div>
        )}
      </section>

      <Modal open={!!preview} onClose={() => setPreview(null)} wide title={preview ? `Slip preview — ${preview.s.employee.full_name}` : ''} subtitle={preview ? monthLabel(ym) : ''}
        footer={preview && <><button className="btn-ghost" onClick={() => setPreview(null)}>Close</button><button className="btn-primary" onClick={() => saveBytes(preview.bytes, `Salary-slip-${preview.s.employee.emp_code}-${ym}.pdf`)}><Download className="w-4 h-4" />Download</button></>}>
        {preview && <iframe title="Salary slip preview" src={preview.url} className="w-full h-[62dvh] rounded-xl border border-line bg-white" />}
      </Modal>
    </div>
  );
}
