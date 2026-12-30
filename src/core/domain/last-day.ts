/**
 * Dernier jour d'un élément qui a une date, pas d'échéance, et qui peut durer plusieurs jours (D-1226) : session de formation, mise en production
 * des méthodes simple et par phases. Leur fin est un champ de la méthode sans rôle ; elle se lit ici, à un seul endroit. Fonctions pures.
 *
 * Un type à rôles « début » et « échéance » n'a rien à faire ici : `planningSpan` lit déjà ses deux dates.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { resolveTrainingConfig } from '../training/config';
import { isIsoDate } from './dates';
import { findType } from './method-model';
import { planningSpan } from './workday-spans';

type Dated = Pick<Item, 'typeKey' | 'fields'>;

/** Bascule des méthodes simple et par phases, et de leurs copies : « Date » et « Fin de la bascule ». */
const RELEASE = { typeKey: 'mise_en_production', date: 'debut', last: 'fin' } as const;

/** Champs du premier et du dernier jour d'un type ; `null` : ce type tient en un jour, ou ses rôles disent déjà sa fin. */
export function dayFields(def: MethodDefinition, typeKey: string): { date: string; last: string } | null {
  const type = findType(def, typeKey);
  const date = type?.roles?.date;
  if (!type || date === undefined || type.roles?.due !== undefined) return null;
  const sessions = resolveTrainingConfig(def).config?.sessions;
  const last = sessions?.typeKey === typeKey && sessions.dateField === date ? sessions.endField : typeKey === RELEASE.typeKey && date === RELEASE.date ? RELEASE.last : undefined;
  return last !== undefined && type.fields.some((f) => f.key === last && f.type === 'date') ? { date, last } : null;
}

/** Dernier jour écrit d'un élément, et son champ ; `null` : un seul jour, ou une fin illisible ou placée avant la date. */
export function lastDay(def: MethodDefinition, item: Dated): { key: string; start: string; end: string } | null {
  const keys = dayFields(def, item.typeKey);
  if (!keys) return null;
  const [start, end] = [item.fields[keys.date], item.fields[keys.last]];
  return isIsoDate(start) && isIsoDate(end) && end >= start ? { key: keys.last, start, end } : null;
}

/** Tous les jours que prend un élément : sa période au planning, jusqu'à son dernier jour. */
export function heldSpan(def: MethodDefinition, item: Item): { start: string; end: string } | null {
  const last = lastDay(def, item);
  return last ? { start: last.start, end: last.end } : planningSpan(def, item);
}

/** Pour un élément commencé et pas encore fini, le jour à attendre est son dernier : il n'est pas en retard dès le lendemain de son début. */
export function dayAhead(def: MethodDefinition, item: Dated, today: string): string | null {
  const last = lastDay(def, item);
  return last && last.start < today ? last.end : null;
}
