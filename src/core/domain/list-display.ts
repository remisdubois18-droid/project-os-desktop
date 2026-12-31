/**
 * Affichage d'une vue Liste (D-561, UC-16) : colonnes choisies et regroupement. Fonctions pures, partagées par l'écran et par l'export.
 * Un réglage qui ne convient plus à la méthode (colonne ou champ retiré) est ignoré : la liste se montre comme sans lui.
 */
import type { FieldValue, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef, ViewDef } from '../contracts/method';
import { addDays } from './dates';
import type { GroupLabel } from './card-groups';
import { DUE_GROUPS, dueGroupOf, roleLabel, type DueKey } from './board-axes';
import { computeCockpit } from './cockpit';
import { isListField, isPersonField, namesIn } from './fields';
import { isLinkField, linkedIds } from './link-fields';
import { nestGroups, type Nested } from './list-levels';
import { linkChoices } from './reference-choices';
import { findType, findWorkflow } from './method-model';
import { citedPeople, withoutField } from './people-groups';
import { moduleColumnsFor } from './view-columns';
import { dueDate, dueKey } from './work-due';

const FIELD_GROUP = 'field:';
const isChoiceField = (f: Pick<FieldDef, 'type'>): boolean => f.type === 'enum' || f.type === 'multienum';

const fieldsOf = (def: MethodDefinition, view: ViewDef): FieldDef[] => {
  const seen = new Map<string, FieldDef>();
  for (const key of view.typeKeys) for (const f of findType(def, key)?.fields ?? []) if (!seen.has(f.key)) seen.set(f.key, f);
  return [...seen.values()];
};

/** Le champ `key` dans chaque type de la vue : son genre peut changer d'un type à l'autre. */
const fieldsNamed = (def: MethodDefinition, view: ViewDef, key: string): Map<string, FieldDef> =>
  new Map(view.typeKeys.flatMap((t) => findType(def, t)?.fields.filter((f) => f.key === key).map((f): [string, FieldDef] => [t, f]) ?? []));

/** Colonnes qu'une personne peut montrer : celles de la vue d'abord, puis les autres informations de ses types. */
export function availableColumns(def: MethodDefinition, view: ViewDef): string[] {
  const modules = moduleColumnsFor(def, view.typeKeys).map((c) => c.key);
  const own = view.columns ?? ['ref', 'title', 'state', ...modules];
  const others = ['ref', 'title', ...(view.typeKeys.some((k) => findWorkflow(def, k)) ? ['state'] : []), ...(def.phases.length > 0 ? ['phase'] : []), ...fieldsOf(def, view).filter((f) => f.type !== 'longtext').map((f) => f.key), ...modules];
  return [...new Set([...own, ...others])];
}

/** Colonnes choisies encore proposées, sans doublon ; le titre reste toujours : c'est par lui que la fiche s'ouvre. `null` : celles de la méthode. */
export function chosenColumns(def: MethodDefinition, view: ViewDef, chosen: readonly string[] | null | undefined): string[] | null {
  if (!chosen) return null;
  const known = new Set(availableColumns(def, view));
  const kept = [...new Set(chosen)].filter((k) => known.has(k));
  if (kept.length === 0) return null;
  return kept.includes('title') ? kept : kept[0] === 'ref' ? ['ref', 'title', ...kept.slice(1)] : ['title', ...kept];
}

export interface GroupChoice {
  key: string;
  label: string;
}

/** Regroupements proposés pour cette vue ; « Aucun » vient en premier. */
export function groupChoices(def: MethodDefinition, view: ViewDef, withLabels: boolean): GroupChoice[] {
  const types = view.typeKeys.flatMap((k) => findType(def, k) ?? []);
  return [
    { key: 'none', label: 'Aucun' },
    ...(types.some((t) => t.workflow) ? [{ key: 'state', label: 'Statut' }] : []),
    ...(types.some((t) => dueKey(def, t.key)) ? [{ key: 'due', label: roleLabel(types, 'due') }] : []),
    ...fieldsOf(def, view).filter((f) => isPersonField(f) || isChoiceField(f) || isLinkField(f)).map((f) => ({ key: `${FIELD_GROUP}${f.key}`, label: f.label })),
    ...(def.phases.length > 0 ? [{ key: 'phase', label: 'Étape' }] : []),
    ...(withLabels ? [{ key: 'label', label: 'Étiquette' }] : []),
  ];
}

/** Ce qu'une tâche ajoutée dans un groupe reçoit d'office, pour rester dans ce groupe. */
export interface GroupPreset {
  fields?: Record<string, string | string[]>;
  phase?: string;
  labelId?: string;
}

export interface ListGroup {
  key: string;
  label: string;
  items: Item[];
  /** `null` : on n'ajoute pas depuis ce groupe (un statut se gagne, une échéance passée ne se choisit pas). */
  preset: GroupPreset | null;
}

export interface GroupListInput {
  def: MethodDefinition;
  view: ViewDef;
  /** Éléments déjà filtrés et triés : chaque groupe garde cet ordre. */
  items: readonly Item[];
  by: string;
  today: string;
  labels?: readonly GroupLabel[];
  labelsOf?: (id: string) => readonly GroupLabel[];
  /** Tous les éléments du projet : les noms des groupes d'un champ « lien » (D-733). Absent : `items`. */
  linkable?: readonly Item[] | undefined;
  /** Garde la lecture des noms d'un champ « lien » d'un groupe à l'autre (`groupLevels`). Absent : lus à chaque appel. */
  keepNames?: ((key: string, read: () => LinkNames) => LinkNames) | undefined;
}
/** Éléments qu'un champ « lien » peut désigner : leur nom, et leur place dans l'ordre des références. */
type LinkNames = ReadonlyMap<string, { label: string; rank: number }>;

/** Une tâche ajoutée dans un groupe d'un autre groupe reçoit ce que demandent les deux. */
const bothPresets = (outer: GroupPreset | null, inner: GroupPreset | null): GroupPreset | null => outer && inner && { ...outer, ...inner, ...(outer.fields || inner.fields ? { fields: { ...outer.fields, ...inner.fields } } : {}) };

/** Groupes l'un dans l'autre (D-1386), chaque parent juste avant les siens. Les noms des éléments liés ne se lisent qu'une fois par niveau, jamais par groupe. */
export function groupLevels({ by, items, ...rest }: Omit<GroupListInput, 'by' | 'keepNames'> & { by: readonly string[] }): Nested<ListGroup>[] | null {
  const held = new Map<string, LinkNames>();
  const keepNames = (key: string, read: () => LinkNames) => held.get(key) ?? held.set(key, read()).get(key)!;
  return nestGroups(items, by, (list, one) => groupList({ linkable: items, ...rest, items: list, by: one, keepNames }), (g) => g.items, (outer, g) => ({ ...g, preset: bothPresets(outer.preset, g.preset) }));
}

/** Groupes non vides, dans l'ordre de la méthode ; « Sans … » en dernier. `null` : pas de regroupement. */
export function groupList(a: GroupListInput): ListGroup[] | null {
  const { def, view, items, by } = a;
  const order: { key: string; label: string; preset: GroupPreset | null }[] = [];
  let keysOf: (i: Item) => string[];
  const NONE = '\u0000none';
  const single = (value: (i: Item) => string | null | undefined) => (i: Item) => [value(i) || NONE];

  if (by === 'state') {
    // Deux types peuvent avoir les mêmes mots avec des clés à eux : le libellé fait le groupe.
    for (const t of view.typeKeys) {
      const flow = findWorkflow(def, t);
      for (const s of flow?.states ?? []) {
        const at = order.find((o) => o.key === s.label);
        const first = view.typeKeys[0] === t && flow!.initial === s.key;
        if (!at) order.push({ key: s.label, label: s.label, preset: first ? {} : null });
      }
    }
    keysOf = single((i) => findWorkflow(def, i.typeKey)?.states.find((s) => s.key === i.state)?.label);
    order.push({ key: NONE, label: 'Sans statut', preset: null });
  } else if (by === 'phase') {
    for (const p of def.phases) order.push({ key: p.key, label: p.label, preset: { phase: p.key } });
    const known = new Set(def.phases.map((p) => p.key));
    keysOf = single((i) => (i.phase && known.has(i.phase) ? i.phase : null));
    order.push({ key: NONE, label: 'Sans étape', preset: null });
  } else if (by === 'due') {
    const preset = dueKey(def, view.typeKeys[0] ?? '');
    const tomorrow = addDays(a.today, 1);
    const at = (due: string) => (preset ? { fields: { [preset]: due } } : null);
    const presets: Partial<Record<DueKey, GroupPreset | null>> = { today: at(a.today), tomorrow: at(tomorrow) };
    for (const g of DUE_GROUPS) order.push({ key: g.key, label: g.label, preset: presets[g.key] ?? null });
    order.push({ key: NONE, label: 'Sans échéance', preset: {} });
    const late = new Set(computeCockpit(def, [...items], a.today).overdue.map((e) => e.id));
    keysOf = single((i) => {
      const due = dueDate(def, i);
      return due && dueGroupOf(due, late.has(i.id), a.today);
    });
  } else if (by === 'label') {
    for (const l of a.labels ?? []) order.push({ key: l.id, label: l.name, preset: { labelId: l.id } });
    const known = new Set(order.map((o) => o.key));
    keysOf = (i) => {
      const ids = (a.labelsOf?.(i.id) ?? []).map((l) => l.id).filter((id) => known.has(id));
      return ids.length > 0 ? ids : [NONE];
    };
    order.push({ key: NONE, label: 'Sans étiquette', preset: {} });
  } else if (by.startsWith(FIELD_GROUP)) {
    const key = by.slice(FIELD_GROUP.length);
    const field = fieldsOf(def, view).find((f) => f.key === key);
    if (field && isLinkField(field)) {
      // Lien (D-733) : un groupe par élément désigné, sous chacun s'il y en a plusieurs. Un élément supprimé ne fait pas de groupe.
      const sameKey = fieldsNamed(def, view, key);
      const read = (): LinkNames => {
        const choices = new Map([...sameKey.values()].filter(isLinkField).flatMap((f) => linkChoices(a.linkable ?? items, f.refType)).map((c): [string, string] => [c.id, c.label]));
        return new Map([...choices].map(([id, label], rank) => [id, { label, rank }]));
      };
      const names = a.keepNames ? a.keepNames(key, read) : read();
      keysOf = (i) => {
        const f = sameKey.get(i.typeKey);
        const ids = f && isLinkField(f) ? linkedIds(i.fields[key]).filter((id) => names.has(id)) : [];
        return ids.length > 0 ? ids : [NONE];
      };
      // Seulement les éléments désignés ici, dans l'ordre des références.
      const cited = [...new Set(items.flatMap(keysOf))].flatMap((id) => ((n) => (n ? [{ id, ...n }] : []))(names.get(id))).sort((x, y) => x.rank - y.rank);
      for (const { id, label } of cited) order.push({ key: id, label, preset: { fields: { [key]: field.type === 'references' ? [id] : id } } });
      order.push({ key: NONE, label: withoutField(field.label), preset: {} });
      return grouped(order, items, keysOf);
    }
    if (!field || (!isPersonField(field) && !isChoiceField(field))) return null;
    // Plusieurs personnes (D-613) ou plusieurs choix (D-1386) : un élément est dans le groupe de chacun, comme pour les étiquettes.
    // Lu selon le type de l'élément : un autre type de la vue peut porter cette clé avec une seule personne, un choix, ou un texte (jamais un groupe).
    const many = isListField(field);
    const sameKey = fieldsNamed(def, view, key);
    const values = (i: Item) => {
      const own = sameKey.get(i.typeKey);
      return own && isChoiceField(own) ? [...new Set(namesIn(i.fields[key]))] : citedPeople(def, i, key);
    };
    const optionLabels = new Map([...sameKey.values()].flatMap((f) => (f.options ?? []).map((o): [string, string] => [o.key, o.label])).reverse());
    const present = [...new Set(items.flatMap(values))];
    const known = isChoiceField(field) ? (field.options ?? []).map((o) => o.key) : [];
    const rest = present.filter((v) => !known.includes(v)).sort((x, y) => x.localeCompare(y, 'fr'));
    for (const v of [...known, ...rest]) order.push({ key: v, label: optionLabels.get(v) ?? v, preset: { fields: { [key]: many ? [v] : v } } });
    keysOf = (i) => (values(i).length > 0 ? values(i) : [NONE]);
    order.push({ key: NONE, label: withoutField(field.label), preset: {} });
  } else return null;
  return grouped(order, items, keysOf);
}

function grouped(order: readonly Omit<ListGroup, 'items'>[], items: readonly Item[], keysOf: (i: Item) => string[]): ListGroup[] {
  const members = new Map<string, Item[]>();
  for (const i of items)
    for (const k of keysOf(i)) {
      const at = members.get(k);
      if (at) at.push(i);
      else members.set(k, [i]);
    }
  return order.flatMap((o) => {
    const found = members.get(o.key);
    return found ? [{ ...o, items: found }] : [];
  });
}

/**
 * Ce que la création écrit d'office : la valeur du groupe, seulement dans un champ que ce type possède et qui peut la recevoir. Deux types
 * peuvent porter la même clé avec des genres différents (D-613). `start` : ce que la vue exige déjà ; ses personnes sont gardées.
 */
export function presetFields(type: ObjectTypeDef, preset: GroupPreset, types: readonly ObjectTypeDef[] = [type], start: Readonly<Record<string, FieldValue>> = {}): Record<string, FieldValue> {
  const isChoice = (key: string, value: string) => types.some((t) => t.fields.some((f) => f.key === key && f.options?.some((o) => o.key === value)));
  const out: Record<string, FieldValue> = {};
  for (const [key, value] of Object.entries(preset.fields ?? {})) {
    const field = type.fields.find((f) => f.key === key);
    const names = namesIn(value);
    const [first] = names;
    if (!field || first === undefined) continue;
    if (isPersonField(field) && isChoice(key, first)) continue;
    if (isChoiceField(field) && !field.options?.some((o) => o.key === first)) continue;
    if (field.type === 'references') out[key] = [...new Set([...linkedIds(start[key]), ...names])];
    else out[key] = field.type === 'people' || field.type === 'multienum' ? [...new Set([...namesIn(start[key]), ...names])] : first;
  }
  return out;
}
