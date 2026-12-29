/**
 * Vagues d'un déploiement et dates de leurs lignes (D-864 ; UC-11, UC-16) : ce qui tombe hors de la vague, le décalage des dates prévues, et ce qui
 * reste ouvert quand une vague se termine. Fonctions pures : une ligne ne change jamais sans la personne.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, isIsoDate } from '../domain/dates';
import { findType, roleDate } from '../domain/method-model';
import { plural } from '../domain/text';
import { isWorkday, type WorkCalendar } from '../domain/workdays';
import { gridItems, rolloutRow, type RolloutCell, type RolloutRow } from './compute';
import { rolloutConfigOf, waveTypeOf, type RolloutConfig, type RolloutGrid } from './config';

/** Vague qui vient de changer de date ici, et ses lignes restées à leurs dates. Une vague revient deux fois si ses lignes n'ont pas le même retard sur elle. */
export interface MovedWave {
  id: string;
  projectId: string;
  title: string;
  /** Décalage de la vague, en jours du calendrier. */
  days: number;
  /** Jour où la vague est maintenant : si elle a encore bougé, le décalage proposé n'est plus le bon. */
  day: string;
  rowIds: string[];
}

export interface WaveSpan {
  start: string | null;
  end: string | null;
}

export const waveSpan = (def: MethodDefinition, wave: Item): WaveSpan => ({ start: roleDate(findType(def, wave.typeKey), wave.fields, 'start'), end: roleDate(findType(def, wave.typeKey), wave.fields, 'due') });

/** Étape encore à faire dont la date prévue tombe avant ou après la vague ; `null` : dedans, faite, sans objet ou sans date. */
export function outsideWave(cell: RolloutCell, wave: WaveSpan | undefined): 'before' | 'after' | null {
  if (!wave || cell.planned === null || !['planned', 'late', 'blocked'].includes(cell.state)) return null;
  if (wave.start !== null && cell.planned < wave.start) return 'before';
  return wave.end !== null && cell.planned > wave.end ? 'after' : null;
}

/** Lignes ouvertes d'une vague, dans toutes les grilles. */
function openRows(def: MethodDefinition, config: RolloutConfig, items: readonly Item[], waveId: string): RolloutRow[] {
  return config.grids.flatMap((grid) =>
    grid.waveField === undefined ? [] : gridItems(grid, items).filter((i) => i.fields[grid.waveField!] === waveId).map((i) => rolloutRow(def, grid, i, '')).filter((row) => !row.finished && !row.cancelled),
  );
}

/** Jour qui place une vague : son début, sinon sa fin. */
export const waveDay = (span: WaveSpan): string | null => span.start ?? span.end;

/**
 * Lignes ouvertes que le déplacement d'une vague a laissées : une date prévue au moins, dans la vague avant, n'y est plus. `before` : les dates de la
 * vague que cette ligne suivait encore, propres à chacune quand une partie seulement des lignes a déjà été décalée.
 */
export function rowsLeft(def: MethodDefinition, items: readonly Item[], waveId: string, before: (rowId: string) => WaveSpan, now: WaveSpan): string[] {
  const config = rolloutConfigOf(def);
  if (!config) return [];
  return openRows(def, config, items, waveId)
    .filter(({ item, cells }) => cells.some((c) => outsideWave(c, now) !== null && outsideWave(c, before(item.id)) === null))
    .map((row) => row.item.id);
}

/** Au-delà, une fermeture aussi longue ne se saute pas : la date garde son décalage exact. */
const SEARCH_DAYS = 60;

/**
 * Dates prévues d'une ligne, décalées de `days` jours : les étapes encore à faire seulement. Prévue un jour de travail, une étape y reste : elle va au
 * jour de travail suivant, ou au précédent si l'on avance. `null` : aucune date à décaler.
 */
export function shiftedDates(def: MethodDefinition, grid: RolloutGrid, item: Item, days: number, team: WorkCalendar | null): Record<string, string> | null {
  const row = rolloutRow(def, grid, item, '');
  if (row.finished || row.cancelled) return null;
  const moved = row.cells.flatMap((c) => {
    if (c.planned === null || c.done !== null || c.state === 'skipped') return [];
    const day = addDays(c.planned, days);
    if (!isIsoDate(day)) return [];
    if (!team || !isWorkday(team, c.planned)) return [[c.step.plannedField, day] as const];
    for (let n = 0, at = day; n < SEARCH_DAYS && isIsoDate(at); n += 1, at = addDays(at, days < 0 ? -1 : 1)) if (isWorkday(team, at)) return [[c.step.plannedField, at] as const];
    return [[c.step.plannedField, day] as const];
  });
  return moved.length > 0 ? Object.fromEntries(moved) : null;
}

/** À dire avant de terminer une vague dont des lignes restent ouvertes ; `null` : rien à dire. `items` n'est lu que pour une vague. */
export function waveWarning(def: MethodDefinition, wave: Pick<Item, 'id' | 'typeKey'>, items: () => readonly Item[]): string | null {
  const config = rolloutConfigOf(def);
  if (!config || waveTypeOf(def) !== wave.typeKey) return null;
  const open = openRows(def, config, items(), wave.id).length;
  return open === 0 ? null : `${plural(open, 'ligne de cette vague n’est pas finie', 'lignes de cette vague ne sont pas finies')}.`;
}
