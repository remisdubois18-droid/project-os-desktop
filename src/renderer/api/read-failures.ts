/**
 * Lectures en échec que leur écran ne dit pas (reste de RCI-03, audit du 21/12/2026). `useQuery` signale ici toute lecture en échec
 * dont personne n'a consulté l'erreur (`error`, `status`) ; l'encart de la zone la plus proche (page, onglet, fenêtre) le dit une
 * seule fois, avec « Réessayer » pour toutes (`components/read-failures.tsx`). Un écran qui lit `error` montre lui-même l'échec :
 * sa lecture ne s'ajoute pas à l'encart. Un espace qui se ferme (`WORKSPACE_NOT_OPEN`) n'est pas un échec à dire : l'écran s'en va.
 */
import { createContext, useContext, useEffect, useRef } from 'react';
import type { ApiError } from './client';

/** Lectures qui ont échoué avec chaque erreur : ce que « Réessayer » refait dans le bandeau d'un écran (`ErrorBanner`). */
const readsOf = new WeakMap<ApiError, Set<() => void>>();
export function rememberFailedRead(error: ApiError, retry: () => void): void {
  readsOf.set(error, (readsOf.get(error) ?? new Set()).add(retry));
}
/** Refait les lectures arrêtées par cette erreur ; `null` : l'erreur ne vient pas d'une lecture (geste refusé, saisie). */
export function retryOf(error: object): (() => void) | null {
  const reads = readsOf.get(error as ApiError);
  return reads
    ? () => {
        for (const retry of reads) retry();
      }
    : null;
}

export interface ReadFailure {
  /** Lecture concernée : un objet par appel de `useQuery`, le même d'un échec à l'autre. */
  source: object;
  error: ApiError;
  retry: () => void;
}

/** Zone d'affichage : les lectures en échec de ses écrans, que son encart affiche. */
export class ReadScope {
  /** Faux une fois la zone quittée : ses lectures reviennent à la zone qui l'entoure. */
  private open = true;
  private list: readonly ReadFailure[] = [];
  private readonly listeners = new Set<() => void>();
  /** Lectures signalées ici, avec ce qu'il faut refaire si la zone se ferme avant elles. */
  private readonly reporters = new Map<object, () => void>();
  /** Fenêtre qui affiche l'encart de cette zone à sa place (voir `awaitsDialog`). */
  private host: ReadScope | null = null;

  /**
   * `awaitsDialog` : zone posée autour d'une fenêtre pas encore ouverte (fiche en cours de lecture). La première fenêtre ouverte
   * dedans affiche son encart, qui serait sinon dans la page, derrière elle.
   */
  constructor(readonly awaitsDialog = false) {}

  readonly dialog = (): ReadScope | null => this.host;
  /** Une fenêtre s'ouvre dans la zone ; rend de quoi rendre l'encart à la zone quand elle se ferme. */
  hostIn(dialog: ReadScope): () => void {
    if (!this.awaitsDialog || this.host) return () => undefined;
    this.host = dialog;
    this.tell();
    return () => {
      this.host = null;
      this.tell();
    };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly failures = (): readonly ReadFailure[] => this.list;
  get isOpen(): boolean {
    return this.open;
  }

  /** Signale un échec (ou son remplacement par un plus récent). `onClose` : la zone se ferme avant la lecture. */
  report(failure: ReadFailure, onClose: () => void): void {
    this.reporters.set(failure.source, onClose);
    const at = this.list.findIndex((f) => f.source === failure.source);
    if (at >= 0 && this.list[at]!.error === failure.error) return;
    this.change(at < 0 ? [...this.list, failure] : this.list.with(at, failure));
  }

  withdraw(source: object): void {
    this.reporters.delete(source);
    if (this.list.some((f) => f.source === source)) this.change(this.list.filter((f) => f.source !== source));
  }

  enter(): void {
    this.open = true;
  }
  leave(): void {
    this.open = false;
    const moving = [...this.reporters.values()];
    this.reporters.clear();
    this.change([]);
    // Après l'effacement des composants fermés avec la zone : seules les lectures encore à l'écran changent de zone.
    if (moving.length > 0)
      setTimeout(() => {
        for (const move of moving) move();
      }, 50);
  }

  private change(next: readonly ReadFailure[]): void {
    if (next.length === 0 && this.list.length === 0) return;
    this.list = next;
    this.tell();
  }
  private tell(): void {
    for (const l of [...this.listeners]) l();
  }
}

export const ReadScopeContext = createContext<ReadScope | null>(null);

/**
 * Fenêtre en train de s'ouvrir. Un composant qui rend une fenêtre appelle `useQuery` au-dessus d'elle : sans ce repère, son échec
 * s'afficherait dans la page, derrière la fenêtre. Posé avant les effets du même affichage, retiré juste après eux.
 */
let opening: ReadScope | null = null;
export function dialogOpening(scope: ReadScope): void {
  opening = scope;
}
export function dialogOpened(scope: ReadScope): void {
  queueMicrotask(() => {
    if (opening === scope) opening = null;
  });
}

/**
 * Signalement d'une lecture (appelé par `useQuery`). Rend `shown`, à appeler quand l'écran consulte l'erreur pour la montrer. Vaut
 * pour l'affichage en cours : un écran qui ne la montre plus (autre vue du même composant) la rend à l'encart.
 */
export function useReportedFailure(error: ApiError | null, loading: boolean, retry: () => void): () => void {
  const around = useContext(ReadScopeContext);
  const own = useRef({ source: {}, shown: false, gone: false, dialog: null as ReadScope | null, at: null as ReadScope | null }).current;
  own.shown = false;

  useEffect(() => {
    own.dialog = opening;
    own.gone = false;
    return () => {
      own.gone = true;
      own.at?.withdraw(own.source);
      own.at = null;
    };
  }, [own]);

  // À chaque affichage : les composants enfants, qui peuvent consulter l'erreur, sont déjà passés.
  useEffect(() => {
    const place = (): void => {
      if (own.gone) return;
      const silent = error !== null && error.code !== 'WORKSPACE_NOT_OPEN' && !own.shown;
      // Relecture en cours : l'écran montre souvent « Chargement… » avant de regarder l'erreur ; rien de nouveau n'est signalé.
      if (silent && loading && !own.at) return;
      const target = silent ? (own.dialog?.isOpen ? own.dialog : around) : null;
      if (own.at && own.at !== target) own.at.withdraw(own.source);
      own.at = target;
      if (target && error) target.report({ source: own.source, error, retry }, place);
    };
    place();
  });

  return () => {
    if (own.shown) return;
    own.shown = true;
    // Consultée par un enfant affiché seul, plus tard : le retrait attend la fin de cet affichage.
    if (own.at)
      queueMicrotask(() => {
        if (!own.shown) return;
        own.at?.withdraw(own.source);
        own.at = null;
      });
  };
}
