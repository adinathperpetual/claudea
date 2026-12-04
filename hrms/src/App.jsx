import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { api, friendlyError } from './data/api.js';
import { AppProvider } from './components/AppContext.jsx';
import { ToastProvider, useToast } from './components/Toast.jsx';
import Layout from './components/Layout.jsx';
import Modal from './components/Modal.jsx';
import { TextInput, Skeleton } from './components/ui.jsx';
import Logo from './components/Logo.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import MyAttendance from './pages/MyAttendance.jsx';
import Leave from './pages/Leave.jsx';
import Payslips from './pages/Payslips.jsx';
import Profile from './pages/Profile.jsx';
import { DEFAULT_SETTINGS } from './lib/attendance.js';
import { useTheme } from './components/hooks.js';
import { BrandProvider, useBrand } from './components/Brand.jsx';

const Today = lazy(() => import('./pages/admin/Today.jsx'));
const Employees = lazy(() => import('./pages/admin/Employees.jsx'));
const TeamAttendance = lazy(() => import('./pages/admin/TeamAttendance.jsx'));
const LeaveApprovals = lazy(() => import('./pages/admin/LeaveApprovals.jsx'));
const Payroll = lazy(() => import('./pages/admin/Payroll.jsx'));
const SettingsPage = lazy(() => import('./pages/admin/Settings.jsx'));

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 pt-4"><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
      <Skeleton className="h-64" />
    </div>
  );
}

function SetNewPassword({ open, onDone }) {
  const toast = useToast();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (pw.length < 8) return setErr('Use at least 8 characters.');
    if (pw !== pw2) return setErr('The two passwords don’t match.');
    setBusy(true); setErr('');
    try { await api.updatePassword(pw); toast.success('Password updated', { detail: 'Use it next time you sign in.' }); onDone(); }
    catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onDone} title="Set a new password" subtitle="You opened a password reset link. Choose a new password.">
      <form onSubmit={submit} className="space-y-4 pb-2">
        <TextInput label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 8 characters." />
        <TextInput label="Type it again" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={err} />
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    </Modal>
  );
}

function NotLinked({ onSignOut }) {
  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <Logo className="justify-center mb-6" />
        <h1 className="font-display font-bold text-xl">Your login isn’t linked to an employee yet</h1>
        <p className="text-muted mt-2">You’re signed in, but we can’t find an active employee record with this email. Ask HR to check that your work email is in the employee list and that you’re marked active.</p>
        <button className="btn-primary mt-6 w-full" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );
}

function Shell({ initialRecovery, initialAuthError }) {
  const toast = useToast();
  const { setBrand } = useBrand();
  const [session, setSession] = useState(undefined);
  const [base, setBase] = useState(null);
  const [recovery, setRecovery] = useState(initialRecovery);
  const [pending, setPending] = useState(0);
  const [theme, setTheme] = useTheme();

  useEffect(() => { if (initialAuthError) toast.error('That link didn’t work', { detail: initialAuthError + '. Request a new one below.' }); }, [initialAuthError, toast]);

  useEffect(() => {
    api.getSession().then(setSession);
    return api.onAuth((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') { setBase(null); setSession(null); return; }
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') setSession(s ?? null);
    });
  }, []);

  const loadBase = useCallback(async () => {
    try {
      const [me, settings, offices, holidays] = await Promise.all([api.me(), api.getSettings().catch(() => DEFAULT_SETTINGS), api.listOffices(), api.listHolidays()]);
      setBase({ me, settings: { ...DEFAULT_SETTINGS, ...settings }, offices, holidays });
      setBrand({ ...DEFAULT_SETTINGS, ...settings });
    } catch (e) {
      toast.error('Couldn’t load your account', { detail: friendlyError(e) });
      setBase({ me: null, error: e });
    }
  }, [toast, setBrand]);

  useEffect(() => { if (session) loadBase(); }, [session?.user?.id, loadBase]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshPending = useCallback(() => {
    if (base?.me?.role !== 'hr') return;
    api.listLeaves().then((l) => setPending(l.filter((x) => x.status === 'pending').length)).catch(() => {});
  }, [base?.me?.role]);
  useEffect(() => { refreshPending(); }, [refreshPending]);

  const signOut = async () => { await api.signOut(); window.history.replaceState(null, '', window.location.pathname + '#/'); setBase(null); setSession(null); toast.info('Signed out'); };

  if (session === undefined) return <Splash />;
  if (!session) return <><Login /><SetNewPassword open={recovery} onDone={() => setRecovery(false)} /></>;
  if (!base) return <Splash />;
  if (!base.me) return <NotLinked onSignOut={signOut} />;
  const isHr = base.me.role === 'hr';
  const hr = (el) => (isHr ? <Suspense fallback={<PageSkeleton />}>{el}</Suspense> : <Navigate to="/" replace />);

  return (
    <AppProvider value={{ ...base, reloadBase: loadBase, refreshPending, theme, setTheme, signOut }}>
      <HashRouter>
        <Routes>
          <Route element={<Layout onSignOut={signOut} pending={pending} />}>
            <Route index element={<Home />} />
            <Route path="attendance" element={<MyAttendance />} />
            <Route path="leave" element={<Leave />} />
            <Route path="payslips" element={<Payslips />} />
            <Route path="profile" element={<Profile />} />
            <Route path="hr" element={hr(<Today />)} />
            <Route path="hr/employees" element={hr(<Employees />)} />
            <Route path="hr/attendance" element={hr(<TeamAttendance />)} />
            <Route path="hr/leave" element={hr(<LeaveApprovals />)} />
            <Route path="hr/payroll" element={hr(<Payroll />)} />
            <Route path="hr/settings" element={hr(<SettingsPage />)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
      <SetNewPassword open={recovery} onDone={() => setRecovery(false)} />
    </AppProvider>
  );
}

function Splash() {
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-6 bg-navy" aria-busy="true">
      <Logo light size={44} />
      <div className="w-40 h-1 rounded-full bg-white/10 overflow-hidden"><div className="skeleton h-full !bg-white/10" /></div>
    </div>
  );
}

export default function App(props) {
  return (
    <MotionConfig reducedMotion="user">
      <BrandProvider><ToastProvider><Shell {...props} /></ToastProvider></BrandProvider>
    </MotionConfig>
  );
}
