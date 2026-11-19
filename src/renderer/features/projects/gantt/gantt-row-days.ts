/**
 * Jours de travail de chaque ligne du Gantt (BAO-3, relance 1 ; réponse du propriétaire du 2026-11-18, D-256 : « Ceux de la personne en charge il faut
 * que sa reste le plus près de la réalité »). Aucune lecture nouvelle (CH-12) : les jours d'une personne viennent de `loadDueDays`
 * (`views/use-automations.ts`), qui rend `dueDaysFrom` (`views/automation-run.ts`) : `calendarFor` (`core/domain/workcal-resolve.ts`), droit
 * `workcal.people` respecté (D-136 Q2), origine des jours dite.
 *
 * Repli (choix prudent de l'orchestrateur, relance 1) :
 * - responsable vide → jours de l'équipe ;
 * - nom sans ligne de jours → jours de base (comportement de `calendarFor`) ;
 * - jours de la personne illisibles (droit absent, lecture en échec) → jours de l'équipe, **avec une mention sur la ligne** ;
 * - jours de l'équipe non lus → aucun calendrier : aucune marge (comme avant).
 */
import type { WorkcalOrigin } from '../../../../core/contracts/api/workcal';
import type { DueDaysOf } from '../../../../core/domain/automation-steps';
import { DEPARTURE_DAYS } from '../../../../core/domain/workday-words';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import { teamFallback } from './gantt-messages';

export interface RowDays {
  /** Calendrier du calcul de la ligne ; `null` : jours de l'équipe non lus. */
  calendar: WorkCalendar | null;
  /** D'où viennent les jours comptés (« jours de Paule », « jours de l'équipe »…). */
  origin: string;
  /** Repli sur l'équipe faute de lire les jours de la personne : la phrase à montrer sur la ligne. */
  mention: string | null;
}

/** Libellé de l'origine du calendrier de l'équipe (même formulation que `automation-run.ts`). */
export const teamOrigin = (origin: WorkcalOrigin): string => (origin === 'project' ? 'jours du projet' : origin === 'default' ? DEPARTURE_DAYS : 'jours de l’équipe');

export function rowDaysOf(assignee: string | null, dueDays: DueDaysOf | null, team: { calendar: WorkCalendar; origin: WorkcalOrigin } | null): RowDays {
  if (!team) return { calendar: null, origin: '', mention: null };
  const name = (assignee ?? '').trim();
  const fallback = teamOrigin(team.origin);
  if (name === '') return { calendar: team.calendar, origin: fallback, mention: null };
  const found = dueDays ? dueDays(name) : null;
  if (found?.ok) return { calendar: found.calendar, origin: found.origin, mention: null };
  return { calendar: team.calendar, origin: fallback, mention: teamFallback(fallback, name) };
}
