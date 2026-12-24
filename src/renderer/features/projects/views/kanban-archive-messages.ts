/**
 * Textes de l'archive des cartes du tableau Kanban (T4a, UC-16, UC-37) : français clair, sans jargon interne ; une seule source.
 * « Archiver » range **hors du tableau et des autres vues**, sans rien retirer du projet (D-66) ; « Supprimer » retire la carte du
 * projet (corbeille). La référence et le titre sont cités en entier. Les phrases du Journal viennent du noyau (`board-archive.ts`).
 */
import { cutColumnName } from '../../../../core/domain/board';
import { plural } from '../../../components/text';

export const ARCHIVE_BUTTON = 'Archiver';
/** Nom accessible du bouton : le mot visible d'abord, puis la carte en entier. */
export const archiveButtonName = (ref: string, title: string): string => `Archiver la carte ${ref} — ${title}`;
/** Phrase d'aide : ce que fait l'archive, ce qu'elle ne change pas, et la différence avec « Supprimer ». */
/** Phrase d'aide de la fiche (UX-N09 : la fiche dit « élément », le mot « carte » reste au Kanban). */
export const ARCHIVE_HELP = 'Archiver un élément le range hors du tableau Kanban et des autres vues ; il reste dans le projet et ne change ni son avancement ni ses rappels. Pour le retirer du projet, utilisez Supprimer.';
/** Nom accessible du bouton « Archiver » de la fiche. */
export const archiveItemName = (ref: string, title: string): string => `Archiver l’élément ${ref} — ${title}`;
export const ARCHIVE_SECTION_TITLE = 'Archiver';

/** Message après un archivage : une région d'état avec « Annuler » (l'annulation restaure la carte à sa place). */
export const CARD_ARCHIVED = 'Carte archivée';
export const CARD_ARCHIVED_BAR_UNDO = 'Annuler';
export const CARD_ARCHIVED_BAR_CLOSE = 'Fermer ce message';
export const undoName = (ref: string, title: string): string => `Annuler l’archivage de la carte ${ref} — ${title}`;
export const archiveFailed = (ref: string, message: string): string => `${ref} : rien n’a été archivé. ${message}`;
export const restoreFailed = (ref: string, message: string): string => `${ref} : rien n’a été restauré. ${message}`;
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
export const PANEL_CLOSE = 'Fermer';
export const panelHeading = (n: number): string => plural(n, 'carte archivée', 'cartes archivées', 'Aucune carte archivée');
export const RESTORE_BUTTON = 'Restaurer';
export const restoreName = (ref: string, title: string): string => `Restaurer la carte ${ref} — ${title}`;
export const archivedBy = (who: string, when: string): string => `Archivée par ${who} le ${when}`;
export const originColumn = (name: string): string => `Colonne d’origine : ${name}`;
export const NO_COLUMN = 'Première colonne';
export const UNKNOWN_CARD = 'Carte introuvable';

// ---- Fiche d'un élément : elle dit « élément »
export const ITEM_ARCHIVED = 'Cet élément est archivé du tableau.';
export const ITEM_ARCHIVED_DETAIL = 'Il n’apparaît ni sur le tableau ni dans les autres vues, mais il reste dans le projet.';
export const restoreItemName = (ref: string, title: string): string => `Restaurer l’élément ${ref} — ${title}`;
export const itemRestoredAnnouncement = (ref: string): string => `${ref} est de nouveau sur le tableau.`;

// ---- Autres vues (Liste, Calendrier, Planning)
/** Mention visible : un texte simple, jamais un lien ni la couleur seule ; l'export contient toutes les cartes. */
export const archivedMention = (n: number, withExport: boolean): string =>
  `${plural(n, 'élément archivé masqué', 'éléments archivés masqués')}. Ils se restaurent depuis « ${ARCHIVE_ENTRY.replace('…', '')} » du tableau Kanban.${withExport ? ' L’export de la vue les contient.' : ''}`;

/**
 * Mention de la Liste depuis le choix à l'export (TL3B) : l'export de la Liste contient les cartes archivées seulement si la
 * personne choisit « tout exporter ». `archivedMention` garde son texte (les essais de T4a restent vrais).
 */
export const archivedMentionChoice = (n: number): string =>
  `${archivedMention(n, false)} L’export de la vue les contient, sauf si vous choisissez « seulement ce qui est affiché ».`;

// ---- Colonnes archivées (T4b)
export const ARCHIVE_COLUMN_ENTRY = 'Archiver la colonne';
/** Nom accessible de l'entrée du menu et du bouton de la fenêtre « Colonnes » : l'objet est toujours nommé, le nom de la colonne coupé de façon idempotente. */
export const archiveColumnName = (label: string): string => `Archiver la colonne « ${cutColumnName(label)} »`;
export const columnsHeading = (n: number): string => plural(n, 'colonne archivée', 'colonnes archivées', 'Aucune colonne archivée');
export const columnCards = (n: number): string => plural(n, 'carte', 'cartes', 'Aucune carte');
export const restoreColumnName = (label: string): string => `Restaurer la colonne « ${cutColumnName(label)} »`;
export const UNKNOWN_COLUMN_LABEL = 'Colonne introuvable';
export const columnArchivedAnnouncement = (label: string): string => `Colonne « ${cutColumnName(label)} » archivée. Vous la retrouvez dans « ${ARCHIVE_ENTRY.replace('…', '')} » du menu du tableau.`;
export const columnRestoredAnnouncement = (label: string): string => `Colonne « ${cutColumnName(label)} » restaurée.`;
export const archiveColumnFailed = (label: string, message: string): string => `La colonne « ${cutColumnName(label)} » n’a pas été archivée. ${message}`;
export const restoreColumnFailed = (label: string, message: string): string => `La colonne « ${cutColumnName(label)} » n’a pas été restaurée. ${message}`;

// ---- Archiver toutes les cartes d'une colonne, déplacer toutes les cartes (T4b)
export const ARCHIVE_ALL_ENTRY = 'Archiver toutes les cartes de cette colonne';
export const MOVE_ALL_ENTRY = 'Déplacer toutes les cartes…';
export const archiveAllTitle = (label: string): string => `Archiver les cartes de « ${cutColumnName(label)} »`;
export const archiveAllAsk = (n: number, label: string): string =>
  n === 1 ? `Archiver la carte de « ${cutColumnName(label)} » ? Vous pourrez la restaurer.` : `Archiver les ${n} cartes de « ${cutColumnName(label)} » ? Vous pourrez les restaurer une à une.`;
export const archiveAllConfirm = (n: number): string => (n === 1 ? 'Archiver la carte' : `Archiver les ${n} cartes`);
export const archiveAllTooMany = (n: number): string => `Cette colonne compte ${n} cartes : on n’en archive pas plus de 500 à la fois. Archivez-en d’abord une partie, puis recommencez.`;
export const ARCHIVE_ALL_CANCEL = 'Annuler';
export const ARCHIVE_ALL_CLOSE = 'Fermer';
export const cardsArchivedBar = (n: number): string => plural(n, 'carte archivée', 'cartes archivées');
export const undoAllName = (n: number, label: string): string => `Annuler l’archivage ${n === 1 ? 'de la carte' : `des ${n} cartes`} de « ${cutColumnName(label)} »`;
export const cardsArchivedAnnouncement = (n: number, label: string): string => `${cardsArchivedBar(n)} de « ${cutColumnName(label)} ».`;
export const cardsRestoredAnnouncement = (n: number): string => `${plural(n, 'carte restaurée', 'cartes restaurées')}.`;
export const archiveAllFailed = (label: string, message: string): string => `Les cartes de « ${cutColumnName(label)} » n’ont pas été archivées. ${message}`;

export const moveAllTitle = (label: string): string => `Déplacer les cartes de « ${cutColumnName(label)} »`;
export const MOVE_ALL_FIELD = 'Colonne d’arrivée';
export const MOVE_ALL_HELP = 'Les cartes arrivent à la fin de la colonne choisie, dans l’ordre d’avant. Elles gardent leur statut.';
export const moveAllConfirm = (n: number): string => (n === 1 ? 'Déplacer la carte' : `Déplacer les ${n} cartes`);
export const MOVE_ALL_CANCEL = 'Annuler';
export const MOVE_ALL_NONE = 'Aucune autre colonne visible : créez ou restaurez une colonne pour y déplacer ces cartes.';
export const moveAllTooMany = (n: number): string => `Cette colonne compte ${n} cartes : on n’en déplace pas plus de 500 à la fois. Déplacez-en d’abord une partie, puis recommencez.`;
/** Limite de la colonne d'arrivée : signalée avant toute écriture, jamais un refus. */
export const moveAllLimit = (column: string, after: number, limit: number, state: 'reached' | 'exceeded'): string =>
  state === 'reached'
    ? `« ${cutColumnName(column)} » atteindra sa limite de ${plural(limit, 'carte', 'cartes')}.`
    : `« ${cutColumnName(column)} » dépassera sa limite : ${plural(after, 'carte', 'cartes')} sur ${limit}. Les cartes seront déplacées quand même.`;
export const cardsMovedAnnouncement = (n: number, from: string, to: string): string => `${plural(n, 'carte déplacée', 'cartes déplacées')} de « ${cutColumnName(from)} » vers « ${cutColumnName(to)} ».`;
export const moveAllFailed = (from: string, message: string): string => `Les cartes de « ${cutColumnName(from)} » n’ont pas été déplacées. ${message}`;

// ---- Colonne qui reçoit les cartes nouvelles (T4b)
export const INTAKE_ENTRY = 'Faire de cette colonne celle des cartes nouvelles';
/** Phrase vraie (guide : fiche, import, réunion, connecteur et proposition créent leurs cartes sans rangement). */
export const INTAKE_HELP = 'Les cartes créées en dehors du tableau (fiche, import, réunion) arrivent dans cette colonne.';
export const INTAKE_ALREADY = 'Cette colonne reçoit déjà les cartes nouvelles.';
export const INTAKE_BADGE = 'reçoit les cartes nouvelles';
export const intakeSetAnnouncement = (label: string): string => `La colonne « ${cutColumnName(label)} » reçoit maintenant les cartes nouvelles. ${INTAKE_HELP}`;
export const intakeFailed = (label: string, message: string): string => `La colonne « ${cutColumnName(label)} » ne reçoit pas les cartes nouvelles. ${message}`;
export const intakeTooMany = (n: number): string => `${n} cartes n’ont pas de colonne : on n’en range pas plus de 500 à la fois. Rangez-en d’abord une partie dans une colonne, puis recommencez.`;
