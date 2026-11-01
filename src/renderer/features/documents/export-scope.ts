/**
 * Choix à l'export de la Liste (TL3B, UC-23 ; D-87 (6), D-92) : « tout exporter » ou « seulement ce qui est affiché ». Logique pure,
 * sans React ni import de `features/projects` : quand le choix est offert, les nombres, les phrases, les identifiants à envoyer.
 * « Tout » = comme avant l'arrivée du choix : toutes les lignes de la Liste avec sa recherche et son masquage propres, sans le filtre
 * commun ; c'est ce qui rend le fichier identique à celui d'avant quand aucun filtre n'est actif.
 */
import { EXPORT_IDS_MAX } from '../../../core/contracts/api/documents';
import { plural } from '../../components/text';
import type { ViewExportScope } from '../types';

export type ExportChoice = 'all' | 'shown';

/** Recherche et masquage propres à la Liste (les options de l'écran), qui font partie de « tout ». */
export interface ListRestriction {
  query: boolean;
  hideClosed: boolean;
}

/** Les trois autres vues ne publient pas leurs lignes affichées : elles exportent toutes leurs lignes. */
export const EXPORT_NO_CHOICE = 'Toutes les lignes de la vue sont exportées, sans tenir compte du filtre.';
export const EXPORT_CHOICE_LEGEND = 'Que voulez-vous exporter ?';
export const EXPORT_SHOWN_EMPTY = 'Aucune ligne n’est affichée : rien à exporter dans ce cas.';
export const EXPORT_SHOWN_TOO_MANY = 'Trop de lignes affichées pour cet export ; filtrez davantage ou exportez tout.';

const lines = (n: number) => plural(n, 'ligne', 'lignes', 'Aucune ligne');

/** Le choix n'est offert que si ce qui est affiché diffère de « tout » : un filtre actif ou des cartes archivées masquées. */
export function exportChoiceOffered(scope: ViewExportScope | undefined): boolean {
  return scope !== undefined && (scope.filterActive || scope.archived > 0);
}

export function exportCounts(scope: ViewExportScope): { all: number; shown: number } {
  return { all: scope.total, shown: scope.shownIds.length };
}

/** Pourquoi « seulement ce qui est affiché » est désactivé, ou `null` s'il est possible. */
export function shownDisabledReason(scope: ViewExportScope): string | null {
  const n = scope.shownIds.length;
  if (n === 0) return EXPORT_SHOWN_EMPTY;
  if (n > EXPORT_IDS_MAX) return EXPORT_SHOWN_TOO_MANY;
  return null;
}

/** Le choix réellement appliqué : « affiché » désactivé ou sans choix offert retombe sur « tout », jamais l'inverse. */
export function effectiveChoice(choice: ExportChoice, scope: ViewExportScope | undefined): ExportChoice {
  return choice === 'shown' && scope !== undefined && exportChoiceOffered(scope) && shownDisabledReason(scope) === null ? 'shown' : 'all';
}

/** `undefined` pour « tout » (le paramètre est omis, jamais `[]`) ; les identifiants affichés pour « seulement ce qui est affiché ». */
export function itemIdsFor(choice: ExportChoice, scope: ViewExportScope | undefined): string[] | undefined {
  return effectiveChoice(choice, scope) === 'shown' && scope ? [...scope.shownIds] : undefined;
}

/** « la recherche », « le masquage » ou « la recherche et le masquage », ou `null` si la Liste n'a ni l'un ni l'autre. */
export function restrictionPhrase(r: ListRestriction): string | null {
  if (r.query && r.hideClosed) return 'la recherche et le masquage';
  if (r.query) return 'la recherche';
  if (r.hideClosed) return 'le masquage';
  return null;
}

export interface ExportSentences {
  /** Phrase de tête (région `status`). */
  headline: string;
  /** Libellé de « tout » avec son nombre. */
  all: string;
  /** Libellé de « seulement ce qui est affiché » avec son nombre. */
  shown: string;
  /** Raison de la désactivation de la seconde réponse, ou `null`. */
  shownDisabled: string | null;
}

export function exportSentences(scope: ViewExportScope, restriction: ListRestriction): ExportSentences {
  const { all, shown } = exportCounts(scope);
  const archived = scope.archived > 0 ? ` ${plural(scope.archived, 'carte archivée n’est pas affichée', 'cartes archivées ne sont pas affichées')}.` : '';
  const shownText = shown === 0 ? 'ne montre aucune ligne' : `montre ${lines(shown)}`;
  let headline: string;
  if (!exportChoiceOffered(scope)) {
    headline = all === 0 ? 'La liste ne contient aucune ligne : le fichier n’aura que les titres des colonnes.' : all === 1 ? 'La liste compte 1 ligne : elle sera exportée.' : `La liste compte ${all} lignes : toutes seront exportées.`;
  } else if (scope.filterActive && shown === all && scope.archived === 0) headline = `Un filtre est actif, mais il ne masque aucune ligne : la liste en montre ${all}.`;
  else headline = `${scope.filterActive ? 'Un filtre est actif : la liste' : 'La liste'} ${shownText} sur ${all}.${archived}`;
  const own = restrictionPhrase(restriction);
  const tail = [own ? `avec ${own} en cours` : scope.filterActive ? 'sans le filtre' : null, own && scope.filterActive ? 'sans le filtre' : null, scope.archived > 0 ? 'archivées comprises' : null].filter(Boolean);
  return {
    headline,
    all: `Toutes les lignes de la liste (${all})${tail.length ? `, ${tail.join(', ')}` : ''}`,
    shown: `Seulement ce qui est affiché (${shown})${scope.filterActive ? ', avec le filtre' : ''}`,
    shownDisabled: shownDisabledReason(scope),
  };
}
