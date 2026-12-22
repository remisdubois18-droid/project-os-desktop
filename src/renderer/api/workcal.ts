/**
 * **Crochet d'écran unique** des jours de travail (CAL-b, D-142, D-121) : tout écran qui lit ou écrit les jours de travail passe ici, jamais par
 * un appel recopié.
 *
 * Ce crochet ne calcule rien : le calendrier d'une personne est celui de `calendarFor` (`core/domain/workcal-resolve.ts`), jamais refait. Il
 * n'ajoute aucune lecture au tableau de bord. Les écrans de CAL-d à CAL-j l'importent ; aucun écran n'est livré par CAL-b.
 */
import type { ApiParams } from '../../core/contracts/api';
import type { WorkcalState } from '../../core/contracts/api/workcal';
import { calendarsForProject, LentCopyError } from '../../core/domain/workcal-lent';
import { calendarFor, calendarsOf, type ResolvedCalendar, type WorkcalCalendars } from '../../core/domain/workcal-resolve';
import { call } from './client';
import { useQuery, type QueryState } from './hooks';

export interface WorkcalView {
  /** Jours de l'équipe et des personnes. */
  state: WorkcalState;
  /** Calendrier résolu pour un nom (personne → projet porté → équipe → départ), l'origine rendue. */
  calendarOf(name: string | null | undefined): ResolvedCalendar;
}

/** Lit l'état des jours de travail. */
export async function loadWorkcal(): Promise<WorkcalView> {
  const state = await call('workcal.get');
  const calendars = calendarsOf(state);
  return { state, calendarOf: (name) => calendarFor(name, calendars) };
}

/**
 * Écrit les jours d'**une** personne (valeurs absolues).
 */
export async function savePersonDays(params: ApiParams<'workcal.setPerson'>): Promise<WorkcalState> {
  return call('workcal.setPerson', params);
}

/** Écrit les jours de l'équipe (valeurs absolues). */
export async function saveTeamDays(params: ApiParams<'workcal.setTeam'>): Promise<WorkcalState> {
  return call('workcal.setTeam', params);
}

/**
 * Jours de travail lus pour un écran qui compte sans afficher (règles d'échéance, CAL-d). Le
 * serveur refait le compte avec son propre calendrier : ceci ne sert qu'à choisir ce qu'il y a lieu de demander.
 *
 * CAL-i (D-177) : avec `projectId`, un projet que ce poste tient par un prêt se compte avec les jours que le prêt porte (`calendarsForProject`, même règle
 * que le serveur) ; une copie illisible **lève** (`LentCopyError`, « jours non lus »), jamais un repli sur les jours de l'emprunteur. Sans projet, ou projet
 * non tenu par un prêt : les calendriers communs, comme avant. Un seul appel.
 */
export async function loadCalendarsFor(projectId?: string): Promise<WorkcalCalendars> {
  const state = await call('workcal.get');
  return projectId === undefined ? calendarsOf(state) : calendarsForProject(state, projectId);
}

/** Calendriers de chaque projet tenu par un prêt : `null` = copie illisible (« jours non lus »). */
export interface CalendarsByProject {
  /** Les calendriers communs (équipe, personnes). */
  common: WorkcalCalendars;
  /** Un calendrier par projet tenu par un prêt sur ce poste ; absent = jours communs. */
  byProject: ReadonlyMap<string, WorkcalCalendars | null>;
  /** L'état lu, pour afficher les dates portées. */
  state: WorkcalState;
}

/** Un seul appel `workcal.get` : jours communs et jours portés par projet (chargeur des rappels, bandeau de l'emprunteur). */
export async function loadCalendarsByProject(): Promise<CalendarsByProject> {
  const state = await call('workcal.get');
  const byProject = new Map<string, WorkcalCalendars | null>();
  for (const c of state.carried ?? []) {
    try {
      byProject.set(c.projectId, calendarsForProject(state, c.projectId));
    } catch (e) {
      if (!(e instanceof LentCopyError)) throw e;
      byProject.set(c.projectId, null);
    }
  }
  return { common: calendarsOf(state), byProject, state };
}

/** Chargement avec rafraîchissement après un changement des jours de travail. */
export function useWorkcal(): QueryState<WorkcalView> {
  return useQuery(loadWorkcal, [], (notices) => notices.some((n) => n.action.startsWith('workcal.')));
}
