/** Composants d'interface partagés (responsable : coordination). Les modules les réutilisent. */
import { cloneElement, isValidElement, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref, type RefObject } from 'react';
import type { ApiError } from '../api/client';
import { retryOf } from '../api/read-failures';
import { hasSlowReads, retrySlowReads, SLOW_READ_MS } from '../api/read-loop';
import { focusLost, useFocusBack } from './focus-back';
import { EmptyDrawing } from './frise-drawing';
import { Sign, StatusIcon } from './icons';
import { ErrorBoundary } from './error-boundary';
import { useWaitLive } from './live-region';
import { leaveAnswered, leaveField, typingWatch, watchWindow } from './window-typing';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

/**
 * Bouton grisé le temps de son travail (D-1518) : le navigateur lui retire le clavier, qui tombe sur la page. Il le retrouve quand il redevient
 * actif, sauf si le clavier est allé ailleurs entre-temps, même un instant.
 */
function useKeptFocus(button: RefObject<HTMLButtonElement | null>, disabled: boolean): void {
  const held = useRef(false);
  useLayoutEffect(() => {
    if (disabled) {
      held.current = document.activeElement === button.current;
      if (!held.current) return;
      const moved = () => {
        held.current = false;
      };
      document.addEventListener('focusin', moved);
      return () => document.removeEventListener('focusin', moved);
    }
    if (held.current && focusLost()) button.current?.focus({ preventScroll: true });
    held.current = false;
  }, [button, disabled]);
}

/** `atEdge` : bouton de rangement arrivé au bord de la liste. Il est grisé et ne fait rien, mais garde le focus, que `disabled` perdrait. */
export function Button({
  variant = 'secondary',
  size,
  className,
  atEdge = false,
  ref,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm'; atEdge?: boolean; ref?: Ref<HTMLButtonElement> }) {
  const own = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => own.current!, []);
  useKeptFocus(own, rest.disabled === true);
  return <button ref={own} type="button" className={['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', className ?? ''].join(' ').trim()} {...rest} {...(atEdge ? { 'aria-disabled': true, 'data-edge': '', onClick: undefined } : {})} />;
}

export function Badge({ children, tone, title }: { children: ReactNode; tone?: string; title?: string }) {
  return (
    <span className={`badge ${tone ? `badge-${tone}` : ''}`} title={title}>
      {children}
    </span>
  );
}

export const SLOW_READ_TEXT = 'C’est plus long que d’habitude.';

export function Spinner({ label = 'Chargement…' }: { label?: string }) {
  // Lecture sans réponse (RCI-04) : refaire est proposé, sauf sous le nom d'un autre travail (« Écriture… », « Envoi en cours… »).
  const offered = /^(Chargement|Lecture)/.test(label);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setSlow(hasSlowReads()), SLOW_READ_MS / 4);
    return () => clearInterval(t);
  }, []);
  const live = useWaitLive(label);
  return (
    <div className="spinner" role="status" aria-live={live}>
      <span className="spinner-dot" aria-hidden="true" />
      {label}
      {offered && slow && (
        <>
          <span>{SLOW_READ_TEXT}</span>
          <Button
            size="sm"
            onClick={() => {
              retrySlowReads();
              setSlow(false);
            }}
          >
            Réessayer
          </Button>
        </>
      )}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <EmptyDrawing />
      <p className="empty-title">{title}</p>
      {children && <div className="empty-text">{children}</div>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ error, title }: { error: ApiError | { message: string } | null | undefined; title?: string }) {
  if (!error) return null;
  const issues = 'issues' in error ? error.issues : [];
  const reasons = 'reasons' in error ? error.reasons : [];
  const list = [...issues.map((i) => i.message), ...reasons];
  return (
    <div className="banner banner-error" role="alert">
      <StatusIcon kind="error" />
      <strong>{title ?? error.message}</strong>
      {title && <div>{error.message}</div>}
      {list.length > 0 && (
        <ul>
          {list.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
      <RetryRead error={error} />
    </div>
  );
}

/** « Réessayer » d'une erreur de lecture (RCI-03) ; rien pour un geste refusé ou une saisie à corriger. */
function RetryRead({ error }: { error: object }) {
  const retry = retryOf(error);
  return retry ? <RetryButton error={error} retry={retry} /> : null;
}

function RetryButton({ error, retry }: { error: object; retry: () => void }) {
  const [retried, setRetried] = useState<object | null>(null);
  const box = useRef<HTMLParagraphElement>(null);
  useFocusBack(box);
  // Un nouvel échec est une autre erreur : le bouton redevient utilisable.
  const retrying = retried === error;
  return (
    <p ref={box}>
      <Button
        size="sm"
        aria-disabled={retrying}
        onClick={() => {
          if (retrying) return;
          setRetried(error);
          retry();
        }}
      >
        Réessayer
      </Button>
      {/* Dans une alerte : muet, sinon le lecteur d'écran relit toute l'alerte. */}
      <span className="small" aria-live="off">
        {retrying ? ' Nouvel essai en cours…' : ''}
      </span>
    </p>
  );
}

export function FormField({
  label,
  hint,
  error,
  required,
  children,
  htmlFor,
  errorAtField = false,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** L'appelant relie l'erreur au champ et y met le curseur : elle est lue avec lui, pas une seconde fois à part (D-1315). */
  errorAtField?: boolean;
  required?: boolean | undefined;
  children: ReactNode;
  htmlFor: string;
}) {
  // Aide et erreur reliées au champ (`aria-describedby`) quand l'enfant est le champ lui-même (MC73-P-2) : l'aide
  // reste décrite quand l'erreur la remplace visuellement (UI-01, l'élément reste présent mais masqué) ; une
  // description déjà donnée par l'appelant est gardée en tête.
  const describedBy = [error ? `${htmlFor}-error` : null, hint ? `${htmlFor}-hint` : null].filter(Boolean).join(' ') || undefined;
  let field = children;
  if (isValidElement<{ id?: string; 'aria-describedby'?: string; 'aria-labelledby'?: string; 'aria-invalid'?: boolean }>(children) && children.props.id === htmlFor) {
    const own = children.props['aria-describedby'];
    field = cloneElement(children, {
      // Nom explicite : le libellé rendu juste au-dessus (identique au `htmlFor`) ; un nom d'appelant est gardé.
      'aria-labelledby': children.props['aria-labelledby'] ?? `${htmlFor}-label`,
      ...(describedBy ? { 'aria-describedby': own ? `${own} ${describedBy}` : describedBy } : {}),
      ...(error ? { 'aria-invalid': true } : {}),
    });
  }
  return (
    <div className={`form-field ${error ? 'has-error' : ''}`}>
      <label htmlFor={htmlFor} id={`${htmlFor}-label`}>
        {label}
        {required && <span className="required" aria-hidden="true"> *</span>}
      </label>
      {field}
      {hint && (
        <div className="hint" id={`${htmlFor}-hint`} hidden={!!error}>
          {hint}
        </div>
      )}
      {error && (
        <div className="field-error" role={errorAtField ? undefined : 'alert'} id={`${htmlFor}-error`}>
          {error}
        </div>
      )}
    </div>
  );
}

/**
 * Dialogues empilés (UI-03, référence W3C APG dialog-modal) : chaque boîte montée est empilée ; seule celle du dessus
 * répond à Échap et retient le focus. `placed` : le dialogue a pris le focus ; avant, celui qu'il remplace ne lui rend pas le sien.
 */
/** `aside` : fenêtre posée à côté de la page (D-1385), qui reste utilisable. */
const modalStack: { id: number; el: HTMLDivElement; placed: boolean; aside: boolean }[] = [];
let modalSeq = 0;
/** Fenêtre du dessus, qui n'est pas toujours la dernière du document ; une fenêtre à côté de la page n'en couvre aucune. */
export const topModal = (): HTMLElement | null => modalStack.findLast((m) => !m.aside)?.el ?? null;
/** Fenêtres qui ont pris le focus et ne l'ont pas encore rendu : une fenêtre quitte la pile, puis l'écran, avant de le rendre. */
let focusToReturn = 0;
/**
 * Dernier élément qui a eu le focus (hors page). Un bouton désactivé pendant l'attente perd son focus au profit de la page
 * (`BODY`) : la fenêtre ouverte ensuite le prend comme déclencheur au lieu de la page (revue g47 `sauvegarde-coffre-1`).
 */
let lastFocused: Element | null = null;
let trackingFocus = false;
function trackFocus(): void {
  if (trackingFocus || typeof document === 'undefined') return;
  trackingFocus = true;
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof Element && e.target !== document.body) lastFocused = e.target;
  });
}
trackFocus();

/** Élément qui a le focus, sinon (page, bouton désactivé) le dernier qui l'a eu : le vrai déclencheur d'une fenêtre qui s'ouvre. */
export function focusOrigin(): HTMLElement | null {
  if (typeof document === 'undefined') return null; // rendu sans écran (essais, impression)
  trackFocus();
  const active = document.activeElement;
  return ((active === null || active === document.body ? lastFocused : active) as HTMLElement | null) ?? null;
}

function reachable(el: HTMLElement | null): boolean {
  return !!el && el.isConnected && !el.matches(':disabled') && !el.closest('[inert]');
}

/**
 * Rend le focus à `el` dès qu'il est atteignable (un bouton désactivé pendant l'attente se réactive un instant après la
 * fermeture de la fenêtre), tant que la personne n'a pas mis le focus ailleurs ; abandon après `ms`.
 */
export function restoreFocus(el: HTMLElement | null, ms = 3000, provisional: Element | null = null): void {
  if (!el) return;
  const start = Date.now();
  const attempt = () => {
    if (reachable(el)) {
      el.focus();
      return;
    }
    if (!el.isConnected || Date.now() - start > ms) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== provisional) return; // la personne a déjà posé le focus ailleurs
    setTimeout(attempt, 50);
  };
  attempt();
}

/**
 * Vrai si le point est sur une notification. Tant qu'une fenêtre est ouverte, les notifications restent visibles au-dessus d'elle
 * mais laissent passer le clic (styles.css) : un appui sur une notification atteint alors le fond de la fenêtre, qui ne doit pas
 * se fermer pour autant (contrôle de la clôture D-224).
 */
function surUneNotification(x: number, y: number): boolean {
  if (typeof document === 'undefined') return false;
  return [...document.querySelectorAll('.toasts > *')].some((el) => {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
}

/** Vrai si `id` est le dialogue au-dessus de la pile (le seul qui réponde au clavier). */
export function topModalIs(id: number): boolean {
  return modalStack.length > 0 && modalStack[modalStack.length - 1]!.id === id;
}

/** Vrai tant qu'une fenêtre couvre la page ou n'a pas fini de se fermer : elle rend le focus un peu après avoir quitté la pile et l'écran. */
export function modalOpen(): boolean {
  return modalStack.some((m) => !m.aside) || focusToReturn > 0;
}

/** Le clavier est dans cette fenêtre, ou nulle part. */
const holdsKeyboard = (el: HTMLElement): boolean => document.activeElement === null || document.activeElement === document.body || el.contains(document.activeElement);

/** Contrôles visibles et disponibles du dialogue : ni désactivés (fieldset compris), ni masqués, ni inertes. */
function focusablesOf(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex]')].filter((el) => {
    if (el.tabIndex < 0 || el.matches(':disabled') || el.closest('[inert]')) return false;
    // `checkVisibility` exclut display:none, visibility:hidden et content-visibility (repli : boîte non nulle).
    const visible = (el as HTMLElement & { checkVisibility?: () => boolean }).checkVisibility;
    return visible ? visible.call(el) : el.getClientRects().length > 0;
  });
}

/**
 * Ce que le lecteur d'écran dit à l'ouverture d'une fenêtre, après son titre (D-1314) : la phrase marquée `data-modal-message`, sinon tout le
 * texte s'il est assez court pour être dit d'un trait et sans rien à remplir. Plus longue ou à remplir, une fenêtre faite pour détruire (son
 * dernier bouton est rouge) dit au moins sa première phrase (D-1518) : ce qui va être perdu. Une fiche, qui a aussi « Supprimer », n'en est pas une.
 */
function saidAtOpening(dialog: Element, bodyId: string): string | null {
  const body = dialog.querySelector(':scope > .modal-body');
  const message = body?.querySelector('[data-modal-message]');
  if (message) return (message.id ||= `${bodyId}-message`);
  const text = body?.textContent?.trim() ?? '';
  const short = text !== '' && text.length <= 400 && !body!.querySelector('input, select, textarea, [contenteditable], [role="status"], [role="alert"], table');
  if (short) return bodyId;
  const actions = dialog.querySelectorAll(':scope > .modal-footer .btn');
  if (!body || !actions[actions.length - 1]?.matches('.btn-danger')) return null;
  // Cherché dans la fenêtre seulement : elle peut elle-même être posée dans un cadre replié de l'écran.
  const setAside = (e: Element): boolean => body.contains(e.closest('label, table, details, .hint, [role="status"], [role="alert"]'));
  const first = [...body.querySelectorAll('p, li')].find((e) => !setAside(e) && (e.textContent?.trim().length ?? 0) > 0);
  return first && first.textContent!.length <= 400 ? (first.id ||= `${bodyId}-message`) : null;
}

/**
 * Fenêtre commune. Échap, un clic à côté, la croix et « Fermer » quittent d'abord le champ où est le curseur, comme un clic ailleurs, puis
 * demandent avant de perdre un texte tapé que rien n'a enregistré (`window-typing.ts`) ; « Annuler » ne demande rien.
 */
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
  ownQuestion = false,
  unsaved = false,
  startOnWindow = false,
  aside = false,
  tools,
  onStep,
  returnTo,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** `onClose` pose lui-même la question avant de perdre la saisie, ou rien n'y est à garder : la fenêtre ne demande pas. Une fonction ne vaut
   * que pour la fermeture de la fenêtre : à celle de l'application, un texte tapé est toujours signalé. */
  ownQuestion?: boolean | (() => boolean);
  /** Saisie faite par des boutons ou des listes, qu'aucune frappe ne montre : à demander aussi. */
  unsaved?: boolean;
  /** Fiche qui s'enregistre toute seule (D-886) : à l'ouverture, le clavier est sur le titre de la fenêtre et non dans un champ, une touche
   * ne change rien. Sur la fenêtre entière, le lecteur d'écran lisait toute la fiche d'un trait (D-1314). */
  startOnWindow?: boolean;
  /** À côté de la page, qui reste visible et utilisable (D-1385) : ni voile, ni clavier retenu. Échap ferme si le clavier est dedans. */
  aside?: boolean;
  /** Commandes sur la ligne du titre, avant la croix. */
  tools?: ReactNode;
  /** Alt + Page suivante ou Page précédente. */
  onStep?: ((delta: 1 | -1) => void) | undefined;
  /** Où rendre le clavier à la fermeture, `from` étant l'endroit d'où la fenêtre s'est ouverte ; `null` : là. */
  returnTo?: ((from: Element | null) => HTMLElement | null) | undefined;
}) {
  const titleId = useId();
  const bodyId = `${titleId}-text`;
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const startsOnWindow = useRef(startOnWindow);
  // Lu au moment du geste : quitter le champ a pu redessiner l'écran.
  const latest = useRef({ onClose, ownQuestion, unsaved, aside, onStep, returnTo });
  latest.current = { onClose, ownQuestion, unsaved, aside, onStep, returnTo };
  const asking = useRef(false);
  /** La fermeture perdrait-elle une saisie que personne d'autre ne garde ? */
  const lost = useCallback((closingApp?: boolean): boolean => {
    const { ownQuestion: own, unsaved: chosen } = latest.current;
    const frame = ref.current;
    const watch = typingWatch.get();
    if (!frame || !watch || (typeof own === 'function' ? !closingApp && own() : own)) return false;
    return chosen || watch.typedIn(frame);
  }, []);
  const leave = useCallback(
    (close: () => void) => {
      if (asking.current || !ref.current) return;
      const field = leaveField(ref.current);
      if (lost()) {
        asking.current = true;
        void typingWatch.get()!.leave(lost, () => ref.current && close()).finally(() => (asking.current = false));
        return;
      }
      close();
      // Restée ouverte (travail en cours) : le curseur revient au champ.
      if (field && !latest.current.ownQuestion) setTimeout(() => field.isConnected && document.activeElement === document.body && field.focus(), 0);
    },
    [lost],
  );
  const dismiss = useCallback(() => leave(() => latest.current.onClose()), [leave]);
  const previous = useRef<Element | null>(null);
  // Avant qu'un champ de la fenêtre ne prenne le focus tout seul (`autoFocus`).
  const [before] = useState(focusOrigin);
  const [me] = useState(() => ++modalSeq);
  // Niveau d'empilement : une fenêtre ouverte alors que d'autres le sont passe au-dessus d'elles, même si elle est montée plus haut dans
  // le document (la fenêtre du mot de passe du coffre, montée à la racine, s'ouvrait derrière celle qui l'avait demandée).
  const [level] = useState(() => modalStack.length);

  // Avant l'affichage, comme l'écoute du clavier plus bas : une touche tapée à l'instant où la fenêtre paraît est pour elle. Effet à part :
  // `onClose` change à chaque rendu et ne doit pas changer l'ordre des fenêtres.
  useLayoutEffect(() => {
    modalStack.push({ id: me, el: ref.current!, placed: false, aside: latest.current.aside });
    return () => {
      const i = modalStack.findIndex((m) => m.id === me);
      if (i >= 0) modalStack.splice(i, 1);
    };
  }, [me]);
  useLayoutEffect(() => {
    const entry = modalStack.find((m) => m.id === me);
    if (entry) entry.aside = aside;
  }, [me, aside]);
  // Avant l'effet qui rend le focus : son retrait passe en premier.
  useEffect(() => {
    if (aside) return;
    focusToReturn++;
    return () => void focusToReturn--;
  }, [aside]);

  useEffect(() => {
    // Focus sur la page : le déclencheur réel est le dernier élément actif (bouton désactivé pendant l'attente, par exemple).
    const el = ref.current!;
    const origin = focusOrigin();
    previous.current = el.contains(origin) ? before : origin;
    const entry = modalStack.find((m) => m.id === me);
    if (entry) entry.placed = true;
    // Focus initial dans le dialogue : `data-autofocus` visible si l'appelant désigne un contrôle, sinon le premier champ à
    // remplir (ACC-N08, lot G4 : jamais une aide ou un bouton d'import placé avant lui), sinon le premier bouton autre que la
    // croix, sinon le premier contrôle visible et disponible.
    const focusables = focusablesOf(el);
    // Avant de poser le clavier : c'est à ce moment que le lecteur d'écran dit la fenêtre.
    const said = saidAtOpening(el, bodyId);
    if (said) el.setAttribute('aria-describedby', said);
    const first =
      (startsOnWindow.current ? titleRef.current : undefined) ??
      focusables.find((x) => x.hasAttribute('data-autofocus')) ??
      focusables.find((x) => x.matches('input:not([readonly]):not([type="hidden"]), textarea:not([readonly]), select')) ??
      focusables.find((x) => x.tagName === 'BUTTON' && !x.classList.contains('modal-close')) ??
      focusables[0];
    first?.focus();
    return () => {
      const prev = latest.current.returnTo?.(previous.current) ?? (previous.current as HTMLElement | null);
      // À côté de la page, la personne a pu reprendre la main ailleurs : le clavier y reste.
      if (latest.current.aside && document.activeElement !== document.body && !el.contains(document.activeElement)) return;
      // Retour au déclencheur ; repli logique (dialogue encore ouvert, sinon la page) s'il a disparu ou n'est pas atteignable
      // (désactivé, masqué, dans un dialogue qui n'est plus au-dessus).
      const fallback = modalStack.findLast((m) => m.placed)?.el ?? null;
      const atteignable = reachable(prev) && (!fallback || fallback.contains(prev));
      const cible = atteignable ? prev! : ((fallback && (focusablesOf(fallback)[0] ?? fallback)) ?? document.body);
      cible.focus();
      // Déclencheur seulement désactivé (appel en cours) : le focus est placé tout de suite dans la fenêtre restée ouverte, puis
      // rendu au déclencheur dès qu'il redevient actif, tant que la personne n'a pas posé le focus ailleurs.
      // Seulement si une fenêtre reste ouverte : sinon la page rend elle-même le focus (résultat affiché, etc.).
      if (!atteignable && fallback && prev?.isConnected && prev.matches(':disabled')) restoreFocus(prev, 3000, cible);
    };
  }, [me, before, bodyId]);

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!topModalIs(me) || !ref.current) return; // un dialogue au-dessus répond seul (Échap, Tab)
      if (e.key === 'Escape') {
        // Un seul dialogue répond à un Échap : celui du dessus peut se démonter pendant la diffusion de l'événement (fenêtre
        // de confirmation, racine React à part) ; celui du dessous, dont l'écouteur a été réinscrit après, se croirait alors
        // au-dessus et se fermerait aussi (revue g48, confirmations-4).
        if (e.defaultPrevented) return;
        if (aside && !holdsKeyboard(ref.current)) return;
        e.preventDefault();
        e.stopPropagation();
        dismiss();
        return;
      }
      if ((e.key === 'PageDown' || e.key === 'PageUp') && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && latest.current.onStep) {
        e.preventDefault();
        latest.current.onStep(e.key === 'PageDown' ? 1 : -1);
        return;
      }
      if (e.key === 'Tab' && !aside) {
        const focusables = focusablesOf(ref.current);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        // Clavier sur la fenêtre elle-même ou sur son titre : comme s'il en venait, sans jamais passer à la page derrière.
        if (!ref.current.contains(document.activeElement) || document.activeElement === ref.current || document.activeElement === titleRef.current) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [me, dismiss, aside]);

  useLayoutEffect(() => watchWindow(() => lost(true)), [lost]);
  /** « Fermer » du pied de la fenêtre : même question que la croix, puis le geste du bouton. */
  const onFooterClick = (e: ReactMouseEvent) => {
    const button = (e.target as Element).closest('button');
    if (!button || leaveAnswered() || button.textContent?.trim() !== 'Fermer' || !lost()) return;
    e.preventDefault();
    e.stopPropagation();
    leave(() => button.click());
  };

  return (
    <div className={aside ? 'modal-backdrop is-aside' : 'modal-backdrop'} style={level > 0 ? { zIndex: 50 + level } : undefined} onMouseDown={(e) => !aside && e.target === e.currentTarget && e.detail < 2 && topModalIs(me) && !surUneNotification(e.clientX, e.clientY) && dismiss()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal={aside ? undefined : 'true'} aria-labelledby={titleId} ref={ref} tabIndex={-1}>
        <header className="modal-header">
          <h2 id={titleId} className="modal-title" ref={titleRef} tabIndex={startOnWindow ? -1 : undefined}>
            {title}
          </h2>
          {tools}
          <button type="button" className="modal-close" aria-label="Fermer" onClick={dismiss}>
            <Sign kind="no" />
          </button>
        </header>
        {/* RCI-02 : une erreur d'affichage du contenu reste dans la fenêtre ; sa croix de fermeture reste disponible. */}
        <div className="modal-body" id={bodyId}>
          <ErrorBoundary level="dialog">{children}</ErrorBoundary>
        </div>
        {footer && (
          <footer className="modal-footer" onClickCapture={onFooterClick}>
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

/**
 * Demande de sortie d'un formulaire modifié (UI-02) : « Continuer la saisie » (choix par défaut, focus et Échap),
 * « Abandonner les modifications », et « Enregistrer et fermer » seulement quand l'enregistrement est proposé
 * (formulaire valide). Empilée au-dessus du formulaire : Échap et le fond n'annulent qu'elle.
 */
export function ConfirmClose({
  onContinue,
  onDiscard,
  onSave,
  busy,
  saveLabel = 'Enregistrer et fermer',
  discardLabel = 'Abandonner les modifications',
  message = 'Des modifications ne sont pas enregistrées. Que souhaitez-vous faire ?',
  isLost = false,
}: {
  /** Rester dans le formulaire, rien n'est perdu. */
  onContinue: () => void;
  /** Fermer sans enregistrer : la saisie est perdue, jamais sauvegardée au passage. */
  onDiscard: () => void;
  /** « Enregistrer et fermer » : proposé seulement si le formulaire est valide. */
  onSave?: (() => void) | undefined;
  busy?: boolean | undefined;
  saveLabel?: string | undefined;
  discardLabel?: string | undefined;
  message?: string | undefined;
  /** La fiche n'est plus modifiable : y revenir ne sert qu'à copier sa saisie, « Continuer la saisie » serait faux. */
  isLost?: boolean | undefined;
}) {
  return (
    <Modal
      title="Quitter sans enregistrer ?"
      onClose={busy ? () => undefined : onContinue}
      footer={
        <>
          <Button disabled={busy} onClick={onContinue} data-autofocus>
            {isLost ? 'Revenir à la fiche' : 'Continuer la saisie'}
          </Button>
          <Button variant="danger" disabled={busy} onClick={onDiscard}>
            {isLost ? 'Fermer sans enregistrer' : discardLabel}
          </Button>
          {onSave && (
            <Button variant="primary" disabled={busy} onClick={onSave}>
              {saveLabel}
            </Button>
          )}
        </>
      }
    >
      <p data-modal-message>{message}</p>
    </Modal>
  );
}

/** Touche de déplacement entre onglets (référence W3C APG tabs, activation manuelle). */
export type TabNavKey = 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End';

const TAB_NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

/** Onglet suivant après une touche de déplacement : boucle aux extrémités, repli sur le premier si l'onglet courant a disparu. */
export function nextTabKey<K extends string>(keys: readonly K[], current: K | null, key: TabNavKey): K | null {
  if (keys.length === 0) return null;
  if (key === 'Home') return keys[0]!;
  if (key === 'End') return keys[keys.length - 1]!;
  const i = current === null ? -1 : keys.indexOf(current);
  if (i < 0) return keys[0]!;
  return keys[(i + (key === 'ArrowRight' ? 1 : -1) + keys.length) % keys.length]!;
}

/**
 * Navigation clavier d'une liste d'onglets (UI-04) : un seul onglet dans la séquence Tab — celui qui a le focus,
 * sinon l'actif (roving tabindex ; un onglet disparu ou un actif changé dehors replie sur l'actif, puis le premier).
 * Flèches G/D pour déplacer le focus, Début/Fin aux bornes ; Entrée/Espace activent (comportement du bouton).
 */
export function useTabNav<K extends string>(keys: readonly K[], active: K, base: string) {
  const listRef = useRef<HTMLDivElement>(null);
  // L'onglet déplaçable est mémorisé avec l'actif du moment : tout changement d'actif rebase la séquence sur lui.
  const [focusKey, setFocusKey] = useState<{ for: K; key: K } | null>(null);
  const focusable = (focusKey && focusKey.for === active && keys.includes(focusKey.key) ? focusKey.key : keys.includes(active) ? active : keys[0]) ?? null;
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!TAB_NAV_KEYS.has(e.key)) return;
    const from = (e.target as HTMLElement).dataset.tab ?? focusable;
    const next = nextTabKey(keys, from as K | null, e.key as TabNavKey);
    if (next === null) return;
    e.preventDefault();
    setFocusKey({ for: active, key: next });
    listRef.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  };
  return {
    listRef,
    focusable,
    onKeyDown,
    tabProps: (key: K) => ({
      id: `${base}-tab-${key}`,
      'data-tab': key,
      role: 'tab' as const,
      type: 'button' as const,
      tabIndex: key === focusable ? 0 : -1,
      'aria-selected': key === active,
      onFocus: () => setFocusKey({ for: active, key }),
    }),
  };
}

/** Panneau associé à la liste d'onglets : un seul (`id` unique référencé par tous les onglets), nommé par l'onglet actif. */
export function TabPanel({ base, labelledBy, className, children }: { base: string; labelledBy: string; className?: string | undefined; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`${base}-panel`} aria-labelledby={labelledBy} tabIndex={0} className={className}>
      {children}
    </div>
  );
}

export function Tabs<K extends string>({
  tabs,
  active,
  onChange,
  label,
  panelClassName,
  children,
}: {
  tabs: { key: K; label: string }[];
  active: K;
  onChange: (key: K) => void;
  label: string;
  /** Classe du panneau rendu quand `children` est fourni (ex. `tab-panel`). */
  panelClassName?: string | undefined;
  /** Contenu du panneau de l'onglet actif ; quand il est fourni, onglet et panneau sont reliés par leurs identifiants. */
  children?: ReactNode;
}) {
  const base = useId();
  const keys = tabs.map((t) => t.key);
  const nav = useTabNav(keys, active, base);
  const labelledBy = `${base}-tab-${keys.includes(active) ? active : keys[0]}`;
  return (
    <>
      <div className="tabs" role="tablist" aria-label={label} onKeyDown={nav.onKeyDown} ref={nav.listRef}>
        {tabs.map((t) => (
          <button
            key={t.key}
            {...nav.tabProps(t.key)}
            aria-controls={children !== undefined ? `${base}-panel` : undefined}
            className={t.key === active ? 'tab active' : 'tab'}
            onClick={() => onChange(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {children !== undefined && (
        <TabPanel base={base} labelledBy={labelledBy} className={panelClassName}>
          {children}
        </TabPanel>
      )}
    </>
  );
}

/**
 * Onglets regroupés sous des intitulés visibles, sans défilement horizontal : une seule liste d'onglets qui passe
 * à la ligne si nécessaire ; les intitulés de groupe sont décoratifs (le nom de chaque onglet reste explicite).
 * Les groupes vides ne sont pas affichés. Même navigation clavier que `Tabs` (UI-04).
 */
export function TabGroups<K extends string>({
  groups,
  active,
  onChange,
  label,
  panelClassName,
  children,
}: {
  groups: { key: string; label: string; tabs: { key: K; label: string }[] }[];
  active: K;
  onChange: (key: K) => void;
  label: string;
  panelClassName?: string | undefined;
  children?: ReactNode;
}) {
  const base = useId();
  const keys = groups.flatMap((g) => g.tabs.map((t) => t.key));
  const nav = useTabNav(keys, active, base);
  const labelledBy = `${base}-tab-${keys.includes(active) ? active : keys[0]}`;
  return (
    <>
      <div className="tabs tab-groups" role="tablist" aria-label={label} onKeyDown={nav.onKeyDown} ref={nav.listRef}>
        {groups
          .filter((g) => g.tabs.length > 0)
          .map((g, i) => (
            // Un groupe passe à la ligne d'un seul tenant, jamais un onglet seul (UXI-20).
            <span key={g.key} role="presentation" className={i === 0 ? 'tab-group' : 'tab-group tab-group-next'}>
              <span className="tab-group-label" data-group={g.key} aria-hidden="true">
                {g.label}
              </span>
              {g.tabs.map((t) => (
                <button
                  key={t.key}
                  {...nav.tabProps(t.key)}
                  aria-controls={children !== undefined ? `${base}-panel` : undefined}
                  className={t.key === active ? 'tab active' : 'tab'}
                  onClick={() => onChange(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </span>
          ))}
      </div>
      {children !== undefined && (
        <TabPanel base={base} labelledBy={labelledBy} className={panelClassName}>
          {children}
        </TabPanel>
      )}
    </>
  );
}

/** Encart du tableau de bord d'un projet (noyau et modules, `FeatureModule.cockpitCards`). */
export function DashboardCard({
  title,
  sign,
  count,
  tone,
  children,
  testId,
  empty = false,
}: {
  title: string;
  /** Signe devant le titre (décor : le titre dit tout). */
  sign?: Parameters<typeof Sign>[0]['kind'] | undefined;
  count?: number | undefined;
  tone?: 'danger' | 'warning' | undefined;
  children: ReactNode;
  testId: string;
  /**
   * Audit de simplicité (17/12/2026, S3, « rien de vide ») : encart sans rien à montrer, masqué à l'écran. Il reste dans la
   * page (`hidden`), à sa place : l'export du tableau de bord reprend toujours les mêmes encarts, dans le même ordre (BAO-16).
   */
  empty?: boolean;
}) {
  return (
    <section className={`card cockpit-card ${tone ? `cockpit-${tone}` : ''}`} aria-labelledby={`${testId}-title`} data-cockpit={testId} hidden={empty || undefined}>
      <h2 id={`${testId}-title`}>
        {sign && <Sign kind={sign} />}
        {title}
        {count !== undefined && <span className="cockpit-count">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

export { formatDateTime } from './dates';
