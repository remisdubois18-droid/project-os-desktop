/**
 * Cockpit d'un projet (UC-15) : synthèse calculée uniquement à partir des objets réels et de la
 * configuration de la méthode (traits, rôles, catégories d'état, indicateur `blocked`). Aucun libellé
 * métier n'est interprété.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, StateCategory } from '../contracts/method';
import { findState, findType, findWorkflow, roleDate } from './method-model';
import { evaluateRules } from './rules';
import { OPEN_STATE_CATEGORIES } from './dashboard';

export interface CockpitEntry {
  id: string;
  ref: string;
  title: string;
  typeLabel: string;
  stateLabel: string | null;
  /** Date utile à l'affichage (échéance, date de réunion…), AAAA-MM-JJ. */
  date: string | null;
  assignee: string | null;
}

export interface TypeProgress {
  typeKey: string;
  label: string;
  total: number;
  done: number;
  cancelled: number;
  open: number;
  /** Part terminée parmi les objets non annulés (0 à 1) ; null si aucun. */
  ratio: number | null;
}

export interface Cockpit {
  progress: TypeProgress[];
  overdue: CockpitEntry[];
  blocked: CockpitEntry[];
  nextAction: CockpitEntry | null;
  pendingDecisions: CockpitEntry[];
  nextMeeting: CockpitEntry | null;
  nextMilestone: CockpitEntry | null;
  /** Vrai si la méthode ne définit aucun type de trait `milestone`. */
  noMilestoneType: boolean;
  /** Vrai si la méthode ne définit aucun type de trait `meeting`. */
  noMeetingType: boolean;
  /** Objets ouverts qui déclenchent une alerte de contrôle (UC-11), avec les messages. */
  warnings: (CockpitEntry & { messages: string[] })[];
}

const OPEN: (StateCategory | null)[] = ['todo', 'active', null];

function entry(def: MethodDefinition, item: Item, date: string | null): CockpitEntry {
  const type = findType(def, item.typeKey);
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  const assigneeKey = type?.roles?.assignee;
  const assignee = assigneeKey ? item.fields[assigneeKey] : null;
  return {
    id: item.id,
    ref: item.ref,
    title: item.title,
    typeLabel: type?.label ?? item.typeKey,
    stateLabel: state?.label ?? null,
    date,
    assignee: typeof assignee === 'string' ? assignee : null,
  };
}

/** Ordre des références, créé une seule fois (EC-19, R-5) : même ordre que `localeCompare(…, 'fr', { numeric: true })`. */
const REF_ORDER = new Intl.Collator('fr', { numeric: true });

function byDateThenRef(a: CockpitEntry, b: CockpitEntry): number {
  if (a.date !== b.date) return (a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1;
  return REF_ORDER.compare(a.ref, b.ref);
}

/**
 * Encart « liste d'une vue » d'un tableau de bord composé (UC-08, écart EC-13) : éléments des types de la vue dont la
 * catégorie d'état est retenue (éléments ouverts par défaut, types sans workflow compris), triés par date utile puis
 * par référence. Retourne le total et les `limit` premiers.
 */
export function viewCardEntries(
  def: MethodDefinition,
  typeKeys: readonly string[],
  items: Item[],
  opts: { categories?: readonly StateCategory[] | undefined; limit: number },
): { total: number; entries: CockpitEntry[] } {
  const wanted = opts.categories;
  const matches = items
    .filter((i) => !i.deletedAt && typeKeys.includes(i.typeKey))
    .filter((i) => {
      const category = findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null;
      // Sans catégorie (type sans workflow) : élément ouvert, retenu dès qu'un état ouvert l'est (NOUVEAU-C-10).
      if (!wanted) return OPEN.includes(category);
      return category === null ? wanted.some((c) => OPEN_STATE_CATEGORIES.includes(c)) : wanted.includes(category);
    })
    .map((i) => entry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due', 'date', 'start')))
    .sort(byDateThenRef);
  return { total: matches.length, entries: matches.slice(0, opts.limit) };
}

export function computeCockpit(def: MethodDefinition, items: Item[], today: string): Cockpit {
  const live = items.filter((i) => !i.deletedAt);
  const category = (i: Item): StateCategory | null => findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null;
  const isOpen = (i: Item) => OPEN.includes(category(i));
  const hasTrait = (i: Item, t: ObjectTypeDef['traits'][number]) => !!findType(def, i.typeKey)?.traits.includes(t);

  // Avancement : objets de travail. Les risques et les lignes budgétaires ont leurs propres encarts (modules) :
  // un risque clos ou une dépense payée ne mesure pas l'avancement du projet.
  const progress: TypeProgress[] = def.objectTypes
    .filter((t) => t.workflow && !t.traits.some((x) => x === 'risk' || x === 'cost'))
    .map((t) => {
      const list = live.filter((i) => i.typeKey === t.key);
      const done = list.filter((i) => category(i) === 'done').length;
      const cancelled = list.filter((i) => category(i) === 'cancelled').length;
      const denominator = list.length - cancelled;
      return {
        typeKey: t.key,
        label: t.pluralLabel,
        total: list.length,
        done,
        cancelled,
        open: list.length - done - cancelled,
        ratio: denominator > 0 ? done / denominator : null,
      };
    })
    .filter((p) => p.total > 0);

  const overdue = live
    .filter((i) => isOpen(i))
    .map((i) => entry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due')))
    .filter((e) => e.date !== null && e.date < today)
    .sort(byDateThenRef);

  const blocked = live
    .filter((i) => findState(findWorkflow(def, i.typeKey), i.state)?.blocked === true)
    .map((i) => entry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due')))
    .sort(byDateThenRef);

  const openActions = live
    .filter((i) => hasTrait(i, 'action') && isOpen(i) && findState(findWorkflow(def, i.typeKey), i.state)?.blocked !== true)
    .map((i) => entry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due')))
    .sort(byDateThenRef);

  const pendingDecisions = live
    .filter((i) => hasTrait(i, 'decision') && isOpen(i))
    .map((i) => entry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'date', 'due')))
    .sort(byDateThenRef);

  const upcoming = (trait: 'meeting' | 'milestone') =>
    live
      .filter((i) => hasTrait(i, trait) && isOpen(i))
      .map((i) => entry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'date', 'due', 'start')))
      .filter((e) => e.date !== null && e.date >= today)
      .sort(byDateThenRef)[0] ?? null;

  const warnings = live
    .filter((i) => isOpen(i))
    .map((i) => {
      const type = findType(def, i.typeKey);
      const messages = type ? evaluateRules(type, { title: i.title, state: i.state, fields: i.fields }).warnings.map((w) => w.message) : [];
      return { ...entry(def, i, roleDate(type, i.fields, 'due')), messages };
    })
    .filter((e) => e.messages.length > 0)
    .sort(byDateThenRef);

  return {
    warnings,
    progress,
    overdue,
    blocked,
    nextAction: openActions[0] ?? null,
    pendingDecisions,
    nextMeeting: upcoming('meeting'),
    nextMilestone: upcoming('milestone'),
    noMilestoneType: !def.objectTypes.some((t) => t.traits.includes('milestone')),
    noMeetingType: !def.objectTypes.some((t) => t.traits.includes('meeting')),
  };
}
