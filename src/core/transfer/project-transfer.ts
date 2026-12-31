/**
 * Copier ou déplacer des éléments vers un autre projet (D-637 ; UC-04, UC-16) : **règles pures**. Le plan d'écriture est celui de la duplication d'un
 * projet (`planProjectCopy`), réduit aux éléments choisis et à leurs sous-éléments, puis traduit pour la méthode du projet d'arrivée : chaque type
 * y devient un type de là-bas, chaque information y garde sa place par sa clé, son rôle ou son nom. Ce qui n'a pas de place est rendu, pour être
 * dit **avant** le clic ; une information obligatoire là-bas et vide ici empêche le geste. Rien n'est deviné.
 */
import type { AssignmentPart } from '../contracts/api/resources';
import type { FieldValue, FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { autoMatch, normalizeLabel } from '../imports/convert';
import { statePath } from '../imports/mapping';
import { cardHasDoneBox } from '../domain/board-done';
import type { DetailedCopyList } from '../domain/card-copy';
import { isEmpty } from '../domain/empty';
import { dependentIssues, isRequiredNow } from '../domain/field-rules';
import { normalizeFieldValue } from '../domain/fields';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { definitionsFor } from '../domain/signed-amount';
import { copyableTypes, planProjectCopy, PROJECT_COPY_ITEMS_MAX, type PlanItem, type ProjectCopyInput, type ProjectCopyPlan } from '../domain/project-copy';
import { isLinkField, linkedIds } from '../domain/link-fields';
import { pushTo } from '../domain/grouping';

export type TransferMode = 'copy' | 'move';

export const TRANSFER_MEETING = 'Une réunion reste dans son projet : retirez-la de votre choix.';
export const TRANSFER_NO_TYPE = (label: string): string => `Choisissez ce que deviennent les éléments « ${label} » dans l’autre projet.`;
export const TRANSFER_REQUIRED = (title: string, fields: readonly string[]): string =>
  `« ${title} » : l’autre projet demande ${fields.map((f) => `« ${f} »`).join(', ')}, qui n’est pas rempli ici. Créez cet élément là-bas.`;

export const TRANSFER_TOO_MANY = (n: number): string => `Votre choix compte ${n} éléments avec leurs sous-éléments : on en envoie ${PROJECT_COPY_ITEMS_MAX} au plus à la fois.`;

/** Les éléments choisis et tous leurs sous-éléments, hors corbeille ; `skipped` : sous-éléments laissés, avec tout ce qu'ils contiennent. */
export function withDescendants(items: readonly Pick<Item, 'id' | 'parentId' | 'deletedAt'>[], ids: readonly string[], skipped?: ReadonlySet<string>): Set<string> {
  const live = items.filter((i) => !i.deletedAt);
  const out = new Set(live.filter((i) => ids.includes(i.id)).map((i) => i.id));
  for (let grew = out.size > 0; grew; ) {
    grew = false;
    for (const i of live) {
      if (i.parentId === undefined || out.has(i.id) || !out.has(i.parentId) || skipped?.has(i.id)) continue;
      out.add(i.id);
      grew = true;
    }
  }
  return out;
}

/** Type proposé là-bas : la même clé, sinon le même nom, sinon le premier type qui se fait comme une action. `null` : à choisir. */
export function suggestedType(source: ObjectTypeDef, target: MethodDefinition): string | null {
  const types = copyableTypes(target.objectTypes);
  const same = types.find((t) => t.key === source.key) ?? types.find((t) => normalizeLabel(t.label) === normalizeLabel(source.label));
  return (same ?? (source.traits.includes('action') ? types.find((t) => t.traits.includes('action')) : undefined))?.key ?? null;
}

const TEXTS = new Set(['text', 'longtext']);
/** Un nombre ne change pas d'unité : 5 jours ne deviennent pas 5 heures. */
const fitting = (from: FieldDef, to: FieldDef): boolean => !to.formula && from.unit === to.unit && (from.type === to.type || (TEXTS.has(from.type) && to.type === 'longtext'));

/** Où va chaque information du type d'ici : même clé, sinon même rôle (responsable, début, échéance…), sinon même nom. Une place ne sert qu'une fois. */
export function fieldPlaces(from: ObjectTypeDef, to: ObjectTypeDef): Map<string, FieldDef> {
  const out = new Map<string, FieldDef>();
  const used = new Set<string>();
  const roleTarget = (key: string): string | undefined => {
    const role = Object.entries(from.roles ?? {}).find(([, k]) => k === key)?.[0];
    return role === undefined ? undefined : ((to.roles ?? {}) as Record<string, unknown>)[role] as string | undefined;
  };
  const rules: ((f: FieldDef) => (t: FieldDef) => boolean)[] = [
    (f) => (t) => t.key === f.key,
    (f) => (t) => t.key === roleTarget(f.key),
    (f) => (t) => normalizeLabel(t.label) === normalizeLabel(f.label),
  ];
  for (const rule of rules)
    for (const f of from.fields) {
      if (f.formula || out.has(f.key)) continue;
      const place = to.fields.find((t) => !used.has(t.key) && fitting(f, t) && rule(f)(t));
      if (!place) continue;
      out.set(f.key, place);
      used.add(place.key);
    }
  return out;
}

/** La valeur, dans les mots de l'autre méthode ; `null` : elle n'y a pas d'équivalent. */
function translated(from: FieldDef, to: FieldDef, value: FieldValue): FieldValue {
  if (from.type !== 'enum' && from.type !== 'multienum') return normalizeFieldValue(to, value).value;
  const options = to.options ?? [];
  const one = (key: string): string | null => {
    const label = from.options?.find((o) => o.key === key)?.label ?? key;
    return autoMatch(options, label) ?? options.find((o) => o.key === key)?.key ?? null;
  };
  if (!Array.isArray(value)) return typeof value === 'string' ? one(value) : null;
  const kept = value.map(one);
  return kept.includes(null) ? null : normalizeFieldValue(to, kept).value;
}

/** Réservation d'une salle ou d'un matériel pour un élément ; `movable` : la personne peut la changer. */
export interface MovableBooking {
  id: string;
  itemId: string;
  movable: boolean;
}

/** Partage du travail d'un élément entre des personnes de la liste. */
export interface Share {
  personId: string;
  percent: number;
}
/** Une personne retirée de la liste ne se réaffecte pas : sa part revient au responsable, comme avant. */
export const sharesToWrite = (parts: readonly AssignmentPart[]): Share[] => parts.flatMap((p) => (p.personId === null ? [] : [{ personId: p.personId, percent: p.percent }]));

export interface TransferInput {
  bookings?: readonly MovableBooking[];
  /** Partage du travail, par élément d'ici ; `sharedTypes` : types de là-bas qui en portent un ; vide si la personne ne peut pas l'écrire. */
  shares?: ReadonlyMap<string, readonly AssignmentPart[]>;
  sharedTypes?: ReadonlySet<string>;
  /** La personne peut écrire les déroulés du projet d'arrivée ; sinon ils ne partent pas. */
  canPilot: boolean;
  mode: TransferMode;
  source: Omit<ProjectCopyInput, 'typeKeys' | 'dates' | 'workday'>;
  /** Éléments d'ici dont la case « Terminé » du tableau est cochée. */
  done: ReadonlySet<string>;
  /** Statut de chaque élément d'ici. */
  states: ReadonlyMap<string, string | null>;
  from: MethodDefinition;
  to: MethodDefinition;
  itemIds: readonly string[];
  /** Type d'arrivée choisi pour chaque type d'ici. */
  types: Readonly<Record<string, string | null>>;
}

export interface TransferPlan {
  plan: ProjectCopyPlan;
  /** Statuts à parcourir après la création, par élément d'ici (déplacement seulement). */
  paths: Map<string, string[]>;
  /** Informations remplies ici qui n'ont pas de place là-bas, par leur nom. */
  lost: string[];
  /** Éléments qui repartent du statut de départ alors qu'ils en avaient un autre. */
  statusReset: number;
  /** Éléments d'ici dont la case « Terminé » se coche là-bas (déplacement seulement). */
  ticked: string[];
  /** Éléments d'ici à archiver là-bas, par tableau (déplacement seulement). */
  archived: Map<string, string[]>;
  /** Sous-éléments archivés laissés de côté (copie seulement). */
  archivedLeft: number;
  /** Éléments qui restent ici et désignent un élément qui part (déplacement seulement). */
  pointing: number;
  /** Déroulés déjà lancés, qui restent avec l'élément d'ici (déplacement seulement). */
  runsheetsStay: number;
  /** Déroulés que la personne n'a pas le droit d'écrire là-bas. */
  runsheetsRefused: number;
  /** Réservations qui suivent leur élément (déplacement seulement), et celles qui restent ici. */
  bookings: MovableBooking[];
  bookingsStay: number;
  /** Partage à écrire là-bas, par élément d'ici, et le nombre de ceux qui n'y ont pas de place. */
  shares: Map<string, Share[]>;
  sharesLeft: number;
}

export function planTransfer(input: TransferInput): { ok: true; transfer: TransferPlan } | { ok: false; message: string } {
  const { from, to, mode, source } = input;
  const all = withDescendants(source.items, input.itemIds);
  // Une copie laisse les sous-éléments archivés, comme la duplication d'un projet ; un élément archivé choisi lui-même part.
  const ids = mode === 'copy' ? withDescendants(source.items, input.itemIds, source.archivedItemIds) : all;
  if (ids.size > PROJECT_COPY_ITEMS_MAX) return { ok: false, message: TRANSFER_TOO_MANY(ids.size) };
  const items = source.items.filter((i) => ids.has(i.id));
  const typeKeys = [...new Set(items.map((i) => i.typeKey))];
  const places = new Map<string, { source: ObjectTypeDef; target: ObjectTypeDef; fields: Map<string, FieldDef> }>();
  for (const key of typeKeys) {
    const type = findType(from, key);
    if (type?.traits.includes('meeting')) return { ok: false, message: TRANSFER_MEETING };
    const chosen = input.types[key];
    const target = chosen ? copyableTypes(to.objectTypes).find((t) => t.key === chosen) : undefined;
    if (!type || !target) return { ok: false, message: TRANSFER_NO_TYPE(type?.pluralLabel ?? key) };
    places.set(key, { source: type, target, fields: fieldPlaces(type, target) });
  }
  const sheets = (source.runsheets ?? []).filter((r) => r.itemId !== null && ids.has(r.itemId));
  const going = mode === 'copy' ? sheets : sheets.filter((r) => !r.launched);
  // Un déplacement garde ce qui est arrivé (accord, paiement, remise…) ; une copie repart de zéro (D-860). Un fait choisi lui-même part toujours.
  const planned = planProjectCopy({ ...source, factsOf: mode === 'copy' ? source.factsOf : undefined, factTypes: undefined, runsheets: input.canPilot ? going : [], items, projectFields: [], projectValues: {}, phases: [], archivedItemIds: new Set<string>(), typeKeys, dates: { mode: 'keep' } });
  if (!planned.ok) return planned;

  const lost = new Set<string>();
  const paths = new Map<string, string[]>();
  let statusReset = 0;
  const ticked: string[] = [];
  const archived = new Map<string, string[]>();
  const typeOfItem = new Map(items.map((i) => [i.id, i.typeKey]));
  const out: PlanItem[] = [];
  for (const item of planned.plan.items) {
    const place = places.get(item.typeKey)!;
    const fields: FieldValues = {};
    const laterRefs: Record<string, string | string[]> = {};
    // Le montant d'un avoir est négatif là-bas aussi (D-1215).
    const there = new Map(definitionsFor(place.target.fields, item.fields).map((f) => [f.key, f]));
    for (const def of place.source.fields) {
      const later = item.laterRefs[def.key];
      const value = later ?? item.fields[def.key];
      if (isEmpty(value)) continue;
      const spot = place.fields.get(def.key);
      if (def.type === 'references') {
        const fits = (id: string): boolean => !!spot && (spot.refType === undefined || spot.refType === places.get(typeOfItem.get(id) ?? '')?.target.key);
        const ids = linkedIds(value);
        const kept = ids.filter(fits);
        if (kept.length < ids.length) lost.add(def.label);
        const now = linkedIds(item.fields[def.key]).filter(fits);
        if (spot && now.length > 0) fields[spot.key] = now;
        if (spot && later !== undefined && kept.length > 0) laterRefs[spot.key] = kept;
        continue;
      }
      if (def.type === 'reference') {
        // La cible part avec l'élément : elle doit devenir du type que l'information désigne là-bas.
        const refTarget = places.get(typeOfItem.get(value as string) ?? '')?.target.key;
        if (!spot || (spot.refType !== undefined && spot.refType !== refTarget)) lost.add(def.label);
        else if (later !== undefined) laterRefs[spot.key] = later;
        else fields[spot.key] = value as string;
        continue;
      }
      const next = spot ? translated(def, there.get(spot.key)!, value as FieldValue) : null;
      if (spot && next !== null) fields[spot.key] = next;
      else lost.add(def.label);
    }
    for (const issue of dependentIssues(place.target.fields, fields, Object.keys(fields))) {
      const key = issue.path!.slice('fields.'.length);
      delete fields[key];
      lost.add(place.target.fields.find((f) => f.key === key)?.label ?? key);
    }
    const flow = findWorkflow(to, place.target.key);
    const start = flow?.initial ?? null;
    const missing = place.target.fields.filter((f) => !f.formula && f.defaultValue === undefined && isEmpty(fields[f.key]) && laterRefs[f.key] === undefined && isRequiredNow(f, place.target.fields, fields, { title: item.title, state: start }));
    if (missing.length > 0) return { ok: false, message: TRANSFER_REQUIRED(item.title, missing.map((f) => f.label)) };

    const state = input.states.get(item.sourceId) ?? null;
    const fromFlow = findWorkflow(from, item.typeKey);
    const status = findState(fromFlow, state);
    if (mode === 'move') {
      // Sans statut, un élément n'a que la case « Terminé » de son tableau : elle vaut un statut « fait », dans les deux sens.
      const finished = status ? status.category === 'done' : input.done.has(item.sourceId);
      if (flow) {
        const wanted = status ? autoMatch(flow.states, status.label) : finished ? (flow.states.find((s) => s.category === 'done')?.key ?? null) : start;
        const path = wanted === null ? null : statePath(flow, start, wanted);
        if (path === null) statusReset += 1;
        else if (path.length > 0) paths.set(item.sourceId, path);
      } else if (finished && cardHasDoneBox(to, place.target.key)) ticked.push(item.sourceId);
      else if (finished || (status && state !== fromFlow?.initial)) statusReset += 1;
      if (source.archivedItemIds.has(item.sourceId)) {
        const board = to.views.find((v) => v.kind === 'kanban' && v.typeKeys.includes(place.target.key))?.key;
        if (board === undefined) lost.add('Archivage');
        else pushTo(archived, board, item.sourceId);
      }
    }
    const lists = source.listsOf.get(item.sourceId) ?? [];
    // Une étape du même nom ; sinon celle que le projet d'arrivée donne à un élément neuf.
    const phase = item.phase === null ? null : to.phases.find((p) => p.key === item.phase && p.label === from.phases.find((q) => q.key === item.phase)?.label)?.key;
    if (phase === undefined) lost.add('Étape');
    if (item.methodElement !== undefined) lost.add('Document attendu');
    if (item.scheduling && !place.target.traits.includes('action')) lost.add('Contrainte de date');
    out.push({
      sourceId: item.sourceId,
      typeKey: place.target.key,
      title: item.title,
      fields,
      phase,
      ...(item.scheduling && place.target.traits.includes('action') ? { scheduling: item.scheduling } : {}),
      parentSourceId: item.parentSourceId,
      labelNames: item.labelNames,
      lists: place.target.traits.includes('action') ? item.lists.map((l, n): DetailedCopyList => withTicks(l, mode === 'move' ? lists[n] : undefined)) : [],
      ...(item.coverColor !== undefined ? { coverColor: item.coverColor } : {}),
      laterRefs,
    });
    if (item.lists.length > 0 && !place.target.traits.includes('action')) lost.add('Listes à cocher');
  }
  const refKeys = new Map(from.objectTypes.map((t) => [t.key, t.fields.filter(isLinkField).map((f) => f.key)]));
  const stays = source.items.filter((i) => i.deletedAt === null && !ids.has(i.id));
  const pointing = mode === 'copy' ? 0 : stays.filter((i) => (refKeys.get(i.typeKey) ?? []).some((k) => linkedIds(i.fields[k]).some((id) => ids.has(id)))).length;
  const booked = (input.bookings ?? []).filter((b) => ids.has(b.itemId));
  const bookings = mode === 'copy' ? [] : booked.filter((b) => b.movable);
  const shared = out.flatMap((i) => {
    const parts = sharesToWrite(input.shares?.get(i.sourceId) ?? []);
    return parts.length > 0 ? [{ id: i.sourceId, parts, fits: input.sharedTypes?.has(i.typeKey) === true }] : [];
  });
  const shares = new Map(shared.filter((s) => s.fits).map((s) => [s.id, s.parts]));
  return { ok: true, transfer: { ticked, archived, archivedLeft: all.size - ids.size, pointing, runsheetsStay: mode === 'copy' ? 0 : sheets.filter((r) => r.launched).length, runsheetsRefused: input.canPilot ? 0 : going.length, bookings, bookingsStay: booked.length - bookings.length, shares, sharesLeft: shared.length - shares.size, plan: { ...planned.plan, description: '', projectFields: {}, phases: [], items: out }, paths, lost: [...lost], statusReset } };
}

/** Un déplacement garde les cases cochées ; une copie les décoche, comme toute copie. */
const withTicks = (list: DetailedCopyList, source: DetailedCopyList | undefined): DetailedCopyList =>
  source?.details && list.details ? { ...list, details: list.details.map((d, n) => ({ ...d, done: source.details![n]?.done === true })) } : list;
