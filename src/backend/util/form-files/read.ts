/**
 * Lecture d'une réponse reçue (D-704), fichier de réponse ou classeur rempli. Le fichier vient de l'extérieur : taille bornée avant toute lecture,
 * chaque partie du classeur bornée avant décompression, analyse par les lecteurs bornés de l'application, dans la mémoire seulement. Aucun message
 * ne recopie une valeur lue ; ce qui est lu n'est que du texte, contrôlé ensuite question par question.
 */
import { extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { isCleanText } from '../../../core/domain/project-file';
import { answersFromCells, NAME_ROW, unknownRows, WORKBOOK_MARK } from '../../../core/forms';
import { dateStyles, readSheet, sharedStrings, workbookSheets } from '../../../core/imports/xlsx';
import { parseResponseFile, SURVEY_FILE_MAX_BYTES, SURVEY_FILE_NAME_MAX, type SurveyQuestion } from '../../../core/surveys';
import { readBoundedFile } from '../bounded-file';
import { checksumOf } from '../hash';
import { ZipReader } from '../zip';

const WORKBOOK_MAX_BYTES = 4 * 1024 * 1024;
const PART_MAX_BYTES = 8 * 1024 * 1024;
/** Un formulaire a 50 questions de 30 choix au plus, donc moins de 1 600 lignes ; quatre colonnes servent. */
const ROWS_MAX = 2000;
const CELLS_MAX = 50_000;
const FORM_KEY = /^[0-9a-f-]{16,64}$/;

const WHAT = 'Le fichier de réponse';
const NOT_A_RESPONSE = 'Ce fichier n’est pas une réponse à un formulaire. Choisissez le fichier « .posreponse » ou le classeur rempli que la personne vous a renvoyé.';
const NO_NAME = 'La personne n’a pas écrit son nom dans ce classeur. Écrivez-le à sa place dans la case « Votre nom », enregistrez, puis recommencez.';

export interface ReceivedResponse {
  formKey: string;
  respondentName: string;
  /** Valeur à usage unique d'un fichier de réponse ; un classeur n'en a pas. */
  nonce: string | null;
  /** Réponses à ces questions ; `unknown` : combien d'autres le fichier porte. */
  answersTo: (questions: readonly SurveyQuestion[]) => { answers: Record<string, unknown>; unknown: number };
}

/** Contrôles (sauf la tabulation et les sauts de ligne) et marques de sens de lecture : invisibles, ils maquillent un nom ou un texte. */
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const visible = (text: string): string => text.replace(HIDDEN, '');

/** Une réponse courte et un nom tiennent sur une ligne : un retour à la ligne tapé dans une case y devient un espace. */
const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();
function tidied(questions: readonly SurveyQuestion[], answers: Record<string, unknown>): Record<string, unknown> {
  const short = new Set(questions.filter((q) => q.field.type === 'text').map((q) => q.field.key));
  return Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, typeof v === 'string' && short.has(k) ? oneLine(v) : v]));
}

const refused = (message = NOT_A_RESPONSE) => new PosError('VALIDATION', message);

/** Cellules de la première feuille : clé de ligne (colonne A) → réponse (colonne C). */
function readWorkbook(bytes: Buffer): { mark: string; cells: Map<string, string> } {
  const zip = ZipReader.fromBytes(bytes);
  const part = (name: string): string | null => {
    const entry = zip.find(name);
    return entry ? new TextDecoder('utf-8').decode(zip.read(entry, { maxBytes: PART_MAX_BYTES })) : null;
  };
  const { sheets, date1904 } = workbookSheets(part('xl/workbook.xml') ?? '', part('xl/_rels/workbook.xml.rels') ?? '');
  const strings = part('xl/sharedStrings.xml');
  const styles = part('xl/styles.xml');
  const sheet = readSheet(part(sheets[0]?.path ?? '') ?? '', strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904, { maxRows: ROWS_MAX, maxCells: CELLS_MAX });
  const cells = new Map<string, string>();
  for (const { cells: [id = '', , value = ''] } of sheet.records) if (id !== '' && !cells.has(id)) cells.set(id, visible(value));
  return { mark: sheet.records[0]?.cells[0] ?? '', cells };
}

function fromWorkbook(bytes: Buffer): ReceivedResponse {
  let read: ReturnType<typeof readWorkbook>;
  try {
    read = readWorkbook(bytes);
  } catch {
    // Endommagé, piégé ou d'un autre format : la même phrase, sans rien dire du contenu.
    throw refused();
  }
  const { mark, cells } = read;
  const formKey = mark.startsWith(WORKBOOK_MARK) ? mark.slice(WORKBOOK_MARK.length) : '';
  if (!FORM_KEY.test(formKey) || ![...cells.values()].every(isCleanText)) throw refused();
  const respondentName = oneLine(cells.get(NAME_ROW) ?? '');
  if (respondentName === '') throw refused(NO_NAME);
  if (respondentName.length > SURVEY_FILE_NAME_MAX) throw refused();
  return { formKey, respondentName, nonce: null, answersTo: (questions) => ({ answers: tidied(questions, answersFromCells(questions, cells)), unknown: unknownRows(questions, cells) }) };
}

/** Une réponse reçue, quelle que soit sa forme. */
export function readReceivedResponse(path: string): ReceivedResponse {
  const workbook = extname(path).toLowerCase() === '.xlsx';
  let bytes: Buffer;
  try {
    bytes = readBoundedFile(path, workbook ? WORKBOOK_MAX_BYTES : SURVEY_FILE_MAX_BYTES, WHAT);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Ce fichier n’a pas pu être lu.');
  }
  if (workbook) return fromWorkbook(bytes);
  const read = parseResponseFile(bytes.toString('utf8'));
  if (!read.ok) throw refused();
  const { formKey, nonce } = read.file;
  const respondentName = oneLine(visible(read.file.respondentName));
  if (respondentName === '') throw refused();
  const given = Object.entries(read.file.answers).map(([k, v]) => [k, typeof v === 'string' ? visible(v) : v] as const);
  const answersTo = (questions: readonly SurveyQuestion[]) => {
    const keys = new Set(questions.map((q) => q.field.key));
    const known = given.filter(([k]) => keys.has(k));
    return { answers: tidied(questions, Object.fromEntries(known)), unknown: given.length - known.length };
  };
  return { formKey, respondentName, nonce, answersTo };
}

/** Empreinte du contenu : le même contenu reçu deux fois a la même, quel que soit le nom du fichier. */
export const responseDigest = (formKey: string, respondentName: string, answers: Record<string, unknown>): string => checksumOf([formKey, respondentName, answers]);
