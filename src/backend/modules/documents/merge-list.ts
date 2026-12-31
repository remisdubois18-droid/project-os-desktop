/**
 * Génération par lots depuis une liste (publipostage, US-052 / FUN-12, D-345) : lecture de la liste et gestionnaires des
 * méthodes `documents.readMergeList` et `documents.generateMerged` (contrat `core/contracts/api/documents-merge.ts`).
 *
 * La liste est lue sur le poste, jamais copiée dans l'espace : feuille d'un classeur `.xlsx` ou `.ods` (la première, ou celle
 * choisie), ou texte délimité `.csv` / `.txt` (encodage et séparateur reconnus, comme l'import). Première ligne non vide =
 * noms des colonnes ; une ligne de données non vide = un document. Mêmes lectures bornées que l'import
 * (`core/imports/{csv,xlsx}.ts`, `core/spreadsheets/ods.ts`), mais chaque case s'écrit comme le tableur l'affiche (D-1490) : elle part
 * dans un courrier, pas dans une donnée.
 */
import { statSync, readFileSync } from '../../util/fs';
import { officePassword, openDocumentPassword, passwordRefusal } from '../../util/file-password';
import { basename, extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import type { ApiParsedParams } from '../../../core/contracts/api';
import { MERGE_LIST_EXTENSIONS, MERGE_MAX_ROWS, MERGE_MAX_SLOTS, MERGE_VALUE_MAX, type DocumentsMergeApi, type MergeList } from '../../../core/contracts/api/documents-merge';
import { IMPORT_MAX_BYTES, IMPORT_MAX_XLSX_PART_BYTES } from '../../../core/contracts/api/imports';
import { detectDelimiter, parseCsv, tableFromRecords, type CsvParseResult } from '../../../core/imports/csv';
import { decodeBytes, hasNulBytes } from '../../../core/imports/encoding';
import { dateStyles, readSheet, sharedStrings, workbookSheets } from '../../../core/imports/xlsx';
import { readOdsSheets } from '../../../core/spreadsheets/ods';
import { cellWriter } from '../../../core/spreadsheets/shown-cell';
import { parseXml } from '../../../core/documents/xml';
import { planMerge } from '../../../core/documents/merge-list';
import { ZipReader } from '../../util/zip';
import type { Handlers } from '../types';
import type { Documents } from './on-shares';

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
    const bytes = new Uint8Array(readFileSync(sourcePath));
    const decoded = decodeBytes(bytes);
    // Même refus que l'import : un fichier binaire renommé n'est pas lu comme du texte.
    if (!decoded.encoding.startsWith('utf-16') && hasNulBytes(bytes)) {
      throw new PosError('VALIDATION', 'Ce fichier ne ressemble pas à du texte ordinaire (peut-être un autre format). Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 ».');
    }
    if (sheet !== undefined) throw new PosError('VALIDATION', 'Le choix d’une feuille ne s’applique qu’à un classeur.');
    const problems = decoded.text.includes('�') ? ['Des caractères sont illisibles : enregistrez la liste en « CSV UTF-8 » depuis votre tableur.'] : [];
    return { parsed: parseCsv(decoded.text, detectDelimiter(decoded.text).delimiter, { maxRecords: MAX_RECORDS }), sheets: [], sheet: null, problems };
  }
  const what = ext === '.ods' ? 'un classeur ODS' : 'un classeur XLSX';
  let zip: ZipReader;
  try {
    zip = ZipReader.open(sourcePath);
  } catch (e) {
    if (officePassword(sourcePath)) throw passwordRefusal(sourcePath);
    throw unreadable(what, e instanceof Error ? e.message : String(e));
  }
  try {
    if (openDocumentPassword(zip)) throw passwordRefusal(sourcePath);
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
        // Toutes les feuilles sont lues (borne commune de cellules de `readOdsSheets`) ; la liste est la feuille choisie.
        const sheets = readOdsSheets(parseXml(part('content.xml')!), { shown: true });
        const chosen = chooseSheet(sheets, sheet);
        const over = chosen.result.records.length > MAX_RECORDS;
        const records = chosen.result.records.slice(0, MAX_RECORDS);
        return { parsed: { ...chosen.result, records, ...(over ? { truncated: true as const } : {}) }, sheets: sheets.map((s) => s.name), sheet: chosen.name, problems: [] };
      }
      const { sheets, date1904 } = workbookSheets(part('xl/workbook.xml')!, part('xl/_rels/workbook.xml.rels')!);
      const chosen = chooseSheet(sheets, sheet);
      const strings = part('xl/sharedStrings.xml', true);
      const styles = part('xl/styles.xml', true);
      const parsed = readSheet(part(chosen.path)!, strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904, { maxRows: MAX_RECORDS, show: cellWriter(styles, date1904) });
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
export async function readMergeList(documents: Pick<Documents, 'checkNewGeneration'>, p: ApiParsedParams<'documents.readMergeList'>): Promise<MergeList> {
  // Mêmes contrôles que la génération, avant tout lot : un refus prévisible est dit ici, jamais au milieu des lignes.
  const tv = await documents.checkNewGeneration(p.projectId, p.templateId);
  const read = readListRecords(p.sourcePath, p.sheet);
  const table = tableFromRecords(read.parsed);
  if (table.headers.length === 0) throw new PosError('VALIDATION', 'La liste est vide : la première ligne doit donner les noms des colonnes, puis une ligne par document.');
  if (table.rows.length > MERGE_MAX_ROWS) throw new PosError('VALIDATION', `La liste compte plus de ${MERGE_MAX_ROWS} lignes : la limite est de ${MERGE_MAX_ROWS} documents par génération. Découpez la liste.`);
  if (read.parsed.truncated && !read.parsed.blankTail) {
    throw new PosError('VALIDATION', `La feuille compte plus de ${MAX_RECORDS} lignes écrites (vides ou mises en forme comprises) avec des valeurs au-delà : retirez la mise en forme ou les valeurs sous le tableau, ou copiez le tableau dans un nouveau classeur.`);
  }
  if (table.rows.length === 0) throw new PosError('VALIDATION', 'La liste ne contient aucune ligne sous les noms des colonnes.');
  const plan = planMerge(table.headers, tv.slots, tv.bindings);
  if (plan.matches.length > MERGE_MAX_SLOTS) throw new PosError('VALIDATION', `Plus de ${MERGE_MAX_SLOTS} colonnes remplissent un champ du modèle : la limite est de ${MERGE_MAX_SLOTS}.`);
  // Une valeur n'est jamais coupée : une cellule utilisée trop longue est refusée avant le lot.
  for (const r of table.rows) {
    const long = plan.matches.find((m) => (r.cells[m.index] ?? '').length > MERGE_VALUE_MAX);
    if (long) throw new PosError('VALIDATION', `Ligne ${r.line}, colonne « ${long.column} » : plus de ${MERGE_VALUE_MAX} signes. Raccourcissez la valeur dans le tableur.`);
  }
  const problems = [...read.problems, ...table.issues.map((i) => i.message), ...table.rows.flatMap((r) => (r.issue ? [r.issue] : []))];
  return {
    fileName: basename(p.sourcePath),
    sheets: read.sheets,
    sheet: read.sheet,
    headers: table.headers,
    rows: table.rows.map((r) => ({ line: r.line, cells: r.cells })),
    plan,
    template: { name: tv.name, version: tv.version },
    problems,
  };
}

/** Gestionnaires des méthodes du contrat `documents-merge`. */
export function documentsMergeHandlers(d: () => Documents): Handlers<keyof DocumentsMergeApi & string> {
  return {
    'documents.readMergeList': (p) => readMergeList(d(), p),
    'documents.generateMerged': (p) =>
      d().generate({ projectId: p.projectId, templateId: p.templateId, title: p.title, fields: p.fields, merge: { list: p.merge.list, line: p.merge.line, values: p.merge.values } }),
  };
}
