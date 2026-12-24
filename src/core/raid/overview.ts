/**
 * Vue RAID d'un projet (BAO-11 ; UC-17, UC-15 ; audit US-035) : risques, hypothèses, problèmes, décisions et actions en un seul endroit. Calcul pur
 * sur les éléments du projet et la définition de sa méthode, sans lecture ni écriture, sans date courante.
 *
 * Un élément n'apparaît qu'une fois, dans la première section qui le concerne : risque (trait `risk`), hypothèse (type désigné
 * par `modules.raid.assumptions`), problème (type désigné par `modules.raid.problems`), décision (trait `decision`), action (trait `action`). Colonnes tirées des rôles du
 * type (`assignee`, `due` sinon `date`, `priority`) ; état et catégorie par le workflow du type.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, StateCategory } from '../contracts/method';
import { OPEN_STATE_CATEGORIES } from '../domain/dashboard';
import { displayValue, isEmpty } from '../domain/fields';
import { findState, findWorkflow, roleDate, roleField, roleValue } from '../domain/method-model';
import type { RaidConfigState } from './config';

/**
 * Sections d'éléments, dans l'ordre de l'écran (audit US-035, FUN-06 : RAID au sens courant — Risques, Hypothèses, Problèmes,
 * Dépendances —, puis décisions et actions). Les dépendances ne sont pas des éléments : elles se calculent à part
 * (`computeRaidDependencies`, `dependencies.ts`) et l'écran les place après les problèmes.
 */
export const RAID_SECTIONS = ['risks', 'assumptions', 'problems', 'decisions', 'actions'] as const;
export type RaidSectionKey = (typeof RAID_SECTIONS)[number];

export const RAID_SECTION_LABELS: Record<RaidSectionKey, string> = {
  risks: 'Risques',
  assumptions: 'Hypothèses',
  problems: 'Problèmes',
  decisions: 'Décisions',
  actions: 'Actions',
};

/** `open` : états « à faire » et « en cours » (et éléments sans état connu) ; `all` : tous les états. */
export type RaidScope = 'open' | 'all';
/** `date` : date croissante (sans date à la fin), puis référence ; `ref` : référence (ordre naturel). */
export type RaidSort = 'date' | 'ref';

export interface RaidRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  typeLabel: string;
  state: string | null;
  stateLabel: string | null;
  category: StateCategory | null;
  /** Personne en charge (rôle `assignee`), sinon `null`. */
  assignee: string | null;
  /** Date (rôle `due`, sinon `date` ; l'inverse une fois terminé), AAAA-MM-JJ, sinon `null`. */
  date: string | null;
  /** Priorité affichée (rôle `priority`), sinon `null`. */
  priority: string | null;
}

export interface RaidSection {
  key: RaidSectionKey;
  label: string;
  /** Faux : la méthode n'a aucun type pour cette section (la phrase `note` le dit). */
  configured: boolean;
  rows: RaidRow[];
  /** Nombre d'éléments de la section dans tous les états (la sélection peut en montrer moins). */
  total: number;
  note: string | null;
}

export interface RaidOverview {
  scope: RaidScope;
  sort: RaidSort;
  sections: RaidSection[];
  /** Problèmes du bloc `modules.raid` (invalide : la section « Problèmes » n'est pas configurée). */
  issues: RaidConfigState['issues'];
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

/**
 * Section d'un type, dans l'ordre risque, hypothèse, problème, décision, action ; `null` : le type n'entre pas dans la vue.
 * `assumptionTypes` : types désignés par `modules.raid.assumptions` (absent : aucun).
 */
export function sectionOfType(type: ObjectTypeDef, problemTypes: ReadonlySet<string>, assumptionTypes: ReadonlySet<string> = new Set()): RaidSectionKey | null {
  if (type.traits.includes('risk')) return 'risks';
  if (assumptionTypes.has(type.key)) return 'assumptions';
  if (problemTypes.has(type.key)) return 'problems';
  if (type.traits.includes('decision')) return 'decisions';
  if (type.traits.includes('action')) return 'actions';
  return null;
}

export function problemTypeKeys(state: RaidConfigState): Set<string> {
  return new Set((state.config?.problems ?? []).map((p) => p.typeKey));
}

export function assumptionTypeKeys(state: RaidConfigState): Set<string> {
  return new Set((state.config?.assumptions ?? []).map((p) => p.typeKey));
}

function rowOf(def: MethodDefinition, type: ObjectTypeDef, it: Item): RaidRow {
  const st = findState(findWorkflow(def, type.key), it.state);
  const who = roleValue(type, 'assignee', it.fields);
  const prioField = roleField(type, 'priority');
  const prio = roleValue(type, 'priority', it.fields) as Item['fields'][string] | undefined;
  return {
    id: it.id,
    ref: it.ref,
    title: it.title,
    typeKey: type.key,
    typeLabel: type.label,
    state: it.state,
    stateLabel: st?.label ?? null,
    category: st?.category ?? null,
    assignee: typeof who === 'string' && who.trim() ? who : null,
    // Terminé : le jour où c'est arrivé ; ouvert : l'échéance.
    date: st && !OPEN_STATE_CATEGORIES.includes(st.category) ? roleDate(type, it.fields, 'date', 'due') : roleDate(type, it.fields, 'due', 'date'),
    priority: prioField && !isEmpty(prio) ? displayValue(prioField, prio) : null,
  };
}

export function isOpenRow(r: Pick<RaidRow, 'category'>): boolean {
  return r.category === null || OPEN_STATE_CATEGORIES.includes(r.category);
}

export function compareRows(sort: RaidSort): (a: RaidRow, b: RaidRow) => number {
  if (sort === 'ref') return (a, b) => REF_ORDER.compare(a.ref, b.ref);
  return (a, b) => {
    if (a.date !== b.date) {
      if (a.date === null) return 1;
      if (b.date === null) return -1;
      return a.date < b.date ? -1 : 1;
    }
    return REF_ORDER.compare(a.ref, b.ref);
  };
}

function noteOf(key: RaidSectionKey, configured: boolean, state: RaidConfigState): string | null {
  if (configured) return null;
  if (key === 'assumptions') {
    if (state.issues.length) return 'Le bloc « modules.raid » de la méthode est invalide : aucun type d’hypothèse n’est reconnu (corrigez-le dans Méthodes).';
    return 'La méthode ne désigne aucun type d’hypothèse (bloc « modules.raid ») : la section « Hypothèses » est vide.';
  }
  if (key !== 'problems') return `La méthode de ce projet n’a aucun type « ${RAID_SECTION_LABELS[key].toLowerCase()} ».`;
  if (state.issues.length) return 'Le bloc « modules.raid » de la méthode est invalide : aucun type de problème n’est reconnu (corrigez-le dans Méthodes).';
  return 'La méthode ne désigne aucun type de problème (bloc « modules.raid ») : la section « Problèmes » est vide.';
}

export function computeRaidOverview(
  def: MethodDefinition,
  state: RaidConfigState,
  items: readonly Item[],
  options: { scope?: RaidScope | undefined; sort?: RaidSort | undefined } = {},
): RaidOverview {
  const scope = options.scope ?? 'open';
  const sort = options.sort ?? 'date';
  const problems = problemTypeKeys(state);
  const assumptions = assumptionTypeKeys(state);
  const sectionOf = new Map<string, RaidSectionKey>();
  for (const t of def.objectTypes) {
    const s = sectionOfType(t, problems, assumptions);
    if (s) sectionOf.set(t.key, s);
  }
  const all: Record<RaidSectionKey, RaidRow[]> = { risks: [], assumptions: [], problems: [], decisions: [], actions: [] };
  for (const it of items) {
    if (it.deletedAt || it.copy) continue; // une copie partielle n'est jamais une ligne réelle (comme les revues, les décisions et les rappels)
    const key = sectionOf.get(it.typeKey);
    const type = key ? def.objectTypes.find((t) => t.key === it.typeKey) : undefined;
    if (key && type) all[key].push(rowOf(def, type, it));
  }
  const cmp = compareRows(sort);
  const sections = RAID_SECTIONS.map((key): RaidSection => {
    const configured = [...sectionOf.values()].includes(key);
    const rows = all[key].filter((r) => scope === 'all' || isOpenRow(r)).sort(cmp);
    return { key, label: RAID_SECTION_LABELS[key], configured, rows, total: all[key].length, note: noteOf(key, configured, state) };
  });
  return { scope, sort, sections, issues: state.issues };
}
