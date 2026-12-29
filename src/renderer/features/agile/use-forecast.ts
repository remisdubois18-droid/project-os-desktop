/**
 * Fin prévue des versions (D-1065) : lit les jours de travail et les absences, puis laisse le calcul à `core/agile/forecast.ts`. Rien n'est lu
 * sans version à finir ni sprint terminé, ni sur une copie partielle, qui n'a pas tous les éléments.
 */
import { useMemo } from 'react';
import type { AgileConfig } from '../../../core/agile/config';
import type { BurndownEvent } from '../../../core/agile/burndown';
import { closedDays, countedSprints, forecastVersions, speedOf, teamOf, type VersionForecast } from '../../../core/agile/forecast';
import type { AgileSummary } from '../../../core/agile/sprints';
import type { VersionsSummary } from '../../../core/agile/versions';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { calendarFor, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { MAX_DATE, MIN_DATE, workWeight } from '../../../core/domain/workdays';
import type { ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';

export interface ForecastView {
  byVersion: Map<string, VersionForecast>;
  /** Points par jour de travail d'une personne ; `null` : aucun sprint ne permet de la mesurer. */
  speed: { average: number; sprints: number } | null;
  /** Personnes dont les absences comptent ; vide : l'équipe compte pour une personne. */
  team: string[];
}

/** Jours de travail disponibles un jour donné : une personne en congé n'y est pas. Sans nom : les jours de l'équipe, pour une personne. */
export function capacityFor(team: readonly string[], calendars: WorkcalCalendars): (iso: string) => number {
  const days = (team.length > 0 ? team : [null]).map((name) => calendarFor(name, calendars).calendar);
  const known = new Map<string, number>();
  return (iso) => {
    if (iso < MIN_DATE || iso > MAX_DATE) return 0;
    let n = known.get(iso);
    if (n === undefined) known.set(iso, (n = days.reduce((sum, cal) => sum + workWeight(cal, iso), 0)));
    return n;
  };
}

export function useForecast(projectId: string, copy: boolean, def: MethodDefinition, config: AgileConfig, items: readonly Item[], summary: AgileSummary, versions: VersionsSummary | null, events: readonly BurndownEvent[] | null): { view: ForecastView | null; error: ApiError | null } {
  const wanted = !copy && versions !== null && versions.versions.some((v) => v.category !== 'done' && v.category !== 'cancelled');
  const q = useQuery(() => (wanted ? loadCalendarsFor(projectId) : Promise.resolve(null)), [projectId, wanted], (notices) => notices.some((n) => n.action.startsWith('workcal.')));
  const today = toIsoDate(new Date());
  const calendars = wanted ? (q.data ?? null) : null;
  const view = useMemo(() => {
    if (!calendars || !versions) return null;
    const closedOn = closedDays(def, config, summary.velocity.sprints, events ?? []);
    const measured = countedSprints(summary, today, closedOn);
    const team = teamOf(def, config, items, summary, measured);
    const capacityOn = capacityFor(team, calendars);
    return { byVersion: forecastVersions({ def, config, summary, versions, today, closedOn, capacityOn }), speed: speedOf(measured, capacityOn), team };
  }, [calendars, versions, def, config, items, summary, today, events]);
  return { view, error: wanted ? q.error : null };
}
