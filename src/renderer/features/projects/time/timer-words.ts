/** Ce que l'application propose et dit d'un minuteur en cours (D-562) : une seule fois pour tous les écrans. Fonctions pures. */
import { MINUTES_MAX, minutesText } from '../../../../core/domain/quick-add';
import type { RunningTimer, TimerBlock } from '../../../../core/contracts/api/myday';
import { elapsedMinutes, unitKind } from '../../../../core/timesheets/convert';

/** Une journée comptée plus longue que ceci vient sans doute d'un minuteur oublié. */
const LONG_MINUTES = 10 * 60;

/** Durée préremplie à l'arrêt, et le conseil qui va avec ; jamais une valeur que la fenêtre refuserait. `unit` nulle : pas encore lue. */
export function timerStart(minutes: number, unit: string | null): { text: string; advice: string | null } {
  const ran = `Le minuteur tourne depuis ${minutesText(minutes)}.`;
  if (unit !== null && unitKind(unit) === null) return { text: '', advice: `${ran} Ce projet compte en « ${unit} » : écrivez le nombre à ajouter.` };
  if (minutes > MINUTES_MAX) return { text: '', advice: `${ran} Écrivez le temps vraiment passé, 24 heures au plus.` };
  return { text: minutesText(minutes), advice: minutes >= LONG_MINUTES ? `${ran} L’avez-vous oublié ? Corrigez la durée avant d’enregistrer.` : null };
}

const BLOCKED: Record<TimerBlock, { where: string; keep: string }> = {
  'item-trashed': { where: 'dans la corbeille', keep: 'Cet élément est dans la corbeille. Pour garder ce temps, restaurez-le d’abord.' },
  'project-trashed': { where: 'projet dans la corbeille', keep: 'Son projet est dans la corbeille. Pour garder ce temps, restaurez d’abord le projet.' },
  'project-closed': { where: 'projet clôturé ou archivé', keep: 'Son projet est clôturé ou archivé. Pour garder ce temps, rouvrez d’abord le projet.' },
};
export const blockedWhere = (t: RunningTimer): string | null => (t.blocked ? BLOCKED[t.blocked].where : null);

const runs = (t: RunningTimer, now: number): string => `Le minuteur tourne sur ${t.ref} « ${t.title} » depuis ${minutesText(elapsedMinutes(t.startedAt, now))}.`;

/** Question d'arrêt d'un minuteur dont le temps ne s'enregistre plus. */
export const blockedStopText = (t: RunningTimer, block: TimerBlock, now: number): string => `${runs(t, now)}\n\n${BLOCKED[block].keep}`;

/** Ce qu'un geste atteint : des éléments, ou tout un projet. */
export type TimerScope = { itemIds: readonly string[] } | { projectId: string };
const reaches = (scope: TimerScope, t: RunningTimer): boolean => ('projectId' in scope ? t.projectId === scope.projectId : scope.itemIds.includes(t.itemId));

/**
 * Ce qu'une question doit dire du minuteur avant un geste ; `null` : rien à dire. `once` : ce que le geste aura fait (« le projet
 * clôturé »). Sans `once`, le geste efface l'élément pour de bon, et le minuteur avec lui.
 */
export function timerBefore(t: RunningTimer | null, scope: TimerScope, now: number, once?: string): string | null {
  if (!t || !reaches(scope, t)) return null;
  if (once === undefined) return `${runs(t, now)} Ce temps sera perdu.${t.blocked ? ` ${BLOCKED[t.blocked].keep}` : ''}`;
  // Déjà impossible à enregistrer : ce geste n'y change rien, et le bandeau reste.
  return t.blocked ? null : `${runs(t, now)} Une fois ${once}, ce temps ne pourra plus être enregistré.`;
}
