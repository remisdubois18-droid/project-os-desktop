/**
 * Impression d'un tableau en colonnes (T9c, UC-16 partiel) : règle pure qui construit le `PrintDocument` d'un tableau, sans toucher
 * à `print-html.ts`. Une colonne du tableau = une colonne de la page ; **cinq colonnes au plus par tableau imprimé** (les suivantes
 * dans un tableau sous le premier, titré « Colonnes 6 à 10 »…) ; une ligne = le rang des cartes dans leur colonne (cellule vide quand
 * la colonne est plus courte) ; une cellule = numéro, titre et échéance (écrite en date lisible, **jamais « aujourd'hui »** : le
 * document ne dépend pas du jour). Le titre du document est le nom du projet, le sous-titre le nom de la vue.
 *
 * Aucune base, aucun écran : les cartes sont déjà croisées avec ce que le compte lit (`documents.exportBoardPdf`). Les noms de
 * colonnes viennent de l'écran : nettoyés ici par `printColumnLabel`, **idempotent** (`f(f(x)) = f(x)`), et échappés par `printHtml`
 * (rien de ce que l'on imprime n'est cru comme du HTML).
 */
import type { PrintDocument, PrintTable } from '../documents/print-html';
import { cutColumnName } from './board';
import { isIsoDate } from './dates';

/** Colonnes du tableau imprimé au plus, par groupe (choix 9 de la fiche). */
export const PRINT_COLUMNS_PER_TABLE = 5;
/** Bornes de l'appel : colonnes, cartes par colonne, cartes en tout (le contrat de `documents.exportBoardPdf` les applique en entier). */
export const PRINT_MAX_COLUMNS = 30;
export const PRINT_MAX_IDS_PER_COLUMN = 500;
export const PRINT_MAX_IDS = 2000;

export interface PrintCard {
  /** Numéro lisible de la carte (ex. `A-12`). */
  ref: string;
  title: string;
  /** Échéance (`due`, sinon `date`) au format AAAA-MM-JJ ; `null` : aucune. */
  due: string | null;
}

export interface PrintColumn {
  label: string;
  cards: readonly PrintCard[];
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Caractères de contrôle (sauts de ligne compris) : jamais dans un nom de colonne imprimé. Règle commune (`text.ts`, CH-12), réexportée. */
import { CONTROL_CHARS, stripInvisibleChars } from './text';
export { CONTROL_CHARS } from './text';

/** Invisibles retirés (`stripInvisibleChars`, CH-12), espaces réduites, blancs rognés. */
const tidyLabel = (text: string): string => stripInvisibleChars(text).replace(/ {2,}/g, ' ').trim();

/**
 * Nom de colonne imprimé : contrôles changés en espace, invisibles retirés (emoji composés gardés), 60 signes au plus
 * (`cutColumnName`), jamais vide. Nettoyé encore après la coupe (B5, D-274) : une coupe qui laisse un ZWJ final ou un sélecteur
 * orphelin ne l'imprime pas. Idempotent.
 */
export function printColumnLabel(label: string): string {
  const cleaned = tidyLabel(label.replace(new RegExp(CONTROL_CHARS.source, 'g'), ' '));
  return tidyLabel(cutColumnName(cleaned)) || 'Sans nom';
}

/** « 12 novembre 2026 » ; `null` si la valeur n'est pas une date AAAA-MM-JJ valide. */
export function longDate(iso: string | null): string | null {
  if (iso === null || !isIsoDate(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`;
}

/** Texte d'une cellule : « A-12 · Titre » puis, s'il y en a une, « Échéance : 12 novembre 2026 ». */
export function cardCellText(card: PrintCard): string {
  const head = `${card.ref} · ${card.title}`;
  const due = longDate(card.due);
  return due ? `${head}\nÉchéance : ${due}` : head;
}

/** Titre d'un groupe : « Colonnes 1 à 5 » ; « Colonne 6 » quand le groupe n'en compte qu'une. */
export function groupHeading(first: number, last: number): string {
  return first === last ? `Colonne ${first}` : `Colonnes ${first} à ${last}`;
}

export interface BoardPrintInput {
  projectName: string;
  viewLabel: string;
  columns: readonly PrintColumn[];
  /** Mention de production, déjà formée par l'appelant (la date du jour y figure : jamais lue ici). */
  footer: string;
}

/** Le document imprimable d'un tableau : un tableau par groupe de cinq colonnes au plus. */
export function boardPrintDocument(input: BoardPrintInput): PrintDocument {
  const tables: PrintTable[] = [];
  for (let start = 0; start < input.columns.length; start += PRINT_COLUMNS_PER_TABLE) {
    const group = input.columns.slice(start, start + PRINT_COLUMNS_PER_TABLE);
    // Un groupe sans aucune carte garde une ligne de cellules vides : l'en-tête (les noms des colonnes) est imprimé, jamais « Aucune ligne ».
    const height = Math.max(1, ...group.map((c) => c.cards.length));
    const rows: string[][] = [];
    for (let r = 0; r < height; r++) rows.push(group.map((c) => (c.cards[r] ? cardCellText(c.cards[r]!) : '')));
    tables.push({ heading: groupHeading(start + 1, start + group.length), columns: group.map((c) => printColumnLabel(c.label)), rows });
  }
  return { title: input.projectName, subtitle: input.viewLabel, tables, footer: input.footer, orientation: 'landscape' };
}

/** Nombre de cartes de l'impression (pour la phrase du résultat). */
export function printedCardCount(columns: readonly PrintColumn[]): number {
  return columns.reduce((n, c) => n + c.cards.length, 0);
}
