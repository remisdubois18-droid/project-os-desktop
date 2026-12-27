/**
 * Totaux sur les éléments liés (D-611, UC-11, UC-16) : « budget de toutes les actions de ce lot », « réserves encore ouvertes ». Fonctions
 * pures, partagées par la fiche, les vues, les exports et le Studio. Un total est calculé à la lecture : il n'est jamais écrit, ni saisi.
 * Les éléments supprimés ou annulés ne comptent pas (même règle que les cumuls du découpage, D-259).
 */
import type { Issue } from '../contracts/errors';
import type { Item, Link, ModuleCell, ModuleColumnDef } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef, RollupDef, RollupOp } from '../contracts/method';
import { conditionFields, evaluateCondition } from './conditions';
import { isIsoDate } from './dates';
import { shownField } from './amount-fields';
import { displayValue } from './fields';
import { findState, findType, findWorkflow } from './method-model';
import { isLinkField, linkedIds } from './link-fields';

export const ROLLUP_MODULE = 'rollup';
export const rollupColumn = (key: string): string => `${ROLLUP_MODULE}.${key}`;
export const isRollupColumn = (column: string): boolean => column.startsWith(`${ROLLUP_MODULE}.`);

export const ROLLUP_OP_LABELS: Record<RollupOp, string> = {
  count: 'Nombre d’éléments',
  sum: 'Somme',
  avg: 'Moyenne',
  min: 'Plus petite valeur',
  max: 'Plus grande valeur',
  done: 'Part terminée',
};

/** Le calcul lit-il un champ ? */
export const readsField = (op: RollupOp): boolean => op !== 'count' && op !== 'done';

/** Champs d'un type sur lesquels le calcul est possible. */
export function rollupFields(type: ObjectTypeDef | undefined, op: RollupOp): FieldDef[] {
  if (!readsField(op)) return [];
  return (type?.fields ?? []).filter((f) => f.type === 'number' || (f.type === 'date' && (op === 'min' || op === 'max')));
}

/** Ce que compte un total, en mots : « Somme de « Budget » des actions reliées ». */
export function rollupWords(def: MethodDefinition, r: RollupDef): string {
  const type = findType(def, r.typeKey);
  const field = type?.fields.find((f) => f.key === r.field)?.label ?? r.field;
  const reference = typeof r.via === 'object' ? r.via.reference : '';
  const via =
    r.via === 'children' ? 'sous-éléments' : r.via === 'links' ? 'éléments reliés par un lien' : `éléments reliés par leur champ « ${type?.fields.find((f) => f.key === reference)?.label ?? reference} »`;
  return `${ROLLUP_OP_LABELS[r.op]}${readsField(r.op) ? ` de « ${field} »` : ''}, type « ${type?.label ?? r.typeKey} », ${via}${r.where ? ', seulement ceux que la condition retient' : ''}. Les éléments annulés ne comptent pas.`;
}

/** Colonnes proposées par les totaux de la méthode ; deux types peuvent partager une clé, donc une colonne. */
export function rollupViewColumns(def: MethodDefinition): ModuleColumnDef[] {
  const out = new Map<string, ModuleColumnDef>();
  for (const t of def.objectTypes) {
    for (const r of t.rollups ?? []) {
      const key = rollupColumn(r.key);
      const known = out.get(key);
      if (known) known.typeKeys.push(t.key);
      else out.set(key, { key, module: ROLLUP_MODULE, label: r.label, typeKeys: [t.key], description: rollupWords(def, r) });
    }
  }
  return [...out.values()];
}

type Source = Pick<Item, 'id' | 'typeKey' | 'ref' | 'title' | 'state' | 'fields' | 'deletedAt' | 'parentId'>;

/** Éléments comptés, par élément qui porte le total. */
function related(def: MethodDefinition, r: RollupDef, items: readonly Source[], links: readonly Pick<Link, 'fromId' | 'toId'>[]): Map<string, Source[]> {
  const workflow = findWorkflow(def, r.typeKey);
  const counted = new Map<string, Source>();
  for (const i of items) {
    if (i.typeKey !== r.typeKey || i.deletedAt) continue;
    const category = findState(workflow, i.state)?.category ?? null;
    if (category === 'cancelled') continue;
    if (r.where && !evaluateCondition(r.where, { title: i.title, state: i.state, fields: i.fields, category }).ok) continue;
    counted.set(i.id, i);
  }
  const out = new Map<string, Map<string, Source>>();
  const add = (owner: unknown, i: Source | undefined): void => {
    if (typeof owner !== 'string' || !i || owner === i.id) return;
    const own = out.get(owner) ?? new Map<string, Source>();
    // Deux liens entre les mêmes fiches ne comptent qu'une fois.
    out.set(owner, own.set(i.id, i));
  };
  if (r.via === 'links') {
    for (const l of links) {
      add(l.fromId, counted.get(l.toId));
      add(l.toId, counted.get(l.fromId));
    }
  } else {
    for (const i of counted.values()) for (const owner of r.via === 'children' ? [i.parentId] : linkedIds(i.fields[r.via.reference])) add(owner, i);
  }
  return new Map([...out].map(([id, own]) => [id, [...own.values()]]));
}

/** Arrondi qui efface les restes de calcul binaire (0,1 + 0,2), sans perdre une décimale saisie. */
const clean = (n: number): number => Math.round(n * 1e6) / 1e6;

/** Présentation du résultat : celle du champ ; une somme de notes ou d'avancements n'est ni une note ni un avancement. */
function shownAs(field: FieldDef, op: RollupOp): FieldDef {
  if (op === 'sum' && (field.format === 'rating' || field.format === 'progress' || field.format === 'percent')) return { key: field.key, label: field.label, type: 'number' };
  return op === 'avg' && field.type === 'number' ? { ...field, decimals: Math.max(field.decimals ?? 2, 2) } : field;
}

const SHOWN_REFS = 8;

function cellOf(def: MethodDefinition, r: RollupDef, own: readonly Source[]): ModuleCell | null {
  const cell = (text: string, sort: number | string | null, used: readonly Source[]): ModuleCell => {
    const missing = own.length - used.length;
    if (used.length === 0 && missing > 0) return { text, sort, tone: null, color: null, detail: `Sans valeur : ${missing}.` };
    const refs = used.slice(0, SHOWN_REFS).map((i) => i.ref).join(', ');
    const more = used.length > SHOWN_REFS ? ` et ${used.length - SHOWN_REFS} de plus` : '';
    return { text, sort, tone: null, color: null, detail: `${used.length === 0 ? 'Aucun élément compté' : `Comptés : ${refs}${more}`}.${missing > 0 ? ` Sans valeur : ${missing}.` : ''}` };
  };
  if (r.op === 'count') return cell(String(own.length), own.length, own);
  if (r.op === 'done') {
    const flow = findWorkflow(def, r.typeKey);
    const done = own.filter((i) => findState(flow, i.state)?.category === 'done').length;
    // En pour cent, comme un champ de cette présentation ; jamais 100 % s'il en reste un.
    return own.length === 0 ? null : cell(`${Math.floor((done * 100) / own.length)} % (${done} sur ${own.length})`, Math.round((done * 10_000) / own.length) / 100, own);
  }
  const field = findType(def, r.typeKey)?.fields.find((f) => f.key === r.field);
  if (!field || own.length === 0) return null;
  if (field.type === 'date') {
    const used = own.filter((i) => isIsoDate(i.fields[field.key]));
    const dates = used.map((i) => i.fields[field.key] as string).sort();
    const value = r.op === 'min' ? dates[0] : dates.at(-1);
    return value === undefined ? cell('', null, used) : cell(displayValue(field, value), value, used);
  }
  const used = own.filter((i) => typeof i.fields[field.key] === 'number' && Number.isFinite(i.fields[field.key]));
  if (used.length === 0) return cell('', null, used);
  const values = used.map((i) => i.fields[field.key] as number);
  const sum = values.reduce((a, b) => a + b, 0);
  const value = clean(r.op === 'sum' ? sum : r.op === 'avg' ? sum / values.length : values.reduce((a, b) => (r.op === 'min' ? Math.min(a, b) : Math.max(a, b))));
  return cell(displayValue(shownAs(shownField(def, r.typeKey, field), r.op), value), value, used);
}

/** Valeurs d'une colonne de total, par élément. Aucun élément relié : absent (un nombre d'éléments vaut 0) ; reliés sans valeur : texte vide. */
export function rollupCells(def: MethodDefinition, column: string, items: readonly Source[], links: readonly Pick<Link, 'fromId' | 'toId'>[]): Record<string, ModuleCell> {
  const out: Record<string, ModuleCell> = {};
  for (const t of def.objectTypes) {
    const r = t.rollups?.find((x) => rollupColumn(x.key) === column);
    if (!r) continue;
    const byOwner = related(def, r, items, links);
    for (const i of items) {
      if (i.typeKey !== t.key || i.deletedAt) continue;
      const cell = cellOf(def, r, byOwner.get(i.id) ?? []);
      if (cell) out[i.id] = cell;
    }
  }
  return out;
}

/** La colonne a-t-elle besoin des liens du projet ? */
export const readsLinks = (def: MethodDefinition, column: string): boolean => def.objectTypes.some((t) => t.rollups?.some((r) => r.via === 'links' && rollupColumn(r.key) === column));

const hasLinked = (c: RollupDef['where']): boolean => !!c && JSON.stringify(c).includes('"op":"linked"');

/** Ce qui empêche un total d'être calculé, en phrases. */
export function rollupProblems(def: MethodDefinition, r: RollupDef, owner?: ObjectTypeDef): string[] {
  const type = findType(def, r.typeKey);
  if (!type) return [`Le total « ${r.label} » compte un type inconnu : ${r.typeKey}.`];
  const out: string[] = [];
  if (typeof r.via === 'object') {
    const { reference } = r.via;
    const f = type.fields.find((x) => x.key === reference);
    if (!f) out.push(`Le total « ${r.label} » passe par un champ absent du type « ${type.label} » : ${reference}.`);
    else if (!isLinkField(f)) out.push(`Le total « ${r.label} » passe par « ${f.label} », qui n’est pas une référence.`);
    // Sinon le total resterait vide : ce champ ne désigne jamais un élément de ce type.
    else if (owner && f.refType !== owner.key) out.push(`Le total « ${r.label} » passe par « ${f.label} », qui ne mène pas au type « ${owner.label} ».`);
  }
  if (readsField(r.op)) {
    const f = type.fields.find((x) => x.key === r.field);
    if (!r.field) out.push(`Choisissez le champ à lire pour le total « ${r.label} ».`);
    else if (!f) out.push(`Le total « ${r.label} » lit un champ absent du type « ${type.label} » : ${r.field}.`);
    else if (!rollupFields(type, r.op).includes(f)) out.push(`Le total « ${r.label} » ne peut pas se calculer sur « ${f.label} ».`);
  } else if (r.field) out.push(`Le total « ${r.label} » ne lit pas de champ : retirez-le.`);
  if (r.op === 'done' && !type.workflow) out.push(`Le total « ${r.label} » compte les éléments terminés, mais le type « ${type.label} » n’a pas de statuts.`);
  if (r.where) {
    if (hasLinked(r.where)) out.push(`La condition du total « ${r.label} » ne peut pas porter sur les éléments liés.`);
    const known = new Set(['title', 'category', ...(type.workflow ? ['state'] : []), ...type.fields.map((f) => f.key)]);
    for (const k of new Set(conditionFields(r.where))) if (!known.has(k)) out.push(`La condition du total « ${r.label} » utilise un champ inconnu : ${k}.`);
  }
  return out;
}

/** Contrôle des totaux d'un type, pour la validation de la méthode. */
export function rollupIssues(def: MethodDefinition, type: ObjectTypeDef, path: string): Issue[] {
  const seen = new Set<string>();
  return (type.rollups ?? []).flatMap((r, i) => {
    const p = `${path}.rollups[${i}]`;
    const out: Issue[] = rollupProblems(def, r, type).map((message) => ({ path: p, message }));
    if (seen.has(r.key)) out.push({ path: p, message: `Deux totaux du type « ${type.label} » ont le même nom court : ${r.key}.` });
    seen.add(r.key);
    // Une clé partagée fait une seule colonne : son nom, son calcul et son genre de valeur doivent être les mêmes partout.
    const kind = (x: RollupDef) => JSON.stringify([x.label, x.op, findType(def, x.typeKey)?.fields.find((f) => f.key === x.field)?.type]);
    if (def.objectTypes.some((t) => t.key !== type.key && t.rollups?.some((x) => x.key === r.key && kind(x) !== kind(r)))) out.push({ path: p, message: `Le total « ${r.label} » partage sa colonne avec un total différent d’un autre type : ${r.key}.` });
    return out;
  });
}

/** Après le retrait d'un type ou d'un champ : totaux devenus impossibles, et colonnes de totaux qui n'existent plus, retirés avec lui. */
export function withoutLostRollups(before: MethodDefinition, after: MethodDefinition): MethodDefinition {
  const fine = new Set(before.objectTypes.flatMap((t) => (t.rollups ?? []).filter((r) => rollupProblems(before, r).length === 0)));
  const objectTypes = after.objectTypes.map((t) => {
    if (!t.rollups) return t;
    const kept = t.rollups.filter((r) => !fine.has(r) || rollupProblems(after, r).length === 0);
    if (kept.length === t.rollups.length) return t;
    const { rollups: _r, ...rest } = t;
    return kept.length > 0 ? { ...rest, rollups: kept } : rest;
  });
  return withoutLostColumns({ ...after, objectTypes });
}

/** Colonnes, et tri de départ, d'un total qui n'existe plus pour les types de la vue. */
export function withoutLostColumns(def: MethodDefinition): MethodDefinition {
  const known = rollupViewColumns(def);
  const lost = (typeKeys: readonly string[], c: string): boolean => isRollupColumn(c) && !known.some((k) => k.key === c && k.typeKeys.some((t) => typeKeys.includes(t)));
  return {
    ...def,
    views: def.views.map((v) => {
      const { sort, ...rest } = v;
      const kept = sort && !lost(v.typeKeys, sort.key) ? v : rest;
      return v.columns?.some((c) => lost(v.typeKeys, c)) ? { ...kept, columns: v.columns.filter((c) => !lost(v.typeKeys, c)) } : kept;
    }),
  };
}
