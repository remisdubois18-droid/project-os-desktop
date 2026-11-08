/**
 * **Crochet d'écran unique** des jours de travail (CAL-b, D-142, D-121) : tout écran qui lit ou écrit les jours de travail passe ici, jamais par
 * un appel recopié. Le droit d'écrire est **lu sans trace** (`decisionFor`, jamais un appel pour voir), puis l'écriture part par `callFor` sous le
 * compte de la décision (D-116). La lecture (`workcal.get`) est toujours permise : tout compte voit les jours de l'équipe (Q8).
 *
 * Ce crochet ne calcule rien : le calendrier d'une personne est celui de `calendarFor` (`core/domain/workcal-resolve.ts`), jamais refait. Il
 * n'ajoute aucune lecture au tableau de bord. Les écrans de CAL-d à CAL-j l'importent ; aucun écran n'est livré par CAL-b.
 */
import type { ApiParams } from '../../core/contracts/api';
import type { WorkcalState } from '../../core/contracts/api/workcal';
import { calendarsForProject, LentCopyError } from '../../core/domain/workcal-lent';
import { calendarFor, calendarsOf, type ResolvedCalendar, type WorkcalCalendars } from '../../core/domain/workcal-resolve';
import { decisionFor, type Decision } from '../components/permissions';
import { call, callFor } from './client';
import { useQuery, type QueryState } from './hooks';

export interface WorkcalView {
  /** Jours de l'équipe, et des personnes que ce compte lit (toutes pour qui lit tout l'espace, la sienne seulement sinon : D-136 Q2). */
  state: WorkcalState;
  /** Le compte courant peut-il écrire les jours de l'équipe ? (administrateur seul en équipe ; la personne seule en mode individuel.) */
  canEditTeam: boolean;
  /** Droit décidé et compte pour lequel il l'a été : l'écriture qui en découle passe par `callFor`. */
  decision: Decision;
  /** Décision de `workcal.setPerson` (permise à tout compte au catalogue ; le **service** applique « chacun écrit les siens », D-150). */
  personDecision: Decision;
  /** Calendrier résolu pour un nom (personne → projet porté → équipe → départ), l'origine rendue. */
  calendarOf(name: string | null | undefined): ResolvedCalendar;
}

/** Lit l'état des jours de travail puis le droit d'écrire (dans cet ordre, sans trace). */
export async function loadWorkcal(): Promise<WorkcalView> {
  const state = await call('workcal.get');
  const decision = await decisionFor('workcal.setTeam');
  const personDecision = await decisionFor('workcal.setPerson');
  const calendars = calendarsOf(state);
  return { state, canEditTeam: decision.permission === 'yes', decision, personDecision, calendarOf: (name) => calendarFor(name, calendars) };
}

/**
 * Écrit les jours d'**une** personne (valeurs absolues), sous le compte de la décision : `account` (jours rattachés à ce compte) **ou** `name`
 * (personne sans compte). `FORBIDDEN` si le compte n'est ni la personne ni l'Administrateur (le serveur décide, jamais l'écran).
 */
export async function savePersonDays(view: Pick<WorkcalView, 'personDecision'>, params: ApiParams<'workcal.setPerson'>): Promise<WorkcalState> {
  return callFor(view.personDecision.account, 'workcal.setPerson', params);
}

/** Écrit les jours de l'équipe (valeurs absolues) sous le compte de la décision. `FORBIDDEN` si le droit a changé depuis la lecture. */
export async function saveTeamDays(view: Pick<WorkcalView, 'decision'>, params: ApiParams<'workcal.setTeam'>): Promise<WorkcalState> {
  return callFor(view.decision.account, 'workcal.setTeam', params);
}

/**
 * Jours de travail lus **sous le compte décidé** (`callFor`, D-116/D-121), pour un écran qui compte sans afficher (règles d'échéance, CAL-d). Le
 * serveur refait le compte avec son propre calendrier : ceci ne sert qu'à choisir ce qu'il y a lieu de demander.
 *
 * CAL-i (D-177) : avec `projectId`, un projet que ce poste tient par un prêt se compte avec les jours que le prêt porte (`calendarsForProject`, même règle
 * que le serveur) ; une copie illisible **lève** (`LentCopyError`, « jours non lus »), jamais un repli sur les jours de l'emprunteur. Sans projet, ou projet
 * non tenu par un prêt : les calendriers communs, comme avant. Un seul appel.
 */
export async function loadCalendarsFor(account: Parameters<typeof callFor>[0], projectId?: string): Promise<WorkcalCalendars> {
  const state = await callFor(account, 'workcal.get');
  return projectId === undefined ? calendarsOf(state) : calendarsForProject(state, projectId);
}

/** Calendriers de chaque projet tenu par un prêt : `null` = copie illisible (« jours non lus »). */
export interface CalendarsByProject {
  /** Les calendriers communs (équipe, personnes que ce compte lit). */
  common: WorkcalCalendars;
  /** Un calendrier par projet tenu par un prêt sur ce poste ; absent = jours communs. */
  byProject: ReadonlyMap<string, WorkcalCalendars | null>;
  /** L'état lu, pour afficher les dates portées. */
  state: WorkcalState;
}

/** Un seul appel `workcal.get` sous le compte décidé : jours communs et jours portés par projet (chargeur des rappels, bandeau de l'emprunteur). */
export async function loadCalendarsByProject(account: Parameters<typeof callFor>[0]): Promise<CalendarsByProject> {
  const state = await callFor(account, 'workcal.get');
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

/** Chargement avec rafraîchissement après un changement des jours de travail ou des droits. */
export function useWorkcal(): QueryState<WorkcalView> {
  return useQuery(loadWorkcal, [], (notices) => notices.some((n) => n.action.startsWith('workcal.') || n.entityKind.startsWith('access')));
}
