/**
 * Axes du tableau Kanban (D-550, UC-16) : ranger les mêmes cartes par responsable, priorité, étiquette, échéance, type, phase ou par un
 * champ de la méthode, en lignes ou à la place des colonnes. Fonctions pures : dans quels groupes est une carte, et quelle valeur elle
 * prend quand on la dépose dans un groupe. Rien n'est écrit ici ; un groupe qui ne correspond à aucune valeur précise dit pourquoi.
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { addDays, dayNumber } from './dates';
import type { LabelRecord } from './labels';
import { foldText } from './text';
import { isPersonField, namesIn, PEOPLE_MAX } from './fields';
import { isLinkField, linkedIds, REFERENCES_MAX } from './link-fields';
import { linkChoices } from './reference-choices';

/** `field:<clé>` : un champ à liste, une personne, un oui/non ou un lien vers des éléments (D-733). */
export type BoardAxis = 'person' | 'priority' | 'label' | 'due' | 'type' | 'phase' | `field:${string}`;

/** Clé du groupe des cartes sans valeur ; elle ne peut pas être une valeur (les autres clés commencent par « = »). */
export const NO_VALUE = 'none';
const keyOf = (value: string): string => `=${value}`;

export interface AxisCard {
  id: string;
  typeKey: string;
  fields: Readonly<Record<string, unknown>>;
  phase: string | null;
}

export interface AxisContext {
  def: MethodDefinition;
  /** Types des cartes du tableau. */
  typeKeys: readonly string[];
  cards: readonly AxisCard[];
  /** Étiquettes du projet ; vide si elles ne sont pas lues. */
  labels: readonly LabelRecord[];
  labelIdsOf: (itemId: string) => readonly string[];
  /** Cartes en retard, telles que le tableau les marque. */
  late: ReadonlySet<string>;
  today: string;
  /** Jours travaillés du projet ; absent (pas encore lus, ou illisibles) : du lundi au vendredi. */
  isWorkday?: ((iso: string) => boolean) | undefined;
  /** Éléments du projet qu'un champ « lien » peut désigner (D-733) ; absents : le champ est lu comme vide. */
  linkable?: ReadonlyMap<string, LinkTarget> | undefined;
}

export interface LinkTarget {
  id: string;
  typeKey: string;
  ref: string;
  title: string;
  deletedAt: string | null;
}

export interface AxisChoice {
  key: BoardAxis;
  label: string;
}

export interface AxisGroup {
  key: string;
  label: string;
  /** Couleur de l'étiquette (clé de la palette). */
  color?: string;
}

/** Ce qu'une carte doit recevoir pour entrer dans un groupe ; `null` : elle y est déjà. */
export interface AxisChange {
  fields?: Record<string, string | boolean | string[] | null>;
  phase?: string | null;
  attach?: string;
  detach?: string;
}
export type AxisPlan = { ok: true; change: AxisChange | null } | { ok: false; reason: string };

const typesIn = (ctx: Pick<AxisContext, 'def' | 'typeKeys'>): ObjectTypeDef[] => ctx.def.objectTypes.filter((t) => ctx.typeKeys.includes(t.key));

/** Champ d'un type qui porte l'axe ; `undefined` : ce type n'en a pas. */
function fieldKeyOf(type: ObjectTypeDef | undefined, axis: BoardAxis): string | undefined {
  if (axis === 'person') return type?.roles?.assignee;
  if (axis === 'priority') return type?.roles?.priority;
  if (axis === 'due') return type?.roles?.due ?? type?.roles?.date;
  return axis.startsWith('field:') ? axis.slice('field:'.length) : undefined;
}

const fieldOf = (type: ObjectTypeDef | undefined, axis: BoardAxis) => {
  const key = fieldKeyOf(type, axis);
  return key === undefined ? undefined : type?.fields.find((f) => f.key === key);
};

const ROLE_WORD = { person: 'Responsable', priority: 'Priorité', due: 'Échéance' } as const;
/** Nom d'une information du tableau : celui de la méthode quand tous les types la nomment pareil (« Classe de service »), sinon le mot général. */
export function roleLabel(types: readonly ObjectTypeDef[], axis: keyof typeof ROLE_WORD): string {
  const [name, ...others] = new Set(types.flatMap((t) => fieldOf(t, axis)?.label ?? []));
  return name !== undefined && others.length === 0 ? name : ROLE_WORD[axis];
}

const GROUPABLE = new Set(['enum', 'person', 'people', 'boolean', 'reference', 'references']);
/** Au-delà, seuls les éléments désignés par une carte ont leur groupe : le tableau resterait illisible (D-733). */
export const LINK_GROUPS_MAX = 30;

/** Éléments désignés que le champ peut encore désigner : un élément à la corbeille, ou d'un autre type que celui du champ, ne fait pas de groupe. */
const liveLinks = (value: unknown, field: Pick<FieldDef, 'refType'>, ctx: Pick<AxisContext, 'linkable'>): string[] =>
  linkedIds(value).filter((id) => {
    const target = ctx.linkable?.get(id);
    return target?.deletedAt === null && (!field.refType || target.typeKey === field.refType);
  });

/** Axes proposés pour ce tableau, les plus courants d'abord ; un axe qui ne ferait qu'un seul groupe n'est pas proposé. */
export function axisChoices(ctx: Pick<AxisContext, 'def' | 'typeKeys' | 'labels'>): AxisChoice[] {
  const types = typesIn(ctx);
  const has = (axis: BoardAxis) => types.some((t) => fieldOf(t, axis) !== undefined);
  const out: AxisChoice[] = [];
  if (has('person')) out.push({ key: 'person', label: roleLabel(types, 'person') });
  if (has('priority')) out.push({ key: 'priority', label: roleLabel(types, 'priority') });
  if (has('due')) out.push({ key: 'due', label: roleLabel(types, 'due') });
  if (ctx.labels.length > 0) out.push({ key: 'label', label: 'Étiquette' });
  if (types.length > 1) out.push({ key: 'type', label: 'Type' });
  if (ctx.def.phases.length > 1) out.push({ key: 'phase', label: 'Étape' });
  const seen = new Set<string>();
  for (const type of types) {
    const roles = new Set([type.roles?.assignee, type.roles?.priority]);
    for (const f of type.fields) {
      if (!GROUPABLE.has(f.type) || roles.has(f.key) || seen.has(f.key)) continue;
      seen.add(f.key);
      out.push({ key: `field:${f.key}`, label: f.label });
    }
  }
  return out;
}

/** L'axe demandé s'il existe encore ici, sinon `null` (méthode mise à jour, étiquettes toutes retirées). */
export function knownAxis(axis: string | null | undefined, choices: readonly AxisChoice[]): BoardAxis | null {
  return choices.find((c) => c.key === axis)?.key ?? null;
}

/** Groupes d'échéance, les mêmes au Kanban et dans la liste. */
export const DUE_GROUPS = [
  { key: 'late', label: 'En retard' },
  { key: 'past', label: 'Date passée' },
  { key: 'today', label: 'Aujourd’hui' },
  { key: 'tomorrow', label: 'Demain' },
  { key: 'week', label: 'Cette semaine' },
  { key: 'nextWeek', label: 'Semaine prochaine' },
  { key: 'later', label: 'Plus tard' },
] as const;
export type DueKey = (typeof DUE_GROUPS)[number]['key'];

/** Dimanche de la semaine de `iso` (semaine du lundi au dimanche). */
function endOfWeek(iso: string): string {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 : dimanche
  return addDays(iso, day === 0 ? 0 : 7 - day);
}

export function dueGroupOf(due: string, late: boolean, today: string): DueKey {
  if (late) return 'late';
  const days = dayNumber(due) - dayNumber(today);
  if (days < 0) return 'past';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  const sunday = endOfWeek(today);
  if (due <= sunday) return 'week';
  return due <= addDays(sunday, 7) ? 'nextWeek' : 'later';
}

const mondayToFriday = (iso: string): boolean => ![0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());

/** Date donnée à une carte déposée dans un groupe d'échéance : le dernier jour travaillé du groupe ; `null` : pas de date précise, ou aucun jour travaillé. */
function dueDateFor(key: DueKey, { today, isWorkday = mondayToFriday }: Pick<AxisContext, 'today' | 'isWorkday'>): string | null {
  if (key === 'today') return today;
  if (key === 'tomorrow') return addDays(today, 1);
  if (key !== 'week' && key !== 'nextWeek') return null;
  const sunday = endOfWeek(today);
  const [first, last] = key === 'week' ? [addDays(today, 2), sunday] : [addDays(sunday, 1), addDays(sunday, 7)];
  for (let day = last; day >= first; day = addDays(day, -1)) if (isWorkday(day)) return day;
  return null;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

/** Échéance lue comme sur la carte : le rôle « échéance », sinon le rôle « date ». */
function dueOf(type: ObjectTypeDef | undefined, card: AxisCard): { key: string; value: string } | null {
  for (const key of [type?.roles?.due, type?.roles?.date]) {
    const value = key === undefined ? null : text(card.fields[key]);
    if (key !== undefined && value) return { key, value };
  }
  return null;
}

/** Échéance que ces changements écrivent, pour la dire à la personne ; `null` : aucune. */
export function dueWritten(card: Pick<AxisCard, 'typeKey'>, changes: readonly AxisChange[], ctx: Pick<AxisContext, 'def'>): string | null {
  const key = fieldKeyOf(ctx.def.objectTypes.find((t) => t.key === card.typeKey), 'due');
  return (key === undefined ? null : changes.map((c) => text(c.fields?.[key])).find((v) => v !== null)) ?? null;
}

/** Vrai si une carte peut être dans plusieurs groupes de l'axe : étiquettes, champ à plusieurs personnes (D-613) ou à plusieurs éléments (D-732). */
export const manyGroups = (axis: BoardAxis | null, ctx: Pick<AxisContext, 'def' | 'typeKeys'>): boolean => axis === 'label' || (axis !== null && typesIn(ctx).some((t) => ['people', 'references'].includes(fieldOf(t, axis)?.type ?? '')));

/** Groupes d'une carte : un seul, sauf pour les étiquettes et les personnes citées (une carte est montrée sous chacune). */
export function groupKeysOf(axis: BoardAxis, card: AxisCard, ctx: AxisContext): string[] {
  if (axis === 'label') {
    const known = ctx.labelIdsOf(card.id).filter((id) => ctx.labels.some((l) => l.id === id));
    return known.length > 0 ? known.map(keyOf) : [NO_VALUE];
  }
  if (axis === 'type') return [keyOf(card.typeKey)];
  if (axis === 'phase') return [card.phase !== null && ctx.def.phases.some((p) => p.key === card.phase) ? keyOf(card.phase) : NO_VALUE];
  const type = ctx.def.objectTypes.find((t) => t.key === card.typeKey);
  if (axis === 'due') {
    const due = dueOf(type, card);
    return [due ? keyOf(dueGroupOf(due.value, ctx.late.has(card.id), ctx.today)) : NO_VALUE];
  }
  const field = fieldOf(type, axis);
  if (!field) return [NO_VALUE];
  const raw = card.fields[field.key];
  if (field.type === 'boolean') return [keyOf(raw === true ? 'true' : 'false')];
  if (field.type === 'people') {
    const names = [...new Set(namesIn(raw).map((n) => n.trim()))];
    return names.length > 0 ? names.map(keyOf) : [NO_VALUE];
  }
  if (isLinkField(field)) {
    const ids = liveLinks(raw, field, ctx);
    return ids.length > 0 ? ids.map(keyOf) : [NO_VALUE];
  }
  const value = text(raw);
  if (value === null || (field.type === 'enum' && !(field.options ?? []).some((o) => o.key === value))) return [NO_VALUE];
  return [keyOf(value)];
}

const NONE_LABEL: Record<string, string> = { person: 'Sans responsable', priority: 'Sans priorité', label: 'Sans étiquette', due: 'Sans échéance', phase: 'Sans étape' };

/**
 * Groupes de l'axe, dans l'ordre d'affichage : tous ceux de la méthode ou du projet, même vides (on peut y déposer une carte), et le groupe
 * « Sans… » à la fin. Les groupes « En retard » et « Date passée », où rien ne se dépose, ne paraissent que s'ils ont des cartes.
 */
export function axisGroups(axis: BoardAxis, ctx: AxisContext): AxisGroup[] {
  const used = new Set(ctx.cards.flatMap((c) => groupKeysOf(axis, c, ctx)));
  // Une information que la méthode nomme autrement (« Classe de service ») n'est pas dite « Sans priorité ».
  const renamed = (axis === 'person' || axis === 'priority' || axis === 'due') && roleLabel(typesIn(ctx), axis) !== ROLE_WORD[axis];
  const none = { key: NO_VALUE, label: (renamed ? undefined : NONE_LABEL[axis]) ?? 'Non renseigné' };
  const withNone = (groups: AxisGroup[]) => [...groups, none];
  if (axis === 'label') {
    const sorted = [...ctx.labels].sort((a, b) => foldText(a.name).localeCompare(foldText(b.name)) || a.id.localeCompare(b.id));
    return withNone(sorted.map((l) => ({ key: keyOf(l.id), label: l.name, color: l.color })));
  }
  if (axis === 'type') return typesIn(ctx).map((t) => ({ key: keyOf(t.key), label: t.pluralLabel }));
  if (axis === 'phase') return withNone(ctx.def.phases.map((p) => ({ key: keyOf(p.key), label: p.label })));
  if (axis === 'due') {
    const shown = DUE_GROUPS.filter((g) => used.has(keyOf(g.key)) || g.key === 'later' || dueDateFor(g.key, ctx) !== null);
    return withNone(shown.map((g) => ({ key: keyOf(g.key), label: g.label })));
  }
  const fields = typesIn(ctx).flatMap((t) => fieldOf(t, axis) ?? []);
  if (fields.every((f) => f.type === 'boolean')) {
    const yesNo = [{ key: keyOf('true'), label: 'Oui' }, { key: keyOf('false'), label: 'Non' }];
    return used.has(NO_VALUE) ? withNone(yesNo) : yesNo;
  }
  const options = new Map<string, string>();
  for (const f of fields) for (const o of f.options ?? []) if (!options.has(o.key)) options.set(o.key, o.label);
  // Éléments liés (D-733) : ceux que le champ peut désigner, même sans carte, s'ils tiennent sur l'écran ; sinon ceux qui en ont.
  const links = new Map<string, string>();
  for (const f of fields.filter(isLinkField)) for (const c of linkChoices([...(ctx.linkable?.values() ?? [])], f.refType)) links.set(c.id, c.label);
  for (const [id, label] of links) if (links.size <= LINK_GROUPS_MAX || used.has(keyOf(id))) options.set(id, label);
  // Personnes : les noms portés par les cartes (la méthode n'en liste aucun).
  const free = [...used].filter((k) => k !== NO_VALUE && !options.has(k.slice(1))).map((k) => k.slice(1));
  free.sort((a, b) => foldText(a).localeCompare(foldText(b)) || a.localeCompare(b));
  return withNone([...[...options].map(([key, label]) => ({ key: keyOf(key), label })), ...free.map((name) => ({ key: keyOf(name), label: name }))]);
}

const refuse = (reason: string): AxisPlan => ({ ok: false, reason });

/**
 * Ce qui change quand `card` passe du groupe `from` au groupe `to`. `from` sert aux étiquettes et aux personnes citées : la carte perd celle du groupe quitté
 * et garde les autres ; dans « Sans étiquette », elle doit les perdre toutes, ce qui se fait dans la fenêtre « Étiquettes ».
 */
export function planAxisChange(axis: BoardAxis, card: AxisCard, from: string, to: string, ctx: AxisContext): AxisPlan {
  if (from === to) return { ok: true, change: null };
  const value = to === NO_VALUE ? null : to.slice(1);
  if (axis === 'type') return refuse('Le type d’une carte ne se change pas en la déplaçant.');
  if (axis === 'phase') return { ok: true, change: { phase: value } };
  if (axis === 'label') {
    const held = ctx.labelIdsOf(card.id);
    if (value === null && held.length > 1) return refuse('Cette carte a plusieurs étiquettes : retirez-les avec « Étiquettes… ».');
    const change: AxisChange = {};
    if (from !== NO_VALUE && held.includes(from.slice(1))) change.detach = from.slice(1);
    if (value !== null && !held.includes(value)) change.attach = value;
    return { ok: true, change: change.attach || change.detach ? change : null };
  }
  const type = ctx.def.objectTypes.find((t) => t.key === card.typeKey);
  const field = fieldOf(type, axis);
  if ((!type || !field) && value === null) return { ok: true, change: null };
  if (!type || !field) return refuse(`${type?.label ?? 'Cette carte'} : ce type n’a pas cette information.`);
  if (field.formula) return refuse(`« ${field.label} » est calculé : il ne se change pas à la main.`);
  if (axis === 'due') {
    if (value === null) {
      const due = dueOf(type, card);
      const held = type.fields.find((f) => f.key === due?.key) ?? field;
      return held.required ? refuse(`« ${held.label} » est obligatoire.`) : { ok: true, change: { fields: { [held.key]: null } } };
    }
    const date = dueDateFor(value as DueKey, ctx);
    if (date !== null) return { ok: true, change: { fields: { [field.key]: date } } };
    return refuse(value === 'week' || value === 'nextWeek' ? 'Aucun jour travaillé dans ce groupe : changez l’échéance dans la carte.' : 'Ce groupe ne correspond pas à une date précise : changez l’échéance dans la carte.');
  }
  // Un autre type de la vue peut porter la même clé avec une liste de choix : un choix n'est pas une personne.
  const choice = value !== null && isPersonField(field) ? typesIn(ctx).flatMap((t) => fieldOf(t, axis)?.options ?? []).find((o) => o.key === value) : undefined;
  if (choice) return refuse(`« ${field.label} » cite des personnes : « ${choice.label} » n’en est pas une.`);
  if (field.type === 'people') {
    // La personne du groupe quitté est échangée ; les autres restent, à leur place.
    const names = namesIn(card.fields[field.key]);
    if (value === null && names.length > 1) return refuse(`« ${field.label} » cite plusieurs personnes : retirez-les dans la fiche.`);
    const left = from === NO_VALUE ? null : from.slice(1);
    if (value === null && names.some((n) => n.trim() !== left)) return refuse(`« ${field.label} » cite déjà ${names[0]!.trim()}.`);
    const next = [...new Set(names.flatMap((n) => (n.trim() === left ? (value === null ? [] : [value]) : [n])))];
    if (value !== null && !next.some((n) => n.trim() === value)) next.push(value);
    if (next.length > PEOPLE_MAX) return refuse(`« ${field.label} » cite déjà ${PEOPLE_MAX} personnes.`);
    if (next.length === 0 && field.required) return refuse(`« ${field.label} » est obligatoire.`);
    return { ok: true, change: { fields: { [field.key]: next.length > 0 ? next : null } } };
  }
  if (isLinkField(field) && value !== null) {
    const target = ctx.linkable?.get(value);
    if (!target || target.deletedAt !== null || (field.refType && target.typeKey !== field.refType)) return refuse(`« ${field.label} » ne peut pas désigner cet élément pour ce type de carte.`);
    if (value === card.id) return refuse('Une carte ne se désigne pas elle-même.');
  }
  if (field.type === 'references') {
    // Comme pour les personnes : l'élément du groupe quitté est échangé, les autres restent à leur place, ceux de la corbeille compris.
    const held = linkedIds(card.fields[field.key]);
    const left = from === NO_VALUE ? null : from.slice(1);
    if (value === null && liveLinks(held, field, ctx).some((id) => id !== left)) return refuse(`« ${field.label} » désigne plusieurs éléments : retirez-les dans la fiche.`);
    const next = [...new Set(held.flatMap((id) => (id === left ? (value === null ? [] : [value]) : [id])))];
    if (value !== null && !next.includes(value)) next.push(value);
    if (next.length > REFERENCES_MAX) return refuse(`« ${field.label} » désigne déjà ${REFERENCES_MAX} éléments.`);
    if (next.length === 0 && field.required) return refuse(`« ${field.label} » est obligatoire.`);
    return { ok: true, change: { fields: { [field.key]: next.length > 0 ? next : null } } };
  }
  if (value === null) return field.required ? refuse(`« ${field.label} » est obligatoire.`) : { ok: true, change: { fields: { [field.key]: null } } };
  if (field.type === 'boolean') return { ok: true, change: { fields: { [field.key]: value === 'true' } } };
  if (field.type === 'enum' && !(field.options ?? []).some((o) => o.key === value)) return refuse(`« ${field.label} » n’a pas ce choix pour ce type de carte.`);
  return { ok: true, change: { fields: { [field.key]: value } } };
}

/** Réunit deux changements (ligne et colonne) en une seule écriture de la fiche. */
export function mergeChanges(a: AxisChange | null, b: AxisChange | null): AxisChange[] {
  const parts = [a, b].filter((c): c is AxisChange => c !== null);
  if (parts.length < 2) return parts;
  const fields = { ...parts[0]!.fields, ...parts[1]!.fields };
  const merged: AxisChange = { ...parts[0], ...parts[1], ...(Object.keys(fields).length > 0 ? { fields } : {}) };
  return [merged];
}
