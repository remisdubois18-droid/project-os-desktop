/**
 * Avis automatiques d'un canal (D-1350) : ce qui se surveille, ce qui part, et le message groupé. Fonctions pures.
 *
 * On compare ce qu'un champ valait avant le premier geste non annoncé à ce que le dernier en a fait : un geste annulé entre-temps ne
 * laisse rien à dire, dix gestes sur la même tâche tiennent sur une ligne, et ce qu'un import ou une synchronisation change n'y entre pas.
 */
import { frenchDate } from '../../communications/context';
import type { FieldValues, Item } from '../../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, RoleKey } from '../../contracts/method';
import { findState, findType, findWorkflow, roleDate, roleField } from '../../domain/method-model';
import { plural } from '../../domain/text';
import type { ChannelMessage } from './content';
import { oneLine } from './text';

export const AUTO_EVENTS = ['created', 'state', 'date', 'assignee'] as const;
export type AutoEvent = (typeof AUTO_EVENTS)[number];

export const AUTO_EVENT_LABELS: Readonly<Record<AutoEvent, string>> = {
  created: 'Un élément est créé',
  state: 'Son statut change',
  date: 'Son échéance ou sa date change',
  assignee: 'Son responsable change',
};

/** Éléments partis sans réponse sûre de l'outil (D-1488). */
export const autoUnsureText = (n: number): string => `${plural(n, 'élément changé n’a peut-être pas été annoncé', 'éléments changés n’ont peut-être pas été annoncés')} : regardez le canal.`;

/** Accord donné d'avance : ces types et ces changements, rien d'autre. */
export interface AutoSpec {
  types: string[];
  events: AutoEvent[];
}

/** Valeurs suivies d'un élément. */
export interface AutoValues {
  state: string | null;
  date: string | null;
  who: string[];
}
type Followed = keyof AutoValues;
const EVENT_OF: Readonly<Record<Followed, Exclude<AutoEvent, 'created'>>> = { state: 'state', date: 'date', who: 'assignee' };
const FOLLOWED = Object.keys(EVENT_OF) as Followed[];

/** Gestes de la personne, pas encore annoncés : les seules valeurs qu'ils ont changées, avant le premier et après le dernier. */
export interface AutoGestures {
  created: boolean;
  before: Partial<AutoValues>;
  after: Partial<AutoValues>;
}

/** Un changement, en valeurs lisibles ; `null` : aucune valeur. */
export interface AutoChange {
  key: Exclude<AutoEvent, 'created'>;
  label: string;
  from: string | null;
  to: string | null;
}

export interface AutoNotice {
  ref: string;
  title: string;
  type: string;
  created: boolean;
  /** Élément créé : ses valeurs, sans `from`. */
  changes: AutoChange[];
}

const NAMES_MAX = 100;
const WORD_MAX = 60;

/** Date suivie d'un type : son échéance, sinon sa date, sinon son début. */
const dateRole = (type: ObjectTypeDef | undefined): RoleKey | undefined => (['due', 'date', 'start'] as const).find((r) => roleField(type, r) !== undefined);

function people(type: ObjectTypeDef | undefined, fields: FieldValues): string[] {
  const key = type?.roles?.assignee;
  return key ? [fields[key]].flat().filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [];
}

export function autoValues(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state' | 'fields'>): AutoValues {
  const type = findType(def, item.typeKey);
  const role = dateRole(type);
  return { state: item.state, date: role ? roleDate(type, item.fields, role) : null, who: people(type, item.fields) };
}

const sameWho = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);

const same = (key: Followed, a: Partial<AutoValues>, b: Partial<AutoValues>): boolean => (key === 'who' ? sameWho(a.who ?? [], b.who ?? []) : (a[key] ?? null) === (b[key] ?? null));

/** Ce qu'un geste change parmi ce qui est suivi ; `null` : rien. */
export function autoGesture(events: readonly AutoEvent[], was: AutoValues, now: AutoValues): Pick<AutoGestures, 'before' | 'after'> | null {
  const keys = FOLLOWED.filter((k) => events.includes(EVENT_OF[k]) && !same(k, was, now));
  const pick = (v: AutoValues): Partial<AutoValues> => Object.fromEntries(keys.map((k) => [k, v[k]]));
  return keys.length > 0 ? { before: pick(was), after: pick(now) } : null;
}

/** Deux suites de gestes réunies, la première d'abord. */
export const autoMerge = (first: AutoGestures, next: AutoGestures): AutoGestures => ({
  created: first.created || next.created,
  before: { ...next.before, ...first.before },
  after: { ...first.after, ...next.after },
});

/** Ce qu'il y a à dire d'un élément ; `null` : rien (il est revenu à ce qu'il était). */
export function autoNotice(def: MethodDefinition, spec: AutoSpec, item: Pick<Item, 'ref' | 'title' | 'typeKey'>, done: AutoGestures): AutoNotice | null {
  const isNew = done.created && spec.events.includes('created');
  const type = findType(def, item.typeKey);
  const words: Record<Followed, { label: string; say: (v: Partial<AutoValues>) => string | null }> = {
    state: { label: 'Statut', say: (v) => (v.state ? oneLine(findState(findWorkflow(def, item.typeKey), v.state)?.label ?? 'statut inconnu', WORD_MAX) : null) },
    date: { label: roleField(type, dateRole(type) ?? 'due')?.label ?? 'Date', say: (v) => (v.date ? frenchDate(v.date) : null) },
    who: { label: roleField(type, 'assignee')?.label ?? 'Responsable', say: (v) => (v.who?.length ? oneLine(v.who.join(', '), NAMES_MAX) : null) },
  };
  const changes = FOLLOWED.flatMap((k): AutoChange[] => {
    if (!spec.events.includes(EVENT_OF[k])) return [];
    const to = words[k].say(done.after);
    if (isNew ? to === null : same(k, done.before, done.after)) return [];
    return [{ key: EVENT_OF[k], label: oneLine(words[k].label, WORD_MAX), from: isNew ? null : words[k].say(done.before), to }];
  });
  if (!isNew && changes.length === 0) return null;
  return { ref: item.ref, title: oneLine(item.title, 120), type: oneLine(type?.label ?? 'Élément', WORD_MAX), created: isNew, changes };
}

function lineOf(n: AutoNotice): string {
  const said = n.changes.map((c) => (n.created ? `${c.label} : ${c.to}` : `${c.label} : ${c.from ?? 'vide'} → ${c.to ?? 'vide'}`));
  return `${n.ref} — ${n.title} (${n.type}) : ${[...(n.created ? ['créé'] : []), ...said].join(' ; ')}`;
}

/** `notices` : au moins un. Rien n'est jamais coupé pour faire tenir (`whole`) : l'appelant en met moins et garde les autres pour la suite. */
export function autoMessage(p: { projectName: string; today: string; notices: AutoNotice[] }): ChannelMessage {
  return {
    title: oneLine(`Changements — ${p.projectName}`, 140),
    subtitle: `Le ${frenchDate(p.today)}, ${plural(p.notices.length, 'élément', 'éléments')}. Avis automatique de Project OS.`,
    sections: [{ title: null, lines: p.notices.map(lineOf), bullets: true }],
    whole: true,
    changes: p.notices,
  };
}

/** Informations envoyées, dites avant l'accord et tant que les avis sont en marche. */
export function autoInformation(events: readonly AutoEvent[]): string[] {
  return [
    'le nom du projet',
    'la référence, le titre et le type de l’élément',
    ...(events.includes('state') ? ['son statut, avant et après'] : []),
    ...(events.includes('date') ? ['son échéance ou sa date, avant et après'] : []),
    ...(events.includes('assignee') ? ['le nom de son responsable, avant et après'] : []),
  ];
}

/** Types proposés d'office : ce que l'on suit, ni l'argent, ni les risques, ni les documents. */
export function autoDefaultTypes(def: MethodDefinition): string[] {
  const followed = def.objectTypes.filter((t) => t.traits.includes('action') || t.traits.includes('milestone')).map((t) => t.key);
  return followed.length > 0 ? followed : def.objectTypes.slice(0, 1).map((t) => t.key);
}

/** Éléments inventés pour l'exemple montré avant l'accord, avec les vrais mots de la méthode : chaque information qui partira y est. */
export function autoExample(def: MethodDefinition, spec: AutoSpec, today: string): AutoNotice[] {
  const left = new Set<AutoEvent>(spec.events.filter((e) => e !== 'created'));
  const out: AutoNotice[] = [];
  for (const key of spec.types) {
    const type = findType(def, key);
    const states = findWorkflow(def, key)?.states ?? [];
    const role = dateRole(type);
    const has: Record<string, boolean> = { state: states.length > 1, date: role !== undefined, assignee: roleField(type, 'assignee') !== undefined };
    const events = AUTO_EVENTS.filter((e) => left.has(e) && has[e]);
    if (events.length === 0) continue;
    events.forEach((e) => left.delete(e));
    const item = { ref: `EX-${out.length + 1}`, title: 'Élément d’exemple', typeKey: key };
    const done: AutoGestures = { created: false, before: { state: states[0]?.key ?? null }, after: { state: states[1]?.key ?? null, date: today, who: ['Camille Exemple'] } };
    out.push(autoNotice(def, { ...spec, events }, item, done)!);
  }
  if (spec.events.includes('created')) out.push({ ref: `EX-${out.length + 1}`, title: 'Autre élément d’exemple', type: oneLine(findType(def, spec.types[0] ?? '')?.label ?? 'Élément', WORD_MAX), created: true, changes: [] });
  return out;
}
