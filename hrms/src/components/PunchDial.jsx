import { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useNow } from './hooks.js';
import { hoursBetween, fmtHours } from '../lib/dates.js';

const SIZE = 300, C = SIZE / 2, R = 112, TICK_IN = 128, TICK_OUT = 136, TICK_OUT_MAJOR = 142;

function arcPath(frac) {
  const f = Math.min(Math.max(frac, 0), 0.9999);
  const a = f * 2 * Math.PI - Math.PI / 2;
  const x = C + R * Math.cos(a), y = C + R * Math.sin(a);
  return { d: `M ${C} ${C - R} A ${R} ${R} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}`, x, y };
}

/**
 * The punch dial: fills as the workday progresses toward full-day hours.
 * pulse — change this key to play the success ripple.
 */
export default function PunchDial({ inTime, outTime, fullDayHours = 9, halfDayHours = 4.5, pulse }) {
  const now = useNow(1000);
  const reduce = useReducedMotion();
  const worked = inTime ? hoursBetween(inTime, outTime || now) : 0;
  const frac = Math.min(worked / fullDayHours, 1);
  const done = frac >= 1;
  const { d, x, y } = arcPath(frac || 0.0001);
  const halfMark = arcPath(halfDayHours / fullDayHours);

  const time = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(now);
  const hm = time.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
  const ampm = (time.find((p) => p.type === 'dayPeriod')?.value || '').toLowerCase();
  const secs = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', second: '2-digit' }).format(now).padStart(2, '0');

  const ticks = useMemo(() => Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * 2 * Math.PI - Math.PI / 2, major = i % 5 === 0;
    const o = major ? TICK_OUT_MAJOR : TICK_OUT;
    return { i, major, x1: C + TICK_IN * Math.cos(a), y1: C + TICK_IN * Math.sin(a), x2: C + o * Math.cos(a), y2: C + o * Math.sin(a) };
  }), []);

  const arcColor = done ? 'url(#dial-done)' : 'url(#dial-grad)';
  const status = !inTime ? 'Not punched in' : outTime ? `Worked ${fmtHours(worked)}` : `${fmtHours(worked)} so far`;

  return (
    <div className="relative mx-auto w-[min(78vw,300px)] aspect-square select-none" role="timer" aria-label={`Time ${hm} ${ampm}. ${status}.`}>
      {/* success ripple */}
      <AnimatePresence>
        {pulse ? [0, 1].map((k) => (
          <motion.span key={`${pulse}-${k}`} className="absolute inset-[9%] rounded-full border-2 border-cobalt-300/70"
            initial={{ scale: 0.92, opacity: 0.8 }} animate={{ scale: 1.32, opacity: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 1.3, delay: k * 0.28, ease: 'easeOut' }} />
        )) : null}
      </AnimatePresence>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 w-full h-full overflow-visible">
        <defs>
          <linearGradient id="dial-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8FB0F7" /><stop offset="1" stopColor="#2F5FE3" /></linearGradient>
          <linearGradient id="dial-done" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6FD6A8" /><stop offset="1" stopColor="#1F9D6B" /></linearGradient>
          <filter id="dial-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7" /></filter>
          <radialGradient id="dial-face" cx="50%" cy="40%" r="60%"><stop offset="0" stopColor="#24385F" /><stop offset="1" stopColor="#15233F" /></radialGradient>
        </defs>
        {/* face */}
        <circle cx={C} cy={C} r={R + 10} fill="url(#dial-face)" />
        <circle cx={C} cy={C} r={R + 10} fill="none" stroke="rgba(255,255,255,0.06)" />
        {/* ticks */}
        {ticks.map((t) => {
          const lit = t.i / 60 < frac;
          return (
            <motion.line key={t.i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} strokeLinecap="round"
              stroke={lit ? (done ? '#6FD6A8' : '#8FB0F7') : 'rgba(255,255,255,0.22)'} strokeWidth={t.major ? 2.4 : 1.4}
              initial={reduce ? false : { opacity: 0 }} animate={{ opacity: t.major || lit ? 1 : 0.7 }}
              transition={{ delay: reduce ? 0 : 0.2 + t.i * 0.012, duration: 0.3 }} />
          );
        })}
        {/* track */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" />
        {/* half-day marker */}
        <circle cx={halfMark.x} cy={halfMark.y} r="3" fill="rgba(255,255,255,0.35)" />
        {/* load sweep: one bright pass around the ring */}
        {!reduce && (
          <motion.g style={{ originX: `${C}px`, originY: `${C}px` }} initial={{ rotate: 0, opacity: 1 }} animate={{ rotate: 360, opacity: 0 }} transition={{ duration: 1.4, ease: [0.4, 0, 0.2, 1] }}>
            <path d={arcPath(0.12).d} fill="none" stroke="#8FB0F7" strokeWidth="12" strokeLinecap="round" opacity="0.55" />
          </motion.g>
        )}
        {inTime && (
          <>
            <motion.path d={d} fill="none" stroke={arcColor} strokeWidth="16" strokeLinecap="round" filter="url(#dial-glow)" opacity="0.65"
              initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.5 }} />
            <motion.path d={d} fill="none" stroke={arcColor} strokeWidth="12" strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.5 }} />
            {!outTime && (
              <motion.circle cx={x} cy={y} r="7" fill="#fff" initial={reduce ? false : { opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.7 }}
                style={{ filter: 'drop-shadow(0 0 6px rgba(143,176,247,0.9))' }} />
            )}
          </>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <div className="flex items-baseline gap-1">
          <span className="font-display font-extrabold num text-[54px] leading-none tracking-tight">{hm}</span>
          <span className="flex flex-col items-start leading-none">
            <span className="num text-[15px] text-cobalt-300 font-semibold">{secs}</span>
            <span className="text-[14px] text-white/70 font-medium mt-1">{ampm}</span>
          </span>
        </div>
        <div className={`mt-2 text-[14px] font-medium ${done ? 'text-[#6FD6A8]' : 'text-white/70'}`}>{status}</div>
        {inTime && <div className="mt-1 text-[12px] text-white/45 num">of {fullDayHours}h day</div>}
      </div>
    </div>
  );
}
