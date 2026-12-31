/**
 * Notifications (succès, informations, erreurs) annoncées aux technologies d'assistance.
 * R9 (chantier U, constat 14 de l'audit) : une erreur reste affichée jusqu'à ce qu'on la ferme (jamais masquée,
 * R-51) ; succès et informations disparaissent seuls, un seul à la fois (NOV-20 ; voir `addToast`) ; « Tout fermer » apparaît dès que deux notifications sont affichées. Interface inchangée.
 * Audit du 21/12/2026 (NOV-19, ERG-05) : un succès ou une information peut porter des gestes (« Annuler », « Voir les éléments
 * supprimés ») ; il reste alors affiché au moins `ACTION_DELAY_MS` (10 secondes), en pause au survol et au focus. Un geste
 * ferme la notification. Sans geste : comportement inchangé.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { focusZone } from './focus-back';
import { Sign, StatusIcon } from './icons';
import { modalOpen, restoreFocus } from './ui';
import { lastGestures, type UndoOutcome, type UndoOwner } from './undo/last-gestures';
import './toast-actions.css';
import './toast-place.css';

/** Geste porté par une notification (NOV-19, ERG-05). */
export interface ToastAction {
  label: string;
  /** `byKey` : « Annuler » demandé par Ctrl + Z. */
  run: (byKey?: true) => Promise<UndoOutcome> | UndoOutcome;
}

/** Geste d'une notification que Ctrl + Z refait (D-1296). */
const UNDO_LABEL = 'Annuler';

export interface Toast {
  id: number;
  tone: 'success' | 'error' | 'info';
  title: string;
  lines?: string[];
  actions?: ToastAction[];
  /** Gestes successifs d'une même sorte (déplacer des cartes) : la dernière annonce remplace la précédente. */
  group?: string;
  /** Éléments que « Annuler » rendrait : tous effacés pour de bon, l'annonce part (`dropToastsAbout`). */
  about?: readonly string[];
  /** Moment de l'annonce (millisecondes) : sert à réunir les annonces d'un même geste. */
  at?: number;
}

/** Gestes facultatifs d'un succès ou d'une information. */
export interface ToastOptions {
  actions?: ToastAction[];
  group?: string;
  about?: readonly string[];
  /** Écran où Ctrl + Z défait encore le geste une fois l'annonce partie (`useUndoOwner`). */
  owner?: UndoOwner;
}

export interface ToastApi {
  success(title: string, options?: ToastOptions): void;
  error(title: string, lines?: string[]): void;
  info(title: string, options?: ToastOptions): void;
}

const ToastContext = createContext<ToastApi | null>(null);
let counter = 0;
/** Notifications qui portent un geste affichées en même temps, au plus. */
export const MAX_GESTURE_TOASTS = 3;
/** Erreurs affichées en même temps, au plus (les plus récentes) ; les autres restent comptées (MC69-U-7). */
export const MAX_SHOWN_ERRORS = 3;
/** Durée d'affichage de base d'un succès ou d'une information. */
export const TRANSIENT_DELAY_MS = 4000;
const EXTRA_MS_PER_CHAR = 40;
const LONG_TEXT_FROM = 50;
const MAX_DELAY_MS = 12000;
/** Durée minimale d'une notification qui porte un geste (« Annuler » pendant 10 secondes, NOV-19). */
export const ACTION_DELAY_MS = 10000;

/** Durée d'affichage : de base, allongée si le texte est long, plafonnée ; `null` pour une erreur (jamais retirée seule). */
export function toastDelayMs(t: Pick<Toast, 'tone' | 'title' | 'lines' | 'actions'>): number | null {
  if (t.tone === 'error') return null;
  const chars = t.title.length + (t.lines ?? []).reduce((n, l) => n + l.length, 0);
  const delay = Math.min(MAX_DELAY_MS, TRANSIENT_DELAY_MS + Math.max(0, chars - LONG_TEXT_FROM) * EXTRA_MS_PER_CHAR);
  return t.actions && t.actions.length > 0 ? Math.max(ACTION_DELAY_MS, delay) : delay;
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

/** Deux annonces sans geste à moins d'une seconde d'écart viennent du même geste : elles se lisent dans la même notification. */
export const SAME_GESTURE_MS = 1000;

/**
 * Ajoute une notification. Un succès ou une information remplace le précédent (NOV-20), ou s'y ajoute s'il vient du même geste ;
 * les erreurs ne sont jamais retirées. Une notification qui porte un geste reste jusqu'à son délai (trois au plus), sans rien
 * remplacer : supprimer A puis B ne fait pas perdre l'« Annuler » de A.
 */
export function addToast(shown: Toast[], next: Toast): Toast[] {
  const all = next.group === undefined ? shown : shown.filter((t) => t.group !== next.group);
  if (next.tone === 'error') return [...all, next];
  const withGesture = (t: Toast) => (t.actions?.length ?? 0) > 0;
  const kept = all.filter((t) => t.tone === 'error' || withGesture(t) || withGesture(next));
  const previous = all.find((t) => t.tone !== 'error' && !withGesture(t));
  if (previous && !withGesture(next) && previous.at !== undefined && next.at !== undefined && next.at - previous.at < SAME_GESTURE_MS) {
    const lines = [...new Set([...(previous.lines ?? []), next.title])].filter((l) => l !== previous.title);
    // La seconde part de la première annonce : une suite de gestes rapides ne s'entasse pas sous un même titre.
    return [...kept, { ...next, at: previous.at, title: previous.title, ...(lines.length > 0 ? { lines } : {}) }];
  }
  const gestures = [...kept, next].filter((t) => t.tone !== 'error' && withGesture(t));
  const tooOld = new Set(gestures.slice(0, Math.max(0, gestures.length - MAX_GESTURE_TOASTS)));
  return [...kept, next].filter((t) => !tooOld.has(t));
}

/** Annonces encore utiles une fois ces éléments effacés pour de bon : « Annuler » ne promet que ce qu'il peut rendre. */
export function withoutErased(shown: Toast[], erased: ReadonlySet<string>): Toast[] {
  return shown.filter((t) => t.about === undefined || !t.about.every((id) => erased.has(id)));
}

const droppers = new Set<(erased: ReadonlySet<string>) => void>();
/** Retire les annonces dont tous les éléments viennent d'être effacés pour de bon (corbeille vidée). */
export function dropToastsAbout(ids: readonly string[]): void {
  const erased = new Set(ids);
  lastGestures.forgetErased(erased);
  droppers.forEach((drop) => drop(erased));
}

const clearers = new Set<() => void>();
/** Retire toutes les notifications, erreurs comprises : espace fermé (verrouillage, FDP-04), elles citeraient son contenu. */
export function clearToasts(): void {
  lastGestures.clear();
  clearers.forEach((clear) => clear());
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  /** Annonces dont Ctrl + Z fait le geste : numéro de l'annonce, numéro dans la suite. */
  const undoable = useRef(new Map<number, number>());
  const close = useCallback((id: number) => setToasts((all) => all.filter((x) => x.id !== id)), []);
  const push = useCallback(
    ({ owner, ...t }: Omit<Toast, 'id'> & Pick<ToastOptions, 'owner'>) => {
      const id = ++counter;
      const at = Date.now();
      const undo = t.actions?.find((a) => a.label === UNDO_LABEL);
      if (!undo) return setToasts((all) => addToast(all, { ...t, id, at }));
      const gesture = lastGestures.remember({
        undo: (byKey) => {
          close(id);
          return undo.run(byKey);
        },
        owner,
        about: t.about,
      });
      undoable.current.set(id, gesture);
      const run = () => {
        lastGestures.forget(gesture);
        return undo.run();
      };
      setToasts((all) => addToast(all, { ...t, id, at, actions: t.actions!.map((a) => (a === undo ? { ...a, run } : a)) }));
    },
    [close],
  );
  useEffect(() => {
    const shown = new Set(toasts.map((t) => t.id));
    for (const [id, gesture] of undoable.current) {
      if (shown.has(id)) continue;
      undoable.current.delete(id);
      lastGestures.hidden(gesture);
    }
  }, [toasts]);
  useLayoutEffect(() => {
    const clear = () => setToasts([]);
    const drop = (erased: ReadonlySet<string>) => setToasts((all) => withoutErased(all, erased));
    clearers.add(clear);
    droppers.add(drop);
    return () => {
      clearers.delete(clear);
      droppers.delete(drop);
    };
  }, []);
  const api: ToastApi = {
    success: (title, options) => push({ tone: 'success', title, ...(options?.actions?.length ? { actions: options.actions } : {}), ...(options?.group ? { group: options.group } : {}), ...(options?.about ? { about: options.about } : {}), ...(options?.owner ? { owner: options.owner } : {}) }),
    error: (title, lines) => push({ tone: 'error', title, ...(lines ? { lines } : {}) }),
    info: (title, options) => push({ tone: 'info', title, ...(options?.actions?.length ? { actions: options.actions } : {}), ...(options?.about ? { about: options.about } : {}), ...(options?.owner ? { owner: options.owner } : {}) }),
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

/** Marge, en pixels, entre les notifications et le bord de la fenêtre ou le pied d'un dialogue. */
export const TOASTS_GAP = 16;

/**
 * Hauteur (`bottom`) à donner à la zone des notifications pour ne pas couvrir le pied du dialogue ouvert (UI-N03, audit du
 * 16/12/2026) : `null` quand rien n'est à éviter (aucun pied, ou pied hors de la colonne des notifications). La zone se pose
 * alors juste au-dessus du pied ; les boutons « Annuler » et « Créer » restent visibles. Fonction pure, essayée seule.
 */
export function toastsBottomAbove(
  footer: { top: number; left: number; right: number; bottom: number } | null,
  view: { width: number; height: number },
  toastsWidth: number,
): number | null {
  if (!footer) return null;
  const left = view.width - TOASTS_GAP - toastsWidth;
  const right = view.width - TOASTS_GAP;
  if (footer.right <= left || footer.left >= right) return null; // pas dans la même colonne
  if (footer.top >= view.height - TOASTS_GAP) return null; // pied sous le bord de la fenêtre (défile)
  return Math.max(TOASTS_GAP, Math.round(view.height - footer.top + 8));
}

/** Largeur en dessous de laquelle une notification ne tient plus à côté d'un dialogue. */
const BESIDE_MIN_WIDTH = 220;

/**
 * Largeur à donner aux notifications pour tenir entre le dialogue ouvert et le bord droit de la fenêtre, donc hors de ses champs
 * (NOV-20) ; `null` quand la place manque ou qu'aucun dialogue n'est ouvert. Fonction pure, essayée seule.
 */
export function toastsWidthBeside(dialogRight: number | null, viewWidth: number): number | null {
  if (dialogRight === null) return null;
  const free = Math.floor(viewWidth - dialogRight - 2 * TOASTS_GAP);
  return free >= BESIDE_MIN_WIDTH ? free : null;
}

/** Place libre au-dessus d'un dialogue, à partir de laquelle une annonce d'une ligne y tient. */
const LINE_HEIGHT = 40;

/**
 * Annonce posée au-dessus du dialogue ouvert, sur une ligne, hors de ses boutons (UXE-19) : seulement une annonce seule, courte et sans détail.
 * Une erreur ou une suite d'annonces garde sa place d'avant. Fonction pure, essayée seule.
 */
export function toastFitsAbove(toasts: readonly Pick<Toast, 'tone' | 'title' | 'lines' | 'actions'>[], dialogTop: number | null): boolean {
  const [only, second] = toasts;
  if (dialogTop === null || dialogTop < LINE_HEIGHT + 4 || !only || second || only.tone === 'error' || (only.lines?.length ?? 0) > 0) return false;
  return only.title.length + (only.actions ?? []).reduce((n, a) => n + a.label.length + 2, 0) <= 80;
}

/** Cadre du dernier élément qui répond au sélecteur (le dialogue du dessus est le dernier ouvert), ou `null`. */
function lastRect(selector: string): DOMRect | null {
  const all = document.querySelectorAll(selector);
  return all[all.length - 1]?.getBoundingClientRect() ?? null;
}

/**
 * Tient la zone des notifications à côté du dialogue ouvert, sinon au-dessus de son pied, tant qu'une notification est affichée : recalcul à
 * l'ouverture ou à la fermeture d'un dialogue, quand son contenu change et quand la fenêtre change de taille.
 */
function useClearOfDialog(zone: { current: HTMLDivElement | null }, toasts: readonly Toast[]): boolean {
  const active = toasts.length > 0;
  const [bottom, setBottom] = useState<number | null>(null);
  const [beside, setBeside] = useState<number | null>(null);
  /** Au-dessus du dialogue. */
  const [above, setAbove] = useState(false);
  /** Fiche ouverte à côté de la page : l'annonce reste sur la page. */
  const [right, setRight] = useState<number | null>(null);
  const now = useRef(toasts);
  now.current = toasts;
  useLayoutEffect(() => {
    if (!active || typeof window === 'undefined') {
      setBottom(null);
      setBeside(null);
      setAbove(false);
      setRight(null);
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const dialog = lastRect('.modal-backdrop:not(.is-aside) .modal');
      const sheet = dialog ? null : lastRect('.modal-backdrop.is-aside .modal');
      const left = sheet ? toastsWidthBeside(0, sheet.left) : null;
      setRight(sheet && left !== null ? Math.round(window.innerWidth - sheet.left + TOASTS_GAP) : null);
      if (left !== null) {
        setBeside(left);
        setBottom(null);
        return setAbove(false);
      }
      const free = toastsWidthBeside((dialog ?? sheet)?.right ?? null, window.innerWidth);
      const over = free === null && toastFitsAbove(now.current, dialog?.top ?? null);
      const width = zone.current?.getBoundingClientRect().width ?? 0;
      setBeside(free);
      setAbove(over);
      setBottom(free !== null || over ? null : toastsBottomAbove(lastRect('.modal-backdrop .modal-footer'), { width: window.innerWidth, height: window.innerHeight }, width));
    };
    const later = () => {
      if (frame === 0) frame = window.requestAnimationFrame(measure);
    };
    measure();
    const watcher = new MutationObserver(later);
    watcher.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('resize', later);
    return () => {
      watcher.disconnect();
      window.removeEventListener('resize', later);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [active, toasts, zone]);
  useLayoutEffect(() => {
    const el = zone.current;
    if (!el) return;
    el.style.maxWidth = beside === null ? '' : `min(420px, ${beside}px)`;
    el.style.bottom = bottom === null ? '' : `${bottom}px`;
    el.style.maxHeight = bottom === null ? '' : `max(80px, calc(100vh - ${bottom + TOASTS_GAP}px))`;
    el.style.right = right === null ? '' : `${right}px`;
  }, [bottom, beside, right, zone]);
  return above;
}

/**
 * Affichage des notifications (sans état) : erreurs les plus récentes d'abord limitées à `MAX_SHOWN_ERRORS`, avec le
 * nombre d'erreurs plus anciennes encore ouvertes ; « Tout fermer » dès deux notifications.
 */
export function ToastList({ toasts, onClose, onClear }: { toasts: Toast[]; onClose: (id: number) => void; onClear: () => void }) {
  const errors = toasts.filter((t) => t.tone === 'error');
  const hiddenErrors = new Set(errors.slice(0, Math.max(0, errors.length - MAX_SHOWN_ERRORS)).map((t) => t.id));
  const shown = toasts.filter((t) => !hiddenErrors.has(t.id));
  const zone = useRef<HTMLDivElement | null>(null);
  const above = useClearOfDialog(zone, toasts);
  // F8 mène au dernier avis ; le geste fait au clavier rend le focus à l'endroit d'avant, l'avis partant avec son bouton.
  const origin = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F8' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || modalOpen()) return;
      const last = [...(zone.current?.querySelectorAll('.toast') ?? [])].at(-1);
      if (!last) return;
      e.preventDefault();
      last.querySelector<HTMLElement>('button')?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const giveBack = (e: { detail: number }) => {
    if (e.detail !== 0) return; // à la souris, rien à rendre
    if (origin.current?.isConnected) restoreFocus(origin.current);
    else {
      const main = document.querySelector<HTMLElement>('main');
      if (main) focusZone(main);
    }
  };
  const clearAll = (e: { detail: number }) => {
    giveBack(e);
    onClear();
  };
  return (
    <div
      className={above ? 'toasts is-above-dialog' : 'toasts'}
      aria-live="polite"
      ref={zone}
      onFocus={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) origin.current = e.relatedTarget instanceof HTMLElement ? e.relatedTarget : null;
      }}
    >
      {toasts.length > 1 && (
        <button type="button" className="toasts-clear" onClick={clearAll}>
          Tout fermer
        </button>
      )}
      {hiddenErrors.size > 0 && (
        <p className="toasts-more" data-testid="toasts-more">
          {hiddenErrors.size > 1 ? `${hiddenErrors.size} erreurs plus anciennes` : '1 erreur plus ancienne'}, non affichées
        </p>
      )}
      {shown.map((t) => (
        <ToastCard key={t.id} toast={t} onClose={onClose} onLeave={giveBack} />
      ))}
    </div>
  );
}

/** Une notification : succès et informations se ferment seules, en pause au survol et au focus clavier. */
function ToastCard({ toast: t, onClose, onLeave }: { toast: Toast; onClose: (id: number) => void; /** Un bouton de l'avis va disparaître avec lui. */ onLeave: (e: { detail: number }) => void }) {
  const timer = useRef<ReturnType<typeof createDismissTimer> | null>(null);
  const delay = toastDelayMs(t);
  useEffect(() => {
    if (delay === null) return;
    timer.current = createDismissTimer(delay, () => onClose(t.id));
    return () => timer.current?.cancel();
  }, [t.id, delay, onClose]);
  return (
    <div
      className={`toast toast-${t.tone}${t.actions && t.actions.length > 0 ? ' toast-with-actions' : ''}`}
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
      {t.actions && t.actions.length > 0 && (
        <div className="toast-actions">
          {t.actions.map((a) => (
            <button
              key={a.label}
              type="button"
              className="toast-action link-button"
              onClick={(e) => {
                onLeave(e);
                onClose(t.id);
                void a.run();
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="toast-close" aria-label="Fermer la notification" onClick={(e) => { onLeave(e); onClose(t.id); }}>
        <Sign kind="no" />
      </button>
    </div>
  );
}
