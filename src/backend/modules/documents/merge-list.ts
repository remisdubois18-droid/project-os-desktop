/**
 * Génération par lots depuis une liste (publipostage, US-052 / FUN-12, D-345) : lecture de la liste et gestionnaires des
 * méthodes `documents.readMergeList` et `documents.generateMerged` (contrat `core/contracts/api/documents-merge.ts`).
 *
 * La liste est lue sur le poste, jamais copiée dans l'espace : feuille d'un classeur `.xlsx` ou `.ods` (la première, ou celle
 * choisie), ou texte délimité `.csv` / `.txt` (encodage et séparateur reconnus, comme l'import). Première ligne non vide =
 * noms des colonnes ; une ligne de données non vide = un document. Mêmes lectures bornées que l'import
 * (`core/imports/{csv,xlsx}.ts`, `core/spreadsheets/ods.ts`).
 */
import { statSync, readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import type { ApiParsedParams } from '../../../core/contracts/api';
import { MERGE_LIST_EXTENSIONS, MERGE_MAX_ROWS, type DocumentsMergeApi, type MergeList } from '../../../core/contracts/api/documents-merge';
import { IMPORT_MAX_BYTES, IMPORT_MAX_XLSX_PART_BYTES } from '../../../core/contracts/api/imports';
import { detectDelimiter, parseCsv, tableFromRecords, type CsvParseResult } from '../../../core/imports/csv';
import { decodeBytes } from '../../../core/imports/encoding';
import { dateStyles, readSheet, sharedStrings, workbookSheets } from '../../../core/imports/xlsx';
import { readOdsSheets } from '../../../core/spreadsheets/ods';
import { parseXml } from '../../../core/documents/xml';
import { planMerge } from '../../../core/documents/merge-list';
import { ZipReader } from '../../util/zip';
import type { Handlers } from '../types';
import type { DocumentService } from './service';

/** Enregistrements lus au plus : assez pour dire « trop de lignes » sans lire tout un grand fichier. */
const MAX_RECORDS = 2 * (MERGE_MAX_ROWS + 1);

const unreadable = (what: string, detail: string) => new PosError('VALIDATION', `Ce fichier n’est pas ${what} lisible (fichier endommagé, protégé par mot de passe ou d’un autre format).`, { detail });

/** Feuille choisie d'un classeur : celle demandée, la première sinon ; une feuille inconnue est refusée. */
function chooseSheet<T extends { name: string }>(sheets: T[], wanted: string | undefined): T {
  if (sheets.length === 0) throw new PosError('VALIDATION', 'Ce classeur ne contient aucune feuille.');
  if (wanted === undefined) return sheets[0]!;
  const found = sheets.find((s) => s.name === wanted);
  if (!found) throw new PosError('VALIDATION', `La feuille « ${wanted} » n’existe pas dans ce classeur.`);
  return found;
}

/** Lecture brute de la liste : enregistrements, feuilles, remarques. */
export function readListRecords(sourcePath: string, sheet: string | undefined): { parsed: CsvParseResult; sheets: string[]; sheet: string | null; problems: string[] } {
  let size: number;
  try {
    const st = statSync(sourcePath);
    if (!st.isFile()) throw new Error('not a file');
    size = st.size;
  } catch {
    throw new PosError('NOT_FOUND', `Fichier introuvable ou illisible : ${sourcePath}`);
  }
  const ext = extname(sourcePath).toLowerCase();
  if (!(MERGE_LIST_EXTENSIONS as readonly string[]).includes(ext)) {
    throw new PosError('UNSUPPORTED', 'Ce type de fichier n’est pas lu comme liste : enregistrez la feuille au format XLSX, ODS ou CSV depuis votre tableur, puis choisissez ce fichier.');
  }
  if (size > IMPORT_MAX_BYTES) throw new PosError('VALIDATION', `La liste dépasse la taille maximale de ${IMPORT_MAX_BYTES / 1024 / 1024} Mo.`);
  if (ext === '.csv' || ext === '.txt') {
    const decoded = decodeBytes(new Uint8Array(readFileSync(sourcePath)));
    if (sheet !== undefined) throw new PosError('VALIDATION', 'Le choix d’une feuille ne s’applique qu’à un classeur.');
    const problems = decoded.text.includes('�') ? ['Des caractères sont illisibles : enregistrez la liste en « CSV UTF-8 » depuis votre tableur.'] : [];
    return { parsed: parseCsv(decoded.text, detectDelimiter(decoded.text).delimiter, { maxRecords: MAX_RECORDS }), sheets: [], sheet: null, problems };
  }
  const what = ext === '.ods' ? 'un classeur ODS' : 'un classeur XLSX';
  let zip: ZipReader;
  try {
    zip = ZipReader.open(sourcePath);
  } catch (e) {
    throw unreadable(what, e instanceof Error ? e.message : String(e));
  }
  try {
    const part = (name: string, optional = false): string | null => {
      const entry = zip.find(name);
      if (!entry) {
        if (optional) return null;
        throw unreadable(what, `partie absente : ${name}`);
      }
      if (entry.size > IMPORT_MAX_XLSX_PART_BYTES) throw new PosError('VALIDATION', `La liste est trop volumineuse (${name}).`);
      return new TextDecoder('utf-8').decode(zip.read(entry));
    };
    try {
      if (ext === '.ods') {
        const sheets = readOdsSheets(parseXml(part('content.xml')!));
        const chosen = chooseSheet(sheets, sheet);
        const records = chosen.result.records.slice(0, MAX_RECORDS);
        return { parsed: { ...chosen.result, records }, sheets: sheets.map((s) => s.name), sheet: chosen.name, problems: [] };
      }
      const { sheets, date1904 } = workbookSheets(part('xl/workbook.xml')!, part('xl/_rels/workbook.xml.rels')!);
      const chosen = chooseSheet(sheets, sheet);
      const strings = part('xl/sharedStrings.xml', true);
      const styles = part('xl/styles.xml', true);
      const parsed = readSheet(part(chosen.path)!, strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904, { maxRows: MAX_RECORDS });
      return { parsed, sheets: sheets.map((s) => s.name), sheet: chosen.name, problems: [] };
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw unreadable(what, e instanceof Error ? e.message : String(e));
    }
  } finally {
    zip.close();
  }
}

/** Liste lue et rapprochée de la dernière version publiée du modèle. */
export function readMergeList(documents: DocumentService, p: ApiParsedParams<'documents.readMergeList'>): MergeList {
  const template = documents.getTemplate(p.templateId);
  const published = template.versions.filter((v) => v.status === 'published').sort((a, b) => a.version - b.version);
  const tv = published[published.length - 1];
  if (!tv) throw new PosError('VALIDATION', `Le modèle « ${template.name} » n’a aucune version publiée.`);
  const read = readListRecords(p.sourcePath, p.sheet);
  const table = tableFromRecords(read.parsed);
  if (table.headers.length === 0) throw new PosError('VALIDATION', 'La liste est vide : la première ligne doit donner les noms des colonnes, puis une ligne par document.');
  const tooMany = table.rows.length > MERGE_MAX_ROWS || (read.parsed.truncated && !read.parsed.blankTail);
  if (tooMany) throw new PosError('VALIDATION', `La liste compte plus de ${MERGE_MAX_ROWS} lignes : la limite est de ${MERGE_MAX_ROWS} documents par génération. Découpez la liste.`);
  if (table.rows.length === 0) throw new PosError('VALIDATION', 'La liste ne contient aucune ligne sous les noms des colonnes.');
  const problems = [...read.problems, ...table.issues.map((i) => `Ligne ${i.line} : ${i.message}`), ...table.rows.filter((r) => r.issue).map((r) => `Ligne ${r.line} : ${r.issue}`)];
  return {
    fileName: basename(p.sourcePath),
    sheets: read.sheets,
    sheet: read.sheet,
    headers: table.headers,
    rows: table.rows.map((r) => ({ line: r.line, cells: r.cells })),
    plan: planMerge(table.headers, tv.slots, tv.bindings),
    template: { name: template.name, version: tv.version },
    problems,
  };
}

/** Gestionnaires des méthodes du contrat `documents-merge`. */
export function documentsMergeHandlers(d: () => DocumentService): Handlers<keyof DocumentsMergeApi & string> {
  return {
    'documents.readMergeList': (p) => readMergeList(d(), p),
    'documents.generateMerged': (p) =>
      d().generate({ projectId: p.projectId, templateId: p.templateId, title: p.title, fields: p.fields, merge: { list: p.merge.list, line: p.merge.line, values: p.merge.values } }),
  };
}
