/**
 * Créer un projet depuis un modèle (D-696) : règles pures. Le modèle, une date de début et qui tient chaque rôle donnent un **plan** de même
 * forme que celui d'une duplication (`ProjectCopyPlan`) : la même suite d'opérations l'écrit (`runProjectCopy`), en entier ou pas du tout.
 *
 * Deux temps :
 * - `fitTemplate` met le modèle à la forme de la méthode telle qu'elle est aujourd'hui, et compte ce qui n'y a plus de place ;
 * - `planFromTemplate` pose les dates (jours de travail de l'équipe) et les noms, puis demande au noyau si chaque élément pourrait être créé
 *   (`decideCreation`, la règle même de la création) : un refus se dit avant le premier clic.
 */
import type { FlowSpec } from '../contracts/api/flows';
import type { AgendaPurpose } from '../contracts/api/meetings';
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { typesForCopy } from '../domain/tool-fields';
import { isRequiredNow } from '../domain/field-rules';
import { applyFormulas } from '../domain/expressions';
import { initialFieldValues, isEmpty, isPersonField, normalizeFieldValue, splitNames } from '../domain/fields';
import { sameName } from '../domain/workcal-resolve';
import { decideCreation } from '../domain/item-decisions';
import { comparePlanOrder, rankAhead } from '../domain/rank';
import { interpretMethod } from '../domain/method-reader';
import { happenedFields } from '../domain/happened-fields';
import { findWorkflow, typesWithTrait } from '../domain/method-model';
import { flowProblem } from '../domain/flows';
import { meetingTypeOf, resolveMeetingsConfig } from '../meetings/config';
import { dueKeyOf, startKeyOf } from '../domain/automation-dates';
import { planProjectCopy, type ProjectCopyPlan, type SourceItem } from '../domain/project-copy';
import type { TaskScheduling } from '../domain/task-constraint';
import { pauseFrom } from '../domain/task-pauses';
import type { DetailedCopyList } from '../domain/card-copy';
import type { WorkCalendar } from '../domain/workdays';
import { localInstant } from '../reminders/personal';
import { isLinkField } from '../domain/link-fields';
import { WBS_DEPTH_MESSAGE, WBS_MAX_DEPTH } from '../domain/wbs-tree';
import { closeNames } from '../people';
import { projectSheetFields } from '../vat';
import { awaitedKeys, dateOf, isProjectStart, onWorkday } from './days';
import { heldBy, levels, mapRunsheets, withExtras, type TemplateExtras } from './edit';
import { flowRoles, mapFlowNames, type ProjectTemplateContent, type ProjectTemplateItem, type ProjectTemplateMeeting } from './model';

/* ------------------------------------------------------------------------------------------- Le modèle et sa méthode */

/** Ce que la méthode d'aujourd'hui ne sait plus recevoir. */
export interface TemplateLosses {
  /** Titres des éléments dont la sorte n'existe plus. */
  items: string[];
  /** Réponses retirées : champ disparu, devenu calculé, d'une autre nature, ou choix qui n'existe plus. */
  values: number;
  /** Étapes disparues : fin prévue retirée, ou élément rangé dans la première étape. */
  phases: number;
  /** Enchaînements dont un bout est retiré. */
  links: number;
  /** Rôles de projet de la méthode qui n'existent plus. */
  roles: number;
  /** Réunions : la méthode n'en a plus. */
  meetings: string[];
  /** Automatismes qui citent un statut, un champ ou un type disparu. */
  flows: string[];
}

export const lossCount = (l: TemplateLosses): number => l.items.length + l.values + l.phases + l.links + l.roles + l.meetings.length + l.flows.length;

type Kept = Pick<ProjectTemplateItem, 'fields' | 'days' | 'people' | 'refs'>;

/** Valeurs qui ont encore leur place dans les champs donnés. */
function fitValues(defs: readonly FieldDef[], from: Kept, targets: ReadonlySet<string>, lost: TemplateLosses): Kept {
  const byKey = new Map(defs.filter((d) => !d.formula).map((d) => [d.key, d]));
  const out: Kept = { fields: {}, days: {}, people: {}, refs: {} };
  for (const [key, value] of Object.entries(from.fields)) {
    const def = byKey.get(key);
    const isPlain = def !== undefined && def.type !== 'date' && !isLinkField(def) && def.type !== 'file' && !isPersonField(def);
    const read = isPlain ? normalizeFieldValue(def, value) : null;
    if (read && !read.issue && read.value !== null) out.fields[key] = read.value;
    else lost.values += 1;
  }
  for (const [key, n] of Object.entries(from.days)) {
    if (byKey.get(key)?.type === 'date') out.days[key] = n;
    else lost.values += 1;
  }
  for (const [key, roles] of Object.entries(from.people)) {
    const def = byKey.get(key);
    if (!def || !isPersonField(def)) {
      lost.values += 1;
      continue;
    }
    out.people[key] = def.type === 'person' ? roles.slice(0, 1) : roles;
    lost.values += roles.length - out.people[key].length;
  }
  for (const [key, target] of Object.entries(from.refs)) {
    const type = byKey.get(key)?.type;
    const known = [target].flat().filter((t) => targets.has(t));
    const kept = type === 'references' ? known : type === 'reference' ? known.slice(0, 1) : [];
    if (kept.length > 0) out.refs[key] = type === 'references' ? kept : kept[0]!;
    lost.values += [target].flat().length - kept.length;
  }
  return out;
}

/** Le modèle à la forme de cette version de la méthode, et ce qui n'y a plus de place. Le modèle reçu n'est jamais changé. La TVA, que la méthode ne déclare pas, a sa place (D-1228). */
export function fitTemplate(content: ProjectTemplateContent, def: MethodDefinition): { content: ProjectTemplateContent; lost: TemplateLosses } {
  const lost: TemplateLosses = { items: [], values: 0, phases: 0, links: 0, roles: 0, meetings: [], flows: [] };
  const types = new Map(typesForCopy(def).filter((t) => !t.traits.includes('meeting')).map((t) => [t.key, t]));
  const phases = new Set(def.phases.map((p) => p.key));
  const expected = new Map(interpretMethod(def).deliverables.map((d) => [d.id, d.typeKey]));
  const kept = content.items.filter((i) => types.has(i.typeKey));
  for (const i of content.items) if (!types.has(i.typeKey)) lost.items.push(i.title);
  const keys = new Set(kept.map((i) => i.key));
  const items = kept.map((i): ProjectTemplateItem => {
    const type = types.get(i.typeKey)!;
    const { parent, methodElement, ...rest } = i;
    const phase = i.phase !== null && !phases.has(i.phase) ? (def.phases[0]?.key ?? null) : i.phase;
    if (phase !== i.phase) lost.phases += 1;
    const hasElement = methodElement !== undefined && expected.get(methodElement) === i.typeKey;
    if (methodElement !== undefined && !hasElement) lost.values += 1;
    // Les listes à cocher n'existent que pour une tâche.
    const lists = type.traits.includes('action') ? i.lists : [];
    if (lists.length !== i.lists.length) lost.values += i.lists.length;
    return { ...rest, ...fitValues(type.fields, i, keys, lost), phase, lists, ...(hasElement ? { methodElement } : {}), ...(parent !== undefined && keys.has(parent) ? { parent } : {}) };
  });
  const sheet = fitValues(projectSheetFields(def), { fields: content.projectFields, days: content.projectDays, people: content.projectPeople, refs: {} }, keys, lost);
  const ends = content.phases.filter((p) => phases.has(p.phaseKey));
  lost.phases += content.phases.length - ends.length;
  const links = content.links.filter((l) => keys.has(l.from) && keys.has(l.to));
  lost.links = content.links.length - links.length;
  const projectRoles = new Set((def.projectRoles ?? []).map((r) => r.key));
  const methodRoles = Object.fromEntries(Object.entries(content.methodRoles).filter(([k]) => projectRoles.has(k)));
  lost.roles = Object.keys(content.methodRoles).length - Object.keys(methodRoles).length;
  // Un déroulé dont l'élément n'a plus de place reste, sans élément.
  const sheets = mapRunsheets(content, ({ item, ...r }) => (item === undefined || !keys.has(item) ? r : { ...r, item }));
  return { content: { ...withExtras(content, fitExtras(content, def, lost)), ...sheets, items, links, phases: ends, projectFields: sheet.fields, projectDays: sheet.days, projectPeople: sheet.people, methodRoles }, lost };
}

/** Réunions et automatismes que la méthode sait encore recevoir. */
function fitExtras(content: ProjectTemplateContent, def: MethodDefinition, lost: TemplateLosses): TemplateExtras {
  const types = typesWithTrait(def, 'meeting');
  const phases = new Set(def.phases.map((p) => p.key));
  const kinds = new Set(resolveMeetingsConfig(def).config.meetingTypes.map((t) => t.key));
  const expected = new Set(interpretMethod(def).expectedMeetings.map((m) => m.id));
  const meetings = content.meetings?.flatMap(({ methodElement, ...m }): ProjectTemplateMeeting[] => {
    const type = types.find((t) => t.key === m.typeKey) ?? types[0];
    if (!type) {
      lost.meetings.push(m.title);
      return [];
    }
    const { fields, people } = fitValues(type.fields, { fields: m.fields, people: m.people, days: {}, refs: {} }, new Set(), lost);
    const phase = m.phase !== null && !phases.has(m.phase) ? (def.phases[0]?.key ?? null) : m.phase;
    if (phase !== m.phase) lost.phases += 1;
    const isKnown = kinds.has(m.meetingType);
    const hasElement = methodElement !== undefined && expected.has(methodElement);
    lost.values += (isKnown ? 0 : 1) + (methodElement !== undefined && !hasElement ? 1 : 0);
    return [{ ...m, typeKey: type.key, fields, people, phase, meetingType: isKnown ? m.meetingType : meetingTypeOf(resolveMeetingsConfig(def).config, null).key, ...(hasElement ? { methodElement } : {}) }];
  });
  const flows = content.flows?.filter((f) => {
    const isFit = flowProblem(f.spec, def) === null;
    if (!isFit) lost.flows.push(f.name || 'Sans nom');
    return isFit;
  });
  return { meetings, flows };
}

/** Versions publiées à essayer, la meilleure d'abord : la plus récente, puis celle du modèle. */
export function versionsToTry(content: Pick<ProjectTemplateContent, 'methodVersion'>, publishedNewestFirst: readonly string[]): string[] {
  const newest = publishedNewestFirst[0];
  if (newest === undefined) return [];
  return newest !== content.methodVersion && publishedNewestFirst.includes(content.methodVersion) ? [newest, content.methodVersion] : [newest];
}

/** La version retenue : la plus récente si rien ne s'y perd, sinon celle du modèle si elle est encore publiée, sinon la plus récente avec ses pertes. */
export function pickVersion<T extends { definition: MethodDefinition }>(content: ProjectTemplateContent, tried: readonly T[]): { method: T; content: ProjectTemplateContent; lost: TemplateLosses } | null {
  const fitted = tried.map((method) => ({ method, ...fitTemplate(content, method.definition) }));
  return fitted.find((f) => lossCount(f.lost) === 0) ?? fitted.at(-1) ?? null;
}

/* ------------------------------------------------------------------------------------------------------------- Plan */

export interface FromTemplateInput {
  /** Modèle déjà mis à la forme de la méthode (`fitTemplate`). */
  content: ProjectTemplateContent;
  def: MethodDefinition;
  /** Date de début choisie (AAAA-MM-JJ). */
  startsOn: string;
  /** Jours de travail de l'équipe. */
  calendar: WorkCalendar;
  /** Personne de chaque rôle ; rôle absent : à pourvoir plus tard, le champ reste vide. */
  people: ReadonlyMap<string, string>;
  /** Réponses données à la création pour la fiche du projet ; elles l'emportent sur celles du modèle. */
  sheet?: FieldValues | undefined;
}

/** Ce qui empêcherait un élément d'être créé. */
export interface TemplateObstacle {
  title: string;
  message: string;
  /** Rôles à pourvoir pour le lever ; vide : c'est le modèle qu'il faut compléter. */
  roles: string[];
}

export type FromTemplateResult =
  | {
      ok: true;
      plan: ProjectCopyPlan;
      /** Personne de chaque rôle de projet de la méthode, à attribuer une fois le projet créé. */
      methodRoles: { roleKey: string; person: string }[];
      /** Premier jour de travail à partir de la date choisie : « Jour 1 ». */
      start: string;
      /** Éléments, réunions et fins d'étape attendus avant ce jour (un modèle peut le vouloir), et la première de leurs dates : l'écran le dit avant de créer (D-1228). */
      before: { count: number; first: string } | null;
      /** Dernière date du planning ; `null` : le modèle n'a pas de date. */
      finish: string | null;
      obstacles: TemplateObstacle[];
      /** Réunions à créer après les éléments, puis automatismes : ils n'agissent pas sur ce que la création écrit. */
      meetings: PlannedMeeting[];
      flows: PlannedFlow[];
      /** Champs de la fiche du projet qui restent à remplir : la méthode les exige. */
      missing: FieldDef[];
    }
  | { ok: false; message: string };

export interface PlannedMeeting extends Pick<ProjectTemplateMeeting, 'typeKey' | 'title' | 'meetingType' | 'phase' | 'methodElement' | 'hours' | 'modality' | 'repeat'> {
  /** Date et personnes comprises. */
  fields: FieldValues;
  participants: { name: string; role: string | null }[];
  agenda: { title: string; durationMin: number | null; purpose: AgendaPurpose | null; presenter: string | null }[];
}

export interface PlannedFlow {
  name: string;
  spec: FlowSpec;
  enabled: boolean;
}

export const START_UNUSABLE = 'Choisissez une date de début entre 2000 et 2999.';
export const DAY_OUT_OF_RANGE = 'Avec ce début, une date du modèle sort des années 2000 à 2999. Choisissez une autre date de début.';

/** Place des lignes au planning (D-1228) : l'ordre du modèle, écrit seulement quand les références du projet neuf en donneraient un autre. */
function placed(items: ProjectCopyPlan['items'], content: ProjectTemplateContent, def: MethodDefinition): ProjectCopyPlan['items'] {
  const at = new Map(content.items.map((i, n) => [i.key, n]));
  const prefix = new Map(def.objectTypes.map((t) => [t.key, t.refPrefix]));
  const made = new Map<string, number>();
  const rows = items.map((i) => {
    const letters = prefix.get(i.typeKey) ?? '';
    made.set(letters, (made.get(letters) ?? 0) + 1);
    return { id: i.sourceId, ref: `${letters}-${made.get(letters)}`, parent: i.parentSourceId };
  }).sort(comparePlanOrder);
  const last = new Map<string | null, number>();
  const isKept = rows.every((r) => {
    const n = at.get(r.id)!;
    const isAfter = n > (last.get(r.parent) ?? -1);
    last.set(r.parent, n);
    return isAfter;
  });
  return isKept ? items : items.map((i) => ({ ...i, planRank: rankAhead(at.get(i.sourceId)!) }));
}

export function planFromTemplate(a: FromTemplateInput): FromTemplateResult {
  const { content, def, people } = a;
  const start = onWorkday(a.calendar, a.startsOn, 1);
  if (start === null) return { ok: false, message: START_UNUSABLE };
  let isOut = false;
  const on = (n: number): string => {
    const iso = dateOf(a.calendar, start, n);
    if (iso === null) isOut = true;
    return iso ?? start;
  };
  const namesOf = (roles: readonly string[]): string[] => [...new Set(roles.flatMap((r) => people.get(r)?.trim() || []))];
  /** Champs prêts à écrire, hors liens entre éléments. */
  const values = (defs: readonly FieldDef[], v: Omit<Kept, 'refs'>): FieldValues => {
    const out: FieldValues = { ...v.fields };
    for (const [key, n] of Object.entries(v.days)) out[key] = on(n);
    for (const [key, roles] of Object.entries(v.people)) {
      const names = namesOf(roles);
      if (names.length > 0) out[key] = defs.find((d) => d.key === key)?.type === 'people' ? names : names[0]!;
    }
    return out;
  };
  const paused = (pauses: { stop: number; resume: number }[] | undefined) =>
    (pauses ?? []).flatMap((p) => {
      const read = pauseFrom(on(p.stop), on(p.resume));
      return read.ok ? [read.pause] : [];
    });
  const scheduling = (s: ProjectTemplateItem['scheduling']): TaskScheduling | undefined =>
    s && { constraint: s.constraint && { type: s.constraint.type, date: s.constraint.day === null ? null : on(s.constraint.day) }, deadline: s.deadline === null ? null : on(s.deadline), ...(s.halves ? { halves: s.halves } : {}), ...(s.pauses ? { pauses: paused(s.pauses) } : {}) };

  const objectTypes = typesForCopy(def);
  const typeOf = new Map(objectTypes.map((t) => [t.key, t]));
  // Un lien obligatoire se remplit dès la création : l'élément cité passe avant celui qui le cite.
  const itemOf = new Map(content.items.map((i) => [i.key, i]));
  const inOrder = new Set<ProjectTemplateItem>();
  const waiting = new Set<string>();
  const place = (i: ProjectTemplateItem): void => {
    if (waiting.has(i.key)) return;
    waiting.add(i.key);
    const cited = typeOf.get(i.typeKey)!.fields.flatMap((f) => (isLinkField(f) && (f.required || f.requiredWhen) ? (i.refs[f.key] ?? []) : []));
    for (const k of [...(i.parent === undefined ? [] : [i.parent]), ...cited]) place(itemOf.get(k)!);
    inOrder.add(i);
  };
  content.items.forEach(place);
  const items = [...inOrder].map((i, n): SourceItem => ({
    id: i.key,
    typeKey: i.typeKey,
    title: i.title,
    fields: { ...values(typeOf.get(i.typeKey)!.fields, i), ...i.refs },
    phase: i.phase,
    // Sans rang, l'ordre du modèle est celui de ce numéro.
    ref: `M-${n + 1}`,
    deletedAt: null,
    methodElement: i.methodElement,
    parentId: i.parent,
    scheduling: scheduling(i.scheduling),
    coverColor: i.coverColor,
  }));
  const labelId = new Map(content.labels.map((l, n) => [l.name, `l${n}`]));
  const listsOf = new Map(content.items.filter((i) => i.lists.length > 0).map((i) => [i.key, i.lists.map((l): DetailedCopyList => ({
    title: l.title,
    entries: l.entries.map((e) => e.text),
    details: l.entries.map((e) => ({ assignee: (e.role && people.get(e.role)?.trim()) || null, dueOn: e.day === undefined ? null : on(e.day) })),
  }))]));
  const sheetFields = projectSheetFields(def);
  const sheet = values(sheetFields, { fields: content.projectFields, days: content.projectDays, people: content.projectPeople });
  // Un modèle composé à la main ne dit pas le début du projet : c'est le jour choisi.
  const begins = def.projectFields.find((f) => isProjectStart(f) && !f.formula && !/reel|actual/i.test(f.key));
  if (begins && sheet[begins.key] === undefined) sheet[begins.key] = start;
  for (const [key, value] of Object.entries(a.sheet ?? {})) if (value !== null) sheet[key] = value;
  const planned = planProjectCopy({
    description: content.description,
    projectFields: sheetFields,
    projectValues: sheet,
    types: objectTypes,
    initialOf: (t) => findWorkflow(def, t.key)?.initial ?? null,
    // Un modèle gardé avant D-860 peut encore dire un accord ou une étape faite : le projet neuf ne les reprend pas.
    factsOf: (typeKey) => happenedFields(def, typeKey),
    phases: content.phases.map((p) => ({ key: p.phaseKey, plannedEnd: on(p.day), endField: def.phases.find((x) => x.key === p.phaseKey)?.endField })),
    items,
    archivedItemIds: new Set(),
    labels: content.labels.map((l) => ({ id: labelId.get(l.name)!, ...l })),
    assignments: content.items.flatMap((i) => i.labels.map((l) => ({ itemId: i.key, labelId: labelId.get(l)! }))),
    listsOf,
    links: content.links.map((l) => ({ fromId: l.from, toId: l.to, kind: 'depends_on', dependencyType: l.type, lagDays: l.lag })),
    runsheets: (content.runsheets ?? []).map((r) => ({
      title: r.title,
      notes: r.notes,
      startAt: localInstant(on(r.day), r.time) ?? `${on(r.day)}T${r.time}:00.000Z`,
      itemId: r.item ?? null,
      steps: r.steps.map(({ role, ...s }) => ({ ...s, assignee: (role && people.get(role)?.trim()) || null })),
    })),
    typeKeys: [...new Set(content.items.map((i) => i.typeKey))],
    dates: { mode: 'keep' },
  });
  const nameOf = (role: string | undefined): string | null => (role !== undefined && people.get(role)?.trim()) || null;
  const meetings = (content.meetings ?? []).map((m): PlannedMeeting => {
    const type = typeOf.get(m.typeKey)!;
    const dateKey = type.roles?.date;
    const participants: PlannedMeeting['participants'] = [];
    for (const p of m.participants) {
      const name = nameOf(p.role);
      // Deux rôles tenus par la même personne : un seul participant.
      if (name !== null && !participants.some((x) => sameName(x.name, name))) participants.push({ name, role: p.function ?? null });
    }
    return {
      typeKey: m.typeKey, title: m.title, meetingType: m.meetingType, phase: m.phase, methodElement: m.methodElement, hours: m.hours, modality: m.modality, repeat: m.repeat,
      fields: values(type.fields, { fields: m.fields, people: m.people, days: dateKey !== undefined && m.day !== undefined ? { [dateKey]: m.day } : {} }),
      participants,
      agenda: m.agenda.map((p) => ({ title: p.title, durationMin: p.durationMin ?? null, purpose: p.purpose ?? null, presenter: nameOf(p.role) })),
    };
  });
  if (isOut) return { ok: false, message: DAY_OUT_OF_RANGE };
  if (!planned.ok) return planned;
  const plan = { ...planned.plan, items: placed(planned.plan.items, content, def) };

  // Un modèle déjà gardé reste ouvrable et réparable : trop de niveaux se dit ici, pas à la lecture.
  const level = levels(content);
  const obstacles: TemplateObstacle[] = content.items.filter((i) => level.get(i.key)! > WBS_MAX_DEPTH).map((i) => ({ title: i.title, message: WBS_DEPTH_MESSAGE, roles: [] }));
  let finish: string | null = null;
  for (const i of plan.items) {
    const type: ObjectTypeDef = typeOf.get(i.typeKey)!;
    for (const key of [startKeyOf(type), dueKeyOf(type)]) {
      const iso = key === null ? undefined : i.fields[key];
      if (typeof iso === 'string' && (finish === null || iso > finish)) finish = iso;
    }
    const told = itemOf.get(i.sourceId)!;
    for (const issue of decideCreation({ type, workflow: findWorkflow(def, type.key), title: i.title, fields: i.fields, references: () => [], phaseIssues: [] }).issues) {
      obstacles.push({ title: i.title, message: issue.message, roles: told.people[issue.path?.replace(/^fields\./, '') ?? ''] ?? [] });
    }
  }
  for (const [n, m] of meetings.entries()) {
    const type = typeOf.get(m.typeKey)!;
    for (const issue of decideCreation({ type, workflow: findWorkflow(def, type.key), title: m.title, fields: m.fields, references: () => [], phaseIssues: [] }).issues) {
      obstacles.push({ title: m.title, message: issue.message, roles: content.meetings![n]!.people[issue.path?.replace(/^fields\./, '') ?? ''] ?? [] });
    }
  }
  const flows = (content.flows ?? []).map((f): PlannedFlow => {
    // Un automatisme ne peut pas nommer personne : chaque rôle qu'il cite est à pourvoir.
    for (const r of flowRoles(f.spec)) if (nameOf(r) === null) obstacles.push({ title: f.name || 'Automatisme sans nom', message: 'Cet automatisme nomme une personne.', roles: [r] });
    return { name: f.name, spec: mapFlowNames(f.spec, (r) => nameOf(r) ?? r), enabled: f.off !== true };
  });
  for (const p of plan.phases) if (finish === null || p.plannedEnd > finish) finish = p.plannedEnd;
  const awaited = [...plan.items.map((i) => awaitedKeys(def, i.typeKey).map((k) => i.fields[k])), ...meetings.map((m) => [m.fields[typeOf.get(m.typeKey)!.roles?.date ?? '']]), ...plan.phases.map((p) => [p.plannedEnd])];
  const early = awaited.flatMap((dates) => dates.filter((d): d is string => typeof d === 'string' && d < start).sort()[0] ?? []).sort();
  const methodRoles = Object.entries(content.methodRoles).flatMap(([roleKey, r]) => {
    const person = people.get(r)?.trim();
    return person ? [{ roleKey, person }] : [];
  });
  const told = applyFormulas(def.projectFields, initialFieldValues(def.projectFields, plan.projectFields).values, '');
  const missing = def.projectFields.filter((f) => isEmpty(told[f.key]) && isRequiredNow(f, def.projectFields, told));
  return { ok: true, plan, methodRoles, start, before: early.length > 0 ? { count: early.length, first: early[0]! } : null, finish, obstacles, meetings, flows, missing };
}

/**
 * Rôles laissés « À pourvoir plus tard » (D-728) : le profil à pourvoir du même nom les tient, déjà inscrit ou à inscrire (`profiles`). Un rôle qui
 * porte le nom d'une personne, même écrit autrement, reste vide : un profil ne prend jamais sa place. Un nom qui se lirait comme plusieurs aussi. `known` : les personnes et profils proposés, soi-même compris ;
 * `null`, pas encore lus : aucun profil.
 */
export function openRoles(content: ProjectTemplateContent, people: ReadonlyMap<string, string>, known: readonly { name: string; aliases?: readonly string[]; profile?: boolean }[] | null): { people: Map<string, string>; profiles: string[] } {
  const held = new Map(people);
  const profiles = new Set<string>();
  for (const { key, label } of known === null ? [] : content.roles) {
    if (held.get(key)?.trim() || heldBy(content, key) === 0 || splitNames(label).length !== 1) continue;
    const same = known!.filter((k) => [k.name, ...(k.aliases ?? [])].some((n) => sameName(n, label) || closeNames(n, label) === 'writing'));
    if (same.some((k) => !k.profile)) continue;
    held.set(key, same[0]?.name ?? label);
    if (same.length === 0) profiles.add(label);
  }
  return { people: held, profiles: [...profiles] };
}

/** Rôles sans lesquels un élément du modèle ne peut pas être créé. */
export function neededRoles(content: ProjectTemplateContent, def: MethodDefinition, calendar: WorkCalendar, startsOn: string): Set<string> {
  const bare = planFromTemplate({ content, def, calendar, startsOn, people: new Map() });
  return new Set(bare.ok ? bare.obstacles.flatMap((o) => (o.roles.length === 1 ? o.roles : [])) : []);
}
