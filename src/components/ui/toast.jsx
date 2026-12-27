import { createContext, useCallback, useContext, useRef, useState } from 'react';

// Short confirmations at the bottom of the screen ("saved · undo"). The provider sits above the
// router, so a message survives navigation. Several messages stack, each with its own time.
const TOAST_MS = 6000;

// Outside a provider (in component tests) showing a toast does nothing.
const ToastContext = createContext(() => {});

// showToast({ message, actionLabel, onAction }); the action is optional and closes the message.
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const lastId = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const showToast = useCallback((toast) => {
    lastId.current += 1;
    const id = lastId.current;
    setToasts((list) => [...list, { ...toast, id }]);
    setTimeout(() => dismiss(id), TOAST_MS);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {/* Always rendered: screen readers only announce changes inside a region they already know. */}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-40 flex flex-col items-center gap-2">
        {toasts.map(({ id, message, actionLabel, onAction }) => (
          <div key={id} className="pointer-events-auto flex min-h-touch max-w-full items-center gap-4 rounded-control bg-foreground px-4 text-sm text-white shadow-lg">
            <span className="min-w-0 py-2">{message}</span>
            {onAction && (
              <button
                type="button"
                onClick={() => { dismiss(id); onAction(); }}
                className="-me-2 h-touch shrink-0 rounded-control px-2 font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
