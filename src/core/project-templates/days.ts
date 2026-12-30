/** Jours d'un modèle de projet (D-695) : d'une date à un nombre de jours de travail depuis le début, et retour. Noyau pur. */
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { shiftWorkdays } from '../domain/link-timing';
import { findType } from '../domain/method-model';
import { rolloutConfigOf } from '../rollout/config';
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from '../domain/workdays';
import { PROJECT_TEMPLATE_DAY_MAX } from './model';

/** Champ de la fiche du projet qui dit son début. */
export const isProjectStart = (def: Pick<FieldDef, 'key' | 'type'>): boolean => def.type === 'date' && /debut|start/i.test(def.key);

/**
 * Champs d'un type dont la date attend quelque chose (D-1228) : son échéance, sa date, le jour prévu de chaque étape. Passée le premier jour, elle ferait
 * naître le projet en retard. Un début n'attend rien : celui d'un marché peut être bien plus ancien que le projet.
 */
export function awaitedKeys(def: MethodDefinition, typeKey: string): string[] {
  const roles = findType(def, typeKey)?.roles;
  const steps = rolloutConfigOf(def)?.grids.filter((g) => g.typeKey === typeKey).flatMap((g) => g.steps.map((s) => s.plannedField)) ?? [];
  return [...new Set([roles?.due, roles?.date, ...steps].filter((k): k is string => k !== undefined))];
}

const usable = (iso: unknown): iso is string => isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;

/** Ce jour s'il est travaillé, sinon le suivant (`1`) ou le précédent (`-1`). */
export function onWorkday(cal: WorkCalendar, iso: string, way: 1 | -1): string | null {
  if (!usable(iso)) return null;
  return isWorkday(cal, iso) ? iso : shiftWorkdays(cal, iso, way);
}

/**
 * Jour du modèle d'une date : 0 pour `base` (un jour de travail). Un début tombé un jour chômé va au jour de travail suivant, une autre date au
 * précédent : une période garde ainsi ses jours de travail. `null` : date illisible, ou trop loin du début.
 */
export function dayOf(cal: WorkCalendar, base: string, iso: unknown, kind: 'start' | 'end'): number | null {
  if (!usable(iso)) return null;
  const on = onWorkday(cal, iso, kind === 'start' ? 1 : -1);
  if (on === null) return null;
  const n = on >= base ? countWorkdays(cal, base, on) - 1 : 1 - countWorkdays(cal, on, base);
  return Math.abs(n) <= PROJECT_TEMPLATE_DAY_MAX ? n : null;
}

/** Date d'un jour du modèle ; `base` est un jour de travail. `null` hors des années 2000 à 2999. */
export const dateOf = (cal: WorkCalendar, base: string, n: number): string | null => (n === 0 ? base : shiftWorkdays(cal, base, n));
