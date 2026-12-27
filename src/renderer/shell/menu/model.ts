/**
 * Modèle du menu (chantier U, lot U3 ; D-348, cinq espaces) : entrées propres au cadre de l'espace, route de chaque entrée,
 * espace de chaque écran.
 */
import { SHELL_KEYS } from '../../../core/ui/templates';
import { entryToReopen, spaceOfEntry, type SpaceKey } from '../../../core/ui/spaces';
import { maySpaceExit } from '../../components/before-close';
import type { LeaveGuard, Route } from '../navigation';

/** Entrées du cadre de l'espace, avec leur libellé et leur écran. */
export const SHELL_ENTRIES: { key: string; label: string; route: Route }[] = [
  { key: SHELL_KEYS.myWork, label: 'Mon travail', route: { kind: 'my-work' } },
  { key: SHELL_KEYS.projects, label: 'Projets', route: { kind: 'projects' } },
  { key: SHELL_KEYS.meetings, label: 'Réunions', route: { kind: 'meetings' } },
  { key: SHELL_KEYS.help, label: 'Aide', route: { kind: 'help' } },
];

/** Route d'une entrée du menu (entrée du cadre ou rubrique d'un module). */
export function routeOf(key: string): Route {
  return SHELL_ENTRIES.find((e) => e.key === key)?.route ?? { kind: 'section', key };
}

/** Clé de l'entrée du menu correspondant à l'écran affiché (pour la marquer « active ») ; `null` dans l'espace « Projet ». */
export function keyOfRoute(route: Route): string | null {
  switch (route.kind) {
    case 'my-work':
      return SHELL_KEYS.myWork;
    case 'projects':
      return SHELL_KEYS.projects;
    case 'project':
    case 'project-choice':
      return null;
    case 'meetings':
      return SHELL_KEYS.meetings;
    case 'help':
      return SHELL_KEYS.help;
    case 'section':
      return route.key;
  }
}

/**
 * Espace d'un écran (D-348). Un projet ouvert, ou le choix d'un projet, est dans « Projet » ; « Aide » n'appartient à aucun
 * espace : `null` (l'espace d'où l'on vient reste marqué par l'appelant).
 */
export function spaceOfRoute(route: Route): SpaceKey | null {
  if (route.kind === 'project' || route.kind === 'project-choice') return 'projet';
  if (route.kind === 'help') return null;
  const key = keyOfRoute(route);
  return key === null ? null : spaceOfEntry(key);
}

/**
 * Écran gardé pour rouvrir un espace (D-348) : l'écran lui-même, sans ce qu'un lien direct y avait ajouté (fiche ouverte,
 * retour à « Mon travail », onglet imposé, ancre) — sinon revenir dans l'espace rejouerait le lien. Le projet se rouvre sur
 * sa dernière rubrique vue (mémoire UI-10).
 */
export function routeToRemember(route: Route): Route {
  if (route.kind === 'project') return { kind: 'project', projectId: route.projectId };
  if (route.kind === 'section') return { kind: 'section', key: entryToReopen(route.key) };
  return route;
}

/**
 * Écran ouvert par le bouton d'une partie : là où on l'a laissée, sauf « Ma journée » (UX-08, D-640), qui mène toujours à « Mon
 * travail », même depuis l'assistant.
 */
export function spaceRoute(space: SpaceKey, remembered: Route | undefined, firstEntry: string | undefined): Route {
  return space === 'journee' ? spaceLandingRoute(space, firstEntry) : (remembered ?? spaceLandingRoute(space, firstEntry));
}

/** Écran d'arrivée d'un espace ouvert pour la première fois : sa première rubrique ; « Projet » : le choix d'un projet. */
export function spaceLandingRoute(space: SpaceKey, firstEntry: string | undefined): Route {
  if (space === 'projet') return { kind: 'project-choice' };
  return firstEntry ? routeOf(firstEntry) : { kind: 'my-work' };
}

/**
 * Vrai si `next` affiche le même écran que `current` (MC73-UB-1) : même entrée du cadre, même rubrique, ou même projet
 * (un autre onglet ou une fiche du même projet ne démonte pas l'écran du projet). La garde de sortie n'est consultée, et
 * retirée, que si l'écran change.
 */
export function sameScreen(current: Route, next: Route): boolean {
  if (current.kind !== next.kind) return false;
  if (current.kind === 'section' && next.kind === 'section') return current.key === next.key;
  if (current.kind === 'project' && next.kind === 'project') return current.projectId === next.projectId;
  return true;
}

/**
 * Décision d'un changement d'écran avec une garde de sortie (MC71-UA-5, MC73-UB-1) : même écran → aller sans consulter
 * ni retirer la garde ; autre écran → consulter la garde ; refus → rester ; accord → aller et retirer la garde.
 */
export async function leaveDecision(current: Route, next: Route, guard: LeaveGuard | null): Promise<{ go: boolean; clearGuard: boolean }> {
  if (sameScreen(current, next)) return { go: true, clearGuard: false };
  if (guard && !(await guard())) return { go: false, clearGuard: false };
  return { go: true, clearGuard: true };
}

/**
 * Navigation gardée du cadre de l'espace (MC71-UA-5, MC73-UB-1, MC74-UC-1, U11-1) : seule logique employée par
 * `WorkspaceLayout` pour changer d'écran, revenir sur la rubrique ouverte et quitter l'espace ; sans React, donc
 * essayée telle quelle. `read` rend l'écran affiché, `write` en change. La garde est celle de l'écran courant.
 */
export interface GuardedNavigator {
  setGuard(guard: LeaveGuard | null): void;
  /**
   * Change d'écran ; faux si la garde a refusé. Même écran : ni consultée ni retirée. La garde peut répondre plus tard
   * (fenêtre de confirmation, W5-1) : rien ne change avant la réponse, et une demande de plus pendant la consultation est
   * ignorée (faux) — une seule fenêtre.
   */
  go(next: Route): Promise<boolean>;
  /** Nouveau clic sur la rubrique ouverte : vrai si la garde accepte (la garde reste, l'écran ne change pas). */
  reselect(): Promise<boolean>;
  /**
   * Quitter l'espace (« Changer d'espace ») : vrai si la garde accepte. La garde reste en place : l'appelant la retire
   * (`setGuard(null)`) seulement après une fermeture réussie ; une fermeture refusée garde l'écran gardé (MC86-U-1).
   */
  leaveWorkspace(): Promise<boolean>;
  /** Vrai dès qu'un changement d'écran a été fait (l'arrivée personnelle n'est alors plus appliquée). */
  readonly navigated: boolean;
}

export function guardedNavigator(read: () => Route, write: (next: Route) => void): GuardedNavigator {
  let guard: LeaveGuard | null = null;
  let navigated = false;
  // Consultation de la garde en cours (fenêtre ouverte) : les demandes qui arrivent entre-temps sont ignorées.
  let consulting = false;
  const consult = async <T,>(run: () => Promise<T>, ignored: T): Promise<T> => {
    if (consulting) return ignored;
    consulting = true;
    try {
      return await run();
    } finally {
      consulting = false;
    }
  };
  return {
    setGuard(g) {
      guard = g;
    },
    go(next) {
      if (sameScreen(read(), next)) {
        navigated = true;
        write(next);
        return Promise.resolve(true);
      }
      return consult(async () => {
        const d = await leaveDecision(read(), next, guard);
        if (!d.go) return false;
        if (d.clearGuard) guard = null;
        navigated = true;
        write(next);
        return true;
      }, false);
    },
    reselect() {
      return consult(async () => !guard || (await guard()), false);
    },
    leaveWorkspace() {
      return consult(async () => !guard || (await guard()), false);
    },
    get navigated() {
      return navigated;
    },
  };
}

/**
 * « Changer d'espace » (U11-1, MC86-U-1, MC88-U-2) : garde consultée d'abord ; refus → rien n'est fermé. Puis la
 * fermeture ; réussie → garde retirée ; échouée → garde gardée et l'erreur est rendue à l'appelant (qui l'affiche).
 */
export async function closeWorkspaceGuarded(
  nav: Pick<GuardedNavigator, 'leaveWorkspace' | 'setGuard'>,
  close: () => Promise<unknown>,
): Promise<{ outcome: 'refused' | 'closed' } | { outcome: 'failed'; error: unknown }> {
  if (!(await nav.leaveWorkspace()) || !(await maySpaceExit())) return { outcome: 'refused' };
  try {
    await close();
  } catch (error) {
    return { outcome: 'failed', error };
  }
  nav.setGuard(null);
  return { outcome: 'closed' };
}
