import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isTyping } from '../../lib/utils';

// Short confirmations at the bottom of the screen, above the bottom bar on phones ("saved · undo"). The provider sits above the
// router, so a message survives navigation. Several messages stack, each with its own time.
const TOAST_MS = 6000;

// Outside a provider (in component tests) showing a toast does nothing.
const ToastContext = createContext({ showToast: () => {}, finishToasts: async () => {} });

// showToast({ message, actionLabel, onAction, onTimeout })
//   onAction   optional button; pressing it closes the message
//   onTimeout  runs when the message closes by itself, so "undo" and "too late" can never both happen
export const useToast = () => useContext(ToastContext).showToast;

// finishToasts() ends every message now, as if its time was over, and resolves when what they were holding
// back (a delete that could still be undone) is done.
export const useFinishToasts = () => useContext(ToastContext).finishToasts;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const lastId = useRef(0);
  const latest = useRef(toasts);
  latest.current = toasts;

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const showToast = useCallback((toast) => {
    lastId.current += 1;
    const id = lastId.current;
    const timer = setTimeout(() => {
      dismiss(id);
      toast.onTimeout?.();
    }, TOAST_MS);
    setToasts((list) => [...list, { ...toast, id, timer }]);
  }, [dismiss]);

  const finishToasts = useCallback(() => Promise.all(latest.current.map((toast) => {
    clearTimeout(toast.timer);
    dismiss(toast.id);
    return toast.onTimeout?.();
  })), [dismiss]);

  const act = useCallback((toast) => {
    clearTimeout(toast.timer);
    dismiss(toast.id);
    toast.onAction();
  }, [dismiss]);

  // Ctrl+Z (Cmd+Z) presses the newest action. With the keyboard alone the message cannot be reached in
  // time. It goes by the physical key, so it also works in the Hebrew keyboard layout.
  useEffect(() => {
    const newest = toasts.filter((toast) => toast.onAction).pop();
    if (!newest) return undefined;
    const onKeyDown = (event) => {
      if (event.code !== 'KeyZ' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || isTyping(event)) return;
      event.preventDefault();
      act(newest);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [toasts, act]);

  const value = useMemo(() => ({ showToast, finishToasts }), [showToast, finishToasts]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Always rendered: screen readers only announce changes inside a region they already know. A role alone
          would be hidden from them while a dialog is open; what has aria-live is not. */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-above-bar z-40 flex flex-col items-center gap-2 md:bottom-4">
        {toasts.map((toast) => (
          <div key={toast.id} className="pointer-events-auto flex min-h-touch max-w-full items-center gap-4 rounded-control bg-foreground px-4 text-sm text-background shadow-lg">
            <span className="min-w-0 py-2">{toast.message}</span>
            {toast.onAction && (
              <button
                type="button"
                aria-keyshortcuts="Control+Z"
                onClick={() => act(toast)}
                className="-me-2 h-touch shrink-0 rounded-control px-2 font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
