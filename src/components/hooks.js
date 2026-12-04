import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from './AppContext.jsx';

/** Load data; re-runs when deps change or when the app-wide refresh counter bumps. */
export function useAsync(fn, deps = []) {
  const { version } = useApp();
  const [state, set] = useState({ data: undefined, loading: true, error: null });
  const alive = useRef(true);
  const run = useCallback(() => {
    set((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve().then(fn).then(
      (data) => alive.current && set({ data, loading: false, error: null }),
      (error) => alive.current && set((s) => ({ data: s.data, loading: false, error })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { alive.current = true; run(); return () => { alive.current = false; }; }, [run, version]);
  return { ...state, reload: run };
}

export function useMediaQuery(q) {
  const get = () => typeof window !== 'undefined' && window.matchMedia(q).matches;
  const [m, setM] = useState(get);
  useEffect(() => { const mq = window.matchMedia(q); const h = () => setM(mq.matches); mq.addEventListener('change', h); h(); return () => mq.removeEventListener('change', h); }, [q]);
  return m;
}

export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');
export const useIsMobileSheet = () => useMediaQuery('(max-width: 639px)');

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), intervalMs); return () => clearInterval(t); }, [intervalMs]);
  return now;
}

/** Live GPS position. status: 'locating' | 'ok' | 'denied' | 'unavailable' */
export function useGeolocation(enabled = true) {
  const [pos, setPos] = useState({ status: 'locating' });
  useEffect(() => {
    if (!enabled) return undefined;
    if (!('geolocation' in navigator)) { setPos({ status: 'unavailable' }); return undefined; }
    const id = navigator.geolocation.watchPosition(
      (p) => setPos({ status: 'ok', lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp }),
      (e) => setPos({ status: e.code === 1 ? 'denied' : 'unavailable', message: e.message }),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
  return pos;
}

/**
 * One fresh, high-accuracy reading (used at the moment of punching).
 * If GPS is slow, falls back to the live reading from the last minute (`recent`).
 */
export function getFreshPosition(recent) {
  const usable = recent?.status === 'ok' && Date.now() - (recent.at || 0) < 60000;
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This device can’t share its location. Try a phone with GPS.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => (e.code !== 1 && usable ? resolve({ lat: recent.lat, lng: recent.lng, accuracy: recent.accuracy }) : reject(new Error(e.code === 1
        ? 'Location access is blocked. Allow location for this site in your browser settings, then try again.'
        : 'Couldn’t get your location. Step outside or near a window, make sure GPS is on, and try again.'))),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: usable ? 10000 : 20000 },
    );
  });
}

export function vibrate(pattern = 30) { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } }

const THEME_KEY = 'pc-hrms-theme';
export function useTheme() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch { return 'system'; } });
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#090E1A' : '#15233F');
    };
    apply();
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  return [theme, setTheme];
}
