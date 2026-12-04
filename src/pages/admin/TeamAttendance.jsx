import { useMemo, useState } from 'react';
import { Download, PencilLine } from 'lucide-react';
import { useApp } from '../../components/AppContext.jsx';
import { useAsync } from '../../components/hooks.js';
import { useToast } from '../../components/Toast.jsx';
import { PageHeader, MonthSwitcher, ErrorNote, Skeleton, Select, Field } from '../../components/ui.jsx';
import { Legend, DayDetail } from '../../components/AttendanceCalendar.jsx';
import Modal from '../../components/Modal.jsx';
import { api, friendlyError } from '../../data/api.js';
import { todayIST, monthOf, monthStart, monthEnd, eachDay, dow, DAY_SHORT, fmtDate, dayName, monthLabel } from '../../lib/dates.js';
import { monthDays, summarize, STATUS, CORRECTABLE } from '../../lib/attendance.js';
import { saveWorkbook, saveBytes } from '../../components/download.js';
import { useBrand } from '../../components/Brand.jsx';

function Correct({ cell, onClose, onSaved }) {
  const { offices, me } = useApp();
  const toast = useToast();
  const [status, setStatus] = useState(cell?.day.corrected ? cell.day.status : '');
  const [reason, setReason] = useState(cell?.day.corrected ? cell.day.reason || '' : '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const decideLate = async (ok) => {
    setBusy(true);
    try { await api.decideLate(cell.day.row.id, ok); toast.success(ok ? 'Marked present' : 'Marked absent', { detail: `${cell.emp.full_name} · ${fmtDate(cell.day.date)}` }); onSaved(); onClose(); }
    catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  const save = async (clear) => {
    if (!clear && !status) return setErr('Pick the status this day should have.');
    if (!clear && reason.trim().length < 3) return setErr('Add a reason — it’s kept on record and shown to the employee.');
    setBusy(true); setErr('');
    try {
      await api.correctAttendance({ employee_id: cell.emp.id, work_date: cell.day.date, status: clear ? null : status, reason: reason.trim(), by: me.user_id });
      toast.success(clear ? 'Correction removed' : 'Attendance corrected', { detail: `${cell.emp.full_name} · ${fmtDate(cell.day.date)}${clear ? '' : ` → ${STATUS[status].label}`}` });
      onSaved(); onClose();
    } catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open={!!cell} onClose={onClose} title={cell?.emp.full_name} subtitle={cell ? `${dayName(cell.day.date)}, ${fmtDate(cell.day.date)}` : ''}
      footer={<>{cell?.day.corrected && <button className="btn-danger mr-auto" disabled={busy} onClick={() => save(true)}>Remove correction</button>}<button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={() => save(false)}>{busy ? 'Saving…' : 'Save correction'}</button></>}>
      {cell && (
        <div className="space-y-5 pb-2">
          <DayDetail day={cell.day} offices={offices} />
          {cell.day.row?.late_status === 'pending' && (
            <div className="rounded-2xl bg-[#C2410C]/[0.07] p-4">
              <p className="font-medium">Late arrival waiting for your decision</p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button className="btn bg-present text-white hover:bg-present/90" disabled={busy} onClick={() => decideLate(true)}>Present</button>
                <button className="btn-danger" disabled={busy} onClick={() => decideLate(false)}>Absent</button>
              </div>
            </div>
          )}
          <div className="rounded-2xl border border-line/70 p-4 space-y-4">
            <div className="flex items-center gap-2 font-medium"><PencilLine className="w-4 h-4 text-cobalt" />Correct this day</div>
            <Select label="Set status to" name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Choose…</option>
              {CORRECTABLE.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </Select>
            <Field label="Reason (required)" htmlFor="corr-reason" error={err}>
              <textarea id="corr-reason" className="input py-2.5 min-h-[76px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Client visit, confirmed by manager" />
            </Field>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function TeamAttendance() {
  const { settings, holidays, offices } = useApp();
  const brand = useBrand();
  const toast = useToast();
  const today = todayIST();
  const [ym, setYm] = useState(monthOf(today));
  const [cell, setCell] = useState(null);
  const emps = useAsync(() => api.listEmployees(), []);
  const att = useAsync(() => api.listAttendance({ from: monthStart(ym), to: monthEnd(ym) }), [ym]);
  const leaves = useAsync(() => api.listLeaves(), []);

  const rows = useMemo(() => {
    if (!emps.data || !att.data || !leaves.data) return null;
    return emps.data.filter((e) => e.active && e.joining_date <= monthEnd(ym)).map((e) => {
      const days = monthDays({ ym, employee: e, attendance: att.data, holidays, leaves: leaves.data, settings, today });
      return { employee: e, days, summary: summarize(days, ym) };
    });
  }, [emps.data, att.data, leaves.data, ym, holidays, settings, today]);
  const dates = eachDay(monthStart(ym), monthEnd(ym));
  const flagged = rows?.reduce((a, r) => a + r.summary.missed_punch, 0) || 0;

  const download = async () => {
    await saveWorkbook((await import('../../lib/report.js')).attendanceWorkbook({ ym, offices, settings, people: rows }), `Attendance-all-${ym}.xlsx`);
    toast.success('Team attendance report downloaded', { detail: `${monthLabel(ym)} · ${rows.length} people · Excel` });
  };
  const downloadPdf = async () => {
    const { attendancePdf } = await import('../../lib/reportPdf.js');
    saveBytes(await attendancePdf({ ym, offices, settings, brand, company: settings.company_name, people: rows }), `Attendance-all-${ym}.pdf`);
    toast.success('Team attendance report downloaded', { detail: `${monthLabel(ym)} · ${rows.length} people · PDF` });
  };

  return (
    <div>
      <PageHeader title="Team attendance" subtitle={`Tap any cell to see punches or correct the day.${flagged ? ` ${flagged} missed punch-out${flagged > 1 ? 's' : ''} to review (red outline).` : ''}`}
        actions={<><MonthSwitcher value={ym} onChange={setYm} max={monthOf(today)} /><button className="btn-outline" onClick={download} disabled={!rows}><Download className="w-4 h-4" />Excel</button><button className="btn-outline" onClick={downloadPdf} disabled={!rows}><Download className="w-4 h-4" />PDF</button></>} />
      <ErrorNote error={emps.error || att.error || leaves.error} onRetry={att.reload} />
      <section className="card overflow-hidden">
        {!rows ? <div className="p-5"><Skeleton className="h-80" /></div> : (
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="border-separate border-spacing-0 text-[12px] num">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-surface text-left font-medium text-muted px-4 py-2 min-w-[150px] sm:min-w-[200px] border-b border-line/70">Employee</th>
                  {dates.map((d) => (
                    <th key={d} className={`font-medium px-0.5 py-2 border-b border-line/70 ${d === today ? 'text-cobalt' : 'text-muted'}`}>
                      <div className="text-[10px]">{DAY_SHORT[dow(d)][0]}</div><div className="text-[12px] text-ink">{Number(d.slice(8))}</div>
                    </th>
                  ))}
                  <th className="font-medium text-muted px-3 border-b border-line/70 text-right">LOP</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.employee.id} className="group">
                    <td className="sticky left-0 z-10 bg-surface group-hover:bg-surface-2 px-4 py-1.5 border-b border-line/50">
                      <div className="font-medium text-[14px] truncate max-w-[140px] sm:max-w-[190px]">{r.employee.full_name}</div>
                      <div className="text-muted text-[11px]">{r.employee.emp_code}</div>
                    </td>
                    {r.days.map((d) => {
                      const s = STATUS[d.status];
                      const empty = ['upcoming', 'pending_today', 'not_joined'].includes(d.status);
                      return (
                        <td key={d.date} className="px-[2px] py-1.5 border-b border-line/50 group-hover:bg-surface-2">
                          <button onClick={() => setCell({ emp: r.employee, day: d })} disabled={d.status === 'upcoming'}
                            className={`relative w-[30px] h-[34px] rounded-[7px] text-[10px] font-bold flex items-center justify-center transition-transform hover:scale-110 disabled:hover:scale-100 ${d.flagged ? 'ring-2 ring-absent ring-inset' : ''}`}
                            style={empty ? { background: 'rgb(var(--surface-2))', color: 'rgb(var(--muted))' } : d.status === 'week_off' ? { background: 'rgb(var(--line) / 0.6)', color: 'rgb(var(--muted))' } : { background: s.color, color: '#fff' }}
                            aria-label={`${r.employee.full_name}, ${fmtDate(d.date)}: ${s.label || 'no record'}`} title={`${fmtDate(d.date)} · ${s.label || '—'}`}>
                            {d.status === 'not_joined' ? '' : s.short}
                            {d.corrected && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-cobalt ring-2 ring-surface" />}
                          </button>
                        </td>
                      );
                    })}
                    <td className={`px-3 text-right border-b border-line/50 font-semibold text-[13px] ${r.summary.lop_days ? 'text-absent' : 'text-muted'}`}>{r.summary.lop_days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="px-5 py-4 border-t border-line/70 flex flex-wrap gap-x-6 gap-y-2 items-center"><Legend compact /><span className="text-[12px] text-muted inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-cobalt" />Corrected by HR</span></div>
      </section>
      {cell && <Correct cell={cell} onClose={() => setCell(null)} onSaved={att.reload} />}
    </div>
  );
}
