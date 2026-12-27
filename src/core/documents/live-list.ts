/** Colonnes d'une liste du projet placée dans une page (D-717), communes à ses réglages et à sa lecture. Logique pure. */
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { availableColumns } from '../domain/list-display';
import { viewColumnKeys } from '../domain/view-table';
import { DOCUMENT_REVIEW_COLUMN } from './columns';

/** « À examiner » suit la version de chaque document : enregistrer la page la changerait, et la page ne serait jamais à jour. */
export const liveColumns = (def: MethodDefinition, view: ViewDef): string[] => availableColumns(def, view).filter((k) => k !== DOCUMENT_REVIEW_COLUMN);

/** Colonnes montrées ; `chosen` absent : celles de la vue. Une colonne disparue de la méthode n'est plus montrée. */
export function shownLiveColumns(def: MethodDefinition, view: ViewDef, chosen: readonly string[] | undefined): string[] {
  const known = new Set(liveColumns(def, view));
  const kept = viewColumnKeys(def, view, chosen ? [...chosen] : undefined).filter((k) => known.has(k));
  return kept.length > 0 ? kept : ['title'];
}
