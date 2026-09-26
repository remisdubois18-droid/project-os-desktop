/** Notifications éphémères (succès, erreurs) annoncées aux technologies d'assistance. */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

interface Toast {
  id: number;
  tone: 'success' | 'error' | 'info';
  title: string;
  lines?: string[];
}

interface ToastApi {
  success(title: string): void;
  error(title: string, lines?: string[]): void;
  info(title: string): void;
}

const ToastContext = createContext<ToastApi | null>(null);
let counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++counter;
    setToasts((all) => [...all, { ...t, id }]);
    setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), t.tone === 'error' ? 8000 : 3500);
  }, []);
  const api: ToastApi = {
    success: (title) => push({ tone: 'success', title }),
    error: (title, lines) => push({ tone: 'error', title, ...(lines ? { lines } : {}) }),
    info: (title) => push({ tone: 'info', title }),
  };
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'}>
            <strong>{t.title}</strong>
            {t.lines && t.lines.length > 0 && (
              <ul>
                {t.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
            <button type="button" className="toast-close" aria-label="Fermer la notification" onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('ToastProvider manquant');
  return ctx;
}
