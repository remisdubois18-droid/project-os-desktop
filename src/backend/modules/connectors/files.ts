/**
 * Fichiers d'échange des connecteurs (UC-39) : lecture (réutilise le décodage et la lecture CSV et XLSX de l'import,
 * `core/imports`), écriture sûre (fichier temporaire, contrôle que le fichier n'a pas changé depuis l'analyse, copie de
 * la version précédente dans l'espace, renommage), messages lisibles en cas de fichier verrouillé ou protégé.
 * Classeur XLSX (écart EC-30) : une seule feuille est synchronisée ; seules ses cellules synchronisées changent
 * (`core/connectors/xlsx-sheet.ts`), toutes les autres parties du classeur sont reprises avec un contenu identique.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { CONNECTOR_DEFAULT_SHEET, CONNECTOR_MAX_BYTES, CONNECTOR_MAX_ROWS } from '../../../core/contracts/api/connectors';
import { IMPORT_MAX_XLSX_PART_BYTES, type ImportDelimiter } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { CsvVerbatim, readCsvCell } from '../../../core/domain/csv';
import { slugify } from '../../../core/domain/text';
import { countText, editSheetXml, headerStart, minimalWorkbook, requestRecalcOnLoad, sheetHasFormula, type SheetPart, type SheetTable, type XlsxSheetEdits } from '../../../core/connectors';
import { MAX_SHEET_CELLS, countSheetRows, dateStyles, decodeBytes, detectDelimiter, hasNulBytes, encodeWindows1252, normalizeLabel, parseCsv, readSheet, sharedStrings, sheetRowsBefore, tableFromRecords, workbookSheets, type DecodedText } from '../../../core/imports';
import { writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';
import { removeWhatCan } from '../../util/private-dir';
import { ZipReader, ZipWriter } from '../../util/zip';

/** Formats du tableur d'échange, selon l'extension du fichier. */
export type ExchangeFormat = 'csv' | 'xlsx';

/** Nom de la feuille d'un nouveau classeur d'échange, sans feuille choisie (contrat). */
export const DEFAULT_SHEET_NAME = CONNECTOR_DEFAULT_SHEET;

/** Classeur XLSX lu : octets d'origine (toutes les parties reprises à la réécriture) et feuille synchronisée. */
export interface ExchangeWorkbook {
  bytes: Uint8Array;
  sheets: string[];
  sheet: string;
  /** Partie de la feuille dans l'archive (ex. `xl/worksheets/sheet1.xml`). */
  sheetPath: string;
  /** Styles de cellule au format date, système de dates : une date écrite dans une cellule datée reste une date. */
  dates: Set<number>;
  date1904: boolean;
  /** Feuille coupée à la borne, lignes restantes sans valeur (MC19-M-5) : lue comme complète, réécriture refusée. */
  blankTail?: true;
  /** Coupe due à la borne de cellules rendues (MC21-M-1, MC22-M-1) : cellule où elle est atteinte (`''` : inconnue). */
  cellLimitAt?: string;
}

export interface ExchangeFile {
  format: ExchangeFormat;
  /** Classeur XLSX ; `null` pour un CSV (les champs d'encodage ci-dessous ne concernent que le CSV). */
  workbook: ExchangeWorkbook | null;
  /** Tableau (logique de l'import) et enregistrements bruts, pour réécrire à l'identique ce qui ne change pas. */
  table: SheetTable;
  sha256: string;
  size: number;
  delimiter: ImportDelimiter;
  /** Encodage, BOM et fins de ligne d'origine, conservés à la réécriture si possible. */
  encoding: DecodedText['encoding'];
  bom: boolean;
  /** Fichier entièrement ASCII : son encodage réel n'est pas connu (UTF-8 et Windows-1252 s'y confondent). */
  ascii: boolean;
  eol: '\r\n' | '\n' | '\r';
}

/** Octets d'un fichier existant, `null` s'il n'existe pas. */
export function readBytes(path: string): Uint8Array | null {
  let size: number;
  try {
    const st = statSync(path);
    if (!st.isFile()) throw new PosError('VALIDATION', `« ${path} » n’est pas un fichier.`);
    size = st.size;
  } catch (e) {
    if (PosError.is(e)) throw e;
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new PosError('NOT_FOUND', `Fichier illisible : ${path}`, { message: e instanceof Error ? e.message : String(e) });
  }
  if (size > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${CONNECTOR_MAX_BYTES / 1024 / 1024} Mo pour un connecteur.`);
  try {
    return new Uint8Array(readFileSync(path));
  } catch (e) {
    throw new PosError('CONFLICT', lockedMessage(path, e, 'lu'), { message: e instanceof Error ? e.message : String(e) });
  }
}

/** Refus d'un autre format que CSV ou XLSX, identique à la création d'une connexion et à la lecture. */
export const EXCHANGE_FORMAT_MESSAGE =
  'Le tableur d’échange est un fichier CSV ou un classeur Excel (.xlsx) : enregistrez la feuille dans l’un de ces formats depuis votre tableur, puis choisissez ce fichier.';

/** Format d'un fichier d'échange selon son extension, `null` s'il n'est pas pris en charge. */
export function exchangeFormat(path: string): ExchangeFormat | null {
  const ext = extname(path).toLowerCase();
  return ext === '.csv' ? 'csv' : ext === '.xlsx' ? 'xlsx' : null;
}

/**
 * Borne de lecture d'un tableur d'échange (EC-58, MC18-M-2), liée à la limite de la synchronisation
 * (`CONNECTOR_MAX_ROWS`, 5 000 lignes de données) comme l'import : 2 × (5 000 + 1) = 10 002 enregistrements, lignes
 * vides et titre compris. Au-delà, le fichier est refusé avant toute analyse complète : CSV, lecture arrêtée à la borne ;
 * classeur, texte de la feuille coupé avant l'analyse XML (`readSheet(…, { maxRows })`, MC18-M-1 ; commentaires,
 * sections CDATA et instructions sautés par la coupe, MC19-M-1). Le fichier lui-même est lu (au plus 10 Mo, décompressé
 * au plus 256 Mo), jamais analysé en entier ni modifié — sauf feuille malformée (DTD, section non refermée), analysée
 * puis refusée par l'analyseur XML (MC19-M-2). **Feuille petite** (MC20-M-1, choix de la coordination) : partie de la
 * feuille d'au plus 8 Mio décompressés et d'au plus 100 000 lignes (`countSheetRows` : enfants directs de `sheetData`
 * de nom local `row`, comptés sur le texte sans analyse — même règle que la lecture complète, IMP-9) : lue en
 * entier, sans coupe, et synchronisée normalement (lignes seulement mises en forme comprises). Au-delà, coupe : classeur
 * coupé dont aucune ligne restante ne porte de valeur (`blankTail`, MC19-M-5) : lu comme complet, mais sa réécriture
 * est refusée (elle analyserait toute la feuille) et présentée dans le plan (`truncatedSheetProblem`, MC20-M-2).
 * S'y ajoutent les bornes de la lecture commune : 500 colonnes
 * (`TABLE_MAX_COLUMNS`), 5 000 000 de cellules (`TABLE_MAX_CELLS`) et 2 000 000 de cellules rendues par feuille de
 * classeur. Choix réversibles, à revoir.
 */
export const EXCHANGE_MAX_RECORDS = 2 * (CONNECTOR_MAX_ROWS + 1);

/**
 * Feuille lue en entier sans coupe (MC20-M-1) : taille décompressée de la partie (proposition de la coordination) et
 * nombre de lignes (enfants directs de `sheetData` de nom local `row`). La seconde borne est ajoutée par M : 8 Mio de
 * `<row/>` font 1,4 million de lignes, dont la
 * lecture entière coûte environ un demi-gigaoctet (494 Mo mesurés par la revue MC21, MC21-M-3) ; 100 000 lignes vides en
 * coûtent quelques dizaines de Mo. Une feuille petite qui dépasse la borne de cellules rendues est lue coupée (MC21-M-1).
 * Choix réversible, à revoir.
 */
export const EXCHANGE_FULL_SHEET_BYTES = 8 * 1024 * 1024;
export const EXCHANGE_FULL_SHEET_ROWS = 100_000;

/** Refus de la lecture commune au-delà de `MAX_SHEET_CELLS` cellules rendues (`readSheet`). */
const cellLimitOf = (e: unknown): { line: number; cell: string | null } | null => {
  // Reconnue par ses détails (`maxCells`), pas par le texte du message (MC22-M-4).
  const d = PosError.is(e) && e.code === 'VALIDATION' ? (e.details as { line?: unknown; cell?: unknown; maxCells?: unknown } | undefined) : undefined;
  return d && typeof d.maxCells === 'number' && typeof d.line === 'number' ? { line: d.line, cell: typeof d.cell === 'string' ? d.cell : null } : null;
};

/**
 * Colonnes attendues retrouvées sans correspondance exacte (MC17-EC58-7, MC16-EC58-2) : la lecture associe une colonne
 * enregistrée par nom normalisé quand l'exact manque — « STATUT (2) » est alors lu sur « statut (2) » si la
 * numérotation des doublons a renommé l'en-tête littéral (« STATUT (2) » devenu « STATUT (2) (2) »). Une autre colonne
 * serait lue et écrite à sa place sans rien dire : signalé comme un problème du tableau (bloquant dans le plan), pour
 * que l'utilisateur corrige l'en-tête ou l'association plutôt que de basculer en silence.
 */
function approximateColumnIssues(headers: string[], expected: string[], headerLine: number) {
  const issues: { line: number; message: string }[] = [];
  const announced = new Set<string>();
  for (const column of expected) {
    const k = normalizeLabel(column);
    if (k === '' || announced.has(k)) continue;
    announced.add(k);
    // Même règle que la résolution de `columnIndex` : exact d'abord, nom normalisé ensuite (premier en-tête qui rend la clé).
    if (headers.includes(column)) continue;
    const found = headers.find((h) => normalizeLabel(h) === k);
    if (found !== undefined) {
      issues.push({
        line: headerLine,
        message: `La colonne « ${column} » est absente du fichier sous ce nom exact ; elle est rapprochée de « ${found} » (casse ou accents près). Corrigez l’en-tête du fichier ou l’association de la connexion : sans cela, une autre colonne serait lue et écrite à sa place.`,
      });
    }
  }
  return issues;
}

/** Réécriture refusée d'une feuille coupée à fin vide (MC19-M-5, MC20-M-1) : texte du problème présenté dans le plan. */
export function truncatedSheetProblem(wb: Pick<ExchangeWorkbook, 'sheet' | 'cellLimitAt'>): string {
  // Cause exacte (MC22-M-1) : borne de cellules rendues (cellule mise en forme loin à droite) ou taille de la feuille.
  if (wb.cellLimitAt !== undefined) {
    const at = wb.cellLimitAt ? ` (atteinte à la cellule ${wb.cellLimitAt})` : '';
    return `La feuille « ${wb.sheet} » est trop grande pour être réécrite : sa lecture entière dépasserait ${countText(MAX_SHEET_CELLS)} cellules${at}, à cause de cellules mises en forme loin à droite sur des lignes vides. Elle est lue, mais Project OS ne la réécrit pas (il faudrait analyser toute la feuille). Retirez la mise en forme des colonnes et des lignes vides inutiles. Rien n’a été modifié.`;
  }
  return `La feuille « ${wb.sheet} » est trop grande pour être réécrite (plus de ${countText(EXCHANGE_MAX_RECORDS)} lignes écrites, vides ou seulement mises en forme, et plus de ${countText(EXCHANGE_FULL_SHEET_ROWS)} lignes ou 8 Mio une fois décompressée) : elle est lue, mais Project OS ne la réécrit pas (il faudrait analyser toute la feuille). Supprimez les lignes vides inutiles au bas de la feuille. Rien n’a été modifié.`;
}

const tooManyRecords = (format: ExchangeFormat) =>
  new PosError(
    'VALIDATION',
    format === 'xlsx'
      ? `La feuille compte des valeurs au-delà de ${countText(EXCHANGE_MAX_RECORDS)} lignes (lignes vides ou seulement mises en forme comprises) : elle n’est pas analysée, car une connexion synchronise au plus ${countText(CONNECTOR_MAX_ROWS)} lignes. Supprimez les lignes vides inutiles, ou découpez le fichier en feuilles de ${countText(CONNECTOR_MAX_ROWS)} lignes au plus. Rien n’a été modifié.`
      : `Le fichier compte plus de ${countText(EXCHANGE_MAX_RECORDS)} lignes (lignes vides comprises) : il n’est pas analysé, car une connexion synchronise au plus ${countText(CONNECTOR_MAX_ROWS)} lignes. Supprimez les lignes vides inutiles, ou découpez-le en fichiers de ${countText(CONNECTOR_MAX_ROWS)} lignes au plus. Rien n’a été modifié.`,
  );

/**
 * Tableur d'échange. CSV : décodage (UTF-8 avec ou sans BOM, Windows-1252), séparateur détecté, tableau. `ownFile` :
 * fichier déjà écrit par Project OS, relu par `readCsvCell` (aller-retour fidèle) ; sinon lu tel quel, comme l'import.
 * XLSX : feuille `sheet` (par défaut la première), lue comme à l'import (valeurs enregistrées, dates en `AAAA-MM-JJ`).
 * `expected` : colonnes attendues, pour reconnaître l'en-tête sous une ligne de titre (`headerStart`).
 */
export function readExchange(path: string, ownFile: boolean, sheet?: string, expected: string[] = []): ExchangeFile | null {
  const format = exchangeFormat(path);
  if (!format) throw new PosError('UNSUPPORTED', EXCHANGE_FORMAT_MESSAGE);
  return readExchangeBytes(readBytes(path), format, ownFile, sheet, expected);
}

/**
 * Même lecture à partir d'octets déjà lus (`null` : fichier absent) : fichier d'échange obtenu par un transport réseau
 * (WebDAV, lot P2), lu par le même code que le fichier local.
 */
export function readExchangeBytes(bytes: Uint8Array | null, format: ExchangeFormat, ownFile: boolean, sheet?: string, expected: string[] = []): ExchangeFile | null {
  if (!bytes) return null;
  if (bytes.length > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${CONNECTOR_MAX_BYTES / 1024 / 1024} Mo pour un connecteur.`);
  if (format === 'xlsx') return readWorkbook(bytes, sheet, expected);
  // Octets nuls (UTF-16 sans marque au motif ambigu, fichier binaire) : refus, comme à l'import (MC12-M-3).
  if (hasNulBytes(bytes)) throw new PosError('UNSUPPORTED', 'Ce fichier ne peut pas être lu : son contenu ne ressemble pas à du texte ordinaire. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 » ou « CSV (séparateur : point-virgule) ».', {
      technique: 'Octets nuls (UTF-16 sans marque au motif ambigu, ou fichier binaire).',
    });
  const decoded = decodeBytes(bytes, 'auto');
  // Tout UTF-16 (LE, BE, avec ou sans marque) est refusé : le fichier serait réécrit en UTF-8 sans le dire (MC11-R-2).
  if (String(decoded.encoding).startsWith('utf-16'))
    throw new PosError('UNSUPPORTED', 'Ce fichier est enregistré dans une autre façon d’écrire le texte, que Project OS ne lit pas ici. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 » ou « CSV (séparateur : point-virgule) ».', {
      technique: `Texte ${decoded.encoding} : réécrit en UTF-8, le fichier serait modifié sans le dire (MC11-R-2).`,
    });
  const delimiter = decoded.text.trim() ? detectDelimiter(decoded.text).delimiter : ';';
  // Texte brut de chaque enregistrement (`raw` + `end`) : un enregistrement inchangé est réécrit à l'octet près.
  const parsed = parseCsv(decoded.text, delimiter, { raw: true, maxRecords: EXCHANGE_MAX_RECORDS });
  if (parsed.truncated) throw tooManyRecords('csv');
  const start = headerStart(parsed.records, expected);
  const table: SheetTable = { ...tableFromRecords({ records: parsed.records.slice(start), issues: parsed.issues }), raw: { records: parsed.records, delimiter } };
  table.issues.push(...approximateColumnIssues(table.headers, expected, table.headerLine));
  if (ownFile) for (const r of table.rows) r.cells = r.cells.map(readCsvCell);
  // Fin de ligne des lignes ajoutées : celle qui termine les enregistrements (pas celle d'une cellule, NOUVEAU-J2-5).
  const eol = (parsed.records.find((r) => r.end)?.end ?? '\r\n') as ExchangeFile['eol'];
  return { format, workbook: null, table, sha256: sha256(bytes), size: bytes.length, delimiter, encoding: decoded.encoding, bom: decoded.bom, eol, ascii: bytes.every((b) => b < 0x80) };
}

/** Taille décompressée maximale de l'ensemble d'un classeur d'échange (protection contre les archives piégées). */
const WORKBOOK_MAX_TOTAL_BYTES = 4 * IMPORT_MAX_XLSX_PART_BYTES;

const unreadableWorkbook = (detail: string) =>
  new PosError('VALIDATION', 'Ce fichier n’est pas un classeur XLSX lisible (archive endommagée, protégée par mot de passe ou d’un autre format).', { detail });

/**
 * Parties d'un classeur (dans l'ordre de l'archive), contenu contrôlé. Lues en mémoire dans les octets déjà lus, sans
 * copie temporaire (revue NOUVEAU-D-10) : le contenu analysé est exactement celui dont l'empreinte est contrôlée à
 * l'écriture.
 */
export function workbookEntries(bytes: Uint8Array): { name: string; data: Buffer }[] {
  let zip: ZipReader;
  try {
    zip = ZipReader.fromBytes(bytes);
  } catch (e) {
    throw unreadableWorkbook(e instanceof Error ? e.message : String(e));
  }
  const total = zip.entries.reduce((n, e) => n + e.size, 0);
  if (total > WORKBOOK_MAX_TOTAL_BYTES) throw new PosError('VALIDATION', `Le classeur est trop volumineux une fois décompressé (plus de ${WORKBOOK_MAX_TOTAL_BYTES / 1024 / 1024} Mo) pour un connecteur.`);
  const names = new Set<string>();
  return zip.entries.map((e) => {
    if (names.has(e.name)) throw unreadableWorkbook(`partie en double : ${e.name}`);
    names.add(e.name);
    try {
      return { name: e.name, data: zip.read(e) };
    } catch (err) {
      throw unreadableWorkbook(err instanceof Error ? err.message : String(err));
    }
  });
}

function readWorkbook(bytes: Uint8Array, sheetName: string | undefined, expected: string[]): ExchangeFile {
  const entries = workbookEntries(bytes);
  const part = (name: string, optional = false): string | null => {
    const e = entries.find((x) => x.name === name);
    if (!e) {
      if (optional) return null;
      throw unreadableWorkbook(`partie absente : ${name}`);
    }
    if (e.data.length > IMPORT_MAX_XLSX_PART_BYTES) throw new PosError('VALIDATION', `La feuille est trop volumineuse pour un connecteur (${name}).`);
    return e.data.toString('utf8');
  };
  try {
    const { sheets, date1904 } = workbookSheets(part('xl/workbook.xml')!, part('xl/_rels/workbook.xml.rels')!);
    if (!sheets.length) throw unreadableWorkbook('aucune feuille');
    const chosen = sheetName ? sheets.find((x) => x.name === sheetName) : sheets[0];
    if (!chosen) {
      throw new PosError('VALIDATION', `La feuille « ${sheetName} » n’existe pas dans ce classeur (feuilles : ${sheets.map((x) => `« ${x.name} »`).join(', ')}). Choisissez-en une autre dans la connexion.`);
    }
    const strings = part('xl/sharedStrings.xml', true);
    const styles = part('xl/styles.xml', true);
    const dates = styles ? dateStyles(styles) : new Set<number>();
    // Feuille petite : lue en entier (MC20-M-1). Sinon coupée avant l'analyse XML (MC18-M-1) : un classeur de quelques
    // Ko à des millions de lignes est refusé sans construire son arbre.
    const sheetXml = part(chosen.path)!;
    const small = Buffer.byteLength(sheetXml, 'utf8') <= EXCHANGE_FULL_SHEET_BYTES && countSheetRows(sheetXml, EXCHANGE_FULL_SHEET_ROWS) <= EXCHANGE_FULL_SHEET_ROWS;
    const read = (opts: { maxRows?: number }) => readSheet(sheetXml, strings ? sharedStrings(strings) : [], dates, date1904, opts);
    let parsed: ReturnType<typeof readSheet>;
    let cellLimitAt: string | undefined;
    let firstLimit: unknown;
    let maxRows = small ? undefined : EXCHANGE_MAX_RECORDS;
    // Borne de cellules rendues atteinte (cellule mise en forme loin à droite sur des lignes vides) : lecture coupée,
    // resserrée avant la ligne où la borne est atteinte, au lieu du refus (MC21-M-1 ; colonne GS et au-delà, MC22-M-2).
    // Au plus 16 essais ; la coupe n'est gardée que si aucune valeur ne suit (`blankTail`), sinon le refus d'origine.
    for (let attempt = 0; ; attempt++) {
      try {
        parsed = read(maxRows === undefined ? {} : { maxRows });
        break;
      } catch (e) {
        const limit = cellLimitOf(e);
        if (!limit || attempt >= 16) throw e;
        // Coupe juste avant l'élément `row` de la ligne où la borne est atteinte : `limit.line` est un numéro de ligne du
        // tableur, la coupe compte des éléments `row` (numéros qui sautent, MC23-M-1). Toujours strictement plus court.
        const next = Math.min(sheetRowsBefore(sheetXml, limit.line), (maxRows ?? Infinity) - 1, EXCHANGE_MAX_RECORDS);
        if (next < 1) throw e;
        cellLimitAt = limit.cell ?? '';
        maxRows = next;
        firstLimit ??= e;
      }
    }
    // Lignes restantes toutes sans valeur (MC19-M-5) : feuille lue comme complète ; sinon refus (cause d'origine si la
    // coupe vient de la borne de cellules).
    if (parsed.truncated && !parsed.blankTail) throw firstLimit ?? tooManyRecords('xlsx');
    // Cellules vides de fin de ligne (seulement mises en forme) : sans valeur, elles ne comptent pas dans la largeur des
    // enregistrements (une colonne ajoutée prend la première colonne libre, NOUVEAU-D-11).
    for (const r of parsed.records) while (r.cells.length && r.cells[r.cells.length - 1] === '') r.cells.pop();
    // Enregistrements par numéro de ligne du tableur : les lignes conservées gardent leur numéro à la réécriture.
    const start = headerStart(parsed.records, expected);
    const table: SheetTable = { ...tableFromRecords({ records: parsed.records.slice(start), issues: parsed.issues }), raw: { records: parsed.records, delimiter: ';' } };
    table.issues.push(...approximateColumnIssues(table.headers, expected, table.headerLine));
    return {
      format: 'xlsx',
      workbook: { bytes, sheets: sheets.map((x) => x.name), sheet: chosen.name, sheetPath: chosen.path, dates, date1904, ...(parsed.truncated ? { blankTail: true as const } : {}), ...(parsed.truncated && cellLimitAt !== undefined ? { cellLimitAt } : {}) },
      table,
      sha256: sha256(bytes),
      size: bytes.length,
      delimiter: ';',
      encoding: 'utf-8',
      bom: false,
      ascii: false,
      eol: '\r\n',
    };
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw unreadableWorkbook(e instanceof Error ? e.message : String(e));
  }
}

/**
 * Octets du classeur après application (EC-30) : les parties du tableur d'échange (`SheetPart`, comme pour le CSV)
 * deviennent des modifications de cellules de la seule feuille synchronisée — valeur différente de celle lue, lignes
 * retirées sur choix explicite (`removedLines`) vidées, lignes ajoutées après la dernière ligne remplie. Nouveau
 * fichier : classeur minimal d'une feuille. `blocked`, `blockedRows` : cellules calculées qui auraient dû changer
 * (l'écriture est alors refusée par l'appelant). Un classeur qui contient des formules est marqué pour être recalculé
 * à l'ouverture dès qu'une cellule change (`workbook.xml`, NOUVEAU-D-8).
 */
export function renderWorkbook(
  file: ExchangeFile | null,
  parts: SheetPart[],
  newSheetName: string,
  removedLines: number[] = [],
  /**
   * Date des entrées de l'archive (revue du moment C, B1) : fournie par l'appelant pour que deux rendus de la même
   * synchronisation (passage à blanc et application d'une connexion WebDAV) donnent exactement les mêmes octets.
   */
  mtime: Date = new Date(),
): { bytes: Uint8Array; blocked: string[]; blockedRows: { line: number; cells: string[] }[]; cleared: number[]; tables: number; appended: number } {
  const records = file?.table.raw?.records ?? [];
  const original = new Map(records.map((r) => [r.line, r.cells]));
  const lastDataLine = file?.table.rows.length ? file.table.rows[file.table.rows.length - 1]!.line : undefined;
  const edits: XlsxSheetEdits = { cells: [], appended: [], cleared: [], ...(lastDataLine !== undefined ? { styleFrom: lastDataLine } : {}) };
  for (const part of parts) {
    if (part.line === undefined) {
      edits.appended.push(part.cells.map((c) => (c instanceof CsvVerbatim ? c.text : c)));
      continue;
    }
    const line = part.line;
    const before = original.get(line) ?? [];
    part.cells.forEach((c, col) => {
      if (c instanceof CsvVerbatim || String(c) === (before[col] ?? '')) return;
      edits.cells.push({ line, col, value: c });
    });
  }
  edits.cleared.push(...removedLines);

  const source = file?.workbook ?? null;
  if (source?.blankTail) {
    // Rien à écrire : classeur rendu tel quel, sans analyser la feuille entière.
    if (!edits.cells.length && !edits.appended.length && !edits.cleared.length) return { bytes: source.bytes, blocked: [], blockedRows: [], cleared: [], tables: 0, appended: 0 };
    throw new PosError('VALIDATION', truncatedSheetProblem(source));
  }
  const entries = source
    ? workbookEntries(source.bytes)
    : Object.entries(minimalWorkbook(newSheetName)).map(([name, xml]) => ({ name, data: Buffer.from(xml, 'utf8') }));
  const sheetPath = source?.sheetPath ?? 'xl/worksheets/sheet1.xml';
  const sheet = entries.find((e) => e.name === sheetPath);
  if (!sheet) throw unreadableWorkbook(`partie absente : ${sheetPath}`);
  let result: ReturnType<typeof editSheetXml>;
  try {
    result = editSheetXml(sheet.data.toString('utf8'), edits, { dates: source?.dates ?? new Set(), date1904: source?.date1904 ?? false });
  } catch (e) {
    throw unreadableWorkbook(e instanceof Error ? e.message : String(e));
  }
  const changed = result.xml !== sheet.data.toString('utf8');
  sheet.data = Buffer.from(result.xml, 'utf8');
  const cleared = edits.cleared.filter((line) => !result.blockedRows.some((b) => b.line === line));
  if (source && changed) {
    // Formules du classeur qui peuvent dépendre des cellules écrites : recalcul demandé à l'ouverture.
    const workbook = entries.find((e) => e.name === 'xl/workbook.xml');
    const formulas = entries.some((e) => /\/worksheets\/[^/]+\.xml$/.test(e.name) && sheetHasFormula(e.data.toString('utf8')));
    if (workbook && formulas) {
      try {
        workbook.data = Buffer.from(requestRecalcOnLoad(workbook.data.toString('utf8')), 'utf8');
      } catch (e) {
        throw unreadableWorkbook(e instanceof Error ? e.message : String(e));
      }
    }
  }
  return { bytes: zipEntries(entries, mtime), blocked: result.blocked, blockedRows: result.blockedRows, cleared, tables: result.tables, appended: edits.appended.length };
}

/** Archive des parties, dans leur ordre (`[Content_Types].xml` d'abord pour un nouveau classeur), composée en mémoire. */
function zipEntries(entries: { name: string; data: Buffer }[], mtime: Date): Uint8Array {
  const w = ZipWriter.inMemory();
  for (const e of entries) w.add(e.name, e.data, mtime);
  w.finish();
  return new Uint8Array(w.bytes());
}

/**
 * Octets d'un tableur d'échange (NOUVEAU-J-5). Encodage et BOM d'origine conservés quand c'est sûr :
 * - nouveau fichier : UTF-8 avec BOM ;
 * - Windows-1252, ou UTF-8 avec BOM, ou UTF-8 sans BOM contenant déjà des caractères non ASCII : conservé ;
 * - fichier ASCII sans BOM dont la réécriture contient des caractères non ASCII (encodage inconnu : un tableur lirait
 *   de l'UTF-8 sans BOM comme « RÃ©union ») : Windows-1252 si tout y est représentable, sinon UTF-8 avec BOM ;
 * - Windows-1252 dont une valeur n'y est pas représentable : UTF-8 avec BOM.
 * `note` décrit tout changement d'encodage, pour l'analyse (avant confirmation) et la trace.
 */
export function encodeExchange(
  text: string,
  source: Pick<ExchangeFile, 'encoding' | 'bom' | 'ascii'> | null,
): { bytes: Uint8Array; converted: boolean; note: string | null } {
  const utf8Bom = (): Uint8Array => new TextEncoder().encode(`\uFEFF${text}`);
  if (!source) return { bytes: utf8Bom(), converted: false, note: null };
  const asciiText = /^[\x00-\x7f]*$/.test(text);
  if (source.encoding === 'windows-1252' || (source.encoding === 'utf-8' && !source.bom && source.ascii && !asciiText)) {
    try {
      const bytes = encodeWindows1252(text);
      return source.encoding === 'windows-1252'
        ? { bytes, converted: false, note: null }
        : { bytes, converted: true, note: 'le fichier, jusqu’ici en ASCII sans indication d’encodage, sera réécrit en Windows-1252 pour ses caractères non ASCII' };
    } catch {
      return {
        bytes: utf8Bom(),
        converted: true,
        note:
          source.encoding === 'windows-1252'
            ? 'une valeur n’est pas représentable en Windows-1252 (encodage d’origine) : le fichier sera réécrit en UTF-8 avec BOM'
            : 'le fichier, jusqu’ici en ASCII sans indication d’encodage, sera réécrit en UTF-8 avec BOM (une valeur n’est pas représentable en Windows-1252)',
      };
    }
  }
  return { bytes: source.bom ? utf8Bom() : new TextEncoder().encode(text), converted: false, note: null };
}

function lockedMessage(path: string, e: unknown, verb: 'lu' | 'écrit'): string {
  const code = (e as NodeJS.ErrnoException)?.code;
  const name = basename(path);
  if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES' || code === 'EROFS') {
    return `Le fichier « ${name} » ne peut pas être ${verb} : il est verrouillé ou protégé en écriture (ouvert dans un tableur ?). Fermez-le, puis relancez l’analyse. Rien n’a été modifié.`;
  }
  return `Le fichier « ${name} » ne peut pas être ${verb} (${code ?? (e instanceof Error ? e.message : String(e))}). Rien n’a été modifié ; relancez l’analyse.`;
}

export interface WriteOutcome {
  sha256: string;
  /** Copie de la version précédente (chemin absolu), `null` si le fichier n'existait pas. */
  previousCopy: string | null;
  /**
   * Remet la version précédente en place (échec après le renommage) ; rend `null` si c'est fait, sinon la cause, à
   * tracer (la copie reste alors dans l'espace).
   */
  restore(): string | null;
}

/**
 * Écrit `content` à la place du fichier, en dernier : contrôle que le fichier est toujours celui qui a été analysé
 * (`expectedSha`, `null` = absent), copie la version précédente dans `backupPath`, écrit un fichier temporaire à côté
 * de la cible puis le renomme. Toute erreur laisse le fichier d'origine intact.
 */
export function writeExchange(path: string, content: string | Uint8Array, expectedSha: string | null, backupPath: string): WriteOutcome {
  const current = readBytes(path);
  const currentSha = current ? sha256(current) : null;
  if (currentSha !== expectedSha) {
    throw new PosError('CONFLICT', `Le fichier « ${basename(path)} » a été modifié pendant l’opération : rien n’a été modifié. Relancez l’analyse.`);
  }
  if (!existsSync(dirname(path))) throw new PosError('NOT_FOUND', `Le dossier du fichier n’existe plus : ${dirname(path)}. Rien n’a été modifié.`);
  let previousCopy: string | null = null;
  if (current) {
    mkdirSync(dirname(backupPath), { recursive: true });
    writeFileSync(backupPath, current);
    previousCopy = backupPath;
  }
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  try {
    // Écriture atomique commune (CH-11) : temporaire exclusif synchronisé, puis renommé sur le fichier.
    writeFileAtomic(path, bytes, { failure: `Le fichier « ${basename(path)} » n’a pas pu être écrit.` });
  } catch (e) {
    // Rien n'a été écrit : la copie de la version précédente n'a plus d'objet (pas de copie orpheline). Tenue par un autre programme,
    // elle reste, sans cacher la cause.
    if (previousCopy) removeWhatCan(dirname(previousCopy));
    const cause = PosError.is(e) ? ((e.details as { message?: string } | undefined)?.message ?? e.message) : e instanceof Error ? e.message : String(e);
    // Code système (EBUSY, EPERM…) repris du message d'origine, pour expliquer un fichier verrouillé.
    // Refus de l'aide commune (fichier protégé en écriture) : même explication qu'un refus du système (EACCES).
    const code = PosError.is(e) && e.code === 'CONFLICT' ? 'EACCES' : /\bE[A-Z]{2,}\b/.exec(cause)?.[0];
    const errno = Object.assign(new Error(cause), { code });
    throw new PosError('CONFLICT', lockedMessage(path, errno, 'écrit'), { message: cause });
  }
  return {
    sha256: sha256(bytes),
    previousCopy,
    restore() {
      try {
        if (previousCopy) {
          copyFileSync(previousCopy, path);
          // Version remise en place : la copie n'est référencée par aucune synchronisation, elle est retirée.
          removeWhatCan(dirname(previousCopy));
        } else if (existsSync(path)) unlinkSync(path);
        return null;
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        return previousCopy
          ? `la version précédente n’a pas pu être remise en place (${why}) ; elle reste disponible dans l’Espace de travail : ${previousCopy}`
          : `il n’a pas pu être retiré (${why})`;
      }
    },
  };
}

/** Copie de la version précédente, rangée par synchronisation : nom sûr par la règle unique du noyau (`slugify` ; CH-11, revue du moment C de J, C-J-1). */
export function backupFileName(syncId: string, path: string): string {
  const ext = extname(path).toLowerCase().replace(/[^.a-z0-9]/g, '');
  return join(syncId, `avant-${slugify(basename(path, extname(path)), 60)}${ext}`);
}
