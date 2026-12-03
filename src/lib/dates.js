// Pure date helpers. All "dates" are ISO strings (YYYY-MM-DD) to avoid timezone drift.
// Shared by the web app and the Node payslip job.

export const IST = 'Asia/Kolkata';

export function pad(n) { return String(n).padStart(2, '0'); }

export function isoDate(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }

/** Today's date (YYYY-MM-DD) in India, regardless of the device's timezone. */
export function todayIST(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function parseISO(s) { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return { y, m, d }; }

export function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

/** Day of week, 0 = Sunday. */
export function dow(iso) { const { y, m, d } = parseISO(iso); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }

export function addDays(iso, n) {
  const { y, m, d } = parseISO(iso);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return isoDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** "2026-11" → { y: 2026, m: 11 } */
export function parseMonth(ym) { const [y, m] = ym.split('-').map(Number); return { y, m }; }
export function monthKey(y, m) { return `${y}-${pad(m)}`; }
export function monthStart(ym) { return `${ym}-01`; }
export function monthEnd(ym) { const { y, m } = parseMonth(ym); return isoDate(y, m, daysInMonth(y, m)); }
export function addMonths(ym, n) {
  const { y, m } = parseMonth(ym);
  const idx = y * 12 + (m - 1) + n;
  return monthKey(Math.floor(idx / 12), (idx % 12) + 1);
}
export function prevMonth(ym) { return addMonths(ym, -1); }
export function monthOf(iso) { return iso.slice(0, 7); }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function monthLabel(ym) { const { y, m } = parseMonth(ym); return `${MONTHS[m - 1]} ${y}`; }
export function monthShort(ym) { const { m } = parseMonth(ym); return MONTHS[m - 1].slice(0, 3); }
export function dayName(iso) { return DAYS[dow(iso)]; }
export function fmtDate(iso, opts = {}) {
  if (!iso) return '—';
  const { y, m, d } = parseISO(iso);
  const mon = MONTHS[m - 1].slice(0, 3);
  return opts.noYear ? `${d} ${mon}` : `${d} ${mon} ${y}`;
}

/** Time of a timestamp in IST, e.g. "9:42 am". */
export function fmtTime(ts) {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ts)).replace(/\s?(AM|PM)/i, (x) => ' ' + x.trim().toLowerCase());
}

/** IST calendar date of a timestamp. */
export function dateOfTs(ts) { return todayIST(new Date(ts)); }

export function hoursBetween(a, b) { return Math.max(0, (new Date(b) - new Date(a)) / 3600000); }

export function fmtHours(h) {
  if (h == null) return '—';
  const mins = Math.round(h * 60);
  return `${Math.floor(mins / 60)}h ${pad(mins % 60)}m`;
}
