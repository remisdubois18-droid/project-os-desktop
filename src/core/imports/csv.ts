/**
 * Lecture CSV (UC-06) : séparateurs `;`, `,` et tabulation, champs entre guillemets (guillemets doublés, séparateurs
 * et retours à la ligne dans les champs), fins de ligne Windows, Unix ou Mac, lignes vides ignorées et comptées.
 * Chaque enregistrement garde le numéro de sa première ligne physique, pour des erreurs localisables.
 */
import type { DayHalves } from '../domain/day-halves';
import type { TaskScheduling } from '../domain/task-constraint';
import type { PlanningTaskLinks } from './planning-links';
import type { PlanningMark } from './planning-marks';
import type { PlanningItemOrigin } from './planning-return';
import type { TaskPeople } from './several-people';
import { plural } from '../domain/text';
import type { ImportDelimiter } from '../contracts/api/imports';
import { PosError } from '../contracts/errors';

export interface CsvRecord {
  /** Numéro de la première ligne physique de l'enregistrement (1 = première ligne du fichier). */
  line: number;
  cells: string[];
  /** Classeur : colonnes où un nombre à deux lectures (« 1.500 ») est écrit en texte (D-1317) ; absent s'il n'y en a pas. */
  doubtful?: number[];
  /**
   * Avec l'option `raw` seulement : texte exact de l'enregistrement (guillemets, espaces et fins de ligne internes
   * compris) et fin de ligne qui le termine (`''` en fin de fichier), pour réécrire tel quel un enregistrement
   * inchangé (revue de la relance 1 de J, NOUVEAU-J-4).
   */
  raw?: string;
  end?: string;
}

export interface CsvIssue {
  line: number;
  message: string;
}

export interface CsvParseResult {
  records: CsvRecord[];
  issues: CsvIssue[];
  /** Avec l'option `maxRecords` seulement : la lecture s'est arrêtée à la borne alors que du texte restait (EC-58). */
  truncated?: true;
  /**
   * Avec `truncated` : seules des lignes sans valeur suivent la coupe ; l'appelant peut alors lire le tableau comme
   * complet. Feuille XLSX (`readSheet` avec `maxRows` : lignes mises en forme, cellules vides stylées, MC19-R-1) ou CSV
   * (`parseCsv` avec `maxRecords` : blancs, séparateurs, fins de ligne, champs entre guillemets blancs, MC20-R-1).
   */
  blankTail?: true;
}

export const DELIMITER_LABELS: Record<ImportDelimiter, string> = { ';': 'point-virgule', ',': 'virgule', '\t': 'tabulation' };

/** Caractère blanc au sens de `String.prototype.trim` (mêmes classes WhiteSpace et LineTerminator que `\s`). */
const BLANK_CHAR = /\s/;

/**
 * Cellules d'un enregistrement en lecture bornée (MC18-M-5, décision de la coordination) : une ligne CSV de 10 Mo de
 * séparateurs était lue en entier (10 485 761 cellules, pic de 417 Mo) et donnait un fichier sans en-tête. 20 000 : au-dessus
 * des tableurs courants (16 384 colonnes pour Excel et LibreOffice, 18 278 pour Google Sheets), et au-dessus des 16 001
 * colonnes de l'essai d'EC-58, dont le refus garde son message (« compte 16 001 colonnes : la limite est de 500 »).
 * Choix réversible, à revoir.
 */
export const CSV_MAX_RECORD_CELLS = 20_000;

/**
 * Cellules d'un enregistrement pour tout autre appel (revue IMP-2, choix de la coordination) : la lecture MPX de l'import
 * et des documents passe par `parseCsv` sans `maxRecords`, et ses propres bornes (`maxFields`, `maxCells`) ne
 * s'appliquent qu'après la lecture de tous les enregistrements (un `.csv` commençant par « MPX, » suivi de 10 Mo de
 * virgules coûtait 532 Mo à l'import). 100 000 : au-dessus des 30 001 champs voulus par MC14-R-1 ; la détection du
 * séparateur ne lit que 64 Kio (au plus 65 537 cellules) et n'atteint jamais la borne. Choix réversible, à revoir.
 */
export const CSV_MAX_RECORD_CELLS_WIDE = 100_000;

/**
 * Cellules cumulées en lecture non bornée (revue CH-60, constat « CSV lignes larges ») : `parseCsv` bornait chaque
 * enregistrement (`CSV_MAX_RECORD_CELLS*`) et le nombre d'enregistrements (`maxRecords`), mais pas leur produit — 524
 * lignes de 20 000 cellules coûtaient environ 145 Mo, lus en entier par la lecture MPX. 5 000 000 : la borne du
 * tableau lu (`TABLE_MAX_CELLS`), au-delà de laquelle le tableau est de toute façon refusé ; lire davantage de
 * cellules ne servirait à rien. Ne s'applique qu'aux lectures qui ne demandent ni `maxRecords` ni `maxTotalCells`
 * (MPX borne le sien explicitement) ; la détection du séparateur lit 64 Kio au plus et n'atteint jamais la borne.
 * Choix réversible, à revoir.
 */
export const CSV_MAX_TOTAL_CELLS = 5_000_000;

/** Refus d'un enregistrement de plus de `max` cellules : numéro de ligne, séparateur et limite, aucun contenu du fichier. */
const recordTooWide = (line: number, delimiter: ImportDelimiter, max: number): PosError =>
  new PosError(
    'VALIDATION',
    `La ligne ${line} compte plus de ${formatCount(max)} valeurs (séparateur : ${DELIMITER_LABELS[delimiter]}) : la limite est de ${formatCount(max)} par ligne. Vérifiez le séparateur ; sinon, retirez les valeurs ou séparateurs en trop.`,
    { line, maxRecordCells: max },
  );

/** Refus d'un texte de plus de `max` cellules au total (lecture non bornée) : ligne où la lecture s'arrête, aucun contenu. */
const fileTooWide = (line: number, delimiter: ImportDelimiter, max: number): PosError =>
  new PosError(
    'VALIDATION',
    `Le fichier compte plus de ${formatCount(max)} valeurs au total (séparateur : ${DELIMITER_LABELS[delimiter]}, atteint à la ligne ${formatCount(line)}) : il est trop grand pour être lu en entier. Découpez-le en plusieurs fichiers.`,
    { line, maxTotalCells: max },
  );

/**
 * Analyse complète du texte avec le séparateur donné ; `raw` : garde aussi le texte exact de chaque enregistrement.
 * Un seul passage, en temps linéaire quel que soit le contenu (EC-57 : plus de relecture du champ à chaque guillemet).
 * Un champ est repris du texte par tranches (`slice`), jamais caractère par caractère (revue IMP-7 : un champ de 10 Mo
 * coûtait 390 Mo) ; la partie entre guillemets est décodée une fois, à sa fin (guillemets doublés, fins de ligne CR et
 * CRLF rendues LF).
 * `maxRecords` (EC-58) : la lecture s'arrête après ce nombre d'enregistrements (lignes vides comprises) ; s'il reste du
 * texte, le résultat porte `truncated` et l'appelant le refuse ou l'annonce, jamais en silence.
 * `maxRecordCells` (MC18-M-5) : un enregistrement de plus de cellules est refusé (`VALIDATION`) dès le séparateur qui
 * dépasse la borne, sans lire la suite de la ligne. Toujours une borne par défaut : `CSV_MAX_RECORD_CELLS` en lecture
 * bornée (`maxRecords` donné : import et connecteurs), `CSV_MAX_RECORD_CELLS_WIDE` sinon (lecture MPX, détection du
 * séparateur) ; seul un `maxRecordCells` explicite la change ou la lève (`Infinity`).
 * `maxTotalCells` (CH-60) : cellules cumulées de tous les enregistrements lus ; la lecture s'arrête à la borne et le
 * résultat porte `truncated` (et `blankTail` si le reste du texte est sans valeur). Sans `maxTotalCells` ni
 * `maxRecords`, la borne par défaut `CSV_MAX_TOTAL_CELLS` s'applique et son dépassement est refusé (`VALIDATION`),
 * jamais tronqué en silence — l'appelant d'une lecture non bornée n'a aucun signal à consommer.
 */
export function parseCsv(
  text: string,
  delimiter: ImportDelimiter,
  opts: { raw?: boolean; maxRecords?: number; maxRecordCells?: number; maxTotalCells?: number } = {},
): CsvParseResult {
  const maxCells = opts.maxRecordCells ?? (opts.maxRecords !== undefined ? CSV_MAX_RECORD_CELLS : CSV_MAX_RECORD_CELLS_WIDE);
  const maxTotal = opts.maxTotalCells ?? (opts.maxRecords === undefined ? CSV_MAX_TOTAL_CELLS : Number.POSITIVE_INFINITY);
  const records: CsvRecord[] = [];
  const issues: CsvIssue[] = [];
  let total = 0; // cellules des enregistrements déjà lus
  let cells: string[] = [];
  let from = 0; // début du texte du champ courant non encore repris (après le guillemet fermant, s'il y en a un)
  let head = ''; // partie entre guillemets du champ courant, décodée
  let qStart = 0; // début de la partie entre guillemets
  let qDoubled = false; // la partie entre guillemets contient un guillemet doublé
  let qCr = false; // la partie entre guillemets contient un CR (seul ou suivi de LF)
  let blank = true; // le champ courant ne contient que des blancs (équivaut à `cell.trim() === ''`)
  let quoted = false; // à l'intérieur d'un champ entre guillemets
  let wasQuoted = false; // le champ courant a commencé par un guillemet
  let line = 1;
  let recordLine = 1;
  let quoteLine = 1;
  let i = 0;
  let recordStart = 0;
  const n = text.length;

  /**
   * Partie entre guillemets, de `qStart` à `end` : guillemet doublé → un guillemet ; CRLF, puis CR seul → LF. Découpe par
   * chaîne (`split`/`join`), 4 à 5 fois plus rapide qu'une expression régulière sur des millions de fins de ligne.
   */
  const quotedPart = (end: number): string => {
    let s = text.slice(qStart, end);
    if (qDoubled) s = s.split('""').join('"');
    if (qCr) {
      s = s.split('\r\n').join('\n');
      if (s.includes('\r')) s = s.split('\r').join('\n');
    }
    return s;
  };
  const endCell = () => {
    // Champ entre guillemets : sa partie décodée, puis le texte après le guillemet fermant (ex. `"abc"def`), conservé tel
    // quel comme le font les tableurs ; sinon le texte du champ.
    cells.push(wasQuoted ? head + text.slice(from, i) : text.slice(from, i));
    head = '';
    blank = true;
    wasQuoted = false;
  };
  const endRecord = (end: string) => {
    endCell();
    records.push(opts.raw ? { line: recordLine, cells, raw: text.slice(recordStart, i), end } : { line: recordLine, cells });
    total += cells.length;
    cells = [];
  };

  while (i < n) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          qDoubled = true;
          blank = false;
          i += 2;
          continue;
        }
        head = quotedPart(i);
        quoted = false;
        i++;
        from = i;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        // Retour à la ligne dans un champ : conservé sous la forme \n (décodé à la fin de la partie entre guillemets).
        if (ch === '\r') qCr = true;
        i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
        line++;
        continue;
      }
      if (blank && !BLANK_CHAR.test(ch)) blank = false;
      i++;
      continue;
    }
    if (ch === '"' && !wasQuoted && blank) {
      // Guillemet ouvrant (éventuellement précédé d'espaces, ignorés).
      quoted = true;
      wasQuoted = true;
      quoteLine = line;
      qStart = i + 1;
      qDoubled = false;
      qCr = false;
      blank = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      endCell();
      // Une cellule suit toujours un séparateur : `maxCells` cellules finies, l'enregistrement en compte plus.
      if (cells.length >= maxCells) throw recordTooWide(recordLine, delimiter, maxCells);
      i++;
      from = i;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      const end = ch === '\r' && text[i + 1] === '\n' ? '\r\n' : ch;
      endRecord(end);
      i += end.length;
      from = i;
      recordStart = i;
      line++;
      recordLine = line;
      if (opts.maxRecords !== undefined && records.length >= opts.maxRecords && i < n) {
        return { records, issues, truncated: true, ...(blankRest(text, i, delimiter) ? { blankTail: true as const } : {}) };
      }
      // Borne cumulée : explicite → lecture arrêtée signalée (`truncated`) ; défaut de la lecture non bornée → refus.
      if (total >= maxTotal && i < n) {
        if (opts.maxTotalCells !== undefined) {
          return { records, issues, truncated: true, ...(blankRest(text, i, delimiter) ? { blankTail: true as const } : {}) };
        }
        throw fileTooWide(recordLine, delimiter, maxTotal);
      }
      continue;
    }
    if (blank && !BLANK_CHAR.test(ch)) blank = false;
    i++;
  }
  if (quoted) {
    issues.push({ line: quoteLine, message: `Guillemet ouvert à la ligne ${quoteLine} et jamais refermé : la fin du fichier a été lue comme une seule valeur.` });
    head = quotedPart(n);
    from = n;
  }
  if (from < n || cells.length > 0 || wasQuoted) endRecord('');
  return { records, issues };
}

/**
 * Reste du texte, après une coupe de `parseCsv` (début d'enregistrement), sans aucune valeur : seulement des blancs, des
 * séparateurs, des fins de ligne (CR, LF, CRLF) et des champs entre guillemets blancs (MC20-R-1). Mêmes règles que la
 * lecture : un guillemet doublé (valeur `"`), un caractère non blanc après un guillemet fermant ou un guillemet jamais
 * refermé comptent comme une valeur. Un seul passage, arrêté à la première valeur ; rien n'est gardé en mémoire.
 */
function blankRest(text: string, from: number, delimiter: ImportDelimiter): boolean {
  let quoted = false; // à l'intérieur d'un champ entre guillemets
  let closed = false; // le champ courant a été fermé par un guillemet
  for (let i = from; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        // Fermant, ou premier d'un guillemet doublé : le second suit alors un guillemet fermant, c'est une valeur.
        quoted = false;
        closed = true;
      } else if (!BLANK_CHAR.test(ch)) return false;
      continue;
    }
    if (ch === delimiter || ch === '\r' || ch === '\n') {
      closed = false;
      continue;
    }
    if (ch === '"' && !closed) {
      quoted = true;
      continue;
    }
    if (!BLANK_CHAR.test(ch)) return false;
  }
  return !quoted;
}

/** Enregistrement vide : aucune cellule non blanche. */
export function isBlankRecord(r: CsvRecord): boolean {
  return r.cells.every((c) => c.trim() === '');
}

/** Première ligne « sep=; » : elle dit le séparateur à Excel, et n'est pas une ligne du tableau (D-1404). */
const SEPARATOR_LINE = /^"?sep=([^\r\n"])"?[;,\t ]*(?:\r\n?|\n|$)/i;
/** Vrai pour cette ligne, quel que soit le séparateur avec lequel elle a été lue (« sep=; » lu avec « ; » : « sep= » puis des cases vides). */
export const isSeparatorLine = (r: CsvRecord): boolean => r.line === 1 && /^sep=[^\s]?$/i.test(r.cells[0]!.trim()) && r.cells.slice(1).every((c) => c.trim() === '');

/**
 * Détecte le séparateur, celui que la première ligne « sep=; » annonce, sinon sur les premiers enregistrements : celui qui donne le plus souvent le même nombre de
 * colonnes (au moins deux). À égalité : point-virgule, puis tabulation, puis virgule (usage français).
 */
export function detectDelimiter(text: string): { delimiter: ImportDelimiter; confident: boolean } {
  const said = SEPARATOR_LINE.exec(text);
  if (said && said[1]! in DELIMITER_LABELS) return { delimiter: said[1] as ImportDelimiter, confident: true };
  const start = said?.[0].length ?? 0;
  const sample = text.slice(start, start + 64 * 1024);
  let best: { delimiter: ImportDelimiter; score: number; width: number } | null = null;
  for (const d of [';', '\t', ','] as ImportDelimiter[]) {
    const recs = parseCsv(sample, d).records.filter((r) => !isBlankRecord(r)).slice(0, 30);
    if (recs.length === 0) continue;
    const widths = new Map<number, number>();
    for (const r of recs) widths.set(r.cells.length, (widths.get(r.cells.length) ?? 0) + 1);
    const [width, count] = [...widths.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]!;
    if (width < 2) continue;
    const score = count / recs.length;
    if (!best || score > best.score || (score === best.score && width > best.width && best.delimiter !== ';')) best = { delimiter: d, score, width };
  }
  return best ? { delimiter: best.delimiter, confident: best.score >= 0.8 } : { delimiter: ';', confident: false };
}

export interface CsvTable {
  headers: string[];
  headerLine: number;
  rows: { line: number; cells: string[]; issue: string | null; doubtful?: number[] }[];
  emptyLines: number;
  issues: CsvIssue[];
  /** Lecture arrêtée à la borne `maxRecords` alors que du texte restait (EC-58) : le tableau est incomplet. */
  truncated?: true;
  /**
   * D-424 (DATA-N08) : table des tâches d'un planning (XML de projet, MPX, `.mpp`) : identifiant et prédécesseurs de chaque
   * ligne, dans l'ordre de `rows` ; absent pour tout autre tableau. Lu par l'import quand `keepLinks` est vrai.
   */
  planningLinks?: PlanningTaskLinks[];
  /** D-559 : contrainte et date limite de chaque ligne, dans l'ordre de `rows` (XML de projet seulement). */
  planningScheduling?: (TaskScheduling | null)[];
  /** D-559 : élément de Project OS d'où vient chaque ligne, dans l'ordre de `rows` (planning exporté par Project OS seulement). */
  planningOrigins?: (PlanningItemOrigin | null)[];
  /** D-1236 : jalon, tâche désactivée ou demi-journées de chaque ligne, dans l'ordre de `rows` (planning seulement) ; absent : rien à dire. */
  planningMarks?: (PlanningMark | null)[];
  /** D-1368 : demi-journées que disent les heures de chaque ligne, dans l'ordre de `rows` ; `null` : le fichier ne les donne pas. */
  planningHalves?: (DayHalves | null)[];
  /** D-1525 : personnes de chaque ligne et leur part, dans l'ordre de `rows` ; `column` : la colonne des ressources (planning seulement). */
  planningPeople?: { column: number; tasks: (TaskPeople | null)[] };
  /** D-424 (relecture) : phrase dite dans le bilan des liens quand la table n'en porte aucun (MPX sans colonne de prédécesseurs). */
  planningLinksNote?: string;
  /** Fichier CSV : un nombre y est un texte, dont le séparateur peut être un décimal ou un séparateur de milliers (D-656). */
  typedAsText?: true;
}

/**
 * Bornes d'un tableau lu (EC-58) : chaque ligne est complétée à la largeur de l'en-tête, la mémoire croît donc comme
 * lignes × colonnes. Au-delà, le fichier est refusé avec un message, avant toute complétion (un CSV de 128 Ko pouvait
 * épuiser la mémoire du processus principal). 500 colonnes : la limite des correspondances du contrat d'import
 * (`imports.preview`, `mapping` au plus 500, MC16-EC58-4) ; 5 000 000 de cellules : 10 000 lignes de 500 colonnes.
 */
export const TABLE_MAX_COLUMNS = 500;
export const TABLE_MAX_CELLS = 5_000_000;

/**
 * Nombre lisible dans un message (« 16 001 », « 5 000 000 ») : espace fine insécable (U+202F) entre les milliers, sans
 * dépendre des données de langue du moteur ; même écriture pour les refus de l'import (MC17-EC58-6, MC18-COORD-4).
 */
export const formatCount = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');

/**
 * Tableau : première ligne non vide = en-têtes (vides → « Colonne N », doublons numérotés jusqu'à un nom libre),
 * lignes suivantes complétées à la largeur des en-têtes. Une ligne plus large que l'en-tête dont les cellules en trop
 * ne sont pas vides est signalée (valeurs non attribuables à une colonne), jamais tronquée en silence. Un tableau
 * au-delà de `TABLE_MAX_COLUMNS` colonnes ou de `TABLE_MAX_CELLS` cellules est refusé (`VALIDATION`).
 */
export function readTable(text: string, delimiter: ImportDelimiter, opts: { maxRecords?: number } = {}): CsvTable {
  return tableFromRecords(parseCsv(text, delimiter, opts));
}

/** Tableau à partir d'enregistrements déjà lus (CSV ou feuille de classeur). */
export function tableFromRecords(parsed: CsvParseResult): CsvTable {
  let emptyLines = 0;
  let header: CsvRecord | null = null;
  const rows: CsvTable['rows'] = [];
  for (const r of parsed.records) {
    if (isBlankRecord(r)) {
      emptyLines++;
      continue;
    }
    if (isSeparatorLine(r)) continue;
    if (!header) {
      header = r;
      continue;
    }
    rows.push({ line: r.line, cells: r.cells, issue: null, ...(r.doubtful ? { doubtful: r.doubtful } : {}) });
  }
  const truncated = parsed.truncated ? { truncated: true as const } : {};
  if (!header) return { headers: [], headerLine: 0, rows: [], emptyLines, issues: parsed.issues, ...truncated };
  // Les colonnes vides en fin d'en-tête (séparateur final) ne comptent pas.
  const rawHeaders = header.cells.map((h) => h.trim());
  while (rawHeaders.length > 1 && rawHeaders[rawHeaders.length - 1] === '') rawHeaders.pop();
  if (rawHeaders.length > TABLE_MAX_COLUMNS) {
    throw new PosError('VALIDATION', `La ligne d’en-tête (ligne ${header.line}) compte ${formatCount(rawHeaders.length)} colonnes : la limite est de ${formatCount(TABLE_MAX_COLUMNS)}. Pour un fichier CSV, vérifiez le séparateur ; sinon, retirez les colonnes inutiles.`);
  }
  if (rawHeaders.length * rows.length > TABLE_MAX_CELLS) {
    throw new PosError('VALIDATION', `Le fichier compte ${formatCount(rows.length)} lignes de ${formatCount(rawHeaders.length)} colonnes, soit plus de ${formatCount(TABLE_MAX_CELLS)} cellules : il est trop grand pour être lu. Découpez-le en plusieurs fichiers.`);
  }
  // Doublons numérotés sans casse jusqu'à un nom libre : « a;a;a (2) » donne « a », « a (2) », « a (2) (2) ».
  const used = new Set<string>();
  const nextNumber = new Map<string, number>();
  const headers = rawHeaders.map((h, i) => {
    const base = h || `Colonne ${i + 1}`;
    const k = base.toLowerCase();
    let name = base;
    let n = nextNumber.get(k) ?? 1;
    while (used.has(name.toLowerCase())) {
      n++;
      name = `${base} (${n})`;
    }
    nextNumber.set(k, n);
    used.add(name.toLowerCase());
    return name;
  });
  for (const r of rows) {
    const extra = r.cells.slice(headers.length).filter((c) => c.trim() !== '');
    if (extra.length) {
      r.issue = `Ligne ${r.line} : ${r.cells.length} valeurs pour ${headers.length} colonnes ; ${plural(extra.length, 'valeur', 'valeurs')} hors colonne : ${extra.map((c) => `« ${c.trim()} »`).join(', ')}.`;
    }
    r.cells = headers.map((_, i) => r.cells[i] ?? '');
  }
  return { headers, headerLine: header.line, rows, emptyLines, issues: parsed.issues, ...truncated };
}
