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
import { calendarFor, calendarsOf, type ResolvedCalendar } from '../../core/domain/workcal-resolve';
import { decisionFor, type Decision } from '../components/permissions';
import { call, callFor } from './client';
import { useQuery, type QueryState } from './hooks';

export interface WorkcalView {
  state: WorkcalState;
  /** Le compte courant peut-il écrire les jours de l'équipe ? (administrateur seul en équipe ; la personne seule en mode individuel.) */
  canEditTeam: boolean;
  /** Droit décidé et compte pour lequel il l'a été : l'écriture qui en découle passe par `callFor`. */
  decision: Decision;
  /** Calendrier résolu pour un nom (personne → projet porté → équipe → départ), l'origine rendue. */
  calendarOf(name: string | null | undefined): ResolvedCalendar;
}

/** Lit l'état des jours de travail puis le droit d'écrire (dans cet ordre, sans trace). */
export async function loadWorkcal(): Promise<WorkcalView> {
  const state = await call('workcal.get');
  const decision = await decisionFor('workcal.setTeam');
  const calendars = calendarsOf(state);
  return { state, canEditTeam: decision.permission === 'yes', decision, calendarOf: (name) => calendarFor(name, calendars) };
}

/** Écrit les jours de l'équipe (valeurs absolues) sous le compte de la décision. `FORBIDDEN` si le droit a changé depuis la lecture. */
export async function saveTeamDays(view: Pick<WorkcalView, 'decision'>, params: ApiParams<'workcal.setTeam'>): Promise<WorkcalState> {
  return callFor(view.decision.account, 'workcal.setTeam', params);
}

/** Chargement avec rafraîchissement après un changement des jours de travail ou des droits. */
export function useWorkcal(): QueryState<WorkcalView> {
  return useQuery(loadWorkcal, [], (notices) => notices.some((n) => n.action.startsWith('workcal.') || n.entityKind.startsWith('access')));
}
