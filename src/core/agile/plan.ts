/**
 * Préparer et clore un sprint (D-709, D-710 ; UC-16) : ce qui se range, ce qui reste, et le sprint suivant proposé. Calcul PUR : la date du jour
 * n'y entre pas, rien n'est écrit. « Fait » et « annulé » se lisent par la catégorie du statut, jamais par sa clé.
 */
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, dayNumber } from '../domain/dates';
import { findType, stateCategory } from '../domain/method-model';
import { compareItemsByRank } from '../domain/rank';
import { searchFold } from '../domain/search-text';
import type { AgileConfig, AgileItemConfig } from './config';
import { pointsOf, type AgileSummary, type SprintTotals } from './sprints';

export const carrierOf = (config: AgileConfig, item: Pick<Item, 'typeKey'>): AgileItemConfig | undefined => config.items.find((c) => c.typeKey === item.typeKey);

/** Sprint où l'élément est rangé ; `null` : au carnet, ou l'élément ne se range pas dans un sprint. */
export function sprintOf(config: AgileConfig, item: Pick<Item, 'typeKey' | 'fields'>): string | null {
  const key = carrierOf(config, item)?.sprintField;
  const value = key === undefined ? null : item.fields[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

/** Sprints qui reçoivent encore des éléments : ni terminés, ni annulés. */
export const openSprints = (summary: Pick<AgileSummary, 'sprints'>): SprintTotals[] => summary.sprints.filter((s) => !s.finished && s.category !== 'cancelled');

/** Éléments ni faits ni annulés rangés dans ce sprint (`null` : au carnet), dans l'ordre de leurs cartes. */
export function unfinishedIn(def: MethodDefinition, config: AgileConfig, items: readonly Item[], sprintId: string | null): Item[] {
  return items
    .filter((i) => {
      if (!carrierOf(config, i) || i.deletedAt || sprintOf(config, i) !== sprintId) return false;
      const category = stateCategory(def, i.typeKey, i.state);
      return category !== 'done' && category !== 'cancelled';
    })
    .sort(compareItemsByRank);
}

export const sumPoints = (config: AgileConfig, items: readonly Item[]): number => Math.round(items.reduce((n, i) => n + (pointsOf(i, carrierOf(config, i)?.pointsField ?? '') ?? 0), 0) * 100) / 100;

export type PlanSort = 'rank' | 'priority' | 'points';

/** Rang de la priorité dans la liste de choix de la méthode ; sans priorité : à la fin. */
function priorityRank(def: MethodDefinition, item: Item): number | null {
  const type = findType(def, item.typeKey);
  const field = type?.fields.find((f) => f.key === type.roles?.priority);
  const at = field?.options?.findIndex((o) => o.key === item.fields[field.key]) ?? -1;
  return at >= 0 ? at : null;
}

export function priorityLabel(def: MethodDefinition, item: Item): string | null {
  const type = findType(def, item.typeKey);
  const field = type?.fields.find((f) => f.key === type.roles?.priority);
  return field?.options?.find((o) => o.key === item.fields[field.key])?.label ?? null;
}

/** Recherche et ordre de la liste à ranger. Sans valeur : en dernier dans les deux sens. */
export function arrangeBacklog(def: MethodDefinition, config: AgileConfig, items: readonly Item[], { query, sort, reverse }: { query: string; sort: PlanSort; reverse: boolean }): Item[] {
  const q = searchFold(query).trim();
  const kept = items.filter((i) => !q || searchFold(i.title).includes(q) || searchFold(i.ref).includes(q));
  const way = reverse ? -1 : 1;
  if (sort === 'rank') return [...kept].sort((a, b) => compareItemsByRank(a, b) * way);
  const value = (i: Item) => (sort === 'priority' ? priorityRank(def, i) : pointsOf(i, carrierOf(config, i)?.pointsField ?? ''));
  return [...kept].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return Number(x === null) - Number(y === null) || compareItemsByRank(a, b);
    return (x - y) * way || compareItemsByRank(a, b);
  });
}

/**
 * Sprint suivant proposé : le numéro du titre augmente, les dates suivent le dernier sprint et gardent sa durée. Une proposition, à corriger
 * avant de créer. `like` : le sprint qu'on clôt, ou le dernier du projet.
 */
export function nextSprint(def: MethodDefinition, config: AgileConfig, summary: Pick<AgileSummary, 'sprints'>, like: SprintTotals | undefined): { title: string; fields: FieldValues } {
  const type = findType(def, config.sprintType);
  const { start: startKey, due: dueKey } = type?.roles ?? {};
  const titles = new Set(summary.sprints.map((s) => s.title.trim()));
  let title = '';
  const numbered = like && /^(.*?)(\d{1,6})(\D*)$/.exec(like.title.trim());
  if (numbered) for (let n = Number(numbered[2]) + 1; title === '' || titles.has(title); n += 1) title = `${numbered[1]}${String(n).padStart(numbered[2]!.length, '0')}${numbered[3]}`;
  const last = summary.sprints.filter((s) => s.category !== 'cancelled' && s.start && s.end && s.end >= s.start).reduce<SprintTotals | undefined>((a, b) => (a && a.end! >= b.end! ? a : b), undefined);
  const fields: FieldValues = {};
  if (last && startKey && dueKey) {
    // Même jour de la semaine que le précédent : du lundi au vendredi de deux semaines, le suivant commence encore un lundi.
    const length = dayNumber(last.end!) - dayNumber(last.start!);
    const step = Math.ceil((length + 1) / 7) * 7;
    const start = length >= 4 && step - length - 1 <= 2 ? addDays(last.start!, step) : addDays(last.end!, 1);
    fields[startKey] = start;
    fields[dueKey] = addDays(start, length);
  }
  return { title, fields };
}
