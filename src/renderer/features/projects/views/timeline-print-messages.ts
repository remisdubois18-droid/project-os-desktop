/**
 * Textes de « Exporter la frise en PDF… » (PLAN-PDF, UC-16) : une seule source, en français clair. Chaque phrase est comparée au comportement par un essai
 * (`plan-pdf-textes`, `plan-pdf-api`, l'e2e `plan-pdf-frise`). La frise imprime **ce que l'écran montre** (échelle, regroupement, filtre).
 * La fenêtre « Exporter… » propose la vue en tableau, avec choix du format, et la frise dessinée ; leurs libellés le disent.
 */
import { TIMELINE_PRINT_MAX_GROUPS, TIMELINE_PRINT_MAX_IDS, TIMELINE_PRINT_MAX_IDS_PER_GROUP, TIMELINE_PRINT_MAX_UNITS, LEVEL_WORDS, type TimelinePrintGroupBy, type TimelinePrintLevel } from '../../../../core/documents/timeline-print';
import { isPeopleGroup } from '../../../../core/domain/people-groups';
import { plural } from '../../../components/text';

export const TIMELINE_PRINT_ENTRY = 'Exporter la frise en PDF…';
export const TIMELINE_PRINT_ENTRY_HINT = 'Imprime la frise telle que vous la voyez, dans un PDF : barres, échelle et regroupement.';
export const TIMELINE_PRINT_TITLE = 'Exporter la frise en PDF';
export const TIMELINE_PRINT_INTRO = 'La frise est imprimée dans un PDF A4 en paysage : une ligne par élément, une barre sur les jours, semaines ou mois qu’il couvre selon l’échelle choisie à l’écran. Un jalon est un losange, à sa date. Chaque page porte le titre du projet, la date de production et son numéro.';
/** Dites avant le clic, vraies (comparées par `plan-pdf-api` et l'e2e). */
export const TIMELINE_PRINT_PROMISES: readonly string[] = ['Les éléments masqués par le filtre ne sont pas imprimés.', 'Les éléments sans date sont listés à la fin, sous « Non planifiés ».', 'Une frise plus large qu’une page est coupée en plusieurs pages, dans l’ordre du temps.'];
export const TIMELINE_PRINT_SUBMIT = 'Choisir l’emplacement et imprimer';
export const TIMELINE_PRINT_CLOSE = 'Fermer';
export const TIMELINE_PRINT_CANCEL = 'Annuler';
export const TIMELINE_PRINT_BUSY = 'Impression en cours…';
export const TIMELINE_PRINT_DIALOG_TITLE = 'Exporter la frise en PDF';
export const TIMELINE_PRINT_FILE_TYPE = 'Document PDF (.pdf)';
export const TIMELINE_PRINT_NONE = 'Aucun élément à imprimer.';
export const TIMELINE_PRINT_EXISTS = 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé. Choisissez un autre nom.';
export const TIMELINE_PRINT_FAILED = 'La frise n’a pas pu être imprimée.';
export const TIMELINE_PRINT_WAIT = 'Le regroupement se charge : un instant.';

const GROUP_BY_WORDS = { none: '', assignee: ', regroupée par responsable', label: ', regroupée par étiquette', column: ', regroupée par colonne' } as const;

/** Ce qui sera imprimé, tel que l'écran le montre à l'ouverture de la fenêtre. */
export const timelinePrintHeadline = (items: number, unplanned: number, level: TimelinePrintLevel, groupBy: TimelinePrintGroupBy, field?: string): string =>
  `Seront imprimés : ${plural(items, 'élément daté', 'éléments datés')}${unplanned > 0 ? ` et ${plural(unplanned, 'élément non planifié', 'éléments non planifiés')}` : ''} — frise ${LEVEL_WORDS[level]}${isPeopleGroup(groupBy) ? `, regroupée par « ${field ?? 'Personnes'} »` : GROUP_BY_WORDS[groupBy]}.`;
export const timelinePrintNotDrawn = (n: number): string => `${plural(n, 'élément daté est hors de la frise dessinée', 'éléments datés sont hors de la frise dessinée')} (dates trop éloignées) : ${n > 1 ? 'ils ne sont pas imprimés' : 'il n’est pas imprimé'}.`;
export const timelinePrintTooBig = (groups: number, ids: number, perGroup: number): string =>
  groups > TIMELINE_PRINT_MAX_GROUPS
    ? `Cette frise compte ${groups} groupes : on en imprime ${TIMELINE_PRINT_MAX_GROUPS} au plus. Filtrez le planning pour en imprimer moins.`
    : ids > TIMELINE_PRINT_MAX_IDS
      ? `Cette frise compte ${ids} lignes : on en imprime ${TIMELINE_PRINT_MAX_IDS.toLocaleString('fr-FR')} au plus. Filtrez le planning pour en imprimer moins.`
      : `Un groupe compte ${perGroup} lignes : on n’en imprime pas plus de ${TIMELINE_PRINT_MAX_IDS_PER_GROUP} dans un groupe. Filtrez le planning pour en imprimer moins.`;
export const timelinePrintTooLong = (level: TimelinePrintLevel): string => `La frise couvre plus de ${TIMELINE_PRINT_MAX_UNITS} unités ${LEVEL_WORDS[level]} : choisissez une échelle plus large ou filtrez le planning.`;
export const timelinePrintDone = (r: { path: string; items: number; unplanned: number; tables: number; replaced: boolean }): string =>
  `Le PDF est écrit : ${r.path} — ${plural(r.items, 'élément daté', 'éléments datés')}${r.unplanned > 0 ? `, ${plural(r.unplanned, 'élément non planifié', 'éléments non planifiés')}` : ''}, ${plural(r.tables, 'tableau imprimé', 'tableaux imprimés')}${r.replaced ? ' ; fichier existant remplacé' : ''}.`;

/** Un groupe tel que l'écran le montre : son nom (`null` : « sans … » ou aucun regroupement) et les identifiants de ses éléments datés, dans l'ordre. */
export interface TimelinePrintScreenGroup {
  label: string | null;
  ids: string[];
}
export interface TimelinePrintSnapshot {
  level: TimelinePrintLevel;
  groupBy: TimelinePrintGroupBy;
  /** Libellé du champ, pour un regroupement par « Plusieurs personnes ». */
  groupField?: string | undefined;
  groups: TimelinePrintScreenGroup[];
  unplannedIds: string[];
  /** Éléments datés que la frise dessinée ne couvre pas (dates trop éloignées). */
  notDrawn: number;
  /** Unités de temps de la frise dessinée (jours, semaines ou mois selon `level`). */
  units: number;
}

/** Ce qui empêche d'imprimer, dit en français ; `null` : on peut imprimer. */
export function printBlock(s: TimelinePrintSnapshot): string | null {
  const dated = new Set(s.groups.flatMap((g) => g.ids)).size;
  const total = s.groups.reduce((n, g) => n + g.ids.length, 0) + s.unplannedIds.length;
  const widest = Math.max(0, ...s.groups.map((g) => g.ids.length));
  if (dated + s.unplannedIds.length === 0) return TIMELINE_PRINT_NONE;
  if (s.groups.length > TIMELINE_PRINT_MAX_GROUPS || total > TIMELINE_PRINT_MAX_IDS || widest > TIMELINE_PRINT_MAX_IDS_PER_GROUP) return timelinePrintTooBig(s.groups.length, total, widest);
  if (s.units > TIMELINE_PRINT_MAX_UNITS) return timelinePrintTooLong(s.level);
  return null;
}
