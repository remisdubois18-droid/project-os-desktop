/**
 * Textes de l'archive des cartes du tableau Kanban (T4a, UC-16, UC-37) : français clair, sans jargon interne ; une seule source.
 * « Archiver » range **hors du tableau et des autres vues**, sans rien retirer du projet (D-66) ; « Supprimer » retire la carte du
 * projet (corbeille). La référence et le titre sont cités en entier. Les phrases du Journal viennent du noyau (`board-archive.ts`).
 */
import { plural } from '../../../components/text';

export const ARCHIVE_BUTTON = 'Archiver';
/** Nom accessible du bouton : le mot visible d'abord, puis la carte en entier. */
export const archiveButtonName = (ref: string, title: string): string => `Archiver la carte ${ref} — ${title}`;
/** Phrase d'aide : ce que fait l'archive, ce qu'elle ne change pas, et la différence avec « Supprimer ». */
export const ARCHIVE_HELP = 'Archiver une carte la range hors du tableau et des autres vues ; elle reste dans le projet et ne change ni son avancement ni ses rappels. Pour la retirer du projet, utilisez Supprimer.';
export const ARCHIVE_SECTION_TITLE = 'Archiver';

/** Message après un archivage : une région d'état avec « Annuler » (l'annulation restaure la carte à sa place). */
export const CARD_ARCHIVED = 'Carte archivée';
export const CARD_ARCHIVED_BAR_UNDO = 'Annuler';
export const CARD_ARCHIVED_BAR_CLOSE = 'Fermer ce message';
export const undoName = (ref: string, title: string): string => `Annuler l’archivage de la carte ${ref} — ${title}`;
export const archiveFailed = (ref: string, message: string): string => `${ref} : la carte n’a pas été archivée. ${message}`;
export const restoreFailed = (ref: string, message: string): string => `${ref} : la carte n’a pas été restaurée. ${message}`;
export const cardRestoredAnnouncement = (ref: string): string => `${ref} restaurée.`;
export const restoredFellBack = (column: string): string => `Sa colonne n’est plus là : la carte est revenue dans « ${column} ».`;
export const restoredLimitNote = (column: string, limit: number): string => `« ${column} » dépasse maintenant sa limite de ${plural(limit, 'carte', 'cartes')}.`;

// ---- Menu du tableau
export const ARCHIVE_ENTRY = 'Éléments archivés…';
export const archiveEntryWithCount = (n: number): string => `Éléments archivés (${n})…`;

// ---- Panneau « Éléments archivés »
export const PANEL_TITLE = 'Éléments archivés';
export const PANEL_EMPTY = 'Rien n’est archivé sur ce tableau.';
export const PANEL_LOADING = 'Chargement des éléments archivés…';
export const PANEL_UNREADABLE = 'Impossible de lire les éléments archivés.';
export const PANEL_READ_ONLY = 'Ce tableau est en lecture seule : les cartes archivées ne peuvent pas être restaurées ici.';
export const PANEL_NO_RIGHT = 'Votre compte ne peut pas restaurer de cartes.';
export const PANEL_CLOSE = 'Fermer';
export const panelHeading = (n: number): string => plural(n, 'carte archivée', 'cartes archivées', 'Aucune carte archivée');
export const RESTORE_BUTTON = 'Restaurer';
export const restoreName = (ref: string, title: string): string => `Restaurer la carte ${ref} — ${title}`;
export const archivedBy = (who: string, when: string): string => `Archivée par ${who} le ${when}`;
export const originColumn = (name: string): string => `Colonne d’origine : ${name}`;
export const NO_COLUMN = 'Première colonne';
export const UNKNOWN_CARD = 'Carte introuvable';

// ---- Fiche d'une carte
export const ITEM_ARCHIVED = 'Cette carte est archivée du tableau.';
export const ITEM_ARCHIVED_DETAIL = 'Elle n’apparaît ni sur le tableau ni dans les autres vues, mais elle reste dans le projet.';

// ---- Autres vues (Liste, Calendrier, Planning)
/** Mention visible : un texte simple, jamais un lien ni la couleur seule ; l'export contient toutes les cartes. */
export const archivedMention = (n: number, withExport: boolean): string =>
  `${plural(n, 'élément archivé masqué', 'éléments archivés masqués')}. Ils se restaurent depuis « ${ARCHIVE_ENTRY.replace('…', '')} » du tableau Kanban.${withExport ? ' L’export de la vue les contient.' : ''}`;
