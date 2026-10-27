/**
 * Notifications (succès, informations, erreurs) annoncées aux technologies d'assistance.
 * R9 (chantier U, constat 14 de l'audit) : une erreur reste affichée jusqu'à ce qu'on la ferme (jamais masquée,
 * R-51) ; succès et informations disparaissent seuls et trois au plus restent à l'écran (les plus anciens partent
 * d'abord) ; « Tout fermer » apparaît dès que deux notifications sont affichées. Interface inchangée.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StatusIcon } from './icons';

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
/** Erreurs affichées en même temps, au plus (les plus récentes) ; les autres restent comptées (MC69-U-7). */
export const MAX_SHOWN_ERRORS = 3;
/** Durée d'affichage de base d'un succès ou d'une information. */
export const TRANSIENT_DELAY_MS = 3500;
const EXTRA_MS_PER_CHAR = 40;
const LONG_TEXT_FROM = 50;
const MAX_DELAY_MS = 12000;

/** Durée d'affichage : de base, allongée si le texte est long, plafonnée ; `null` pour une erreur (jamais retirée seule). */
export function toastDelayMs(t: Pick<Toast, 'tone' | 'title' | 'lines'>): number | null {
  if (t.tone === 'error') return null;
  const chars = t.title.length + (t.lines ?? []).reduce((n, l) => n + l.length, 0);
  return Math.min(MAX_DELAY_MS, TRANSIENT_DELAY_MS + Math.max(0, chars - LONG_TEXT_FROM) * EXTRA_MS_PER_CHAR);
}

/** Minuterie de fermeture avec pause (survol, focus) : la reprise repart du temps restant. */
export function createDismissTimer(delayMs: number, onDone: () => void) {
  let remaining = delayMs;
  let startedAt = 0;
  let handle: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    startedAt = Date.now();
    handle = setTimeout(onDone, remaining);
  };
  run();
  return {
    pause() {
      if (handle === null) return;
      clearTimeout(handle);
      handle = null;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    },
    resume() {
      if (handle === null) run();
    },
    cancel() {
      if (handle !== null) clearTimeout(handle);
      handle = null;
    },
  };
}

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
  }, []);
  const close = useCallback((id: number) => setToasts((all) => all.filter((x) => x.id !== id)), []);
  const api: ToastApi = {
    success: (title) => push({ tone: 'success', title }),
    error: (title, lines) => push({ tone: 'error', title, ...(lines ? { lines } : {}) }),
    info: (title) => push({ tone: 'info', title }),
  };
  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastList toasts={toasts} onClose={close} onClear={() => setToasts([])} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('ToastProvider manquant');
  return ctx;
}

/**
 * Affichage des notifications (sans état) : erreurs les plus récentes d'abord limitées à `MAX_SHOWN_ERRORS`, avec le
 * nombre d'erreurs plus anciennes encore ouvertes ; « Tout fermer » dès deux notifications.
 */
export function ToastList({ toasts, onClose, onClear }: { toasts: Toast[]; onClose: (id: number) => void; onClear: () => void }) {
  const errors = toasts.filter((t) => t.tone === 'error');
  const hiddenErrors = new Set(errors.slice(0, Math.max(0, errors.length - MAX_SHOWN_ERRORS)).map((t) => t.id));
  const shown = toasts.filter((t) => !hiddenErrors.has(t.id));
  return (
    <div className="toasts" aria-live="polite">
      {toasts.length > 1 && (
        <button type="button" className="toasts-clear" onClick={onClear}>
          Tout fermer
        </button>
      )}
      {hiddenErrors.size > 0 && (
        <p className="toasts-more" data-testid="toasts-more">
          {hiddenErrors.size > 1 ? `${hiddenErrors.size} erreurs plus anciennes` : '1 erreur plus ancienne'}, non affichées
        </p>
      )}
      {shown.map((t) => (
        <ToastCard key={t.id} toast={t} onClose={onClose} />
      ))}
    </div>
  );
}

/** Une notification : succès et informations se ferment seules, en pause au survol et au focus clavier. */
function ToastCard({ toast: t, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const timer = useRef<ReturnType<typeof createDismissTimer> | null>(null);
  const delay = toastDelayMs(t);
  useEffect(() => {
    if (delay === null) return;
    timer.current = createDismissTimer(delay, () => onClose(t.id));
    return () => timer.current?.cancel();
  }, [t.id, delay, onClose]);
  return (
    <div
      className={`toast toast-${t.tone}`}
      role={t.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => timer.current?.pause()}
      onMouseLeave={() => timer.current?.resume()}
      onFocus={() => timer.current?.pause()}
      onBlur={() => timer.current?.resume()}
    >
      <StatusIcon kind={t.tone} />
      <strong>{t.title}</strong>
      {t.lines && t.lines.length > 0 && (
        <ul>
          {t.lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      <button type="button" className="toast-close" aria-label="Fermer la notification" onClick={() => onClose(t.id)}>
        ×
      </button>
    </div>
  );
}
