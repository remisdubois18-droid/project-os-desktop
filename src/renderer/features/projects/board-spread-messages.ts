/** Textes de la section « Répartition des cartes du tableau » du tableau de bord (T8, UC-15). Mots simples, accord au nombre. */
import { plural } from '../../components/text';

// Audit du 18/12/2026 (D2, point ajouté) : le bouton nomme le Kanban et dit ce qu'il montre (lexique : « carte » seulement autour du Kanban).
export const SPREAD_TOGGLE_OPEN = 'Replier la répartition du Kanban';
export const SPREAD_TOGGLE_CLOSED = 'Voir les cartes du Kanban par colonne, responsable et étiquette';

export const spreadTitle = (viewLabel: string): string => `Répartition des cartes du tableau « ${viewLabel} »`;
export const NO_EFFECT_NOTE = 'Ces nombres sont propres au tableau : ils ne changent ni l’avancement, ni les rappels, ni les nombres du projet.';
export const NO_CARDS = 'Aucune carte sur ce tableau.';
export const ARCHIVE_UNREAD_NOTE = 'Votre compte ne lit pas l’archive : les cartes archivées sont comptées.';
export const COLUMNS_UNREAD = 'Votre compte ne lit pas les colonnes du tableau.';
export const LABELS_UNREAD = 'Votre compte ne lit pas les étiquettes de ce projet.';
export const NO_ASSIGNEE = 'Les cartes de ce tableau n’ont pas de responsable.';
export const MANY_LABELS_NOTE = 'Une carte à plusieurs étiquettes compte dans chacune : le total des lignes peut dépasser le nombre de cartes.';

export const BY_COLUMN = 'Par colonne';
export const BY_ASSIGNEE = 'Par responsable';
export const BY_LABEL = 'Par étiquette';
export const NONE_ASSIGNEE = 'Sans responsable';
export const NONE_LABEL = 'Sans étiquette';
export const NONE_COLUMN = 'Dans aucune colonne';

/** Nombre écrit en chiffres : « 4 cartes ». */
export const cardsCount = (n: number): string => plural(n, 'carte', 'cartes', '0 carte');
/** Lignes au-delà des dix premières : « Voir les 3 autres lignes ». */
export const moreLines = (n: number): string => `Voir ${n > 1 ? `les ${n} autres lignes` : 'l’autre ligne'}`;

/** Nombre de lignes montrées avant « Voir les N autres lignes ». */
export const VISIBLE_LINES = 10;
