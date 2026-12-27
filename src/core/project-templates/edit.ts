/**
 * Composer un modèle de projet (D-697) : gestes purs, chacun rend un contenu neuf. Ils ne touchent que ce qu'ils nomment : le reste du modèle
 * (champs, étiquettes, listes à cocher) reste tel qu'il est, même si l'écran ne le montre pas.
 *
 * Un jour changé repousse les suivantes par la règle du Gantt (`reschedule`), sur un calendrier où chaque jour compte : dans un modèle, un jour
 * est déjà un jour de travail. Comme dans le Gantt, une suivante est repoussée, jamais avancée.
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { dueKeyOf, startKeyOf } from '../domain/automation-dates';
import { cycleMembers } from '../domain/critical-path';
import { dayNumber, fromDayNumber } from '../domain/dates';
import { effectiveTiming, isMilestoneType } from '../domain/link-timing';
import { findType } from '../domain/method-model';
import { reschedule } from '../domain/reschedule';
import { createWorkCalendar } from '../domain/workdays';
import { nextKey, PROJECT_TEMPLATE_DAY_MAX, type ProjectTemplateContent, type ProjectTemplateItem, type ProjectTemplateLink } from './model';

/** Jours d'un élément, fin comprise ; `null` : aucune date. */
export interface TemplateSpan {
  start: number;
  end: number;
}

/** Un modèle tient bien avant et après ce jour, dans les années 2000 à 2999. */
const ANCHOR = dayNumber('2100-01-01');
const EVERY_DAY = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] });
const isoOf = (n: number): string => fromDayNumber(ANCHOR + n);
const indexOf = (iso: string): number => dayNumber(iso) - ANCHOR;

const inRange = (n: number): number => Math.max(-PROJECT_TEMPLATE_DAY_MAX, Math.min(PROJECT_TEMPLATE_DAY_MAX, Math.trunc(n)));

export function spanOf(type: ObjectTypeDef | undefined, item: Pick<ProjectTemplateItem, 'days'>): TemplateSpan | null {
  const [startKey, dueKey] = [startKeyOf(type), dueKeyOf(type)];
  const start = startKey === null ? undefined : item.days[startKey];
  const due = dueKey === null ? undefined : item.days[dueKey];
  const from = start ?? due;
  const to = due ?? start;
  return from === undefined || to === undefined ? null : { start: Math.min(from, to), end: Math.max(from, to) };
}

/** Durée réglable : le type a un début et une fin. */
export const hasDuration = (type: ObjectTypeDef | undefined): boolean => startKeyOf(type) !== null && dueKeyOf(type) !== null;
export const hasDates = (type: ObjectTypeDef | undefined): boolean => startKeyOf(type) !== null || dueKeyOf(type) !== null;

/** Période montrée de chaque élément : celle de ses sous-éléments s'il en a, comme dans le Gantt. */
export function shownSpans(content: ProjectTemplateContent, def: MethodDefinition): Map<string, TemplateSpan> {
  const children = new Map<string, ProjectTemplateItem[]>();
  for (const i of content.items) if (i.parent !== undefined) children.set(i.parent, [...(children.get(i.parent) ?? []), i]);
  const out = new Map<string, TemplateSpan>();
  const visit = (i: ProjectTemplateItem): TemplateSpan | null => {
    const below = (children.get(i.key) ?? []).flatMap((c) => visit(c) ?? []);
    const span = below.length > 0 ? { start: Math.min(...below.map((s) => s.start)), end: Math.max(...below.map((s) => s.end)) } : spanOf(findType(def, i.typeKey), i);
    if (span) out.set(i.key, span);
    return span;
  };
  for (const i of content.items) if (i.parent === undefined) visit(i);
  return out;
}

const change = (c: ProjectTemplateContent, key: string, next: (i: ProjectTemplateItem) => ProjectTemplateItem): ProjectTemplateContent => ({ ...c, items: c.items.map((i) => (i.key === key ? next(i) : i)) });

function withSpan(type: ObjectTypeDef, item: ProjectTemplateItem, span: TemplateSpan): ProjectTemplateItem {
  const [startKey, dueKey] = [startKeyOf(type), dueKeyOf(type)];
  const days = { ...item.days };
  if (startKey !== null) days[startKey] = inRange(span.start);
  if (dueKey !== null) days[dueKey] = inRange(span.end);
  return { ...item, days };
}

/** Repousse les éléments dont un enchaînement n'est plus tenu. */
export function pushSuccessors(content: ProjectTemplateContent, def: MethodDefinition): ProjectTemplateContent {
  const parents = new Set(content.items.flatMap((i) => (i.parent === undefined ? [] : [i.parent])));
  const plan = reschedule({
    tasks: content.items.map((i) => {
      const span = spanOf(findType(def, i.typeKey), i);
      const iso = span && { start: isoOf(span.start), end: isoOf(span.end) };
      return { id: i.key, start: iso?.start ?? null, end: iso?.end ?? null, milestone: isMilestoneType(def, i.typeKey), category: null, calendar: null, hasChildren: parents.has(i.key), parentId: i.parent ?? null, notBefore: iso?.start ?? null };
    }),
    links: content.links.map((l) => ({ pred: l.to, succ: l.from, ...effectiveTiming(l) })),
    calendar: EVERY_DAY,
  });
  if (plan.status !== 'ok' || plan.moves.length === 0) return content;
  const moved = new Map(plan.moves.map((m) => [m.id, { start: indexOf(m.start), end: indexOf(m.end) }]));
  return {
    ...content,
    items: content.items.map((i) => {
      const span = moved.get(i.key);
      const type = findType(def, i.typeKey);
      if (!span || !type) return i;
      const next = withSpan(type, i, span);
      // Un élément qui n'avait que sa fin n'a pas de début inventé.
      const startKey = startKeyOf(type);
      if (startKey !== null && i.days[startKey] === undefined) delete next.days[startKey];
      return next;
    }),
  };
}

/** Pose la période d'un élément ; `null` : sans date. */
export function setSpan(content: ProjectTemplateContent, def: MethodDefinition, key: string, span: TemplateSpan | null): ProjectTemplateContent {
  const next = change(content, key, (i) => {
    const type = findType(def, i.typeKey);
    if (!type) return i;
    if (span) return withSpan(type, i, span);
    const days = { ...i.days };
    for (const k of [startKeyOf(type), dueKeyOf(type)]) if (k !== null) delete days[k];
    return { ...i, days };
  });
  return pushSuccessors(next, def);
}

/** Commence ce jour-là, durée gardée. */
export function setStart(content: ProjectTemplateContent, def: MethodDefinition, key: string, start: number): ProjectTemplateContent {
  const item = content.items.find((i) => i.key === key);
  const span = item && spanOf(findType(def, item.typeKey), item);
  return setSpan(content, def, key, { start, end: start + (span ? span.end - span.start : 0) });
}

/** Dure ce nombre de jours de travail, début gardé. */
export function setLength(content: ProjectTemplateContent, def: MethodDefinition, key: string, days: number): ProjectTemplateContent {
  const item = content.items.find((i) => i.key === key);
  const start = (item && spanOf(findType(def, item.typeKey), item)?.start) ?? 0;
  return setSpan(content, def, key, { start, end: start + Math.max(1, Math.trunc(days)) - 1 });
}

/** Champ de la personne principale d'une sorte d'élément. */
export const mainPersonKey = (type: ObjectTypeDef | undefined): string | null => type?.roles?.assignee ?? type?.fields.find((f) => f.type === 'person' || f.type === 'people')?.key ?? null;

export function setHolder(content: ProjectTemplateContent, def: MethodDefinition, key: string, role: string | null): ProjectTemplateContent {
  return change(content, key, (i) => {
    const field = mainPersonKey(findType(def, i.typeKey));
    if (field === null) return i;
    const { [field]: _before, ...people } = i.people;
    return { ...i, people: role === null ? people : { ...people, [field]: [role] } };
  });
}

export const setItem = (content: ProjectTemplateContent, key: string, next: Partial<Pick<ProjectTemplateItem, 'title' | 'phase'>>): ProjectTemplateContent => change(content, key, (i) => ({ ...i, ...next }));

/** Ajoute un élément à la fin ; il commence le premier jour, et dure un jour. */
export function addItem(content: ProjectTemplateContent, type: ObjectTypeDef, title: string, phase: string | null): { content: ProjectTemplateContent; key: string } {
  const key = nextKey('e', content.items.map((i) => i.key));
  const bare: ProjectTemplateItem = { key, typeKey: type.key, title, fields: {}, days: {}, people: {}, refs: {}, phase, labels: [], lists: [] };
  return { key, content: { ...content, items: [...content.items, hasDates(type) ? withSpan(type, bare, { start: 0, end: 0 }) : bare] } };
}

/** Retire un élément, ses enchaînements et ce qui le citait ; ses sous-éléments remontent d'un niveau. */
export function removeItem(content: ProjectTemplateContent, key: string): ProjectTemplateContent {
  const gone = content.items.find((i) => i.key === key);
  if (!gone) return content;
  return {
    ...content,
    links: content.links.filter((l) => l.from !== key && l.to !== key),
    items: content.items.filter((i) => i.key !== key).map((i) => {
      const { parent, ...rest } = i;
      const above = parent === key ? gone.parent : parent;
      return { ...rest, refs: Object.fromEntries(Object.entries(i.refs).filter(([, t]) => t !== key)), ...(above === undefined ? {} : { parent: above }) };
    }),
  };
}

/* ------------------------------------------------------------------------------------------------------- Enchaînements */

/** Éléments après lesquels celui-ci commence. */
export const linksInto = (content: ProjectTemplateContent, key: string): ProjectTemplateLink[] => content.links.filter((l) => l.from === key);

/** L'élément `from` peut-il attendre `to` ? Non s'ils sont le même, déjà reliés, rangés l'un dans l'autre, ou si cela fermait une boucle. */
export function canFollow(content: ProjectTemplateContent, from: string, to: string): boolean {
  if (from === to || content.links.some((l) => l.from === from && l.to === to)) return false;
  const parentOf = new Map(content.items.map((i) => [i.key, i.parent]));
  const under = (a: string, b: string): boolean => {
    for (let p = parentOf.get(a); p !== undefined; p = parentOf.get(p)) if (p === b) return true;
    return false;
  };
  if (under(from, to) || under(to, from)) return false;
  const succ = new Map<string, string[]>();
  for (const l of [...content.links, { from, to }]) succ.set(l.to, [...(succ.get(l.to) ?? []), l.from]);
  return cycleMembers(content.items.map((i) => i.key), succ).size === 0;
}

/** `from` commence après la fin de `to` ; il est repoussé s'il le faut. */
export function addLink(content: ProjectTemplateContent, def: MethodDefinition, from: string, to: string): ProjectTemplateContent {
  return canFollow(content, from, to) ? pushSuccessors({ ...content, links: [...content.links, { from, to }] }, def) : content;
}

export const removeLink = (content: ProjectTemplateContent, from: string, to: string): ProjectTemplateContent => ({ ...content, links: content.links.filter((l) => l.from !== from || l.to !== to) });

/* --------------------------------------------------------------------------------------------------------------- Rôles */

export function addRole(content: ProjectTemplateContent, label: string): { content: ProjectTemplateContent; key: string } {
  const key = nextKey('r', content.roles.map((r) => r.key));
  return { key, content: { ...content, roles: [...content.roles, { key, label }] } };
}

/** Le nom tapé, tel quel : `nameRoles` le nettoie à l'enregistrement. */
export const renameRole = (content: ProjectTemplateContent, key: string, label: string): ProjectTemplateContent => ({ ...content, roles: content.roles.map((r) => (r.key === key ? { ...r, label } : r)) });

/** Rôle de projet de la méthode tenu par ce rôle du modèle ; `null` : par personne. */
export function setMethodRole(content: ProjectTemplateContent, methodRole: string, role: string | null): ProjectTemplateContent {
  const { [methodRole]: _before, ...rest } = content.methodRoles;
  return { ...content, methodRoles: role === null ? rest : { ...rest, [methodRole]: role } };
}

/** Éléments, cases et champs de la fiche que tient un rôle. */
export function heldBy(content: ProjectTemplateContent, role: string): number {
  const cited = [...Object.values(content.projectPeople), ...Object.values(content.methodRoles).map((r) => [r])].filter((r) => r.includes(role)).length;
  return cited + content.items.reduce((n, i) => n + Object.values(i.people).filter((r) => r.includes(role)).length + i.lists.flatMap((l) => l.entries).filter((e) => e.role === role).length, 0);
}
