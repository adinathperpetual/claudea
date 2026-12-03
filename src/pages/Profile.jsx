import { useState } from 'react';
import { Monitor, Moon, Sun, KeyRound, LogOut, RotateCcw, Wallet, CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../components/AppContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Avatar, Segmented, TextInput } from '../components/ui.jsx';
import Modal from '../components/Modal.jsx';
import { api, friendlyError, IS_DEMO } from '../data/api.js';
import { fmtDate } from '../lib/dates.js';
import { maskAadhaar } from '../lib/validate.js';
import { inr } from '../lib/money.js';

export default function Profile() {
  const { me, theme, setTheme, signOut } = useApp();
  const toast = useToast();
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

  const changePw = async (e) => {
    e.preventDefault();
    if (pw.length < 8) return setErr('Use at least 8 characters.');
    if (pw !== pw2) return setErr('The two passwords don’t match.');
    setBusy(true); setErr('');
    try { await api.updatePassword(pw); toast.success('Password changed'); setPwOpen(false); setPw(''); setPw2(''); }
    catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); }
  };

  const rows = [
    ['Employee ID', me.emp_code], ['Work email', me.email], ['Mobile', me.mobile || '—'], ['Date of birth', fmtDate(me.dob)],
    ['Joining date', fmtDate(me.joining_date)], ['Department', me.department || '—'], ['Designation', me.designation || '—'],
    ['PAN', me.pan || '—'], ['Aadhaar', maskAadhaar(me.aadhaar)], ['Address', me.address || '—'], ['Monthly salary', inr(me.monthly_salary)],
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader title="My profile" />
      <section className="card p-5 sm:p-6 flex items-center gap-4 mb-5">
        <Avatar name={me.full_name} size={64} />
        <div className="min-w-0">
          <div className="font-display font-extrabold text-xl">{me.full_name}</div>
          <div className="text-muted">{me.designation}{me.role === 'hr' && ' · HR admin'}</div>
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-[1.3fr_1fr]">
        <section className="card overflow-hidden">
          <h2 className="section-title px-5 pt-5 pb-1">Details</h2>
          <p className="text-[13px] text-muted px-5 pb-3">To change anything here, ask HR.</p>
          <dl className="divide-y divide-line/60">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-5 py-3 text-[15px]"><dt className="text-muted shrink-0">{k}</dt><dd className="font-medium text-right break-all num">{v}</dd></div>)}
          </dl>
        </section>

        <div className="space-y-5">
          <section className="card-flat p-5">
            <h2 className="section-title mb-3">Appearance</h2>
            <Segmented id="theme" className="w-full" value={theme} onChange={setTheme} options={[
              { value: 'system', label: <><Monitor className="w-4 h-4" />Auto</> },
              { value: 'light', label: <><Sun className="w-4 h-4" />Light</> },
              { value: 'dark', label: <><Moon className="w-4 h-4" />Dark</> },
            ]} />
            <p className="hint">Auto follows your phone or computer setting.</p>
          </section>
          <section className="card p-2">
            <Link to="/payslips" className="flex items-center gap-3 px-3 min-h-[48px] rounded-xl hover:bg-surface-2"><Wallet className="w-5 h-5 text-muted" />Payslips</Link>
            <Link to="/attendance" className="flex items-center gap-3 px-3 min-h-[48px] rounded-xl hover:bg-surface-2"><CalendarDays className="w-5 h-5 text-muted" />My attendance</Link>
            <button onClick={() => setPwOpen(true)} className="w-full flex items-center gap-3 px-3 min-h-[48px] rounded-xl hover:bg-surface-2 text-left"><KeyRound className="w-5 h-5 text-muted" />Change password</button>
            {IS_DEMO && <button onClick={() => { api.resetDemo(); window.location.reload(); }} className="w-full flex items-center gap-3 px-3 min-h-[48px] rounded-xl hover:bg-surface-2 text-left"><RotateCcw className="w-5 h-5 text-muted" />Reset demo data</button>}
            <button onClick={signOut} className="w-full flex items-center gap-3 px-3 min-h-[48px] rounded-xl hover:bg-absent/[0.06] text-absent text-left"><LogOut className="w-5 h-5" />Sign out</button>
          </section>
        </div>
      </div>

      <Modal open={pwOpen} onClose={() => setPwOpen(false)} title="Change password">
        <form onSubmit={changePw} className="space-y-4 pb-4">
          <TextInput label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 8 characters." />
          <TextInput label="Type it again" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={err} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
      </Modal>
    </div>
  );
}
