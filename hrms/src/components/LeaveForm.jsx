import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { TextInput, Segmented, Field } from './ui.jsx';
import { useApp } from './AppContext.jsx';
import { useToast } from './Toast.jsx';
import { api, friendlyError } from '../data/api.js';
import { validateLeaveRequest } from '../lib/leave.js';
import { todayIST, fmtDate } from '../lib/dates.js';

export default function LeaveForm({ open, onClose, leaves, onDone }) {
  const { me, settings, holidays } = useApp();
  const toast = useToast();
  const today = todayIST();
  const [f, setF] = useState({ from_date: today, to_date: today, half_day: false, paid: true, reason: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k, v) => setF((x) => { const n = { ...x, [k]: v }; if (k === 'from_date' && (n.to_date < v || n.half_day)) n.to_date = v; return n; });

  const check = useMemo(() => validateLeaveRequest({ req: { ...f, employee_id: me.id, to_date: f.half_day ? f.from_date : f.to_date }, employee: me, leaves: leaves || [], settings, holidays }), [f, me, leaves, settings, holidays]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api.applyLeave({ ...f, to_date: f.half_day ? f.from_date : f.to_date });
      toast.success('Leave request sent to HR', { detail: `${fmtDate(f.from_date)}${!f.half_day && f.to_date !== f.from_date ? ' – ' + fmtDate(f.to_date) : ''} · ${check.days} day${check.days === 1 ? '' : 's'} ${f.paid ? 'paid' : 'unpaid'}` });
      onDone?.(); onClose();
      setF({ from_date: today, to_date: today, half_day: false, paid: true, reason: '' });
    } catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Apply for leave" subtitle="Only working days are counted — week offs and holidays are skipped."
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button form="leave-form" className="btn-primary min-w-[150px]" disabled={busy || !check.ok}>{busy ? 'Sending…' : 'Send to HR'}</button></>}>
      <form id="leave-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Segmented id="leave-len" size="sm" className="col-span-2 sm:col-span-1" value={f.half_day} onChange={(v) => set('half_day', v)} options={[{ value: false, label: 'Full day' }, { value: true, label: 'Half day' }]} />
          <Segmented id="leave-paid" size="sm" className="col-span-2 sm:col-span-1" value={f.paid} onChange={(v) => set('paid', v)} options={[{ value: true, label: 'Paid' }, { value: false, label: 'Unpaid' }]} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <TextInput label={f.half_day ? 'Date' : 'From'} type="date" name="from_date" value={f.from_date} onChange={(e) => set('from_date', e.target.value)} className={f.half_day ? 'col-span-2' : ''} />
          {!f.half_day && <TextInput label="To" type="date" name="to_date" min={f.from_date} value={f.to_date} onChange={(e) => set('to_date', e.target.value)} />}
        </div>
        <Field label="Reason" htmlFor="reason" hint="Optional, but it helps HR approve faster.">
          <textarea id="reason" className="input py-2.5 min-h-[84px]" value={f.reason} onChange={(e) => set('reason', e.target.value)} placeholder="e.g. Family function in Pune" />
        </Field>
        <div className={`rounded-2xl px-4 py-3 text-[15px] ${check.ok ? 'bg-cobalt-50 dark:bg-cobalt/15' : 'bg-absent/[0.07]'}`} role="status">
          {check.ok ? <>This uses <b className="num">{check.days}</b> {f.paid ? 'paid' : 'unpaid'} leave day{check.days === 1 ? '' : 's'}.</> : check.error}
        </div>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  );
}
