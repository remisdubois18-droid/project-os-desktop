/**
 * Composer un modèle de projet (D-697) : gestes purs, chacun rend un contenu neuf. Ils ne touchent que ce qu'ils nomment : le reste du modèle
 * (champs, étiquettes, listes à cocher) reste tel qu'il est, même si l'écran ne le montre pas.
 *
 * Un jour changé repousse les suivantes par la règle du Gantt (`reschedule`), sur un calendrier où chaque jour compte : dans un modèle, un jour
 * est déjà un jour de travail. Comme dans le Gantt, une suivante est repoussée, jamais avancée.
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { dueKeyOf, startKeyOf } from '../domain/automation-dates';
import { dayNumber, fromDayNumber } from '../domain/dates';
import { pushTo } from '../domain/grouping';
import { effectiveTiming, isMilestoneType, LAG_MAX, LAG_MIN } from '../domain/link-timing';
import { findType } from '../domain/method-model';
import { reschedule } from '../domain/reschedule';
import { WBS_MAX_DEPTH } from '../domain/wbs-tree';
import { createWorkCalendar } from '../domain/workdays';
import { mapLinked } from '../domain/link-fields';
import { extraRoles, flowRoles, mapFlowNames, nextKey, PROJECT_TEMPLATE_DAY_MAX, type ProjectTemplateFlow, type ProjectTemplateMeeting, type ProjectTemplateContent, type ProjectTemplateItem, type ProjectTemplateLink, type ProjectTemplateRunsheet } from './model';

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

/** L'élément à ces jours ; sa contrainte, sa date limite et ses arrêts se décalent avec lui, et une date qu'il n'avait pas n'est pas inventée. */
function withSpan(type: ObjectTypeDef, item: ProjectTemplateItem, span: TemplateSpan): ProjectTemplateItem {
  const keys = [startKeyOf(type), dueKeyOf(type)] as const;
  const had = keys.filter((k) => k !== null && item.days[k] !== undefined);
  const days = { ...item.days };
  for (const [n, k] of keys.entries()) if (k !== null && (had.length !== 1 || span.start !== span.end || had.includes(k))) days[k] = inRange(n === 0 ? span.start : span.end);
  const before = spanOf(type, item);
  const s = item.scheduling;
  if (!before || !s) return { ...item, days };
  const [later, laterEnd] = [span.start - before.start, span.end - before.end];
  const c = s.constraint;
  return {
    ...item,
    days,
    scheduling: {
      constraint: c && { ...c, day: c.day === null ? null : inRange(c.day + (c.type === 'snet' || c.type === 'snlt' || c.type === 'mso' ? later : laterEnd)) },
      deadline: s.deadline === null ? null : inRange(s.deadline + laterEnd),
      ...(s.halves ? { halves: s.halves } : {}),
      ...(s.pauses ? { pauses: s.pauses.map((p) => ({ stop: inRange(p.stop + later), resume: inRange(p.resume + later) })) } : {}),
    },
  };
}

/**
 * Débuts (`s`) et fins (`e`) que déplace le début d'un élément, par ses enchaînements, ceux de ses parents et ses sous-éléments : la fin d'un
 * sous-élément porte celle de son parent, et ce qu'attend un parent retient ses sous-éléments.
 */
function movedBy(content: ProjectTemplateContent, key: string): Set<string> {
  return reachable(effects(content), `s ${key}`);
}

/** Ce que déplace chaque début (`s`) et chaque fin (`e`). */
function effects(content: ProjectTemplateContent): Map<string, string[]> {
  const next = new Map<string, string[]>();
  const edge = (from: string, to: string): void => void next.set(from, [...(next.get(from) ?? []), to]);
  for (const i of content.items) {
    edge(`s ${i.key}`, `e ${i.key}`);
    if (i.parent !== undefined) {
      edge(`s ${i.parent}`, `s ${i.key}`);
      edge(`e ${i.key}`, `e ${i.parent}`);
    }
  }
  for (const l of content.links) {
    const { type } = effectiveTiming(l);
    edge(`${type[0] === 's' ? 's' : 'e'} ${l.to}`, `${type[1] === 's' ? 's' : 'e'} ${l.from}`);
  }
  return next;
}
function reachable(next: ReadonlyMap<string, readonly string[]>, from: string): Set<string> {
  const seen = new Set([from]);
  for (const k of seen) for (const n of next.get(k) ?? []) seen.add(n);
  return seen;
}

/** Repousse un élément qui commence avant ce qu'il attend, puis ceux qui le suivent. Les autres ne bougent pas, même s'ils se chevauchent. */
function pushFrom(content: ProjectTemplateContent, def: MethodDefinition, key: string): ProjectTemplateContent {
  const parentOf = new Map(content.items.map((i) => [i.key, i.parent]));
  const above = new Set<string>();
  for (let k: string | undefined = key; k !== undefined; k = parentOf.get(k)) above.add(k);
  const reached = movedBy(content, key);
  const parents = new Set(parentOf.values());
  const plan = reschedule({
    tasks: content.items.map((i) => {
      const span = spanOf(findType(def, i.typeKey), i);
      const iso = span && { start: isoOf(span.start), end: isoOf(span.end) };
      return { id: i.key, start: iso?.start ?? null, end: iso?.end ?? null, milestone: isMilestoneType(def, i.typeKey), category: null, calendar: null, hasChildren: parents.has(i.key), parentId: i.parent ?? null, notBefore: iso?.start ?? null };
    }),
    links: content.links.filter((l) => above.has(l.from) || reached.has(`e ${l.to}`)).map((l) => ({ pred: l.to, succ: l.from, ...effectiveTiming(l) })),
    calendar: EVERY_DAY,
  });
  if (plan.status !== 'ok' || plan.moves.length === 0) return content;
  const moved = new Map(plan.moves.map((m) => [m.id, { start: indexOf(m.start), end: indexOf(m.end) }]));
  return {
    ...content,
    items: content.items.map((i) => {
      const span = moved.get(i.key);
      const type = findType(def, i.typeKey);
      return span && type ? withSpan(type, i, span) : i;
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
  return pushFrom(next, def, key);
}

/** Ce que l'éditeur change d'un élément ; ses jours passent par `setSpan`. */
export const setItem = (content: ProjectTemplateContent, key: string, next: Partial<Pick<ProjectTemplateItem, 'title' | 'phase' | 'fields' | 'people' | 'days' | 'refs' | 'lists' | 'scheduling'>>): ProjectTemplateContent => change(content, key, (i) => ({ ...i, ...next }));

/** Ajoute un élément à la fin ; il commence le premier jour, et dure un jour. */
export function addItem(content: ProjectTemplateContent, type: ObjectTypeDef, title: string, phase: string | null): { content: ProjectTemplateContent; key: string } {
  const key = nextKey('e', content.items.map((i) => i.key));
  const bare: ProjectTemplateItem = { key, typeKey: type.key, title, fields: {}, days: {}, people: {}, refs: {}, phase, labels: [], lists: [] };
  return { key, content: { ...content, items: [...content.items, hasDates(type) ? withSpan(type, bare, { start: 0, end: 0 }) : bare] } };
}

/**
 * Ajoute un élément depuis la ligne de saisie du planning (D-992), rangé dans `parent` s'il y en a un. `chained` : il commence après le dernier
 * élément du même rangement qui a des jours.
 */
export function addNext(content: ProjectTemplateContent, def: MethodDefinition, type: ObjectTypeDef, title: string, { phase, parent, chained }: { phase: string | null; parent: string | null; chained: boolean }): { content: ProjectTemplateContent; key: string } {
  const spans = shownSpans(content, def);
  const before = content.items.filter((i) => (i.parent ?? null) === parent && spans.has(i.key)).at(-1);
  const added = addItem(content, type, title, phase);
  const placed = parent === null ? added.content : setParent(added.content, def, added.key, parent);
  return { key: added.key, content: chained && before && hasDates(type) ? addLink(placed, def, added.key, before.key) : placed };
}

/* ------------------------------------------------------------------------------------------------- Rangement et ordre (D-736) */

/** Éléments comme on les lit : chacun suivi de ce qui est rangé dedans, dans l'ordre du modèle. */
export function inOrder(content: ProjectTemplateContent): ProjectTemplateItem[] {
  const below = new Map<string | undefined, ProjectTemplateItem[]>();
  for (const i of content.items) pushTo(below, i.parent, i);
  const visit = (parent: string | undefined): ProjectTemplateItem[] => (below.get(parent) ?? []).flatMap((i) => [i, ...visit(i.key)]);
  return visit(undefined);
}

/** Niveau de chaque élément : 1 pour celui qui n'est rangé nulle part. */
export function levels(content: ProjectTemplateContent): Map<string, number> {
  const out = new Map<string, number>();
  for (const i of inOrder(content)) out.set(i.key, i.parent === undefined ? 1 : out.get(i.parent)! + 1);
  return out;
}

/**
 * Éléments où celui-ci peut se ranger : ni lui, ni ce qu'il contient, ni ce qui l'attend ou qu'il attend, ni un rangement qui passerait les niveaux
 * qu'un projet accepte. `null` : un élément pas encore ajouté.
 */
export function possibleParents(content: ProjectTemplateContent, key: string | null): ProjectTemplateItem[] {
  const level = levels(content);
  if (key === null) return inOrder(content).filter((i) => level.get(i.key)! < WBS_MAX_DEPTH);
  const below = new Set([key]);
  for (const i of inOrder(content)) if (i.parent !== undefined && below.has(i.parent)) below.add(i.key);
  const height = Math.max(...[...below].map((k) => level.get(k)!)) - level.get(key)! + 1;
  // Rangé dedans, il suivrait le début de l'autre et porterait sa fin : ni l'un ni l'autre ne doit déjà venir de lui.
  const next = effects(change(content, key, ({ parent: _before, ...i }) => i));
  const moved = reachable(next, `s ${key}`);
  return inOrder(content).filter((i) => !below.has(i.key) && level.get(i.key)! + height <= WBS_MAX_DEPTH && !moved.has(`s ${i.key}`) && !reachable(next, `e ${i.key}`).has(`e ${key}`));
}

/** Range un élément dans un autre ; `null` : au premier niveau. Un rangement impossible ne change rien ; un élément trop tôt est repoussé. */
export function setParent(content: ProjectTemplateContent, def: MethodDefinition, key: string, parent: string | null): ProjectTemplateContent {
  if (parent !== null && !possibleParents(content, key).some((i) => i.key === parent)) return content;
  const old = content.items.find((i) => i.key === key)?.parent;
  const next = pushFrom(change(content, key, ({ parent: _before, ...i }) => (parent === null ? i : { ...i, parent })), def, key);
  // Vidé, l'ancien groupe retrouve ses propres jours : ils peuvent être trop tôt.
  return old === undefined ? next : pushFrom(next, def, old);
}

/** Éléments du même rangement, dans leur ordre. */
const siblings = (content: ProjectTemplateContent, key: string): ProjectTemplateItem[] => {
  const parent = content.items.find((i) => i.key === key)?.parent;
  return content.items.filter((i) => i.parent === parent);
};
export function canMove(content: ProjectTemplateContent, key: string, delta: -1 | 1): boolean {
  const all = siblings(content, key);
  const to = all.findIndex((i) => i.key === key) + delta;
  return to >= 0 && to < all.length;
}
/** Monte ou descend un élément parmi ceux du même rangement ; ce qu'il contient le suit. */
export function moveItem(content: ProjectTemplateContent, key: string, delta: -1 | 1): ProjectTemplateContent {
  if (!canMove(content, key, delta)) return content;
  const all = siblings(content, key);
  const item = all.find((i) => i.key === key)!;
  const other = all[all.indexOf(item) + delta]!;
  return { ...content, items: content.items.map((i) => (i === item ? other : i === other ? item : i)) };
}

/** Déroulés du modèle, changés un par un ; un modèle sans déroulé n'en gagne pas la clé. */
export const mapRunsheets = (content: ProjectTemplateContent, next: (r: ProjectTemplateRunsheet) => ProjectTemplateRunsheet): Pick<ProjectTemplateContent, 'runsheets'> => (content.runsheets ? { runsheets: content.runsheets.map(next) } : {});

/** Les étapes gardent leur rôle, en changent, ou n'en ont plus (`undefined`). */
export const withStepRoles = (r: ProjectTemplateRunsheet, roleOf: (role: string) => string | undefined): ProjectTemplateRunsheet => ({
  ...r,
  steps: r.steps.map(({ role, ...s }) => {
    const next = role === undefined ? undefined : roleOf(role);
    return next === undefined ? s : { ...s, role: next };
  }),
});

/** Retire un déroulé du modèle. */
export function removeRunsheet({ runsheets, ...content }: ProjectTemplateContent, at: number): ProjectTemplateContent {
  const left = (runsheets ?? []).filter((_, n) => n !== at);
  return left.length > 0 ? { ...content, runsheets: left } : content;
}

/* ------------------------------------------------------------------------------------ Réunions et automatismes (D-994, D-995) */

export interface TemplateExtras {
  meetings?: ProjectTemplateMeeting[] | undefined;
  flows?: ProjectTemplateFlow[] | undefined;
}

/** Pose les réunions et les automatismes ; une liste vide retire la clé. */
export function withExtras(content: ProjectTemplateContent, next: TemplateExtras): ProjectTemplateContent {
  const { meetings, flows, ...rest } = { ...content, ...next };
  return { ...rest, ...(meetings?.length ? { meetings } : {}), ...(flows?.length ? { flows } : {}) };
}

/**
 * Les rôles des réunions et des automatismes, gardés, changés ou retirés (`undefined`). Un automatisme qui nommait un rôle retiré part en entier :
 * sans cette personne, il ferait autre chose.
 */
export function mapExtraRoles(content: ProjectTemplateContent, roleOf: (role: string) => string | undefined): TemplateExtras {
  return {
    meetings: content.meetings?.map((m): ProjectTemplateMeeting => {
      const seen = new Set<string>();
      return {
        ...m,
        people: Object.fromEntries(Object.entries(m.people).map(([k, r]) => [k, [...new Set(r.flatMap((x) => roleOf(x) ?? []))]] as [string, string[]]).filter(([, r]) => r.length > 0)),
        participants: m.participants.flatMap((p) => {
          const role = roleOf(p.role);
          if (role === undefined || seen.has(role)) return [];
          seen.add(role);
          return [{ ...p, role }];
        }),
        agenda: m.agenda.map(({ role, ...p }) => {
          const next = role === undefined ? undefined : roleOf(role);
          return next === undefined ? p : { ...p, role: next };
        }),
      };
    }),
    flows: content.flows?.flatMap((f) => (flowRoles(f.spec).every((r) => roleOf(r) !== undefined) ? [{ ...f, spec: mapFlowNames(f.spec, (r) => roleOf(r)!) }] : [])),
  };
}

export const addMeeting = (content: ProjectTemplateContent, meeting: ProjectTemplateMeeting): ProjectTemplateContent => withExtras(content, { meetings: [...(content.meetings ?? []), meeting] });

/** Ce que l'éditeur change d'une réunion. Sans jour, elle ne se répète pas. */
export const setMeeting = (content: ProjectTemplateContent, at: number, meeting: ProjectTemplateMeeting): ProjectTemplateContent =>
  withExtras(content, { meetings: content.meetings?.map((m, n) => {
    if (n !== at) return m;
    const { repeat, ...rest } = meeting;
    return repeat === undefined || meeting.day === undefined ? rest : meeting;
  }) });
/** Jour d'une réunion ou d'un déroulé, glissé sur le planning. */
export const setMeetingDay = (content: ProjectTemplateContent, at: number, day: number): ProjectTemplateContent => withExtras(content, { meetings: content.meetings?.map((m, n) => (n === at ? { ...m, day: inRange(day) } : m)) });
export const setRunsheetDay = (content: ProjectTemplateContent, at: number, day: number): ProjectTemplateContent => (content.runsheets ? { ...content, runsheets: content.runsheets.map((r, n) => (n === at ? { ...r, day: inRange(day) } : r)) } : content);
export const removeMeeting = (content: ProjectTemplateContent, at: number): ProjectTemplateContent => withExtras(content, { meetings: content.meetings?.filter((_, n) => n !== at) });
/** Automatisme mis en marche dès la création du projet, ou créé arrêté. */
export const setFlowOn = (content: ProjectTemplateContent, at: number, isOn: boolean): ProjectTemplateContent =>
  withExtras(content, { flows: content.flows?.map(({ off, ...f }, n) => (n !== at ? { ...f, ...(off ? { off } : {}) } : isOn ? f : { ...f, off: true as const })) });
export const removeFlow = (content: ProjectTemplateContent, at: number): ProjectTemplateContent => withExtras(content, { flows: content.flows?.filter((_, n) => n !== at) });

/** Retire un élément, ses enchaînements et ce qui le citait ; ses sous-éléments remontent d'un niveau. */
export function removeItem(content: ProjectTemplateContent, def: MethodDefinition, key: string): ProjectTemplateContent {
  const gone = content.items.find((i) => i.key === key);
  if (!gone) return content;
  const next: ProjectTemplateContent = {
    ...content,
    ...mapRunsheets(content, ({ item, ...r }) => (item === undefined || item === key ? r : { ...r, item })),
    links: content.links.filter((l) => l.from !== key && l.to !== key),
    items: content.items.filter((i) => i.key !== key).map((i) => {
      const { parent, ...rest } = i;
      const above = parent === key ? gone.parent : parent;
      return { ...rest, refs: Object.fromEntries(Object.entries(i.refs).flatMap(([k, t]) => {
        const left = mapLinked(t, (x) => (x === key ? null : x));
        return left === null ? [] : [[k, left as string | string[]]];
      })), ...(above === undefined ? {} : { parent: above }) };
    }),
  };
  return gone.parent === undefined ? next : pushFrom(next, def, gone.parent);
}

/* ------------------------------------------------------------------------------------------------------- Enchaînements */

const readableLag = (lag: number): number => Math.max(LAG_MIN, Math.min(LAG_MAX, Math.trunc(lag)));

/** Éléments après lesquels celui-ci commence. */
export const linksInto = (content: ProjectTemplateContent, key: string): ProjectTemplateLink[] => content.links.filter((l) => l.from === key);

/** Éléments que `from` peut attendre : ni lui, ni ce qu'il attend déjà, ni ce que son début déplace. `null` : un élément pas encore ajouté. */
export function followable(content: ProjectTemplateContent, from: string | null): ProjectTemplateItem[] {
  if (from === null) return content.items;
  const already = new Set(linksInto(content, from).map((l) => l.to));
  const moved = movedBy(content, from);
  return content.items.filter((i) => !already.has(i.key) && !moved.has(`e ${i.key}`));
}

/** `from` commence après la fin de `to`, avec ce délai ; il est repoussé s'il le faut. */
export function addLink(content: ProjectTemplateContent, def: MethodDefinition, from: string, to: string, lag = 0): ProjectTemplateContent {
  return followable(content, from).some((i) => i.key === to) ? pushFrom({ ...content, links: [...content.links, { from, to, ...(readableLag(lag) === 0 ? {} : { lag: readableLag(lag) }) }] }, def, from) : content;
}

/** Jours de travail entre les deux ; négatif : l'élément commence avant la fin de l'autre. Il est repoussé s'il le faut. */
export function setLag(content: ProjectTemplateContent, def: MethodDefinition, from: string, to: string, lag: number): ProjectTemplateContent {
  const wanted = readableLag(lag);
  // Rien à poser : un élément placé à la main sur ce qu'il attend ne bouge pas.
  if (!content.links.some((l) => l.from === from && l.to === to && (l.lag ?? 0) !== wanted)) return content;
  const links = content.links.map((l) => {
    if (l.from !== from || l.to !== to) return l;
    const { lag: _before, ...rest } = l;
    return wanted === 0 ? rest : { ...rest, lag: wanted };
  });
  return pushFrom({ ...content, links }, def, from);
}

export const removeLink = (content: ProjectTemplateContent, from: string, to: string): ProjectTemplateContent => ({ ...content, links: content.links.filter((l) => l.from !== from || l.to !== to) });

/* --------------------------------------------------------------------------------------------------------------- Rôles */

export function addRole(content: ProjectTemplateContent, label: string): { content: ProjectTemplateContent; key: string } {
  const key = nextKey('r', content.roles.map((r) => r.key));
  return { key, content: { ...content, roles: [...content.roles, { key, label }] } };
}

/** Le nom tapé, tel quel : `nameRoles` le nettoie à l'enregistrement. */
export const renameRole = (content: ProjectTemplateContent, key: string, label: string): ProjectTemplateContent => ({ ...content, roles: content.roles.map((r) => (r.key === key ? { ...r, label } : r)) });

/** Retire ce rôle et tout ce qu'il tenait ; les autres ne changent pas, même sans nom. */
export function removeRole(content: ProjectTemplateContent, key: string): ProjectTemplateContent {
  const without = (people: Record<string, string[]>): Record<string, string[]> => Object.fromEntries(Object.entries(people).map(([k, r]) => [k, r.filter((x) => x !== key)] as const).filter(([, r]) => r.length > 0));
  return withExtras({
    ...content,
    roles: content.roles.filter((r) => r.key !== key),
    methodRoles: Object.fromEntries(Object.entries(content.methodRoles).filter(([, r]) => r !== key)),
    projectPeople: without(content.projectPeople),
    ...mapRunsheets(content, (r) => withStepRoles(r, (x) => (x === key ? undefined : x))),
    items: content.items.map((i) => ({ ...i, people: without(i.people), lists: i.lists.map((l) => ({ ...l, entries: l.entries.map(({ role, ...e }) => (role === undefined || role === key ? e : { ...e, role })) })) })),
  }, mapExtraRoles(content, (x) => (x === key ? undefined : x)));
}

/** Champ « personne » de la fiche du projet, tenu par ce rôle. */
export function setSheetRole(content: ProjectTemplateContent, field: string, role: string | null): ProjectTemplateContent {
  const { [field]: _before, ...rest } = content.projectPeople;
  return { ...content, projectPeople: role === null ? rest : { ...rest, [field]: [role] } };
}

/** Fin prévue d'une étape ; `null` : aucune. */
export const setPhaseEnd = (content: ProjectTemplateContent, phaseKey: string, day: number | null): ProjectTemplateContent => ({ ...content, phases: [...content.phases.filter((p) => p.phaseKey !== phaseKey), ...(day === null ? [] : [{ phaseKey, day }])] });

/** Rôle de projet de la méthode tenu par ce rôle du modèle ; `null` : par personne. */
export function setMethodRole(content: ProjectTemplateContent, methodRole: string, role: string | null): ProjectTemplateContent {
  const { [methodRole]: _before, ...rest } = content.methodRoles;
  return { ...content, methodRoles: role === null ? rest : { ...rest, [methodRole]: role } };
}

/** Éléments, cases et champs de la fiche que tient un rôle. */
export function heldBy(content: ProjectTemplateContent, role: string): number {
  const cited = [...Object.values(content.projectPeople), ...Object.values(content.methodRoles).map((r) => [r])].filter((r) => r.includes(role)).length;
  const steps = (content.runsheets ?? []).flatMap((r) => r.steps).filter((s) => s.role === role).length;
  return cited + steps + extraRoles(content).filter((r) => r === role).length + content.items.reduce((n, i) => n + Object.values(i.people).filter((r) => r.includes(role)).length + i.lists.flatMap((l) => l.entries).filter((e) => e.role === role).length, 0);
}
