/**
 * Tirer un modèle d'un projet (D-695) : règles pures. Ce que l'écran a lu du projet passe d'abord par le plan de la duplication (`planProjectCopy`,
 * dates gardées) : mêmes éléments écartés, même ordre, mêmes champs. Le plan devient ensuite un modèle : chaque date un jour depuis le début,
 * chaque personne un rôle, chaque identifiant une clé du modèle.
 *
 * Les noms de personnes servent ici à proposer les rôles et à les montrer à la personne ; ils ne sont **jamais** dans le contenu rendu. Un nom écrit
 * dans un titre ou un texte y reste : `named` dit où, et l'écran demande de relire.
 */
import type { FlowSpec } from '../contracts/api/flows';
import type { AgendaPoint, MeetingModality, RepeatUnit } from '../contracts/api/meetings';
import type { FieldValues, Item, ProjectRoleView } from '../contracts/entities';
import { DEPENDENCY_TYPES, type DependencyType } from '../contracts/entities';
import { dueKeyOf, startKeyOf } from '../domain/automation-dates';
import { isIsoDate } from '../domain/dates';
import { compareRank } from '../domain/rank';
import { isPersonField, namesIn } from '../domain/fields';
import { resumeDay } from '../domain/task-pauses';
import { firstPlannedDate, planProjectCopy, type PlanSkipped, type ProjectCopyInput } from '../domain/project-copy';
import { normalizeName } from '../domain/workcal-resolve';
import { isCreditNote } from '../procurement/credit-notes';
import type { WorkCalendar } from '../domain/workdays';
import { isLinkField, linkedIds } from '../domain/link-fields';
import { localDay, localTime } from '../reminders/personal';
import { mapExtraRoles, mapRunsheets, withExtras, withStepRoles } from './edit';
import { dayOf, isProjectStart, onWorkday } from './days';
import { mapFlowNames, PROJECT_TEMPLATE_MEETINGS_MAX, PROJECT_TEMPLATE_ROLE_LABEL_MAX, PROJECT_TEMPLATE_ROLES_MAX, type ProjectTemplateFlow, type ProjectTemplateMeeting, type ProjectTemplateContent, type ProjectTemplateItem, type ProjectTemplateRunsheet } from './model';

/** Une réunion du projet ; `repeat` : première d'une série. */
export interface SourceMeeting {
  item: Pick<Item, 'typeKey' | 'title' | 'fields' | 'phase' | 'methodElement'>;
  meetingType: string;
  date: string | null;
  hours: { start: string; end: string } | null;
  modality: MeetingModality | null;
  repeat: { unit: RepeatUnit; interval: number; count: number } | null;
  participants: readonly { name: string; role: string | null }[];
  agenda: readonly Pick<AgendaPoint, 'title' | 'durationMin' | 'purpose' | 'presenter'>[];
}

export interface FromProjectInput {
  /** Réunions et automatismes à garder (D-994, D-995) ; absent : aucun, comme pour un modèle de tâche. */
  meetings?: readonly SourceMeeting[] | undefined;
  flows?: readonly { name: string; spec: FlowSpec; enabled: boolean }[] | undefined;
  source: Omit<ProjectCopyInput, 'typeKeys' | 'dates'>;
  method: { key: string; version: string; name: string };
  /** Profils à pourvoir (D-728) : pas des personnes, leur nom devient celui du rôle. Une autre écriture peut être un nom de personne : elle n'est jamais gardée. */
  profiles?: readonly { name: string; aliases: readonly string[] }[];
  methodRoles: readonly Pick<ProjectRoleView, 'key' | 'label' | 'person' | 'inMethod'>[];
  /** Jours de travail de l'équipe. */
  calendar: WorkCalendar;
  typeKeys: readonly string[];
  /** Champs dont la date attend quelque chose (`awaitedKeys`) : « Jour 1 » n'en laisse aucune derrière lui. Absent : la première tâche seule compte. */
  awaited?: ((typeKey: string, state?: string | null) => readonly string[]) | undefined;
  /** Reprendre aussi la description et les champs de la fiche du projet (hors dates et personnes, toujours reprises). */
  withSheet: boolean;
}

/** Personne citée par un texte : l'un de ses noms y est écrit, avec sa majuscule. */
const cites = (person: string) => {
  const words = person.split(/\s+/).filter((w) => w.length >= 3 && w[0] !== w[0]!.toLocaleLowerCase('fr'));
  return (text: string): boolean => text.split(/[^\p{L}'’-]+/u).some((w) => words.includes(w));
};

/** Rôle proposé, et le nom de la personne qui le tient dans le projet : pour l'écran seulement. */
export interface ProposedRole {
  key: string;
  label: string;
  person: string;
  /** Éléments et cases que cette personne tient. */
  held: number;
  /** Un profil à pourvoir, pas une personne. */
  profile?: true;
}

export interface FromProjectLosses extends PlanSkipped {
  /** Dates sans place dans le modèle : trop loin du début, ou projet sans aucune date de planning. */
  datesDropped: number;
  /** Avoirs reçus d'un fournisseur : de l'argent rendu dans ce projet-là, jamais prévu dans un autre. */
  creditNotes: number;
}

/** `named` : éléments dont un texte cite une personne du projet ; l'écran demande de les relire. */
export type FromProjectResult = { ok: true; content: ProjectTemplateContent; roles: ProposedRole[]; lost: FromProjectLosses; named: string[] } | { ok: false; message: string };

export const TOO_MANY_MEETINGS = `Ce projet a plus de ${PROJECT_TEMPLATE_MEETINGS_MAX} réunions : un modèle en garde ${PROJECT_TEMPLATE_MEETINGS_MAX} au plus. Décochez les réunions.`;
export const TOO_MANY_PEOPLE = `Ce projet cite plus de ${PROJECT_TEMPLATE_ROLES_MAX} personnes : un modèle a ${PROJECT_TEMPLATE_ROLES_MAX} rôles au plus. Décochez des types.`;

export function templateFromProject(a: FromProjectInput): FromProjectResult {
  const credits = new Set(a.source.items.filter((i) => isCreditNote(i.fields)));
  const planned = planProjectCopy({ ...a.source, items: a.source.items.filter((i) => !credits.has(i)), typeKeys: a.typeKeys, dates: { mode: 'keep' } });
  if (!planned.ok) return { ok: false, message: planned.message.replace('on en duplique', 'un modèle en garde') };
  // Des lignes rangées à la main (D-945) donnent l'ordre du modèle, qui n'en a qu'un.
  const isRanged = planned.plan.items.some((i) => i.planRank !== undefined);
  const plan = isRanged ? { ...planned.plan, items: [...planned.plan.items].sort((x, y) => compareRank(x.planRank ?? '', y.planRank ?? '')) } : planned.plan;
  const typeOf = new Map(a.source.types.map((t) => [t.key, t]));
  let datesDropped = 0;

  // Le premier jour du projet devient « Jour 1 » : première tâche, ou décision, visite, réunion, fin d'étape attendue avant elle (D-1228).
  const stateOf = new Map(a.source.items.map((i) => [i.id, i.state]));
  const awaited = a.awaited
    ? [...plan.items.flatMap((i) => a.awaited!(i.typeKey, stateOf.get(i.sourceId)).map((k) => i.fields[k])), ...(a.meetings ?? []).map((m) => m.date), ...plan.phases.map((p) => p.plannedEnd), ...plan.runsheets.map((r) => localDay(new Date(r.startAt)))]
    : (a.meetings ?? []).map((m) => m.date);
  const planning = firstPlannedDate(plan.items, a.source.types, a.source.phases);
  const first = [...(planning === null ? [] : [planning]), ...(a.awaited || planning === null ? awaited.filter(isIsoDate) : [])].sort()[0] ?? null;
  const startsThen = first !== null && plan.items.some((i) => {
    const key = startKeyOf(typeOf.get(i.typeKey));
    return key !== null && i.fields[key] === first;
  });
  const base = first === null ? null : onWorkday(a.calendar, first, startsThen ? 1 : -1);
  const toDay = (iso: unknown, kind: 'start' | 'end'): number | null => {
    // La première date du planning est « Jour 1 », même si elle tombe un jour chômé.
    const n = base === null ? null : iso === first ? 0 : dayOf(a.calendar, base, iso, kind);
    if (n === null) datesDropped += 1;
    return n;
  };

  // Rôles : un par personne citée, dans l'ordre où on les rencontre (rôles de la méthode, fiche, éléments).
  const roles: ProposedRole[] = [];
  const byPerson = new Map<string, ProposedRole>();
  const labels = new Set<string>();
  const unique = (wanted: string): string => {
    const short = wanted.trim().slice(0, PROJECT_TEMPLATE_ROLE_LABEL_MAX - 4);
    let label = short;
    for (let n = 2; labels.has(label.toLocaleLowerCase('fr')); n += 1) label = `${short} ${n}`;
    labels.add(label.toLocaleLowerCase('fr'));
    return label;
  };
  const profiles = new Map((a.profiles ?? []).flatMap((p) => [p.name, ...p.aliases].map((n) => [normalizeName(n), p.name] as const)));
  const personOf = (name: string): string => normalizeName(profiles.get(normalizeName(name)) ?? name);
  /** Le rôle d'un profil porte son nom exact : un rôle déjà nommé ainsi en change. */
  const profileLabel = (name: string): string => {
    const label = unique(name);
    const taken = roles.find((r) => !r.profile && r.label === name);
    if (!taken) return label;
    taken.label = label;
    return name;
  };
  const roleOf = (name: string, label?: string): string => {
    const person = personOf(name);
    const known = byPerson.get(person);
    if (known) return known.key;
    const n = roles.length + 1;
    const role: ProposedRole = { key: `r${n}`, label: profiles.has(person) ? profileLabel(person) : unique(label ?? `Intervenant ${n}`), person, held: 0, ...(profiles.has(person) ? { profile: true as const } : {}) };
    byPerson.set(person, role);
    roles.push(role);
    return role.key;
  };
  const hold = (name: string): string => {
    const key = roleOf(name);
    byPerson.get(personOf(name))!.held += 1;
    return key;
  };

  const methodRoles: Record<string, string> = {};
  for (const r of a.methodRoles) if (r.inMethod && r.person !== null && normalizeName(r.person) !== '') methodRoles[r.key] = roleOf(r.person, r.label);

  const projectFields: FieldValues = {};
  const projectDays: Record<string, number> = {};
  const projectPeople: Record<string, string[]> = {};
  for (const def of a.source.projectFields) {
    const value = Object.prototype.hasOwnProperty.call(plan.projectFields, def.key) ? plan.projectFields[def.key] : undefined;
    if (value === undefined || value === null) continue;
    if (def.type === 'date') {
      const n = toDay(value, isProjectStart(def) ? 'start' : 'end');
      if (n === null) continue;
      if (n >= 0) projectDays[def.key] = n;
      else if (isProjectStart(def)) projectDays[def.key] = 0;
      else datesDropped += 1;
    } else if (isPersonField(def)) {
      const names = namesIn(value);
      if (names.length > 0) projectPeople[def.key] = [...new Set(names.map((n) => roleOf(n, def.type === 'person' ? def.label : undefined)))];
    } else if (a.withSheet) projectFields[def.key] = value;
  }

  const keyOf = new Map(plan.items.map((i, n) => [i.sourceId, `e${n + 1}`]));
  const items = plan.items.map((i): ProjectTemplateItem => {
    const type = typeOf.get(i.typeKey)!;
    const startKey = startKeyOf(type);
    const item: ProjectTemplateItem = { key: keyOf.get(i.sourceId)!, typeKey: i.typeKey, title: i.title, fields: {}, days: {}, people: {}, refs: {}, phase: i.phase ?? null, labels: i.labelNames, lists: [] };
    for (const def of type.fields) {
      const value = Object.prototype.hasOwnProperty.call(i.fields, def.key) ? i.fields[def.key] : i.laterRefs[def.key];
      if (value === undefined || value === null) continue;
      if (def.type === 'date') {
        const n = toDay(value, def.key === startKey ? 'start' : 'end');
        if (n !== null) item.days[def.key] = n;
      } else if (def.type === 'reference') {
        const target = keyOf.get(String(value));
        if (target) item.refs[def.key] = target;
      } else if (def.type === 'references') {
        // La liste entière est dans `laterRefs` quand un des éléments cités vient après.
        const targets = linkedIds(i.laterRefs[def.key] ?? value).flatMap((id) => keyOf.get(id) ?? []);
        if (targets.length > 0) item.refs[def.key] = targets;
      } else if (isPersonField(def)) {
        const names = namesIn(value);
        if (names.length > 0) item.people[def.key] = [...new Set(names.map(hold))];
      } else item.fields[def.key] = value;
    }
    // Début et fin écrits le même jour chômé : le début va au jour suivant, la fin ne reste pas derrière lui.
    const dueKey = dueKeyOf(type);
    if (startKey && dueKey && item.days[startKey] !== undefined && item.days[dueKey]! < item.days[startKey] && String(i.fields[startKey]) <= String(i.fields[dueKey])) item.days[dueKey] = item.days[startKey];
    if (i.methodElement !== undefined) item.methodElement = i.methodElement;
    if (i.parentSourceId !== null) item.parent = keyOf.get(i.parentSourceId)!;
    if (i.coverColor !== undefined) item.coverColor = i.coverColor;
    if (i.scheduling) {
      const c = i.scheduling.constraint;
      const at = c?.date ? toDay(c.date, c.type === 'snet' || c.type === 'mso' ? 'start' : 'end') : null;
      const constraint = c && (c.date === null || at !== null) ? { type: c.type, day: at } : null;
      const deadline = i.scheduling.deadline === null ? null : toDay(i.scheduling.deadline, 'end');
      const { halves } = i.scheduling;
      // Arrêts (D-1555) : jours comptés aussi ; un arrêt hors de portée, ou tombé à rien, n'est pas gardé.
      const pauses = (i.scheduling.pauses ?? []).flatMap((p) => {
        const [stop, resume] = [toDay(p.from, 'start'), toDay(resumeDay(p), 'start')];
        return stop !== null && resume !== null && resume > stop ? [{ stop, resume }] : [];
      });
      if (constraint || deadline !== null || halves || pauses.length > 0) item.scheduling = { constraint, deadline, ...(halves ? { halves } : {}), ...(pauses.length > 0 ? { pauses } : {}) };
    }
    item.lists = i.lists.map((l) => ({
      title: l.title,
      entries: l.entries.map((text, n) => {
        const d = l.details?.[n];
        const role = d?.assignee ? hold(d.assignee) : undefined;
        const on = d?.dueOn ? toDay(d.dueOn, 'end') : null;
        return { text, ...(role !== undefined ? { role } : {}), ...(on !== null ? { day: on } : {}) };
      }),
    }));
    return item;
  });
  // Un déroulé tombé le jour de son élément garde le jour de celui-ci, même un jour chômé ramené au jour de travail d'avant.
  const runsheets = plan.runsheets.map((r): ProjectTemplateRunsheet => {
    const day = localDay(new Date(r.startAt));
    const at = plan.items.find((i) => i.sourceId === r.itemSourceId);
    const same = at && typeOf.get(at.typeKey)!.fields.find((f) => f.type === 'date' && at.fields[f.key] === day)?.key;
    const known = same === undefined ? undefined : items.find((i) => i.key === keyOf.get(at!.sourceId))!.days[same];
    return {
      title: r.title,
      notes: r.notes,
      ...(at ? { item: keyOf.get(at.sourceId)! } : {}),
      day: known ?? toDay(day, 'start') ?? 0,
      time: localTime(new Date(r.startAt)),
      steps: r.steps.map(({ assignee, ...s }) => ({ ...s, ...(assignee === null ? {} : { role: hold(assignee) }) })),
    };
  });
  if ((a.meetings?.length ?? 0) > PROJECT_TEMPLATE_MEETINGS_MAX) return { ok: false, message: TOO_MANY_MEETINGS };
  const meetings = (a.meetings ?? []).map((m): ProjectTemplateMeeting => {
    const type = typeOf.get(m.item.typeKey);
    const kept: Pick<ProjectTemplateMeeting, 'fields' | 'people'> = { fields: {}, people: {} };
    // Comme dans une série : ce que la méthode exige, la description et le responsable. Ce qui s'est dit en séance ne se reprend pas.
    for (const def of type?.fields ?? []) {
      const value = m.item.fields[def.key];
      if (def.formula || value === undefined || value === null || def.type === 'date' || def.type === 'file' || isLinkField(def)) continue;
      if (!def.required && def.key !== type!.roles?.description && def.key !== type!.roles?.assignee) continue;
      const names = isPersonField(def) ? namesIn(value) : [];
      if (names.length > 0) kept.people[def.key] = [...new Set(names.map(hold))];
      else if (!isPersonField(def)) kept.fields[def.key] = value;
    }
    const day = m.date === null ? null : toDay(m.date, 'start');
    const seen = new Set<string>();
    return {
      typeKey: m.item.typeKey,
      title: m.item.title,
      meetingType: m.meetingType,
      phase: m.item.phase ?? null,
      ...(m.item.methodElement !== undefined ? { methodElement: m.item.methodElement } : {}),
      ...kept,
      ...(day !== null ? { day } : {}),
      ...(m.hours ? { hours: { start: m.hours.start, end: m.hours.end } } : {}),
      ...(m.modality ? { modality: m.modality } : {}),
      ...(m.repeat && day !== null ? { repeat: m.repeat } : {}),
      participants: m.participants.flatMap((p) => {
        const role = hold(p.name);
        if (seen.has(role)) return [];
        seen.add(role);
        return [{ role, ...(p.role ? { function: p.role } : {}) }];
      }),
      agenda: m.agenda.map((p) => ({ title: p.title, ...(p.durationMin ? { durationMin: p.durationMin } : {}), ...(p.purpose ? { purpose: p.purpose } : {}), ...(p.presenter ? { role: hold(p.presenter) } : {}) })),
    };
  });
  const flows = (a.flows ?? []).map((f): ProjectTemplateFlow => ({ name: f.name, spec: mapFlowNames(f.spec, hold), ...(f.enabled ? {} : { off: true as const }) }));
  if (roles.length > PROJECT_TEMPLATE_ROLES_MAX) return { ok: false, message: TOO_MANY_PEOPLE };

  const pairs = new Set<string>();
  const links = plan.links.flatMap((l): ProjectTemplateContent['links'] => {
    const [from, to] = [keyOf.get(l.fromSourceId)!, keyOf.get(l.toSourceId)!];
    if (from === to || pairs.has(`${from} ${to}`)) return [];
    pairs.add(`${from} ${to}`);
    const type = DEPENDENCY_TYPES.find((t): t is DependencyType => t === l.dependencyType);
    return [{ from, to, ...(type ? { type } : {}), ...(l.lagDays !== undefined ? { lag: l.lagDays } : {}) }];
  });

  const phases = plan.phases.flatMap((p) => {
    const n = toDay(p.plannedEnd, 'end');
    return n === null ? [] : [{ phaseKey: p.phaseKey, day: n }];
  });

  const content: ProjectTemplateContent = {
    schemaVersion: 1,
    methodKey: a.method.key,
    methodVersion: a.method.version,
    methodName: a.method.name,
    description: a.withSheet ? plan.description : '',
    projectFields,
    projectDays,
    projectPeople,
    roles: roles.map(({ key, label }) => ({ key, label })),
    methodRoles,
    labels: plan.labels,
    phases,
    items,
    links,
    ...(runsheets.length > 0 ? { runsheets } : {}),
    ...(meetings.length > 0 ? { meetings } : {}),
    ...(flows.length > 0 ? { flows } : {}),
  };
  const said = [...roles.filter((r) => !r.profile).map((r) => r.person), ...(a.profiles ?? []).flatMap((p) => p.aliases)].map(cites);
  const names = (value: unknown): boolean => (typeof value === 'string' ? said.some((s) => s(value)) : typeof value === 'object' && value !== null && Object.values(value).some(names));
  const named = [...(names(content.description) || names(projectFields) ? ['Fiche du projet'] : []), ...items.filter((i) => names([i.title, i.fields, i.labels, i.lists.map((l) => [l.title, l.entries.map((e) => e.text)])])).map((i) => i.title), ...runsheets.filter((r) => names([r.title, r.notes, r.steps.map((s) => [s.title, s.details])])).map((r) => r.title), ...meetings.filter((m) => names([m.title, m.fields, m.participants.map((p) => p.function), m.agenda.map((p) => p.title)])).map((m) => m.title), ...flows.filter((f) => names([f.name, f.spec])).map((f) => f.name || 'Automatisme sans nom')];
  return { ok: true, content, roles, named, lost: { ...plan.skipped, creditNotes: [...credits].filter((i) => i.deletedAt === null && a.typeKeys.includes(i.typeKey)).length, projectRefsCleared: a.withSheet ? plan.skipped.projectRefsCleared : 0, datesDropped } };
}

/**
 * Noms donnés aux rôles par la personne : un nom vide retire le rôle (ce qu'il tenait n'a plus de responsable), deux rôles du même nom n'en font
 * qu'un.
 */
export function nameRoles(content: ProjectTemplateContent, wanted: ReadonlyMap<string, string>): ProjectTemplateContent {
  const kept = new Map<string, string>();
  const byLabel = new Map<string, string>();
  const roles: ProjectTemplateContent['roles'] = [];
  for (const r of content.roles) {
    const label = (wanted.get(r.key) ?? r.label).trim();
    if (label === '') continue;
    const same = byLabel.get(label.toLocaleLowerCase('fr'));
    kept.set(r.key, same ?? r.key);
    if (same !== undefined) continue;
    byLabel.set(label.toLocaleLowerCase('fr'), r.key);
    roles.push({ key: r.key, label });
  }
  const mapped = (keys: readonly string[]): string[] => [...new Set(keys.flatMap((k) => kept.get(k) ?? []))];
  const people = (p: Record<string, string[]>): Record<string, string[]> => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, mapped(v)] as const).filter(([, v]) => v.length > 0));
  return withExtras({
    ...content,
    roles,
    projectPeople: people(content.projectPeople),
    methodRoles: Object.fromEntries(Object.entries(content.methodRoles).flatMap(([k, v]) => (kept.has(v) ? [[k, kept.get(v)!] as const] : []))),
    ...mapRunsheets(content, (r) => withStepRoles(r, (k) => kept.get(k))),
    items: content.items.map((i) => ({
      ...i,
      people: people(i.people),
      lists: i.lists.map((l) => ({
        ...l,
        entries: l.entries.map(({ role, ...e }) => {
          const next = role === undefined ? undefined : kept.get(role);
          return next === undefined ? e : { ...e, role: next };
        }),
      })),
    })),
  }, mapExtraRoles(content, (k) => kept.get(k)));
}
