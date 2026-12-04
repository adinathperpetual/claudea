import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useIsMobileSheet } from './hooks.js';

/** Bottom sheet on phones, centred dialog on larger screens. */
export default function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  const sheet = useIsMobileSheet();
  const reduce = useReducedMotion();
  const panel = useRef(null);
  const lastFocus = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    lastFocus.current = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'Tab' && panel.current) { // keep focus inside the dialog
        const f = panel.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    setTimeout(() => panel.current?.querySelector('input, select, textarea, button:not([data-close])')?.focus({ preventScroll: true }), 60);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; lastFocus.current?.focus?.(); };
  }, [open, onClose]);

  const variants = sheet
    ? { hidden: { y: '100%' }, shown: { y: 0 } }
    : { hidden: { opacity: 0, scale: 0.97, y: 8 }, shown: { opacity: 1, scale: 1, y: 0 } };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6" role="presentation">
          <motion.div className="absolute inset-0 bg-navy-900/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-label={title}
            variants={variants} initial="hidden" animate="shown" exit="hidden"
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 36 }}
            drag={sheet ? 'y' : false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => { if (info.offset.y > 120 || info.velocity.y > 600) onClose?.(); }}
            className={`relative w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} bg-surface rounded-t-3xl sm:rounded-3xl shadow-lift max-h-[92dvh] flex flex-col`}>
            {sheet && <div className="pt-2.5 pb-1 flex justify-center"><span className="w-10 h-1.5 rounded-full bg-line" /></div>}
            <div className="flex items-start gap-3 px-5 sm:px-6 pt-3 sm:pt-6 pb-3">
              <div className="flex-1 min-w-0">
                <h2 className="font-display font-bold text-xl">{title}</h2>
                {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
              </div>
              <button data-close onClick={onClose} className="btn-icon -mr-2 -mt-1" aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-5 sm:px-6 pb-4 overflow-y-auto overscroll-contain">{children}</div>
            {footer && <div className="px-5 sm:px-6 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] sm:pb-6 border-t border-line/70 flex gap-2 justify-end">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
