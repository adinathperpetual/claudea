import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const Ctx = createContext(() => {});
let id = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((tid) => setToasts((t) => t.filter((x) => x.id !== tid)), []);
  const push = useCallback((message, opts = {}) => {
    const t = { id: ++id, message, kind: opts.kind || 'success', detail: opts.detail };
    setToasts((all) => [...all.slice(-2), t]);
    setTimeout(() => dismiss(t.id), opts.duration || (t.kind === 'error' ? 7000 : 3800));
  }, [dismiss]);
  const api = useMemo(() => Object.assign(push, {
    success: (m, o) => push(m, { ...o, kind: 'success' }),
    error: (m, o) => push(m, { ...o, kind: 'error' }),
    info: (m, o) => push(m, { ...o, kind: 'info' }),
  }), [push]);
  const icon = { success: <CheckCircle2 className="w-5 h-5 text-present shrink-0" />, error: <AlertCircle className="w-5 h-5 text-absent shrink-0" />, info: <Info className="w-5 h-5 text-cobalt-400 shrink-0" /> };
  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" className="fixed z-[70] inset-x-0 bottom-[calc(92px+env(safe-area-inset-bottom))] lg:bottom-auto lg:top-5 lg:right-5 lg:left-auto flex flex-col items-center lg:items-end gap-2 px-4 pointer-events-none">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.96 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="pointer-events-auto w-full max-w-sm flex items-start gap-3 rounded-2xl bg-navy text-white dark:bg-surface-2 dark:text-ink shadow-lift px-4 py-3" role={t.kind === 'error' ? 'alert' : 'status'}>
              {icon[t.kind]}
              <div className="flex-1 min-w-0 text-[15px] leading-snug">
                <div className="font-medium">{t.message}</div>
                {t.detail && <div className="text-[13px] opacity-75 mt-0.5">{t.detail}</div>}
              </div>
              <button onClick={() => dismiss(t.id)} className="-mr-1 -mt-0.5 p-1 rounded-lg opacity-60 hover:opacity-100" aria-label="Dismiss"><X className="w-4 h-4" /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
