/**
 * Textes des colonnes du tableau Kanban (D1B) : français clair, sans jargon interne (ni « workflow », « transition », « rang »,
 * « clé », « identifiant »…) ; fonctions pures, essayées sans écran. Les pluriels passent par `plural`.
 */
import { COLUMN_RANK_OVERFLOW_MESSAGE, PROVISIONAL_COLUMN_LABEL, type FixedColumn } from '../../../../core/domain/board';
import { plural } from '../../../components/text';

/* ------------------------------------------------------------------------------------------------ Mode du tableau */
export const WHY_BUTTON = 'Pourquoi ?';
export const modeFixedLine = (methodName: string): string => `Ces colonnes sont les étapes de votre méthode (« ${methodName} »).`;
export const MODE_FIXED_WHY =
  'Votre méthode fixe les étapes de ces cartes et les passages permis de l’une à l’autre : le tableau les suit. Pour ce projet seulement, vous pouvez changer le nom des colonnes, leur ordre, en masquer ou en regrouper ; cela ne change ni la méthode ni ses règles. Pour ajouter ou retirer une étape, il faut une nouvelle version de la méthode (menu Méthodes).';
export const MODE_FREE_LINE = 'Tableau libre : vos colonnes, à votre idée.';
export const modeFreeWhy = (methodName: string): string =>
  `Votre méthode (« ${methodName} ») ne fixe pas d’étapes pour ces cartes : vous créez, nommez, déplacez et retirez les colonnes comme vous voulez. Placer une carte dans une colonne ne change aucune étape de la méthode, et ne la marque ni « terminée » ni « en retard » dans le tableau de bord et les rappels.`;
export const MODE_MIXED = 'Ce tableau mélange des cartes avec et sans étapes : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).';

/** Lecture limitée : le compte ne lit pas le projet entier, il voit les colonnes de la méthode ou la colonne provisoire. */
export const LIMITED_FIXED = 'Vous voyez ici les colonnes de la méthode ; les réglages de ce tableau ne vous sont pas montrés.';
export const LIMITED_FREE = 'Les colonnes de ce tableau ne vous sont pas montrées : toutes les cartes que vous pouvez lire sont rangées ici.';

/* ------------------------------------------------------------------------------------------------ Fenêtre « Colonnes » */
export const COLUMNS_BUTTON = 'Colonnes';
export const COLUMNS_TITLE = 'Colonnes du tableau';
export const COLUMNS_CLOSE = 'Fermer';
export const COLUMN_RENAME = 'Renommer';
export const COLUMN_RENAME_FIELD = 'Nom de la colonne';
export const COLUMN_RENAME_SAVE = 'Enregistrer';
export const COLUMN_RENAME_CANCEL = 'Annuler';
export const COLUMN_UP = 'Monter';
export const COLUMN_DOWN = 'Descendre';
export const COLUMN_HIDE = 'Masquer';
export const COLUMN_SHOW = 'Afficher';
export const COLUMN_REMOVE = 'Retirer';
export const COLUMN_MERGE = 'Regrouper avec…';
export const COLUMN_MERGE_UNDO = 'Défaire le regroupement';
export const COLUMN_MERGE_TARGET = 'Regrouper avec la colonne';
export const COLUMNS_RESET = 'Revenir aux colonnes de la méthode';
export const COLUMNS_RESET_CONFIRM = 'Revenir aux colonnes de la méthode';
export const COLUMNS_RESET_CANCEL = 'Annuler';

/** Nom affiché d'une colonne dans les phrases du tableau ; suivi de l'étape de la méthode seulement si elle est renommée. */
export function shownName(column: Pick<FixedColumn, 'label' | 'methodLabel' | 'renamed'>): string {
  return column.renamed ? `« ${column.label} » (étape « ${column.methodLabel} » de la méthode)` : `« ${column.label} »`;
}

export const resetAsk = (): string =>
  'Revenir aux colonnes de la méthode : les noms, l’ordre, les colonnes masquées et regroupées de ce tableau reprendront ceux de la méthode. Aucune carte n’est modifiée.';

export const startColumnCannotHide = (label: string): string => `La colonne « ${label} » reçoit les cartes nouvelles : elle ne peut pas être masquée.`;

export function hideAsk(label: string, cards: number): string {
  if (cards === 0) return `Masquer la colonne « ${label} » ? Elle est vide.`;
  const kept = cards === 1 ? 'Sa carte reste dans le projet (liste, calendrier…) ; elle ne s’affiche plus' : `Ses ${cards} cartes restent dans le projet (liste, calendrier…) ; elles ne s’affichent plus`;
  return `Masquer la colonne « ${label} » ? ${kept} sur ce tableau tant que la colonne est masquée.`;
}

export const hiddenLine = (columns: number, cards: number): string => `${plural(columns, 'colonne masquée', 'colonnes masquées')} (${plural(cards, 'carte', 'cartes')})`;
export const HIDDEN_SHOW = 'Afficher';

export const mergeAsk = (guest: string, host: string): string =>
  `Regrouper « ${guest} » avec « ${host} » : les cartes des deux étapes s’affichent dans une seule colonne. Une carte déposée là prend l’étape « ${host} » si la méthode le permet ; chaque carte garde son étape visible.`;
export const mergedHostNote = (stepLabel: string): string => `Étape « ${stepLabel} »`;
export const mergedWithNote = (host: string): string => `regroupée avec « ${host} »`;
export const hostsNote = (guests: readonly string[]): string => `accueille ${guests.map((g) => `« ${g} »`).join(', ')}`;
export const MERGE_CONFIRM = 'Regrouper';

/* ------------------------------------------------------------------------------------------------ Tableau libre */
export const FREE_EMPTY = 'Ce tableau n’a pas encore de colonnes.';
export const FREE_START = 'Commencer avec À faire, En cours, Fait';
export const FREE_START_COLUMNS = ['À faire', 'En cours', 'Fait'] as const;
export const ADD_COLUMN = 'Ajouter une colonne';
export const ADD_COLUMN_OPEN = '+ Ajouter une colonne';
export const ADD_COLUMN_FIELD = 'Nom de la nouvelle colonne';
export const ADD_COLUMN_SUBMIT = 'Ajouter';
export const ADD_COLUMN_CANCEL = 'Annuler';
export { PROVISIONAL_COLUMN_LABEL };

export const removeAsk = (label: string, cards: number): string => (cards === 0 ? `La colonne « ${label} » est vide : la retirer ?` : `La colonne « ${label} » contient ${plural(cards, 'carte', 'cartes')}. Où les mettre ?`);
export const REMOVE_DESTINATION = 'Mettre les cartes dans';
export const REMOVE_CONFIRM = 'Retirer la colonne';
export const REMOVE_CANCEL = 'Annuler';
export const FIRST_COLUMN_CANNOT_REMOVE = 'La première colonne reçoit les cartes nouvelles : placez d’abord une autre colonne en première position.';
export const removeStale = (label: string): string => `La colonne « ${label} » a changé depuis que vous l’avez affichée : rouvrez la fenêtre et recommencez.`;
export const removeTooMany = (label: string): string => `La colonne « ${label} » contient plus de 500 cartes : déplacez-en d’abord une partie.`;

/** Le calcul du rang d'une colonne a échoué : l'ordre ne change pas. */
export const ORDER_IMPOSSIBLE = COLUMN_RANK_OVERFLOW_MESSAGE;

/* ------------------------------------------------------------------------------------------------ Annonces et refus */
export const columnMoved = (label: string, position: number, total: number): string => `La colonne « ${label} » est maintenant en position ${position} sur ${total}.`;
export const columnEdge = (label: string, edge: 'first' | 'last'): string => `La colonne « ${label} » est déjà ${edge === 'first' ? 'la première' : 'la dernière'}.`;
export const cardPlacedAnnounce = (ref: string, label: string): string => `${ref} est maintenant dans « ${label} ».`;
export const addedNotPlaced = (ref: string, target: string): string => `${ref} a été ajoutée, mais elle n’a pas pu être placée dans « ${target} ».`;
export const columnSaveFailed = 'Cette colonne ne peut pas être enregistrée.';
export const PLACE_FAILED = 'Cette carte ne peut pas être placée ici.';
