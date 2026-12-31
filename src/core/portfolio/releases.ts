/**
 * Mises en production de tous les projets (D-1063, D-1064 ; UC-21) : ce qui compte, quand, et ce qui se gêne. Calcul PUR.
 *
 * Aucune clé de type n'est connue ici. Un type daté compte d'office si la méthode en fait sa version livrée (`modules.agile.versionType`) ou si
 * son nom le dit ; la personne change ce choix pour tous les projets. Le moment est celui des dates de l'élément. Un déroulé heure par heure
 * préparé pour ces jours-là en donne les heures : deux mises en production du même jour ne se gênent alors que si leurs heures se croisent.
 */
import { CLASHES_SHOWN, type PortfolioFreeze, type PortfolioRelease, type PortfolioReleases, type ReleaseClash, type ReleaseType } from '../contracts/api/portfolio-releases';
import type { Item, Project } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { resolveAgileConfig } from '../agile/config';
import { findType, stateCategory } from '../domain/method-model';
import { foldText } from '../domain/text';
import { heldSpan } from '../domain/last-day';
import { pushTo } from '../domain/grouping';

/** Déroulé préparé pour un élément, pas terminé. */
export interface ReleaseRunsheet {
  itemId: string;
  startDay: string;
  endDay: string;
  from: string;
  to: string;
}

export interface ReleaseSource {
  project: Pick<Project, 'id' | 'code' | 'name' | 'status'>;
  def: MethodDefinition;
  items: readonly Item[];
}

const NAMED = /^(mise en (production|service)|bascule)\b/;

export const datedType = (t: ObjectTypeDef): boolean => t.roles?.date !== undefined || t.roles?.due !== undefined || t.roles?.start !== undefined;

/** Compte sans qu'on l'ait demandé. */
export const countsByDefault = (def: MethodDefinition, t: ObjectTypeDef): boolean => datedType(t) && (resolveAgileConfig(def).config?.versionType === t.key || NAMED.test(foldText(t.label)));

/** `chosen` : ce que la personne a réglé, par clé de type. */
export function releaseTypeKeys(def: MethodDefinition, chosen: ReadonlyMap<string, boolean>): Set<string> {
  return new Set(def.objectTypes.filter((t) => datedType(t) && (chosen.get(t.key) ?? countsByDefault(def, t))).map((t) => t.key));
}

/** Types proposés au réglage ; une même clé peut porter plusieurs noms selon la méthode : ils sont tous dits. */
export function releaseTypes(defs: readonly MethodDefinition[], chosen: ReadonlyMap<string, boolean>): ReleaseType[] {
  const byKey = new Map<string, { labels: Set<string>; counted: boolean }>();
  for (const def of new Set(defs)) {
    const counted = releaseTypeKeys(def, chosen);
    for (const t of def.objectTypes) {
      if (!datedType(t)) continue;
      const known = byKey.get(t.key) ?? { labels: new Set<string>(), counted: false };
      known.labels.add(t.label);
      known.counted ||= counted.has(t.key);
      byKey.set(t.key, known);
    }
  }
  return [...byKey].map(([key, v]) => ({ key, label: [...v.labels].join(', '), counted: v.counted })).sort((a, b) => a.label.localeCompare(b.label, 'fr') || a.key.localeCompare(b.key));
}

/** Jours et heures d'une mise en production ; `null` sans date ni déroulé. */
export function releaseWindow(def: MethodDefinition, item: Item, runsheets: readonly ReleaseRunsheet[]): Pick<PortfolioRelease, 'start' | 'end' | 'from' | 'to'> | null {
  const span = heldSpan(def, item);
  // Une répétition, un autre jour, ne donne pas les heures de la vraie bascule.
  const near = span ? runsheets.filter((r) => r.startDay <= span.end && r.endDay >= span.start) : [...runsheets].sort((a, b) => b.from.localeCompare(a.from)).slice(0, 1);
  if (near.length === 0) return span && { ...span, from: null, to: null };
  const first = near.reduce((a, b) => (b.from < a.from ? b : a));
  const last = near.reduce((a, b) => (b.to > a.to ? b : a));
  const start = span && span.start < first.startDay ? span.start : first.startDay;
  const end = span && span.end > last.endDay ? span.end : last.endDay;
  return { start, end, from: first.from, to: last.to };
}

export const freezeCovers = (f: Pick<PortfolioFreeze, 'projectIds'>, projectId: string): boolean => f.projectIds === null || f.projectIds.includes(projectId);

/** Se croisent-elles ? `null` : non. */
function meet(a: PortfolioRelease, b: PortfolioRelease): { hours: boolean } | null {
  if (a.start > b.end || b.start > a.end) return null;
  if (a.from === null || a.to === null || b.from === null || b.to === null) return { hours: false };
  // Un déroulé encore sans étape dure un instant : au même début, il se croise.
  return a.from === b.from || (a.from < b.to && b.from < a.to) ? { hours: true } : null;
}

/** `sources` : projets vus ; seuls les projets actifs mettent encore en production. `only` : ne chercher que les rencontres de cet élément. */
export function computeReleases(sources: readonly ReleaseSource[], runsheets: readonly ReleaseRunsheet[], freezes: readonly PortfolioFreeze[], chosen: ReadonlyMap<string, boolean>, today: string, only?: string): PortfolioReleases {
  const active = sources.filter((s) => s.project.status === 'active');
  const sheets = new Map<string, ReleaseRunsheet[]>();
  for (const r of runsheets) pushTo(sheets, r.itemId, r);
  const releases: PortfolioRelease[] = [];
  let undated = 0;
  for (const { project, def, items } of active) {
    const counted = releaseTypeKeys(def, chosen);
    if (counted.size === 0) continue;
    for (const it of items) {
      if (it.deletedAt || !counted.has(it.typeKey)) continue;
      const category = stateCategory(def, it.typeKey, it.state);
      if (category === 'done' || category === 'cancelled') continue;
      const when = releaseWindow(def, it, sheets.get(it.id) ?? []);
      if (!when) {
        undated += 1;
        continue;
      }
      if (when.end < today) continue;
      releases.push({
        itemId: it.id, ref: it.ref, title: it.title, typeLabel: findType(def, it.typeKey)?.label ?? it.typeKey,
        projectId: project.id, projectCode: project.code, projectName: project.name, ...when,
        freezeIds: freezes.filter((f) => freezeCovers(f, project.id) && f.startsOn <= when.end && when.start <= f.endsOn).map((f) => f.id),
        clashes: [],
        moreClashes: 0,
      });
    }
  }
  releases.sort((a, b) => a.start.localeCompare(b.start) || (a.from ?? '').localeCompare(b.from ?? '') || a.projectName.localeCompare(b.projectName, 'fr') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  const note = (r: PortfolioRelease, clash: ReleaseClash) => {
    if (r.clashes.length < CLASHES_SHOWN) r.clashes.push(clash);
    else r.moreClashes += 1;
  };
  const one = only === undefined ? undefined : releases.find((r) => r.itemId === only);
  if (one) {
    for (const b of releases) {
      const met = b.projectId === one.projectId ? null : meet(one, b);
      if (met) note(one, { itemId: b.itemId, ...met });
    }
  }
  if (only === undefined) releases.forEach((a, i) => {
    for (let j = i + 1; j < releases.length && releases[j]!.start <= a.end; j += 1) {
      const b = releases[j]!;
      const met = a.projectId === b.projectId ? null : meet(a, b);
      if (!met) continue;
      note(a, { itemId: b.itemId, ...met });
      note(b, { itemId: a.itemId, ...met });
    }
  });
  return { releases, undated, freezes: [...freezes], types: releaseTypes(active.map((s) => s.def), chosen) };
}
