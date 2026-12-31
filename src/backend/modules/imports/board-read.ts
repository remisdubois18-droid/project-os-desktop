/** Lecture d'un export de Trello ou de Planner (D-1530), reconnu à son contenu et non à son nom. */
import type { DateOrder, SourceBoard } from '../../../core/imports/board-source';
import { readPlannerBoard, type SheetRecords } from '../../../core/imports/board-planner';
import { parseTrelloText, readTrelloBoard } from '../../../core/imports/board-trello';
import { IMPORT_MAX_XLSX_PART_BYTES } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { dateStyles, decodeBytes, parseCsv, readSheet, sharedStrings, detectDelimiter, workbookSheets } from '../../../core/imports';
import { readCsvCell } from '../../../core/domain/csv';
import { plural } from '../../../core/domain/text';
import { ZipReader } from '../../util/zip';
import { CSV_MAX_RECORDS } from './service-support';

const NOT_A_BOARD =
  'Ce fichier n’est pas l’export d’un tableau Trello ou Planner. Dans Trello : menu du tableau, « Imprimer, exporter et partager », puis « Exporter en JSON ». Dans Planner : menu « … » du plan, puis « Exporter le plan vers Excel ».';
const TRELLO_CSV = 'Ce fichier est l’export CSV de Trello, qui n’a ni les commentaires ni le détail des listes à cocher. Exportez plutôt le tableau en JSON : menu du tableau, « Imprimer, exporter et partager », puis « Exporter en JSON ».';
/** Feuilles lues au plus : le plan et ce que Planner met à côté. */
const SHEETS_MAX = 20;

export const isZip = (content: Uint8Array): boolean => content.length >= 4 && content[0] === 0x50 && content[1] === 0x4b && content[2] === 0x03 && content[3] === 0x04;

export function readBoardFile(content: Uint8Array, fallbackName: string, timeZone: string, order?: DateOrder): SourceBoard {
  return onlyOnce(readBoard(content, fallbackName, timeZone, order));
}

/** Une carte présente deux fois sous le même identifiant n'est reprise qu'une fois, et c'est dit. */
function onlyOnce(board: SourceBoard): SourceBoard {
  const seen = new Set<string>();
  const cards = board.cards.filter((c) => c.key === null || (!seen.has(c.key) && seen.add(c.key)));
  const twice = board.cards.length - cards.length;
  return twice === 0 ? board : { ...board, cards, warnings: [...board.warnings, `${plural(twice, 'carte figure', 'cartes figurent')} deux fois dans le fichier, sous le même identifiant : seule la première est reprise.`] };
}

function readBoard(content: Uint8Array, fallbackName: string, timeZone: string, order?: DateOrder): SourceBoard {
  if (isZip(content)) {
    const board = readPlannerBoard(sheetsOf(content), fallbackName, order);
    if (board) return board;
    throw new PosError('VALIDATION', NOT_A_BOARD);
  }
  const { text } = decodeBytes(content, 'auto');
  const trello = parseTrelloText(text);
  if (trello) return readTrelloBoard(trello, timeZone, fallbackName);
  // Un classeur de Planner déjà enregistré en CSV se lit aussi.
  const head = text.slice(0, 4000);
  if (/[;,\t]/.test(head) && !/^\s*[{[<]/.test(head)) {
    const records = parseCsv(text, detectDelimiter(text).delimiter, { maxRecords: CSV_MAX_RECORDS }).records.map((r) => ({ line: r.line, cells: r.cells.map(readCsvCell) }));
    const board = readPlannerBoard([{ name: '', records }], fallbackName, order);
    if (board) return board;
    if (/\bCard ID\b/i.test(head) && /\bList Name\b/i.test(head)) throw new PosError('VALIDATION', TRELLO_CSV);
  }
  throw new PosError('VALIDATION', NOT_A_BOARD);
}

function sheetsOf(content: Uint8Array): SheetRecords[] {
  const unreadable = (): PosError => new PosError('VALIDATION', 'Ce classeur ne peut pas être lu : il est endommagé, protégé par un mot de passe ou d’un autre format.');
  let zip: ZipReader;
  try {
    zip = ZipReader.fromBytes(content);
  } catch {
    throw unreadable();
  }
  try {
    const part = (name: string): string | null => {
      const entry = zip.find(name);
      if (!entry) return null;
      if (entry.size > IMPORT_MAX_XLSX_PART_BYTES) throw new PosError('VALIDATION', 'Ce classeur est trop volumineux pour être lu.');
      return new TextDecoder('utf-8').decode(zip.read(entry));
    };
    const [workbook, rels] = [part('xl/workbook.xml'), part('xl/_rels/workbook.xml.rels')];
    if (workbook === null || rels === null) throw unreadable();
    const { sheets, date1904 } = workbookSheets(workbook, rels);
    const strings = part('xl/sharedStrings.xml');
    const styles = part('xl/styles.xml');
    const shared = strings ? sharedStrings(strings) : [];
    const dates = styles ? dateStyles(styles) : new Set<number>();
    return sheets.slice(0, SHEETS_MAX).flatMap((s) => {
      const xml = part(s.path);
      return xml === null ? [] : [{ name: s.name, records: readSheet(xml, shared, dates, date1904, { maxRows: CSV_MAX_RECORDS }).records }];
    });
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw unreadable();
  } finally {
    zip.close();
  }
}
