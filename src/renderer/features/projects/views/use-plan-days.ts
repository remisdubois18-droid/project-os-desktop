/**
 * Lecture des jours de travail du Planning (CAL-h, D-132 (2), D-136 Q1 et Q2 (1), D-121, D-170, D-175). Deux lectures, dans cet ordre, jamais un appel pour voir :
 *  1. les jours de l'**équipe** (en-tête et colonnes) : le droit est lu sans trace (`decisionFor('workcal.get')`, toujours permise), puis `loadCalendarsFor` sous le compte
 *     décidé, **pour ce projet** (reprise H1, ORCH : un projet emprunté compte avec les jours portés par le prêt ; copie illisible : jours non lus) ;
 *  2. les jours de la **personne responsable** de chaque élément (hachures des barres) : le droit est lu sans trace (`decisionFor('planning.workdays', projectId)`), puis
 *     l'appel part par `callFor` sous le compte décidé. **« Oui » seulement : appel.** « Selon l'élément » vaut « non » pour cette méthode à cible projet (comme
 *     `callIfAllowed`, `readDueRights` et le pilotage) : aucun appel, donc aucun refus inscrit au Journal à chaque affichage, aucune hachure, une phrase le dit.
 * L'écran ne calcule jamais les jours d'une personne : les hachures viennent de la seule réponse du serveur. Un échec ne lève jamais.
 * Hors de l'échelle « par jour », le composant ne demande la lecture que pour le signal des jalons ponctuels, sur la fenêtre du premier
 * au dernier jalon dessiné (jalon-ferme, CH-390) ; jamais pour une fenêtre de plus de 1 200 jours.
 */
import type { PlanningDays } from '../../../../core/contracts/api/planning';
import { dayNumber, isIsoDate } from '../../../../core/domain/dates';
import { PLANNING_MAX_DAYS } from '../../../../core/domain/workday-spans';
import { calendarFor, type ResolvedCalendar } from '../../../../core/domain/workcal-resolve';
import { callFor } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { loadCalendarsFor } from '../../../api/workcal';
import { decisionFor } from '../../../components/permissions';

export interface PlanDays {
  /** Jours de l'équipe (en-tête et colonnes) ; `null` : non lus, rien n'est grisé. */
  team: ResolvedCalendar | null;
  /** Jours des responsables : `idle` (rien demandé), `ready`, `denied` (droit « non » ou « selon l'élément »), `failed`. */
  persons: 'idle' | 'ready' | 'denied' | 'failed';
  response: PlanningDays | null;
}

const IDLE: PlanDays = { team: null, persons: 'idle', response: null };

export interface PlanDaysArgs {
  projectId: string;
  viewKey: string;
  /** Fenêtre dessinée, en jours locaux (AAAA-MM-JJ). */
  from: string;
  to: string;
}

export async function loadPlanDays(a: PlanDaysArgs): Promise<PlanDays> {
  if (!isIsoDate(a.from) || !isIsoDate(a.to)) return IDLE;
  const span = dayNumber(a.to) - dayNumber(a.from) + 1;
  if (span < 1 || span > PLANNING_MAX_DAYS) return IDLE;
  let team: ResolvedCalendar;
  try {
    const get = await decisionFor('workcal.get');
    if (get.permission !== 'yes') return IDLE;
    team = calendarFor(null, await loadCalendarsFor(get.account, a.projectId), { asOf: a.from });
  } catch {
    return IDLE;
  }
  try {
    const decision = await decisionFor('planning.workdays', a.projectId);
    if (decision.permission !== 'yes') return { team, persons: 'denied', response: null };
    const response = await callFor(decision.account, 'planning.workdays', { projectId: a.projectId, viewKey: a.viewKey, from: a.from, to: a.to });
    return { team, persons: 'ready', response };
  } catch {
    return { team, persons: 'failed', response: null };
  }
}

/**
 * Jours de l'équipe seuls, pour les écarts des Références (CAL-h, UC-19) : le droit est lu sans trace (`decisionFor('workcal.get')`), puis `loadCalendarsFor` sous le compte
 * décidé, pour ce projet (reprise H1). `null` : non lus (refus, échec, copie illisible), l'écran garde alors les jours du calendrier et le dit.
 */
export async function loadTeamCalendar(projectId: string): Promise<ResolvedCalendar | null> {
  try {
    const get = await decisionFor('workcal.get');
    if (get.permission !== 'yes') return null;
    return calendarFor(null, await loadCalendarsFor(get.account, projectId));
  } catch {
    return null;
  }
}

/** Relecture sur les jours de travail (`workcal.*`), les droits (`access*`) et toute écriture du projet. */
export const planRefresh =
  (projectId: string) =>
  (notices: readonly { action: string; entityKind: string; projectId: string | null }[]): boolean =>
    notices.some((n) => n.action.startsWith('workcal.') || n.entityKind.startsWith('access') || n.projectId === projectId);

/**
 * Jours lus pour la fenêtre demandée par le composant (la fenêtre dessinée à l'échelle « par jour », celle des jalons ponctuels dessinés
 * aux autres échelles) ; `null` tant qu'ils ne sont pas lus, et quand la lecture n'est pas demandée (`enabled` faux).
 */
export function usePlanDays(a: PlanDaysArgs & { enabled: boolean }): PlanDays | null {
  const q = useQuery(() => (a.enabled ? loadPlanDays(a) : Promise.resolve(null)), [a.enabled, a.projectId, a.viewKey, a.from, a.to], planRefresh(a.projectId));
  return a.enabled ? (q.data ?? null) : null;
}
