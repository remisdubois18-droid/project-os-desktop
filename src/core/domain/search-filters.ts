/**
 * Critères de « Rechercher ou demander » (D-600), en plus des mots tapés : type, statut, responsable, échéance, mot à écarter. Pur.
 * Les règles du retard et du blocage sont celles du tableau de bord (`computeCockpit`) : ouvert et échéance passée, statut marqué `blocked`.
 * Un critère posé ne garde que des éléments et des réunions : un projet, un commentaire ou un document n'a ni responsable ni échéance.
 */
import type { MethodDefinition } from '../contracts/method';
import type { FieldValues } from '../contracts/entities';
import { periodOf } from '../finance/workload';
import { addDays } from './dates';
import { findState, findType, findWorkflow, roleDate, roleValue } from './method-model';
import { searchFold } from './search-text';
import { dueDate, isClosedItem } from './work-due';
import { sameName } from './workcal-resolve';

export const SEARCH_STATUSES = ['open', 'blocked', 'late', 'done'] as const;
export type SearchStatusFilter = (typeof SEARCH_STATUSES)[number];
export const SEARCH_DUES = ['today', 'days7', 'week', 'month', 'none'] as const;
export type SearchDueFilter = (typeof SEARCH_DUES)[number];

export const SEARCH_TYPE_MAX = 120;
export const SEARCH_PERSON_MAX = 200;
export const SEARCH_PEOPLE_MAX = 50;

export interface SearchCriteria {
  /** Libellé du type (« Action »), sans casse ni accents : le même mot vaut pour toutes les méthodes. */
  type?: string | undefined;
  status?: SearchStatusFilter | undefined;
  /** Écritures d'une même personne ; liste vide : sans responsable. */
  people?: string[] | undefined;
  due?: SearchDueFilter | undefined;
  /** Mots à écarter : une ligne qui en porte un n'est pas montrée. */
  without?: string | undefined;
}

/** Ce qu'une ligne montre et ce que les critères lisent. */
export interface SearchFacts {
  /** Mot du statut ; `null` : type sans statuts. */
  stateLabel: string | null;
  open: boolean;
  done: boolean;
  blocked: boolean;
  late: boolean;
  assignee: string | null;
  /** Échéance, sinon date de la réunion ou du jalon (AAAA-MM-JJ). */
  due: string | null;
}

export const hasCriteria = (c: SearchCriteria | undefined): boolean =>
  !!c && (!!c.type?.trim() || c.status !== undefined || c.people !== undefined || c.due !== undefined || excludedWords(c).length > 0);

/** `marked` : la case « Terminé » du tableau, seule fin d'une carte sans statuts. */
export function searchFacts(def: MethodDefinition, item: { typeKey: string; state: string | null; fields: FieldValues }, today: string, marked = false): SearchFacts {
  const type = findType(def, item.typeKey);
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  const closed = isClosedItem(def, item, marked);
  const deadline = dueDate(def, item);
  const assignee = roleValue(type, 'assignee', item.fields);
  return {
    stateLabel: state?.label ?? null,
    open: !closed,
    done: closed && state?.category !== 'cancelled',
    blocked: state?.blocked === true,
    late: !closed && deadline !== null && deadline < today,
    assignee: typeof assignee === 'string' && assignee.trim() !== '' ? assignee.trim() : null,
    due: deadline ?? roleDate(type, item.fields, 'date'),
  };
}

function inDue(range: SearchDueFilter, due: string | null, today: string): boolean {
  if (range === 'none') return due === null;
  if (due === null) return false;
  if (range === 'today') return due === today;
  if (range === 'days7') return due >= today && due <= addDays(today, 6);
  const period = periodOf(range, today);
  return due >= period.start && due <= period.end;
}

/** Critères sur les faits d'une ligne (le mot à écarter et le type se jugent à part). */
export function factsMatch(c: SearchCriteria, f: SearchFacts, today: string): boolean {
  if (c.status !== undefined && !f[c.status]) return false;
  if (c.people !== undefined) {
    const { people } = c;
    if (people.length === 0 ? f.assignee !== null : !people.some((p) => sameName(p, f.assignee))) return false;
  }
  return c.due === undefined || inDue(c.due, f.due, today);
}

export const typeMatches = (c: SearchCriteria, typeLabel: string): boolean => !c.type?.trim() || searchFold(c.type).trim() === searchFold(typeLabel).trim();

/** Mots à écarter, pliés ; une lettre seule est ignorée, comme pour les mots cherchés. */
export function excludedWords(c: SearchCriteria | undefined): string[] {
  return searchFold(c?.without ?? '').split(' ').filter((w) => [...w].length >= 2);
}
