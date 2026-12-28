/**
 * Ce que contient chaque version et ce qu'il y reste à faire (D-803 ; UC-16). Calcul PUR : aucune date du jour, aucune écriture. « Fait » et
 * « annulé » se lisent par la catégorie du statut, comme pour les sprints. Sans `versionType` dans le bloc, il n'y a pas de versions.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import type { AgileConfig } from './config';
import { carrierOf } from './plan';
import { pointsOf } from './sprints';

export interface VersionTotals {
  id: string;
  ref: string;
  title: string;
  /** Date visée : rôle `date`, sinon rôle `due`. */
  date: string | null;
  state: string | null;
  category: StateCategory | null;
  /** Points prévus et faits, annulés exclus. */
  planned: number;
  completed: number;
  remaining: number;
  /** Éléments de la version, annulés exclus, dans l'ordre reçu. */
  items: Item[];
  /** Éléments qui restent à finir, comptés par type, dans l'ordre du bloc. */
  open: { typeKey: string; count: number }[];
}

export interface VersionsSummary {
  versions: VersionTotals[];
  /** Éléments à finir rangés dans aucune version. */
  unplanned: number;
  /** Éléments à finir rangés dans une version absente des éléments reçus (version supprimée, copie partielle). */
  unlinked: number;
}

export function versionOf(config: AgileConfig, item: Pick<Item, 'typeKey' | 'fields'>): string | null {
  const key = carrierOf(config, item)?.versionField;
  const value = key === undefined ? null : item.fields[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

const round = (n: number): number => Math.round(n * 100) / 100;

export function computeVersions(def: MethodDefinition, config: AgileConfig, items: readonly Item[]): VersionsSummary | null {
  if (config.versionType === undefined) return null;
  const type = findType(def, config.versionType);
  const versions = new Map<string, VersionTotals>();
  for (const it of items) {
    if (it.typeKey !== config.versionType || it.deletedAt) continue;
    versions.set(it.id, {
      id: it.id, ref: it.ref, title: it.title,
      date: roleDate(type, it.fields, 'date') ?? roleDate(type, it.fields, 'due'),
      state: it.state, category: stateCategory(def, it.typeKey, it.state),
      planned: 0, completed: 0, remaining: 0, items: [], open: [],
    });
  }
  let unplanned = 0;
  let unlinked = 0;
  for (const it of items) {
    const cfg = carrierOf(config, it);
    if (!cfg || cfg.versionField === undefined || it.deletedAt) continue;
    const category = stateCategory(def, it.typeKey, it.state);
    if (category === 'cancelled') continue;
    const id = versionOf(config, it);
    if (id === null) {
      if (category !== 'done') unplanned += 1;
      continue;
    }
    const v = versions.get(id);
    if (!v) {
      if (category !== 'done') unlinked += 1;
      continue;
    }
    const points = pointsOf(it, cfg.pointsField) ?? 0;
    v.items.push(it);
    v.planned += points;
    if (category === 'done') v.completed += points;
    else {
      const known = v.open.find((o) => o.typeKey === it.typeKey);
      if (known) known.count += 1;
      else v.open.push({ typeKey: it.typeKey, count: 1 });
    }
  }
  const order = (key: string) => config.items.findIndex((c) => c.typeKey === key);
  const list = [...versions.values()];
  for (const v of list) {
    v.remaining = round(v.planned - v.completed);
    v.planned = round(v.planned);
    v.completed = round(v.completed);
    v.open.sort((a, b) => order(a.typeKey) - order(b.typeKey));
  }
  list.sort((a, b) => (a.date === b.date ? a.ref.localeCompare(b.ref, 'fr', { numeric: true }) : a.date === null ? 1 : b.date === null ? -1 : a.date < b.date ? -1 : 1));
  return { versions: list, unplanned, unlinked };
}
