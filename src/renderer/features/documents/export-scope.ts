/**
 * Choix à l'export des vues (TL3B pour la Liste, TL3C pour les trois autres, UC-23 ; D-87 (6), D-92) : « tout exporter » ou « seulement ce qui est affiché ». Logique pure,
 * sans React ni import de `features/projects` : quand le choix est offert, les nombres, les phrases, les identifiants à envoyer.
 * « Tout » = comme avant l'arrivée du choix : toutes les lignes de la Liste avec sa recherche et son masquage propres, sans le filtre
 * commun ; c'est ce qui rend le fichier identique à celui d'avant quand aucun filtre n'est actif.
 */
import { EXPORT_IDS_MAX } from '../../../core/contracts/api/documents';
import type { MethodDefinition, ViewDef, ViewKind } from '../../../core/contracts/method';
import { rollsDates } from '../../../core/domain/view-role-columns';
import { viewColumn, viewColumnKeys } from '../../../core/domain/view-table';
import { plural } from '../../components/text';
import type { ViewExportScope } from '../types';

export type ExportChoice = 'all' | 'shown';

/** Recherche et masquage propres à la Liste (les options de l'écran), qui font partie de « tout ». */
export interface ListRestriction {
  query: boolean;
  hideClosed: boolean;
}

/** Une vue qui n'a rien publié (Kanban en mode mixte, tableau pas prêt) : aucun choix, et aucune promesse sur le filtre (TL3C, P6). */
export const EXPORT_NO_CHOICE = 'Toutes les lignes de la vue seront exportées.';
export const EXPORT_CHOICE_LEGEND = 'Que voulez-vous exporter ?';
export const EXPORT_SHOWN_EMPTY = 'Aucune ligne n’est affichée : rien à exporter dans ce cas.';
export const EXPORT_SHOWN_TOO_MANY = 'Trop de lignes affichées pour cet export ; filtrez davantage ou exportez tout.';

/** Ce que le fichier d'un Planning, d'un Calendrier ou d'un Kanban contient (TL3C, P4) : l'écran n'est pas un tableau, ses colonnes sont donc nommées. */
export function exportFileText(def: MethodDefinition, view: ViewDef): string {
  const keys = viewColumnKeys(def, view);
  const rolled = rollsDates(view, keys) ? ' Un élément qui a des sous-éléments y prend leurs dates, comme à l’écran.' : '';
  return `Le fichier est un tableau rangé par référence, une ligne par élément. Colonnes : ${keys.map((k) => viewColumn(def, view, k).label).join(', ')}.${rolled}`;
}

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

/** Le nom de la vue dans les phrases : seul mot qui change d'une vue à l'autre (TL3C, P3). */
const VIEW_NAMES: Record<ViewKind, { subject: string; low: string; of: string }> = {
  list: { subject: 'La liste', low: 'la liste', of: 'de la liste' },
  kanban: { subject: 'Le tableau', low: 'le tableau', of: 'du tableau' },
  calendar: { subject: 'Le calendrier', low: 'le calendrier', of: 'du calendrier' },
  timeline: { subject: 'Le planning', low: 'le planning', of: 'du planning' },
  gallery: { subject: 'La galerie', low: 'la galerie', of: 'de la galerie' },
};

export function exportSentences(scope: ViewExportScope, restriction: ListRestriction, kind: ViewKind = 'list'): ExportSentences {
  const { all, shown } = exportCounts(scope);
  const name = VIEW_NAMES[kind];
  const archived = scope.archived > 0 ? ` ${plural(scope.archived, 'carte archivée n’est pas affichée', 'cartes archivées ne sont pas affichées')}.` : '';
  const shownText = shown === 0 ? 'ne montre aucune ligne' : `montre ${lines(shown)}`;
  const what = scope.byView ? 'la condition de la vue' : 'le filtre';
  let headline: string;
  if (!exportChoiceOffered(scope)) {
    headline = all === 0 ? `${name.subject} ne contient aucune ligne : le fichier n’aura que les titres des colonnes.` : all === 1 ? `${name.subject} compte 1 ligne : elle sera exportée.` : `${name.subject} compte ${all} lignes : toutes seront exportées.`;
  } else if (scope.filterActive && shown === all && scope.archived === 0) headline = `Un filtre est actif, mais il ne masque aucune ligne : ${name.low} en montre ${all}.`;
  else headline = `${scope.filterActive ? `${scope.byView ? 'La vue a une condition' : 'Un filtre est actif'} : ${name.low}` : name.subject} ${shownText} sur ${all}.${archived}`;
  // Calendrier : les éléments sans date que le filtre retient ne sont pas dans la grille, mais ils sont dans le fichier (TL3C, P2).
  const undated = kind === 'calendar' ? (scope.undated ?? 0) : 0;
  if (undated > 0) headline += ` ${plural(undated, 'élément sans date est absent de la grille mais présent', 'éléments sans date sont absents de la grille mais présents')} dans le fichier.`;
  const own = restrictionPhrase(restriction);
  const tail = [own ? `avec ${own} en cours` : scope.filterActive ? `sans ${what}` : null, own && scope.filterActive ? `sans ${what}` : null, scope.archived > 0 ? 'archivées comprises' : null].filter(Boolean);
  return {
    headline,
    all: `Toutes les lignes ${name.of} (${all})${tail.length ? `, ${tail.join(', ')}` : ''}`,
    shown: `Seulement ce qui est affiché (${shown})${scope.filterActive ? `, avec ${what}` : ''}`,
    shownDisabled: shownDisabledReason(scope),
  };
}
