/**
 * Notifications (succès, informations, erreurs) annoncées aux technologies d'assistance.
 * R9 (chantier U, constat 14 de l'audit) : une erreur reste affichée jusqu'à ce qu'on la ferme (jamais masquée,
 * R-51) ; succès et informations disparaissent seuls et trois au plus restent à l'écran (les plus anciens partent
 * d'abord) ; « Tout fermer » apparaît dès que deux notifications sont affichées. Interface inchangée.
 */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export interface Toast {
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
/** Succès et informations affichés en même temps, au plus. */
export const MAX_TRANSIENT_TOASTS = 3;
const TRANSIENT_DELAY_MS = 3500;

/** Ajoute une notification et applique la limite des notifications passagères (les erreurs ne sont jamais retirées). */
export function addToast(all: Toast[], next: Toast): Toast[] {
  const list = [...all, next];
  const transient = list.filter((t) => t.tone !== 'error');
  const drop = new Set(transient.slice(0, Math.max(0, transient.length - MAX_TRANSIENT_TOASTS)).map((t) => t.id));
  return drop.size === 0 ? list : list.filter((t) => !drop.has(t.id));
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++counter;
    setToasts((all) => addToast(all, { ...t, id }));
    if (t.tone !== 'error') setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), TRANSIENT_DELAY_MS);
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
        {toasts.length > 1 && (
          <button type="button" className="toasts-clear" onClick={() => setToasts([])}>
            Tout fermer
          </button>
        )}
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
