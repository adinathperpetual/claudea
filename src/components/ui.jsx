import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, animate } from 'framer-motion';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { STATUS } from '../lib/attendance.js';
import { friendlyError } from '../data/api.js';

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3 mb-5 sm:mb-7">
      <div className="flex-1 min-w-[200px]">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="text-muted mt-1 text-[15px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      {children}
    </div>
  );
}

export function Field({ label, hint, error, children, className = '', htmlFor }) {
  return (
    <div className={className}>
      {label && <label className="label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {error ? <p className="err" role="alert">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function TextInput({ label, hint, error, className, id, ...props }) {
  const fid = id || props.name;
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={fid}>
      <input id={fid} className={`input ${error ? 'border-absent focus:border-absent focus:ring-absent/15' : ''}`} aria-invalid={!!error} {...props} />
    </Field>
  );
}

export function Select({ label, hint, error, className, children, id, ...props }) {
  const fid = id || props.name;
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={fid}>
      <select id={fid} className="input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%235B6475%22 stroke-width=%222.5%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-no-repeat bg-[right_14px_center] pr-10" {...props}>{children}</select>
    </Field>
  );
}

/** Segmented control with a shared-layout sliding indicator. */
export function Segmented({ options, value, onChange, id, size = 'md', className = '' }) {
  return (
    <div role="tablist" className={`inline-flex p-1 rounded-xl bg-ink/[0.05] dark:bg-white/[0.06] ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={String(o.value)} role="tab" aria-selected={active} type="button" onClick={() => onChange(o.value)}
            className={`relative ${size === 'sm' ? 'min-h-[36px] px-3 text-sm' : 'min-h-[40px] px-4 text-[15px]'} flex-1 rounded-lg font-medium whitespace-nowrap transition-colors ${active ? 'text-ink' : 'text-muted hover:text-ink'}`}>
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-lg bg-surface shadow-card dark:bg-surface-2" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative inline-flex items-center gap-1.5">{o.label}{o.badge != null && <span className="num text-xs rounded-full bg-cobalt text-white px-1.5 min-w-[20px]">{o.badge}</span>}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
      <span><span className="text-[15px] font-medium">{label}</span>{hint && <span className="block text-[13px] text-muted">{hint}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${checked ? 'bg-cobalt' : 'bg-line'}`}>
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 35 }} className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow ${checked ? 'right-1' : 'left-1'}`} />
      </button>
    </label>
  );
}

export function Avatar({ name = '', size = 40, className = '' }) {
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
  const hues = [217, 160, 260, 28, 195, 340, 45, 140];
  const h = hues[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % hues.length];
  return (
    <span className={`inline-flex items-center justify-center rounded-full font-display font-bold shrink-0 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${h} 70% 94%)`, color: `hsl(${h} 55% 32%)` }} aria-hidden="true">
      {initials}
    </span>
  );
}

export function StatusPill({ status, className = '' }) {
  const s = STATUS[status] || { label: status, color: '#8B93A1' };
  return (
    <span className={`pill ${className}`} style={{ background: s.color + '1F', color: status === 'week_off' ? 'rgb(var(--muted))' : s.color }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.color }} />{s.label}
    </span>
  );
}

const LEAVE_STATUS = { pending: ['Waiting for HR', '#E0A526'], approved: ['Approved', '#1F9D6B'], rejected: ['Rejected', '#E1574C'], cancelled: ['Cancelled', '#8B93A1'] };
export function LeaveStatus({ status }) {
  const [label, color] = LEAVE_STATUS[status] || [status, '#8B93A1'];
  return <span className="pill" style={{ background: color + '1F', color }}><span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />{label}</span>;
}

export function Skeleton({ className = '', style }) { return <div className={`skeleton ${className}`} style={style} aria-hidden="true" />; }

export function SkeletonRows({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3"><Skeleton className="w-10 h-10 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/5" /><Skeleton className="h-3 w-3/5" /></div></div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center text-center py-10 px-6">
      {Icon && <div className="w-12 h-12 rounded-2xl bg-cobalt-50 dark:bg-cobalt/15 text-cobalt-600 dark:text-cobalt-300 flex items-center justify-center mb-3"><Icon className="w-6 h-6" /></div>}
      <p className="font-display font-bold text-[17px]">{title}</p>
      {children && <p className="text-muted text-[15px] mt-1 max-w-sm">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-absent/25 bg-absent/[0.06] p-4 text-[15px]" role="alert">
      <AlertTriangle className="w-5 h-5 text-absent shrink-0 mt-0.5" />
      <div className="flex-1"><p className="font-medium">Couldn’t load this</p><p className="text-muted mt-0.5">{friendlyError(error)}</p></div>
      {onRetry && <button className="btn-outline !min-h-[40px] text-sm" onClick={onRetry}><RotateCw className="w-4 h-4" />Retry</button>}
    </div>
  );
}

/** Animated number. Respects reduced motion. */
export function CountUp({ value, format = (v) => Math.round(v).toLocaleString('en-IN'), duration = 1.1, className = '' }) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? value : 0);
  const prev = useRef(0);
  useEffect(() => {
    if (reduce || value == null || Number.isNaN(+value)) { setV(value); return undefined; }
    const c = animate(prev.current, +value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: setV });
    prev.current = +value;
    return () => c.stop();
  }, [value, reduce, duration]);
  return <span className={`num ${className}`}>{value == null ? '—' : format(v)}</span>;
}

/** Animated donut with a value in the centre. */
export function Donut({ value, size = 132, stroke = 12, color = '#1F9D6B', children }) {
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(var(--line))" strokeWidth={stroke} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct / 100) }}
          transition={reduce ? { duration: 0 } : { duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.15 }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-muted">{label}</div>
      <div className={`font-display font-extrabold text-2xl num mt-0.5 ${tone || ''}`}>{value}</div>
      {sub && <div className="text-[13px] text-muted mt-0.5">{sub}</div>}
    </div>
  );
}

export function MonthSwitcher({ value, onChange, max, min, label }) {
  const [y, m] = value.split('-').map(Number);
  const shift = (n) => { const i = y * 12 + (m - 1) + n; onChange(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`); };
  const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-surface" aria-label={label || 'Month'}>
      <button className="btn-icon !rounded-r-none" onClick={() => shift(-1)} disabled={min && value <= min} aria-label="Previous month">‹</button>
      <span className="px-2 min-w-[132px] text-center font-medium text-[15px] num">{name}</span>
      <button className="btn-icon !rounded-l-none disabled:opacity-30" onClick={() => shift(1)} disabled={max && value >= max} aria-label="Next month">›</button>
    </div>
  );
}

/** Segmented horizontal bar. parts: [{ value, color, label }] */
export function SegmentBar({ parts, total, height = 10 }) {
  const reduce = useReducedMotion();
  const sum = total ?? parts.reduce((a, p) => a + p.value, 0);
  return (
    <div className="flex w-full gap-[3px] rounded-full overflow-hidden bg-line/70" style={{ height }} role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
      {parts.filter((p) => p.value > 0).map((p, i) => (
        <motion.div key={p.label} className="h-full first:rounded-l-full last:rounded-r-full" style={{ background: p.color }}
          initial={{ width: 0 }} animate={{ width: `${(p.value / (sum || 1)) * 100}%` }} transition={reduce ? { duration: 0 } : { duration: 0.9, delay: 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }} />
      ))}
    </div>
  );
}
