/**
 * Validation des temps (BAO-4, relance D-264 étape R-c) — aides pures de l'écran, sans appel ni horloge : libellés des états, jours
 * verrouillés de la grille, phrase d'une période refusée. Le serveur décide tout (états, verrou).
 */
import type { TimesheetWeek } from '../../../core/contracts/api/timesheets';
import { formatDateFr } from '../../../core/domain/dates';
import { lockMessage, type ReviewState } from '../../../core/timesheets';

const STATE_LABELS: Record<ReviewState, string> = { open: 'ouverte', to_review: 'à viser', approved: 'visée', refused: 'refusée' };

/** État d'une (personne, période) en toutes lettres. */
export function reviewStateLabel(state: ReviewState): string {
  return STATE_LABELS[state];
}

/** « du 01/11/2026 au 30/11/2026 ». */
export function periodText(p: { start: string; end: string }): string {
  return `du ${formatDateFr(p.start)} au ${formatDateFr(p.end)}`;
}

/** Jours verrouillés de la semaine affichée et la phrase de chacun (« Période visée le … par … : demandez le retrait du visa. »). */
export function lockedDays(review: TimesheetWeek['review']): ReadonlyMap<string, string> {
  return new Map((review?.locks ?? []).map((l) => [l.day, lockMessage(l.approvedAt, l.approvedBy)]));
}

/** Phrase d'une période refusée : le motif, et ce qu'il faut faire. `other` : nom de la personne quand la feuille n'est pas la sienne. */
export function refusalText(r: { start: string; end: string; reason: string }, other: string | null): string {
  const whose = other === null ? 'Vos temps' : `Les temps de ${other}`;
  if (r.reason === '') return `${whose} ${periodText(r)} ont été refusés.`;
  return `${whose} ${periodText(r)} ont été refusés : « ${r.reason} ». Corrigez-les : la période repassera « à viser ».`;
}
