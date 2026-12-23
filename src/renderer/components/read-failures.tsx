/**
 * Encart commun des lectures en échec (reste de RCI-03, audit du 21/12/2026) : « Une partie de cet écran n'a pas pu être chargée »,
 * une seule fois par zone, avec « Réessayer » pour toutes les lectures que leur écran ne dit pas lui-même (`api/read-failures.ts`).
 * Zones : chaque barrière d'erreur (`error-boundary.tsx` : écran, onglet d'un projet, fenêtre de dialogue, application) et le cadre
 * de l'Espace de travail (`App.tsx`).
 *
 * Volontairement sans les composants de `ui.tsx` : `Modal` y importe cette zone.
 */
import { useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ReadScope, ReadScopeContext, dialogOpened, dialogOpening, type ReadFailure } from '../api/read-failures';
import { StatusIcon } from './icons';

export const READ_FAILURES_TITLE = 'Une partie de cet écran n’a pas pu être chargée.';
export const READ_FAILURES_HINT = 'Une liste vide ou une valeur absente ici ne veut pas dire qu’il n’y a rien.';

/** Raisons différentes, dans l'ordre, trois au plus. */
export function failureReasons(failures: readonly ReadFailure[]): string[] {
  return [...new Set(failures.map((f) => f.error.message))].slice(0, 3);
}

/** L'encart de la zone ; rien tant qu'aucune lecture n'est en échec. */
export function ReadFailures() {
  const scope = useContext(ReadScopeContext);
  return scope && <ScopeFailures scope={scope} host={null} />;
}

/** `host` : fenêtre qui affiche l'encart d'une zone qui l'attendait ; `null` : l'encart est dans sa propre zone. */
function ScopeFailures({ scope, host }: { scope: ReadScope; host: ReadScope | null }) {
  const failures = useSyncExternalStore(scope.subscribe, scope.failures, scope.failures);
  const dialog = useSyncExternalStore(scope.subscribe, scope.dialog, scope.dialog);
  return failures.length > 0 && dialog === host ? <FailuresBanner failures={failures} /> : null;
}

export function FailuresBanner({ failures }: { failures: readonly ReadFailure[] }) {
  /** Échecs affichés au moment de « Réessayer » : le nouvel essai dure tant que l'un d'eux n'a pas reçu sa réponse. */
  const [retried, setRetried] = useState<readonly ReadFailure[]>([]);
  const retrying = failures.some((f) => retried.some((r) => r.source === f.source && r.error === f.error));
  const box = useRef<HTMLDivElement>(null);

  // L'encart disparaît avec son bouton : le focus qu'il portait va à la zone, jamais au début de la page. Sinon, il ne bouge pas.
  useLayoutEffect(() => {
    const el = box.current!;
    const zone = el.parentElement?.closest<HTMLElement>('[tabindex="-1"], main');
    return () => {
      if (!zone || !el.contains(document.activeElement)) return;
      // Zone principale : focalisable le temps du saut seulement, comme par le lien d'évitement (`WorkspaceLayout`).
      if (!zone.hasAttribute('tabindex')) {
        zone.setAttribute('tabindex', '-1');
        zone.addEventListener('blur', () => zone.removeAttribute('tabindex'), { once: true });
      }
      zone.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="banner banner-error" data-read-failures={failures.length} ref={box}>
      <StatusIcon kind="error" />
      {/* Seule la phrase est annoncée : elle ne change pas quand l'écran se relit et échoue de nouveau. */}
      <strong role="alert">{READ_FAILURES_TITLE}</strong>
      <div className="small">{READ_FAILURES_HINT}</div>
      {failureReasons(failures).map((reason) => (
        <div className="small" key={reason}>
          {reason}
        </div>
      ))}
      <p>
        {/* `aria-disabled` et non `disabled` : le bouton garde le focus pendant l'essai. */}
        <button
          type="button"
          className="btn btn-default btn-sm"
          aria-disabled={retrying}
          onClick={() => {
            if (retrying) return;
            setRetried(failures);
            for (const f of failures) f.retry();
          }}
        >
          Réessayer
        </button>
        <span className="small" role="status">
          {retrying ? ' Nouvel essai en cours…' : ''}
        </span>
      </p>
    </div>
  );
}

/** Zone et son encart, en tête du contenu. `awaitsDialog` : zone posée autour d'une fenêtre (voir `ReadScope`). */
export function ReadZone({ awaitsDialog = false, children }: { awaitsDialog?: boolean; children: ReactNode }) {
  const [scope] = useState(() => new ReadScope(awaitsDialog));
  useScopeLife(scope);
  return (
    <ReadScopeContext.Provider value={scope}>
      <ReadFailures />
      {children}
    </ReadScopeContext.Provider>
  );
}

/** Zone d'une fenêtre : reçoit aussi les lectures du composant qui l'ouvre (`dialogOpening`) ou de la zone qui l'attendait. */
export function DialogReadZone({ children }: { children: ReactNode }) {
  const around = useContext(ReadScopeContext);
  const [scope] = useState(() => new ReadScope());
  useScopeLife(scope);
  useLayoutEffect(() => dialogOpening(scope), [scope]);
  useLayoutEffect(() => around?.hostIn(scope), [around, scope]);
  useEffect(() => dialogOpened(scope), [scope]);
  return (
    <ReadScopeContext.Provider value={scope}>
      {around && <ScopeFailures scope={around} host={scope} />}
      <ReadFailures />
      {children}
    </ReadScopeContext.Provider>
  );
}

/** Zone dont l'encart est placé ailleurs par `ReadFailures` (cadre de l'Espace de travail : l'encart est dans la zone principale). */
export function ReadZoneAround({ children }: { children: ReactNode }) {
  const [scope] = useState(() => new ReadScope());
  useScopeLife(scope);
  return <ReadScopeContext.Provider value={scope}>{children}</ReadScopeContext.Provider>;
}

function useScopeLife(scope: ReadScope): void {
  useLayoutEffect(() => {
    scope.enter();
    return () => scope.leave();
  }, [scope]);
}
