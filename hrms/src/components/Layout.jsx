import { NavLink, useOutlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Home, CalendarDays, Plane, Wallet, UserRound, Sun, Users, Grid3x3, CheckSquare, Banknote, Settings, Briefcase, LogOut } from 'lucide-react';
import Logo, { LogoMark } from './Logo.jsx';
import { Avatar } from './ui.jsx';
import { useApp } from './AppContext.jsx';
import { IS_DEMO } from '../data/api.js';

export const ME_NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/attendance', label: 'My attendance', short: 'Attendance', icon: CalendarDays },
  { to: '/leave', label: 'Leave', icon: Plane },
  { to: '/payslips', label: 'Payslips', icon: Wallet },
  { to: '/profile', label: 'My profile', short: 'Profile', icon: UserRound },
];
export const HR_NAV = [
  { to: '/hr', label: 'Today', icon: Sun, end: true },
  { to: '/hr/employees', label: 'Employees', icon: Users },
  { to: '/hr/attendance', label: 'Team attendance', icon: Grid3x3 },
  { to: '/hr/leave', label: 'Leave approvals', icon: CheckSquare },
  { to: '/hr/payroll', label: 'Payroll', icon: Banknote },
  { to: '/hr/settings', label: 'Settings', icon: Settings },
];

function SideLink({ item, badge }) {
  const Icon = item.icon;
  return (
    <NavLink to={item.to} end={item.end} className="relative block rounded-xl focus-visible:outline-offset-0">
      {({ isActive }) => (
        <span className={`relative flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] transition-colors ${isActive ? 'text-white font-semibold' : 'text-white/65 hover:text-white hover:bg-white/[0.05]'}`}>
          {isActive && <motion.span layoutId="side-active" className="absolute inset-0 rounded-xl bg-white/[0.09] ring-1 ring-white/10" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          {isActive && <motion.span layoutId="side-bar" className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-cobalt-400" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          <Icon className="relative w-[19px] h-[19px]" strokeWidth={isActive ? 2.2 : 1.8} />
          <span className="relative flex-1">{item.label}</span>
          {badge ? <span className="relative num text-xs font-semibold rounded-full bg-cobalt text-white px-1.5 min-w-[20px] text-center">{badge}</span> : null}
        </span>
      )}
    </NavLink>
  );
}

function Sidebar({ me, pending, onSignOut }) {
  const isHr = me?.role === 'hr';
  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 w-[264px] flex-col bg-navy text-white z-30">
      <div className="px-5 pt-6 pb-5"><Logo light size={36} /></div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
        <div className="space-y-0.5">{ME_NAV.map((n) => <SideLink key={n.to} item={n} />)}</div>
        {isHr && (
          <>
            <div className="mt-6 mb-2 px-3 text-[13px] text-white/40 font-medium">HR desk</div>
            <div className="space-y-0.5">{HR_NAV.map((n) => <SideLink key={n.to} item={n} badge={n.to === '/hr/leave' ? pending : 0} />)}</div>
          </>
        )}
      </nav>
      <div className="p-3 border-t border-white/[0.07]">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar name={me?.full_name} size={36} />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold truncate">{me?.full_name}</div>
            <div className="text-xs text-white/50 truncate">{isHr ? 'HR admin' : me?.designation}</div>
          </div>
          <button onClick={onSignOut} className="btn-icon !text-white/60 hover:!text-white hover:!bg-white/10" aria-label="Sign out" title="Sign out"><LogOut className="w-[18px] h-[18px]" /></button>
        </div>
      </div>
    </aside>
  );
}

function TabBar({ me }) {
  const isHr = me?.role === 'hr';
  const tabs = isHr
    ? [ME_NAV[0], { to: '/hr', label: 'HR desk', icon: Briefcase, match: '/hr' }, ME_NAV[2], ME_NAV[3], ME_NAV[4]]
    : ME_NAV;
  const { pathname } = useLocation();
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/90 dark:bg-surface/90 backdrop-blur-xl border-t border-line/80 safe-bottom" aria-label="Main">
      <div className="flex">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = t.match ? pathname.startsWith(t.match) : t.end ? pathname === t.to : pathname.startsWith(t.to);
          return (
            <NavLink key={t.to} to={t.to} className="relative flex-1 flex flex-col items-center justify-center gap-1 h-[64px] min-w-0" aria-current={active ? 'page' : undefined}>
              {active && <motion.span layoutId="tab-active" className="absolute top-0 h-[3px] w-10 rounded-b-full bg-cobalt" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <Icon className={`w-[22px] h-[22px] ${active ? 'text-cobalt dark:text-cobalt-300' : 'text-muted'}`} strokeWidth={active ? 2.2 : 1.8} />
              <span className={`text-[11px] leading-none truncate ${active ? 'text-ink font-semibold' : 'text-muted'}`}>{t.short || t.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

/** Scrollable pill sub-navigation for HR screens on phones and tablets. */
export function HrSubNav({ pending }) {
  const { pathname } = useLocation();
  return (
    <div className="lg:hidden -mx-4 sm:-mx-6 mb-4 px-4 sm:px-6 overflow-x-auto scrollbar-none">
      <div className="flex gap-1.5 w-max">
        {HR_NAV.map((n) => {
          const active = n.end ? pathname === n.to : pathname.startsWith(n.to);
          return (
            <NavLink key={n.to} to={n.to} end={n.end} className={`relative h-10 px-3.5 rounded-full text-sm font-medium flex items-center gap-1.5 ${active ? 'text-white' : 'text-muted bg-surface border border-line/70'}`}>
              {active && <motion.span layoutId="hr-sub" className="absolute inset-0 rounded-full bg-navy dark:bg-cobalt" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span className="relative">{n.label}</span>
              {n.to === '/hr/leave' && pending ? <span className="relative num text-[11px] rounded-full bg-cobalt text-white px-1.5">{pending}</span> : null}
            </NavLink>
          );
        })}
      </div>
    </div>
  );
}

export default function Layout({ onSignOut, pending }) {
  const { me } = useApp();
  const location = useLocation();
  const outlet = useOutlet();
  const reduce = useReducedMotion();
  return (
    <div className="min-h-[100dvh]">
      <Sidebar me={me} pending={pending} onSignOut={onSignOut} />
      <header className="lg:hidden sticky top-0 z-30 bg-bg/85 backdrop-blur-xl safe-top">
        <div className="flex items-center justify-between h-14 px-4 sm:px-6">
          <span className="flex items-center gap-2"><LogoMark size={30} className="rounded-[8px] dark:ring-1 dark:ring-white/15" /><span className="font-display text-[16px] tracking-tight"><b className="font-extrabold">Perpetual Capital</b> <span className="text-muted font-semibold">HRMS</span></span></span>
          <NavLink to="/profile" aria-label="My profile"><Avatar name={me?.full_name} size={34} /></NavLink>
        </div>
      </header>
      {IS_DEMO && (
        <div className="lg:ml-[264px] bg-half/15 text-[13px] text-ink/80 px-4 py-1.5 text-center">Demo mode — sample data, nothing is saved to a server.</div>
      )}
      <main className="lg:ml-[264px] pb-tabbar">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.18 }}
            className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-10 pt-4 lg:pt-10">
            {location.pathname.startsWith('/hr') && <HrSubNav pending={pending} />}
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>
      <TabBar me={me} />
    </div>
  );
}
