/**
 * Bloc de cases d'une liste (D-1000 à D-1002, UC-16) : lire un tableau collé d'un tableur, écrire un bloc pour un tableur, répartir ce qui est
 * collé sur les cases choisies. Règles pures, sans écran ni méthode.
 */
import { csvCell, csvVerbatim, readCsvCell } from './csv';

/** Lignes changées d'un seul geste au plus. */
export const BLOCK_ROWS_MAX = 500;
/** Texte collé au plus. */
export const BLOCK_TEXT_MAX = 1_000_000;

/** Lit ce qu'un tableur met dans le presse-papiers : cases séparées par une tabulation, une case de plusieurs lignes entre guillemets. */
export function readTable(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  // Un guillemet n'ouvre une case protégée que s'il se referme au bout de la case ; sinon c'est un signe comme un autre.
  const quoted = /"((?:[^"]|"")*)"(?=\t|\r|\n|$)/y;
  const plain = /[^\t\r\n]*/y;
  for (;;) {
    quoted.lastIndex = at;
    const q = text[at] === '"' ? quoted.exec(text) : null;
    if (q) {
      row.push(readCsvCell(q[1]!.replace(/""/g, '"')));
      at = quoted.lastIndex;
    } else {
      plain.lastIndex = at;
      row.push(readCsvCell(plain.exec(text)![0]));
      at = plain.lastIndex;
    }
    if (text[at] === '\t') {
      at += 1;
      continue;
    }
    rows.push(row);
    row = [];
    if (at >= text.length) break;
    at += text[at] === '\r' && text[at + 1] === '\n' ? 2 : 1;
    // La dernière fin de ligne ne fait pas une ligne de plus.
    if (at >= text.length) break;
  }
  return rows;
}

/**
 * Écrit un bloc pour un tableur. Un texte qui passerait pour une formule est protégé, un nombre ne l'est pas. Une dernière ligne faite d'une seule
 * case vide garde sa fin de ligne : sans elle, `readTable` et un tableur la perdent, et la case où elle devait aller garde son ancienne valeur (D-1324).
 */
export function writeTable(rows: readonly (readonly string[])[]): string {
  const lines = rows.map((r) => r.map((c) => csvCell(/^-?\d[\d\s.,]*$/.test(c) ? csvVerbatim(c) : c, '\t')).join('\t'));
  return lines.join('\r\n') + (lines.at(-1) === '' ? '\r\n' : '');
}

/** Plusieurs cases, et non un simple texte ? */
export const isTable = (text: string): boolean => /[\t\r\n]/.test(text.replace(/(\r\n|\r|\n)$/, ''));

export interface Spread {
  /** Lignes et colonnes que le collage recouvre, à partir de la première case choisie. */
  rows: number;
  cols: number;
  /** Lignes et colonnes collées qui n'ont pas de place dans la liste. */
  lostRows: number;
  lostCols: number;
  /** Texte de la case à cette place ; `undefined` : la ligne collée est plus courte, rien ne va dans cette case. */
  at(row: number, col: number): string | undefined;
}

/**
 * Répartit un tableau collé comme un tableur : une valeur, ou un bloc qui tient un nombre entier de fois dans les cases choisies, les remplit
 * toutes ; sinon le tableau garde sa taille. `room` : cases qui restent dans la liste à partir de la première case choisie.
 */
export function spread(table: readonly (readonly string[])[], chosen: { rows: number; cols: number }, room: { rows: number; cols: number }): Spread {
  const height = table.length;
  const width = table.reduce((most, r) => Math.max(most, r.length), 1);
  const times = (all: number, one: number) => (all > one && all % one === 0 ? all : one);
  const wanted = { rows: times(chosen.rows, height), cols: times(chosen.cols, width) };
  const rows = Math.min(wanted.rows, room.rows);
  const cols = Math.min(wanted.cols, room.cols);
  return { rows, cols, lostRows: wanted.rows - rows, lostCols: wanted.cols - cols, at: (r, c) => table[r % height]?.[c % width] };
}
