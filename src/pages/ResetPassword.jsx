import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { KeyRound, MailCheck, CheckCircle2, ArrowLeft, ShieldCheck } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { TextInput } from '../components/ui.jsx';
import { api, friendlyError, IS_DEMO } from '../data/api.js';
import { useBrand } from '../components/Brand.jsx';
import { isEmail } from '../lib/validate.js';

const STEPS = ['email', 'code', 'new', 'done'];

/**
 * Full-screen password reset:
 *   email → code (6-digit code from the email, or open the email's link) → new password → done → sign in.
 * Opening the link in the email skips straight to "new".
 */
export default function ResetPassword({ initial, onExit }) {
  const brand = useBrand();
  const [step, setStep] = useState(initial?.step || 'email');
  const [email, setEmail] = useState(initial?.email || '');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(initial?.error || '');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn) => { setBusy(true); setErr(''); setInfo(''); try { await fn(); } catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); } };

  const sendCode = (e) => { e?.preventDefault(); if (!isEmail(email)) return setErr('Enter your work email, e.g. name@perpetualinv.com'); run(async () => { await api.sendReset(email); setStep('code'); setInfo(`We sent a code to ${email}.`); }); };
  const verify = (e) => { e.preventDefault(); const c = code.replace(/\s/g, ''); if (!/^\d{6,10}$/.test(c)) return setErr('Enter the code from the email — it’s 6 digits.'); run(async () => { await api.verifyRecovery(email, c); setStep('new'); }); };
  const save = (e) => {
    e.preventDefault();
    if (pw.length < 8) return setErr('Use at least 8 characters.');
    if (pw !== pw2) return setErr('The two passwords don’t match.');
    run(async () => { await api.updatePassword(pw); setStep('done'); });
  };

  const idx = STEPS.indexOf(step);
  const titles = {
    email: ['Reset your password', 'Enter your work email. We’ll send you a code and a link to reset your password.'],
    code: ['Check your email', 'Enter the code from the email, or open the link in it on this device.'],
    new: ['Set a new password', 'Choose a password you haven’t used before. At least 8 characters.'],
    done: ['Password changed', 'Your new password is ready. Sign in with it to continue.'],
  };
  const Icon = { email: KeyRound, code: MailCheck, new: ShieldCheck, done: CheckCircle2 }[step];

  return (
    <div className="min-h-[100dvh] bg-navy flex flex-col items-center px-4 py-8 safe-top safe-bottom">
      <Logo light size={40} className="mb-8 mt-2 max-w-full" />
      <div className="w-full max-w-[420px] card shadow-lift p-6 sm:p-8">
        <div className="flex gap-1.5 mb-6" aria-hidden="true">
          {STEPS.map((s, i) => <span key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= idx ? 'bg-cobalt' : 'bg-line'}`} />)}
        </div>
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${step === 'done' ? 'bg-present/10 text-present' : 'bg-cobalt-50 text-cobalt dark:bg-cobalt/15 dark:text-cobalt-300'}`}><Icon className="w-6 h-6" /></div>
        <h1 className="font-display font-bold text-[22px]">{titles[step][0]}</h1>
        <p className="text-muted text-[15px] mt-1 mb-5">{titles[step][1]}</p>
        <p className="sr-only" aria-live="polite">{`Step ${idx + 1} of 4: ${titles[step][0]}`}</p>

        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
            {step === 'email' && (
              <form onSubmit={sendCode} noValidate className="space-y-4">
                <TextInput label="Work email" name="reset-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
                <button className="btn-primary w-full !min-h-[48px]" disabled={busy}>{busy ? 'Sending…' : 'Send reset code'}</button>
              </form>
            )}
            {step === 'code' && (
              <form onSubmit={verify} noValidate className="space-y-4">
                <TextInput label="Code from the email" name="reset-code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ''))} className="[&_input]:tracking-[0.4em] [&_input]:text-center [&_input]:text-xl [&_input]:font-semibold" placeholder="••••••" />
                <button className="btn-primary w-full !min-h-[48px]" disabled={busy}>{busy ? 'Checking…' : 'Verify code'}</button>
                <button type="button" className="btn-ghost w-full text-[15px]" disabled={busy} onClick={() => sendCode()}>Send a new code</button>
                {IS_DEMO && <p className="hint text-center">Demo mode: any 6 digits work.</p>}
              </form>
            )}
            {step === 'new' && (
              <form onSubmit={save} noValidate className="space-y-4">
                <TextInput label="New password" name="new-password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 8 characters." />
                <TextInput label="Type it again" name="new-password2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
                <button className="btn-primary w-full !min-h-[48px]" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
              </form>
            )}
            {step === 'done' && (
              <button className="btn-primary w-full !min-h-[48px]" onClick={onExit}>Go to sign in</button>
            )}
          </motion.div>
        </AnimatePresence>

        {info && <p className="mt-4 text-[14px] text-present" role="status">{info}</p>}
        {err && <p className="mt-4 rounded-xl bg-absent/[0.07] border border-absent/20 text-[14px] px-3.5 py-2.5" role="alert">{err}</p>}
        {step !== 'done' && (
          <button className="mt-5 inline-flex items-center gap-1.5 text-[14px] text-muted hover:text-ink min-h-[44px]" onClick={onExit}><ArrowLeft className="w-4 h-4" />Back to sign in</button>
        )}
      </div>
      <p className="text-white/40 text-[13px] mt-6">{brand.name}</p>
    </div>
  );
}
