/**
 * Textes de « Imprimer en colonnes » (T9c, UC-16 partiel) : une seule source, en français clair. Chaque phrase est comparée au comportement par un essai
 * (`t9-impression-textes`, `t9-impression-api`, l'e2e `t9-imprimer-colonnes`). Le tableau imprime **ce que l'écran montre**.
 */
import { PRINT_COLUMNS_PER_TABLE, PRINT_MAX_COLUMNS, PRINT_MAX_IDS, PRINT_MAX_IDS_PER_COLUMN } from '../../../../core/domain/board-print';
import { plural } from '../../../components/text';

export const PRINT_ENTRY = 'Imprimer en colonnes…';
export const PRINT_TITLE = 'Imprimer en colonnes';
export const PRINT_INTRO = `Le tableau est imprimé dans un PDF en paysage : une colonne du tableau par colonne de la page, ${PRINT_COLUMNS_PER_TABLE} colonnes au plus par tableau imprimé. Chaque carte porte son numéro, son titre et son échéance.`;
/** Dites avant le clic, vraies (comparées par `t9-impression-api` et l'e2e). */
export const PRINT_PROMISES: readonly string[] = ['Les cartes masquées par le filtre ne sont pas imprimées.', 'Les cartes archivées ne sont pas imprimées.', 'Les colonnes repliées sont imprimées.'];
export const PRINT_SUBMIT = 'Choisir l’emplacement et imprimer';
export const PRINT_CLOSE = 'Fermer';
export const PRINT_CANCEL = 'Annuler';
export const PRINT_BUSY = 'Impression en cours…';
export const PRINT_DIALOG_TITLE = 'Imprimer le tableau en colonnes';
export const PRINT_FILE_TYPE = 'Document PDF (.pdf)';
export const PRINT_NO_CARD = 'Aucune carte à imprimer.';
export const PRINT_EXISTS = 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé. Choisissez un autre nom.';
export const PRINT_FAILED = 'Le tableau n’a pas pu être imprimé.';

/** Ce qui sera imprimé, tel que l'écran le montre à l'ouverture de la fenêtre. */
export const printHeadline = (cards: number, columns: number): string => `Seront imprimées : ${plural(cards, 'carte', 'cartes')} dans ${plural(columns, 'colonne', 'colonnes')}.`;
export const printHidden = (hidden: number): string => `${plural(hidden, 'carte est masquée', 'cartes sont masquées')} par le filtre : ${hidden > 1 ? 'elles ne sont pas imprimées' : 'elle n’est pas imprimée'}.`;
export const printTooBig = (columns: number, cards: number): string =>
  columns > PRINT_MAX_COLUMNS
    ? `Ce tableau compte ${columns} colonnes : on en imprime ${PRINT_MAX_COLUMNS} au plus.`
    : cards > PRINT_MAX_IDS
      ? `Ce tableau compte ${cards} cartes : on en imprime ${PRINT_MAX_IDS.toLocaleString('fr-FR')} au plus. Filtrez le tableau pour en imprimer moins.`
      : `Une colonne compte plus de ${PRINT_MAX_IDS_PER_COLUMN} cartes : on n’en imprime pas plus dans une colonne. Filtrez le tableau pour en imprimer moins.`;
export const printDone = (r: { cards: number; columns: number; tables: number; replaced: boolean; path: string }): string =>
  `Le PDF est écrit : ${r.path} — ${plural(r.cards, 'carte', 'cartes')} dans ${plural(r.columns, 'colonne', 'colonnes')}, ${plural(r.tables, 'tableau imprimé', 'tableaux imprimés')}${r.replaced ? ' ; fichier existant remplacé' : ''}.`;
