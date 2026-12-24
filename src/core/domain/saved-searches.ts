/** Recherches enregistrées (D-600) : règles pures de la liste gardée dans les préférences (`SavedSearchesSchema`, portée `searches`). */
import type { SearchDueFilter, SearchStatusFilter } from './search-filters';
import type { SearchSort } from './search-rank';
import { searchFold } from './search-text';

export const SAVED_SEARCHES_MAX = 40;
export const SAVED_SEARCH_NAME_MAX = 80;

export type SearchPerson = { kind: 'me' | 'none' } | { kind: 'named'; name: string };

/** Critères tels que la personne les choisit ; `me` est relu à chaque recherche. */
export interface SearchChoices {
  type?: string | undefined;
  status?: SearchStatusFilter | undefined;
  person?: SearchPerson | undefined;
  due?: SearchDueFilter | undefined;
  without?: string | undefined;
  projectId?: string | undefined;
}

export interface SavedSearch extends SearchChoices {
  id: string;
  name: string;
  query: string;
  includeArchived?: boolean | undefined;
  includeTrash?: boolean | undefined;
  sort: SearchSort;
}

/** Deux noms qui ne diffèrent que par la casse, les accents ou les espaces sont le même nom. */
export const savedSearchKey = (name: string): string => searchFold(name).trim();

export type SaveCheck = { ok: true; list: SavedSearch[] } | { ok: false; message: string };

/** Ajoute une recherche, ou remplace celle du même identifiant (nouveau nom, nouveaux critères) à sa place. */
export function putSearch(list: readonly SavedSearch[], search: SavedSearch): SaveCheck {
  const name = search.name.trim().replace(/\s+/g, ' ');
  if (name === '') return { ok: false, message: 'Donnez un nom à cette recherche.' };
  if (name.length > SAVED_SEARCH_NAME_MAX) return { ok: false, message: `Le nom compte ${SAVED_SEARCH_NAME_MAX} signes au plus.` };
  if (list.some((s) => s.id !== search.id && savedSearchKey(s.name) === savedSearchKey(name))) return { ok: false, message: 'Une recherche enregistrée porte déjà ce nom.' };
  const entry = { ...search, name };
  if (list.some((s) => s.id === search.id)) return { ok: true, list: list.map((s) => (s.id === search.id ? entry : s)) };
  if (list.length >= SAVED_SEARCHES_MAX) return { ok: false, message: `${SAVED_SEARCHES_MAX} recherches enregistrées au plus : supprimez-en une.` };
  return { ok: true, list: [...list, entry] };
}

export const removeSearch = (list: readonly SavedSearch[], id: string): SavedSearch[] => list.filter((s) => s.id !== id);
