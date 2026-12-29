/**
 * Automatismes d'un projet (D-603), en fonctions pures : ce qu'un automatisme peut citer, quand il agit, sa phrase, ses modèles. La forme est
 * fermée par `contracts/api/flows.ts` ; ici, on juge si la méthode du projet porte encore ce qu'il cite.
 */
import type { FlowAction, FlowCondition, FlowSpec } from '../contracts/api/flows';
import type { FieldValue, FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { standardCommunication } from '../communications/library';
import { addDays, formatDateFr, toIsoDate } from './dates';
import { displayValue, isEmpty, normalizeFieldValue } from './fields';
import { decideCreation } from './item-decisions';
import { rhythmText } from './flow-times';
import { findState, findType, findWorkflow, roleDate, roleField, stateCategory } from './method-model';
import { dueField, isClosedItem } from './work-due';
import { plural } from './text';

/** Exécutions par heure glissante et par projet : même plafond que les règles du Kanban (D-112). */
export const FLOW_CAP = 100;

/** Toutes les actions, « sinon » compris. */
export const actionsOf = (spec: Pick<FlowSpec, 'then' | 'otherwise'>): FlowAction[] => [...spec.then, ...(spec.otherwise ?? [])];
/** Agit une fois pour le projet, sans élément. */
export const actsOnce = (spec: Pick<FlowSpec, 'when'>): boolean => spec.when.kind === 'schedule' && !spec.when.each;
/** Attend une date ou une heure : un seul ordinateur d'une équipe s'en charge. */
export const isTimed = (spec: Pick<FlowSpec, 'when'>): boolean => spec.when.kind === 'due' || spec.when.kind === 'schedule';

/**
 * Une validation ou une décision appartient à une personne (CLAUDE.md) : pour ces sortes d'élément, un automatisme ne change ni le statut ni
 * un champ. Il peut commenter, rappeler, créer un élément.
 */
const DECIDED_BY_PEOPLE: ReadonlySet<string> = new Set(['meeting', 'decision', 'change', 'document', 'deliverable', 'milestone']);
export const decidedByPeople = (type: ObjectTypeDef): boolean => type.traits.some((t) => DECIDED_BY_PEOPLE.has(t));
/** Un automatisme ne remplit que le titre, le responsable et l'échéance : ce que la création de ce type demande encore, sinon `null`. */
function refusedCreation(t: ObjectTypeDef, def: MethodDefinition, given: { person: boolean; due: string | null }): string | null {
  const fields: FieldValues = {};
  const [who, due] = [roleField(t, 'assignee'), dueField(def, t.key)];
  if (given.person && who?.type === 'person') fields[who.key] = 'Une personne';
  if (given.due && due) fields[due.key] = given.due;
  return decideCreation({ type: t, workflow: findWorkflow(def, t.key), title: 'Titre', fields, references: () => [], phaseIssues: [] }).issues[0]?.message ?? null;
}
/** Réunions et documents se créent par leur propre écran ; un type qui demande d'autres champs, à la main. */
export const creatableTypes = (def: MethodDefinition, today = toIsoDate(new Date())): ObjectTypeDef[] =>
  def.objectTypes.filter((t) => !t.traits.includes('meeting') && !t.traits.includes('document') && refusedCreation(t, def, { person: true, due: today }) === null);

const editable = (f: FieldDef): boolean => !f.formula;
export const watchableFields = (t: ObjectTypeDef): FieldDef[] => t.fields.filter(editable);
/** Champs suivis : un texte long s'enregistre à chaque pause de frappe, il réveillerait plusieurs fois. */
export const triggerFields = (t: ObjectTypeDef): FieldDef[] => watchableFields(t).filter((f) => f.type !== 'longtext');
export const personFields = (t: ObjectTypeDef): FieldDef[] => t.fields.filter((f) => editable(f) && f.type === 'person');
export const dateFields = (t: ObjectTypeDef): FieldDef[] => t.fields.filter((f) => editable(f) && f.type === 'date');
/** Champs comparés ou remplis avec une valeur fixe. */
export const valueFields = (t: ObjectTypeDef): FieldDef[] => t.fields.filter((f) => editable(f) && !['person', 'people', 'reference', 'references', 'file', 'date'].includes(f.type));

export const dueOf = (type: ObjectTypeDef | undefined, item: Pick<Item, 'fields'>): string | null => roleDate(type, item.fields, 'due', 'date');
/** Une date à surveiller (déclencheur, `dueOf`) : aussi celle d'un jalon ou d'une réunion. Une échéance à écrire suit `dueField` (work-due.ts). */
export const hasDue = (t: ObjectTypeDef): boolean => !!(roleField(t, 'due') ?? roleField(t, 'date'));

/* ------------------------------------------------------------------------------------------------ Ce qu'il cite existe-t-il ? */

const GONE_STATE = 'Un statut choisi n’existe pas pour ce type d’élément.';
const GONE_FIELD = 'Un champ choisi n’existe pas pour ce type d’élément, ou ne se remplit pas ainsi.';
export const BY_HAND = 'Le statut et les champs de ce type d’élément se changent à la main : une validation appartient à une personne.';
const NO_DUE = 'Ce type d’élément n’a pas d’échéance.';
const NO_CONDITION = '« Sinon » demande au moins une condition.';
export const NO_ITEM = 'Sans élément, cet automatisme peut seulement vous prévenir, préparer un message ou créer un élément.';
const NO_ITEM_MARK = '{titre}, {référence} et {échéance} demandent un élément : ici, seul {date} est remplacé.';
const ITEM_MARK = /\{(?:titre|référence|échéance)\}/;

/** Pourquoi cet automatisme ne peut pas agir avec cette méthode, sinon `null`. */
export function flowProblem(spec: FlowSpec, def: MethodDefinition, today = toIsoDate(new Date())): string | null {
  if (actsOnce(spec)) return onceProblem(spec, def, today);
  const type = findType(def, spec.typeKey);
  if (!type) return 'Le type d’élément choisi n’existe pas dans la méthode du projet.';
  const workflow = findWorkflow(def, type.key);
  const state = (key: string) => (findState(workflow, key) ? null : GONE_STATE);
  const among = (fields: FieldDef[], key: string) => (fields.some((f) => f.key === key) ? null : GONE_FIELD);
  const valued = (key: string, value: FieldValue) => {
    const f = valueFields(type).find((x) => x.key === key);
    return !f ? GONE_FIELD : (normalizeFieldValue(f, value).issue ?? null);
  };

  const { when } = spec;
  if (when.kind === 'state' && (when.to === null ? !workflow : state(when.to))) return GONE_STATE;
  if (when.kind === 'field' && among(triggerFields(type), when.field)) return GONE_FIELD;
  if (when.kind === 'due' && !hasDue(type)) return NO_DUE;

  if (spec.otherwise && spec.only.length === 0) return NO_CONDITION;
  for (const c of spec.only) {
    const why = c.kind === 'late' ? (hasDue(type) ? null : NO_DUE) : c.kind === 'state' ? state(c.state) : c.kind === 'person' ? among(personFields(type), c.field) : c.kind === 'filled' ? among(watchableFields(type), c.field) : isEmpty(c.value) ? 'Choisissez la valeur à comparer.' : valued(c.field, c.value);
    if (why) return why;
  }
  for (const a of actionsOf(spec)) {
    const why = actionProblem(a, def, type, { state, among, valued }, today);
    if (why) return why;
  }
  return null;
}

/**
 * Automatismes en marche d'un projet que la méthode `to` arrêterait, avec la raison de leur onglet. Un automatisme éteint, ou déjà arrêté avec
 * `from`, n'y est pas. Le module `flows` l'inscrit sous cette clé de service ; le noyau l'annonce avant un changement de version.
 */
export const STOPPED_FLOWS_SERVICE = 'flows.stopped';
export type StoppedFlows = (projectId: string, from: MethodDefinition, to: MethodDefinition) => { name: string; why: string }[];

function actionProblem(a: FlowAction, def: MethodDefinition, type: ObjectTypeDef, on: { state(k: string): string | null; among(f: FieldDef[], k: string): string | null; valued(k: string, v: FieldValue): string | null }, today: string): string | null {
  switch (a.kind) {
    case 'state':
      return decidedByPeople(type) ? BY_HAND : on.state(a.to);
    case 'value': {
      if (decidedByPeople(type)) return BY_HAND;
      const f = type.fields.find((x) => x.key === a.field);
      if (!isEmpty(a.value)) return on.valued(a.field, a.value);
      return !f || !editable(f) ? GONE_FIELD : f.required ? `Le champ « ${f.label} » est obligatoire : il ne se vide pas.` : null;
    }
    case 'person':
      return decidedByPeople(type) ? BY_HAND : on.among(personFields(type), a.field);
    case 'date':
      return decidedByPeople(type) ? BY_HAND : on.among(dateFields(type), a.field);
    case 'create':
      return creationProblem(a, def, a.samePerson && !!roleField(type, 'assignee'), today);
    default:
      return null;
  }
}

function creationProblem(a: Extract<FlowAction, { kind: 'create' }>, def: MethodDefinition, person: boolean, today: string): string | null {
  const made = findType(def, a.typeKey);
  if (!made || made.traits.includes('meeting') || made.traits.includes('document')) return 'Le type d’élément à créer n’existe pas dans la méthode du projet, ou se crée par son propre écran.';
  if (a.days !== null && !dueField(def, made.key)) return 'Le type d’élément à créer n’a pas d’échéance.';
  const missing = refusedCreation(made, def, { person, due: a.days === null ? null : addDays(today, a.days) });
  return missing && `Un élément « ${made.label} » ne peut pas être créé ainsi. ${missing}`;
}

/** Sans élément : rien à comparer, rien à modifier. */
function onceProblem(spec: FlowSpec, def: MethodDefinition, today: string): string | null {
  if (spec.only.length > 0 || spec.otherwise) return 'Sans élément, cet automatisme n’a ni condition ni « sinon ».';
  for (const a of spec.then) {
    if (a.kind !== 'remind' && a.kind !== 'message' && a.kind !== 'create') return NO_ITEM;
    if (a.kind === 'create' && (a.child || a.samePerson)) return NO_ITEM;
    if ((a.kind === 'create' ? [a.title] : a.kind === 'message' ? [a.subject, a.body] : [a.text]).some((t) => ITEM_MARK.test(t))) return NO_ITEM_MARK;
    const why = a.kind === 'create' ? creationProblem(a, def, false, today) : null;
    if (why) return why;
  }
  return null;
}

/* ------------------------------------------------------------------------------------------------ Quand agit-il ? */

const same = (a: FieldValue | undefined, b: FieldValue): boolean => (Array.isArray(b) ? Array.isArray(a) && b.every((x) => a.includes(x)) : a === b);

/** `late` : l'échéance est dépassée et l'élément encore ouvert ; lu seulement si une condition le demande. */
export function conditionHolds(c: FlowCondition, item: Pick<Item, 'state' | 'fields'>, late: () => boolean = () => false): boolean {
  if (c.kind === 'late') return late() === c.is;
  if (c.kind === 'state') return (item.state === c.state) === c.is;
  const value = item.fields[c.field];
  if (c.kind === 'filled') return !isEmpty(value) === c.is;
  return same(value, c.kind === 'person' ? c.name : c.value) === c.is;
}

/** Un sous-élément, avec la case « Terminé » du tableau pour un type sans statuts. */
export interface SubItem extends Pick<Item, 'typeKey' | 'state'> {
  marked: boolean;
}
/** « Tous ses sous-éléments sont terminés » : plus aucun d'ouvert, et un au moins vraiment terminé. Tous annulés, rien n'a été fait. */
export const subItemsDone = (def: MethodDefinition, items: readonly SubItem[]): boolean =>
  items.every((i) => i.marked || isClosedItem(def, i, false)) && items.some((i) => i.marked || stateCategory(def, i.typeKey, i.state) === 'done');

/**
 * Vrai si l'automatisme d'échéance doit agir : le jour visé est venu. Jour manqué, application fermée : il agit à l'ouverture suivante.
 * « Avant l'échéance » n'a plus de sens une fois l'échéance passée. Le jour même ou après, rien de ce qui était déjà passé à `since`.
 */
export function dueReached(days: number, due: string, today: string, since: string): boolean {
  const day = addDays(due, days);
  return day <= today && (days < 0 ? due >= today : day >= since);
}

/** Jour où il agira pour cette échéance, aujourd'hui au plus tôt ; `null` : jamais. Même règle que `dueReached`. */
export function dueActsOn(days: number, due: string, today: string, since: string): string | null {
  const day = addDays(due, days);
  const on = day < today ? today : day;
  return dueReached(days, due, on, since) ? on : null;
}

/**
 * Vrai si une action de `first` est ce que `second` attend : on croirait qu'ils s'enchaînent, alors qu'un automatisme n'en réveille jamais un
 * autre (D-603). Une échéance posée par `first` n'y est pas : elle sera bien suivie le jour venu.
 */
export const seemsToWake = (first: FlowSpec, second: FlowSpec): boolean =>
  actionsOf(first).some((a) => {
    const { when, typeKey } = second;
    if (a.kind === 'create') return when.kind === 'created' && a.typeKey === typeKey;
    if (first.typeKey !== typeKey) return false;
    if (a.kind === 'state') return when.kind === 'state' && (when.to === null || when.to === a.to);
    return (a.kind === 'value' || a.kind === 'person' || a.kind === 'date') && when.kind === 'field' && when.field === a.field;
  });

/**
 * `{titre}`, `{référence}`, `{échéance}` et `{date}` (le jour même) d'un texte, remplacés en une fois : un titre qui porte un repère reste tel
 * quel. Sans élément, seul `{date}` l'est.
 */
export const fillText = (text: string, item: Pick<Item, 'title' | 'ref'> | null, due: string | null, today = toIsoDate(new Date())): string => {
  // `{{date}}` est une valeur du projet, remplie par l'écran « Communications » : elle n'est pas touchée ici.
  const own: Record<string, string> = { '{date}': formatDateFr(today), ...(item && { '{titre}': item.title, '{référence}': item.ref, '{échéance}': due === null ? 'sans date' : formatDateFr(due) }) };
  return text.replace(/\{\{[^{}]*\}\}|\{(?:titre|référence|échéance|date)\}/g, (mark) => own[mark] ?? mark);
};

/* ------------------------------------------------------------------------------------------------ Phrases */

const q = (s: string): string => `« ${s} »`;
const GONE = 'qui n’existe plus';

export function dueText(days: number): string {
  if (days === 0) return 'le jour de l’échéance';
  return days < 0 ? `${plural(-days, 'jour', 'jours')} avant l’échéance` : `${plural(days, 'jour', 'jours')} après l’échéance`;
}
export function inDaysText(days: number): string {
  if (days === 0) return 'à aujourd’hui';
  return days === 1 ? 'à demain' : days > 0 ? `dans ${days} jours` : `${plural(-days, 'jour', 'jours')} plus tôt`;
}

/** Les parties d'une phrase : le début (`when`), la condition, puis les actions, `then[0]` avec son mot de liaison. */
export interface FlowSentence {
  when: string;
  only: string;
  then: string[];
  /** Vide sans « sinon ». */
  otherwise: string[];
}
/** La phrase entière, telle que la liste la montre. */
export const sentenceText = (s: FlowSentence): string => `${s.when}${s.only ? `, si ${s.only}` : ''}, ${s.then.join(', puis ')}${s.otherwise.length > 0 ? ` ; sinon, ${s.otherwise.join(', puis ')}` : ''}.`;

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function flowSentence(spec: FlowSpec, def: MethodDefinition): FlowSentence {
  const type = findType(def, spec.typeKey);
  const typeName = type ? q(type.label) : 'd’un type qui n’existe plus';
  const field = (key: string) => q(type?.fields.find((f) => f.key === key)?.label ?? GONE);
  const state = (key: string) => q(findState(findWorkflow(def, spec.typeKey), key)?.label ?? GONE);
  const shown = (key: string, v: FieldValue) => q(displayValue(type?.fields.find((f) => f.key === key), v));

  const w = spec.when;
  const when = ((): string => {
    switch (w.kind) {
      case 'created':
        return `Quand un élément ${typeName} est créé`;
      case 'state':
        return w.to !== null ? `Quand un élément ${typeName} passe à ${state(w.to)}` : `Quand un élément ${typeName} change de statut`;
      case 'field':
        return `Quand le champ ${field(w.field)} d’un élément ${typeName} change`;
      case 'due':
        // « Quand arrive 3 jours avant l'échéance » se lisait mal : le moment ouvre la phrase.
        return `${capital(dueText(w.days))} d’un élément ${typeName}`;
      case 'children':
        return `Quand tous les sous-éléments d’un élément ${typeName} sont terminés`;
      case 'schedule':
        return `${capital(rhythmText(w.every, w.at))}${w.each ? `, pour chaque élément ${typeName} encore ouvert` : ''}`;
    }
  })();

  const only = spec.only.map((c) => {
    if (c.kind === 'late') return `son échéance ${c.is ? 'est' : 'n’est pas'} dépassée`;
    if (c.kind === 'state') return `son statut ${c.is ? 'est' : 'n’est pas'} ${state(c.state)}`;
    if (c.kind === 'filled') return `${field(c.field)} ${c.is ? 'est rempli' : 'est vide'}`;
    return `${field(c.field)} ${c.is ? 'est' : 'n’est pas'} ${c.kind === 'person' ? q(c.name) : shown(c.field, c.value)}`;
  });

  const said = (a: FlowAction): string => {
    switch (a.kind) {
      case 'state':
        return `passer à ${state(a.to)}`;
      case 'value':
        return isEmpty(a.value) ? `vider ${field(a.field)}` : `mettre ${field(a.field)} à ${shown(a.field, a.value)}`;
      case 'person':
        return `mettre ${field(a.field)} à ${q(a.name)}`;
      case 'date':
        return `fixer ${field(a.field)} ${inDaysText(a.days)}`;
      case 'comment':
        return `commenter ${q(a.text)}`;
      case 'remind':
        return `me prévenir : ${q(a.text)}`;
      case 'create':
        return `créer ${q(a.title)} (${findType(def, a.typeKey)?.label ?? GONE})`;
      case 'message':
        return `préparer le message ${q(a.subject)}`;
    }
  };
  return { when, only: only.join(' et '), then: spec.then.map((a, i) => (i === 0 && !isTimed(spec) ? `alors ${said(a)}` : said(a))), otherwise: (spec.otherwise ?? []).map(said) };
}

/* ------------------------------------------------------------------------------------------------ Modèles prêts */

export const PARENT_DONE_NAME = 'Terminer un élément quand tous ses sous-éléments le sont';

export interface FlowRecipe {
  key: string;
  label: string;
  spec: FlowSpec;
}

/** « Terminer un élément quand tous ses sous-éléments le sont », pour ce type ; `null` : il ne s'y prête pas (une validation appartient à une personne). */
export function parentDoneFlow(def: MethodDefinition, type: ObjectTypeDef): FlowSpec | null {
  const done = findWorkflow(def, type.key)?.states.find((s) => s.category === 'done');
  if (!done || decidedByPeople(type)) return null;
  const spec: FlowSpec = { typeKey: type.key, when: { kind: 'children' }, only: [], then: [{ kind: 'state', to: done.key }] };
  return flowProblem(spec, def) === null ? spec : null;
}

/** Cet automatisme termine-t-il un parent fini, sans condition ? `only` : il ne fait rien d'autre. */
export const finishesParent = (def: MethodDefinition, type: ObjectTypeDef, spec: FlowSpec): { yes: boolean; only: boolean } => {
  const yes = spec.when.kind === 'children' && spec.typeKey === type.key && spec.only.length === 0 && spec.then.some((a) => a.kind === 'state' && findWorkflow(def, type.key)?.states.find((s) => s.key === a.to)?.category === 'done');
  return { yes, only: yes && spec.then.length === 1 };
};

/**
 * Éléments à statuts encore ouverts dont tous les sous-éléments sont terminés (D-781) : `ids` seulement, dans l'ordre de la liste. Un
 * sous-élément sans statuts compte comme ouvert : sa case « Terminé » n'est pas lue ici.
 */
export function parentsToFinish(def: MethodDefinition, items: readonly Item[], ids: ReadonlySet<string>): Item[] {
  const live = items.filter((i) => !i.deletedAt);
  return live.filter((p) => {
    if (!ids.has(p.id) || isClosedItem(def, p, true) || !findWorkflow(def, p.typeKey)?.states.some((s) => s.category === 'done')) return false;
    const children = live.filter((i) => i.parentId === p.id);
    return children.length > 0 && subItemsDone(def, children.map((i) => ({ typeKey: i.typeKey, state: i.state, marked: false })));
  });
}

/** Modèles que la méthode du projet permet, pour son premier type à suivre (action, sinon le premier à statuts). */
export function flowRecipes(def: MethodDefinition): FlowRecipe[] {
  const type = def.objectTypes.find((t) => t.traits.includes('action')) ?? def.objectTypes.find((t) => findWorkflow(def, t.key) && !decidedByPeople(t));
  if (!type || decidedByPeople(type)) return [];
  const states = findWorkflow(def, type.key)?.states ?? [];
  const done = states.find((s) => s.category === 'done');
  const due = dueField(def, type.key);
  const parentDone = parentDoneFlow(def, type);
  const base = { typeKey: type.key, only: [] };
  const report = standardCommunication('avancement');
  const all: (FlowRecipe | false)[] = [
    hasDue(type) && { key: 'due-soon', label: 'Me prévenir 3 jours avant une échéance', spec: { ...base, when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: 'Échéance le {échéance} : {titre}' }] } },
    hasDue(type) && { key: 'late', label: 'Me prévenir le lendemain d’une échéance dépassée', spec: { ...base, when: { kind: 'due', days: 1 }, then: [{ kind: 'remind', text: 'En retard : {titre}' }] } },
    hasDue(type) && {
      key: 'weekly-late',
      label: 'Me rappeler chaque lundi ce qui est en retard',
      spec: { ...base, when: { kind: 'schedule', every: { unit: 'week', days: [0] }, at: '09:00', each: true }, only: [{ kind: 'late', is: true }], then: [{ kind: 'remind', text: 'Toujours en retard : {titre}' }] },
    },
    !!report && {
      key: 'weekly-report',
      label: 'Préparer le point d’avancement chaque vendredi',
      spec: { ...base, when: { kind: 'schedule', every: { unit: 'week', days: [4] }, at: '14:00', each: false }, then: [{ kind: 'message', subject: report.subject, body: report.body }] },
    },
    !!due && editable(due) && {
      key: 'default-due',
      label: 'Donner une échéance de 7 jours à ce qui n’en a pas',
      spec: { ...base, when: { kind: 'created' }, only: [{ kind: 'filled', is: false, field: due.key }], then: [{ kind: 'date', field: due.key, days: 7 }] },
    },
    parentDone !== null && { key: 'parent-done', label: PARENT_DONE_NAME, spec: parentDone },
    !!done && { key: 'follow-up', label: 'Créer une vérification quand un élément est terminé', spec: { ...base, when: { kind: 'state', to: done.key }, then: [{ kind: 'create', typeKey: type.key, title: 'Vérifier : {titre}', days: due ? 7 : null, samePerson: true, child: false }] } },
  ];
  return all.filter((r): r is FlowRecipe => r !== false && flowProblem(r.spec, def) === null);
}
