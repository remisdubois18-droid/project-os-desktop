/**
 * « Toutes les tâches » en liste (D-922) : colonnes et filtre communs à des projets de méthodes différentes. Fonctions pures.
 *
 * Le projet, la référence, le titre, le statut, le responsable et les dates de début et de fin se lisent par leur rôle : chaque type a son champ.
 * Une autre information est commune quand elle porte le même nom et le même genre dans deux méthodes ; ses choix se comparent par leur libellé,
 * jamais par leur clé. Un champ qui désigne des éléments ou des fichiers n'a pas de sens d'un projet à l'autre : il n'est pas proposé.
 */
import type { FieldValues, Item } from '../contracts/entities';
import { nestGroups, type ColumnSort, type Nested } from './list-levels';
import { totalReader, vatOf } from '../vat';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { COMMON_COLUMNS, COMMON_LABELS, type CommonColumn } from './all-tasks';
import { fieldKind, fieldUnit } from './field-kind';
import type { ReadyColor } from './color-rules';
import { rulesHold, type RuleContext, type RuleField, type RuleKind, type RuleValue } from './filter-rules';
import { itemFilterValue } from './item-filter-fields';
import type { LabelColorKey } from './labels';
import type { TotalRead } from './list-totals';
import { findType, findWorkflow } from './method-model';
import { projectPrefix, qualifiedRef } from './qualified-ref';
import { searchFold } from './search-text';
import { dueKey } from './work-due';

export interface TaskFacts {
  item: Item;
  column: CommonColumn;
  person: string | null;
  due: string | null;
}
export interface TasksOwner {
  project: { id: string; name: string; code?: string | null | undefined };
  def: MethodDefinition;
  tasks: readonly TaskFacts[];
}

/** Colonnes communes à toutes les méthodes, dans l'ordre de départ. */
export const TASK_COLUMNS: readonly { key: string; label: string; kind: RuleKind }[] = [
  { key: 'project', label: 'Projet', kind: 'choice' },
  { key: 'ref', label: 'Référence', kind: 'text' },
  { key: 'title', label: 'Titre', kind: 'text' },
  { key: 'state', label: 'Statut', kind: 'choice' },
  { key: 'person', label: 'Responsable', kind: 'person' },
  { key: 'start', label: 'Début', kind: 'date' },
  { key: 'due', label: 'Échéance', kind: 'date' },
];
export const START_COLUMNS: readonly string[] = TASK_COLUMNS.map((c) => c.key);
/** Avancement commun du Kanban : se filtre et se regroupe, sans colonne à lui (le statut le dit déjà). */
const PROGRESS = 'progress';

const own = new WeakMap<MethodDefinition, Map<string, ReadonlyMap<string, FieldDef>>>();
const columnOf = (f: FieldDef): string => `f:${fieldKind(f)}:${searchFold(f.label).trim()}`.slice(0, 120);

/** Champ de ce type derrière chaque colonne. */
export function ownFields(def: MethodDefinition, typeKey: string): ReadonlyMap<string, FieldDef> {
  let types = own.get(def);
  if (!types) own.set(def, (types = new Map()));
  const known = types.get(typeKey);
  if (known) return known;
  const type = findType(def, typeKey);
  const out = new Map<string, FieldDef>();
  const roles = { person: type?.roles?.assignee, start: type?.roles?.start, due: dueKey(def, typeKey) };
  for (const [column, key] of Object.entries(roles)) {
    const field = type?.fields.find((f) => f.key === key);
    if (field) out.set(column, field);
  }
  const taken = new Set([...out.values()].map((f) => f.key));
  for (const f of type?.fields ?? []) {
    if (taken.has(f.key) || f.type === 'reference' || f.type === 'references' || f.type === 'file') continue;
    const column = columnOf(f);
    if (!out.has(column)) out.set(column, f);
  }
  types.set(typeKey, out);
  return out;
}

const KIND_WORDS: Record<RuleKind, string> = { text: 'texte', number: 'nombre', date: 'date', choice: 'choix', person: 'personne', flag: 'oui ou non', file: 'fichier' };

/** Informations que ces projets partagent ou ont en propre, pour la fenêtre des conditions : les communes d'abord, puis les autres par nom. */
export function taskFields(owners: readonly TasksOwner[], people: readonly string[]): RuleField[] {
  const states = new Set<string>();
  const extra = new Map<string, { label: string; kind: RuleKind; options: Set<string>; units: Set<string> }>();
  const seen = new Set<string>();
  for (const { project, def, tasks } of owners) {
    for (const typeKey of new Set(tasks.map((t) => t.item.typeKey))) {
      seen.add(project.id);
      for (const s of findWorkflow(def, typeKey)?.states ?? []) states.add(s.label);
      for (const [key, f] of ownFields(def, typeKey)) {
        if (!key.startsWith('f:')) continue;
        const kind = fieldKind(f);
        const at = extra.get(key) ?? { label: f.label, kind, options: new Set<string>(), units: new Set<string>() };
        for (const o of f.options ?? []) at.options.add(o.label);
        at.units.add(fieldUnit(f));
        extra.set(key, at);
      }
    }
  }
  const named = people.map((n) => ({ value: n, label: n }));
  const words = (list: Iterable<string>) => [...list].map((l) => ({ value: l, label: l }));
  const labels = [...extra.values()].map((e) => searchFold(e.label));
  const twice = (label: string) => labels.filter((l) => l === searchFold(label)).length > 1 || TASK_COLUMNS.some((c) => searchFold(c.label) === searchFold(label));
  return [
    ...TASK_COLUMNS.map((c): RuleField => {
      if (c.key === 'project') return { ...c, long: true, options: owners.filter((o) => seen.has(o.project.id)).map((o) => ({ value: o.project.id, label: o.project.name })) };
      if (c.key === 'state') return { ...c, options: words(states) };
      return c.key === 'person' ? { ...c, long: true, options: named } : { ...c };
    }),
    { key: PROGRESS, label: 'Avancement commun', kind: 'choice', options: COMMON_COLUMNS.map((c) => ({ value: c, label: COMMON_LABELS[c] })) },
    ...[...extra]
      .map(([key, e]): RuleField => {
        const unit = e.units.size === 1 ? [...e.units][0]! : '';
        return { key, label: twice(e.label) ? `${e.label} (${KIND_WORDS[e.kind]})` : e.label, kind: e.kind, ...(unit ? { unit } : {}), ...(e.kind === 'choice' ? { options: words(e.options) } : e.kind === 'person' ? { long: true, options: named } : {}) };
      })
      .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
  ];
}

const NO_LABELS = { labelIdsOf: () => [] };

/** Valeur d'une information pour une tâche ; un choix est rendu par ses libellés. */
export function taskValue(owner: Pick<TasksOwner, 'project' | 'def'>, task: TaskFacts, { key, kind }: Pick<RuleField, 'key' | 'kind'>): RuleValue {
  const { item } = task;
  switch (key) {
    case 'project':
      return [owner.project.id];
    case 'ref':
      return qualifiedRef(owner.project, item.ref);
    case PROGRESS:
      return [task.column];
    case 'due':
      return task.due;
    case 'title':
    case 'state':
      return itemFilterValue(owner.def, item, { key, kind }, NO_LABELS);
  }
  const field = ownFields(owner.def, item.typeKey).get(key);
  if (!field) return kind === 'choice' || kind === 'person' || kind === 'flag' ? [] : null;
  const value = itemFilterValue(owner.def, item, { key: field.key, kind }, NO_LABELS);
  return kind === 'choice' && Array.isArray(value) ? value.map((v: string) => field.options?.find((o) => o.key === v)?.label ?? v) : value;
}

const FRENCH = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

export interface TaskLine<O extends TasksOwner = TasksOwner> {
  owner: O;
  task: O['tasks'][number];
}

/** Lignes triées, un tri départageant le précédent (D-1386), puis par référence. */
export function sortTaskLines<O extends TasksOwner>(lines: readonly TaskLine<O>[], sorts: ColumnSort | readonly ColumnSort[], fields: ReadonlyMap<string, RuleField>): TaskLine<O>[] {
  const refs = new Map(lines.map((l) => [l, qualifiedRef(l.owner.project, l.task.item.ref)]));
  const orders = [sorts].flat().map((s) => compareLines(lines, s, fields));
  return [...lines].sort((a, b) => orders.reduce((d, order) => d || order(a, b), 0) || FRENCH.compare(refs.get(a)!, refs.get(b)!));
}

/** Sans valeur en dernier dans les deux sens, le statut par son avancement, le reste en français. */
function compareLines<O extends TasksOwner>(lines: readonly TaskLine<O>[], sort: ColumnSort, fields: ReadonlyMap<string, RuleField>): (a: TaskLine<O>, b: TaskLine<O>) => number {
  const field = fields.get(sort.key) ?? { key: 'due', kind: 'date' as const };
  const ranks = new Map((field as RuleField).options?.map((o, i) => [o.value, i]) ?? []);
  const keyOf = ({ owner, task }: TaskLine<O>): string | number | null => {
    if (field.key === 'project') return owner.project.name;
    const value = taskValue(owner, task, field);
    if (field.key === 'state') return Array.isArray(value) && value.length > 0 ? COMMON_COLUMNS.indexOf(task.column) * 10_000 + (ranks.get(value[0] as string) ?? 9_999) : null;
    if (!Array.isArray(value)) return value === '' ? null : (value as string | number | null);
    if (value.length === 0) return null;
    return field.kind === 'choice' ? (ranks.get(value[0] as string) ?? 9_999) : value.join(', ');
  };
  const keys = new Map(lines.map((l) => [l, keyOf(l)]));
  const compare = (a: string | number, b: string | number) => (typeof a === 'number' && typeof b === 'number' ? a - b : FRENCH.compare(String(a), String(b)));
  return (x, y) => {
    const [a, b] = [keys.get(x)!, keys.get(y)!];
    return Number(a === null) - Number(b === null) || (a === null ? 0 : compare(a, b) * sort.dir);
  };
}

export const TASK_GROUPS: readonly { key: string; label: string }[] = [
  { key: 'none', label: 'Aucun' },
  { key: 'project', label: 'Projet' },
  { key: 'person', label: 'Responsable' },
  { key: PROGRESS, label: 'Avancement commun' },
];

export interface TaskGroup<O extends TasksOwner = TasksOwner> {
  key: string;
  label: string;
  lines: TaskLine<O>[];
}

/** Groupes non vides, dans l'ordre des projets, des noms ou de l'avancement ; `null` : pas de regroupement. */
export function groupTaskLines<O extends TasksOwner>(lines: readonly TaskLine<O>[], by: string): TaskGroup<O>[] | null {
  if (by === 'none' || !TASK_GROUPS.some((g) => g.key === by)) return null;
  const groups = new Map<string, TaskGroup<O>>();
  for (const line of lines) {
    const { project } = line.owner;
    const { person, column } = line.task;
    const [key, label] = by === 'project' ? [project.id, `${projectPrefix(project)} · ${project.name}`] : by === 'person' ? [person ? `p:${person}` : '', person ?? 'Sans responsable'] : [column, COMMON_LABELS[column]];
    const at = groups.get(key);
    if (at) at.lines.push(line);
    else groups.set(key, { key, label, lines: [line] });
  }
  const list = [...groups.values()];
  if (by === PROGRESS) return list.sort((a, b) => COMMON_COLUMNS.indexOf(a.key as CommonColumn) - COMMON_COLUMNS.indexOf(b.key as CommonColumn));
  return list.sort((a, b) => Number(a.key === '') - Number(b.key === '') || FRENCH.compare(a.label, b.label));
}

/** Groupes l'un dans l'autre (D-1386), chaque parent juste avant les siens. */
export const taskGroupLevels = <O extends TasksOwner>(lines: readonly TaskLine<O>[], by: readonly string[]): Nested<TaskGroup<O>>[] | null => nestGroups(lines, by, groupTaskLines<O>, (g) => g.lines);

/** Colonnes choisies encore proposées ; le titre reste toujours. */
export function shownTaskColumns(chosen: readonly string[] | null | undefined, available: readonly string[]): string[] {
  const kept = [...new Set(chosen ?? START_COLUMNS)].filter((c) => available.includes(c));
  return kept.includes('title') ? kept : ['title', ...kept];
}

/** Couleur de chaque tâche colorée (D-1165) : la première règle remplie donne la sienne. */
export function taskColors(owners: readonly TasksOwner[], ready: readonly ReadyColor[], fields: ReadonlyMap<string, RuleField>, reads: RuleContext): Map<string, LabelColorKey> {
  const out = new Map<string, LabelColorKey>();
  if (ready.length === 0) return out;
  for (const owner of owners)
    for (const task of owner.tasks) {
      const hit = ready.find((r) => rulesHold(r.rules, fields, (key) => taskValue(owner, task, fields.get(key)!), reads));
      if (hit) out.set(task.item.id, hit.color);
    }
  return out;
}

/** Nombre d'une colonne commune pour une tâche (D-1166) : chaque projet le lit dans son champ, avec sa devise et sa TVA. */
export function taskTotals(owners: readonly (TasksOwner & { project: { fields?: FieldValues | undefined }; items: readonly Item[] })[]): (line: { owner: TasksOwner; task: TaskFacts }, column: string) => TotalRead | null {
  const readers = new Map(owners.map((o) => [o.project.id, totalReader(o.def, vatOf(o.project.fields), o.items)]));
  return ({ owner, task }, column) => {
    const field = ownFields(owner.def, task.item.typeKey).get(column);
    return field ? (readers.get(owner.project.id)?.(task.item, field.key) ?? null) : null;
  };
}
