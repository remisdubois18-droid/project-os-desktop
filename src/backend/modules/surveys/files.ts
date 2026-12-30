/**
 * Fichiers de la réponse par fichier (chantier SONDAGES, D-258 ; sondages nominatifs seulement). Lecture **bornée** d'un fichier
 * venu d'ailleurs, écriture par l'aide commune des exports (jamais dans l'espace ; remplacement seulement s'il est confirmé).
 * Rien n'est gardé chez la personne qui répond hors du fichier qu'elle écrit : `readForm` et `writeResponseFile` ne touchent pas
 * la base.
 */
import { randomUUID } from 'node:crypto';
import type { ApiParsedParams } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { SURVEY_FILE_MAX_BYTES, SURVEY_FORM_EXTENSION, SURVEY_RESPONSE_EXTENSION, buildResponseFile, parseFormFile, type SurveyFormFile } from '../../../core/surveys';
import { readBoundedFile } from '../../util/bounded-file';
import { FORM_FILE_EXTENSIONS } from '../../../core/contracts/api/forms';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { formPage, type FormSheet } from '../../util/form-files/page';
import { formWorkbook } from '../../util/form-files/workbook';
import { markAiFile } from '../../workspace/ai-mark';
import type { WorkspaceSession } from '../../workspace/session';

const UNREADABLE = 'Ce fichier n’a pas pu être lu.';

/** Texte d'un fichier de sondage reçu : fichier ordinaire, au plus 1 Mio, UTF-8. */
export function readSurveyFile(path: string): string {
  let bytes: Buffer;
  try {
    bytes = readBoundedFile(path, SURVEY_FILE_MAX_BYTES, 'Le fichier de sondage');
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', UNREADABLE);
  }
  return bytes.toString('utf8');
}

function write(workspaceDir: string | null, content: string | Buffer, targetPath: string, overwrite: boolean | undefined, extension: string, what: string): { path: string; replaced: boolean } {
  const target = prepareExportTarget(targetPath, { workspaceDir, overwrite, what, example: `C:\\Users\\vous\\Documents\\sondage.${extension}`, extension: `.${extension}` });
  const written = writeExportFile(target, content, 'Le fichier n’a pas pu être écrit à cet emplacement.');
  return { path: written.path, replaced: written.replaced };
}

export function writeFormFile(session: WorkspaceSession, { text, sheet }: { text: string; sheet: FormSheet }, p: ApiParsedParams<'survey.exportForm'>): { path: string; replaced: boolean } {
  const workspaceDir = session.info.directory;
  if (p.kind) return write(workspaceDir, p.kind === 'page' ? formPage(sheet, p.look) : markAiFile(session, formWorkbook(sheet)), p.targetPath, p.overwrite, FORM_FILE_EXTENSIONS[p.kind], 'Le formulaire');
  return write(workspaceDir, text, p.targetPath, p.overwrite, SURVEY_FORM_EXTENSION, 'Le fichier de questionnaire');
}

export function readForm(p: ApiParsedParams<'survey.readForm'>): SurveyFormFile {
  const read = parseFormFile(readSurveyFile(p.filePath));
  if (!read.ok) throw new PosError('VALIDATION', read.message);
  return read.file;
}

/** Écrit le fichier de réponse : réponses contrôlées par le questionnaire reçu, valeur à usage unique tirée ici. */
export function writeResponseFile(workspaceDir: string | null, p: ApiParsedParams<'survey.writeResponseFile'>): { path: string; replaced: boolean } {
  // Le questionnaire repasse par la lecture prudente : un écran ne fait pas accepter une forme que le fichier n'aurait pas eue.
  const form = parseFormFile(JSON.stringify(p.form));
  if (!form.ok) throw new PosError('VALIDATION', form.message);
  const built = buildResponseFile({ form: form.file, nonce: randomUUID(), respondentName: p.respondentName, answers: p.answers });
  if (!built.ok) throw new PosError('VALIDATION', 'Certaines réponses ne sont pas valides.', built.issues);
  return write(workspaceDir, built.text, p.targetPath, p.overwrite, SURVEY_RESPONSE_EXTENSION, 'Le fichier de réponse');
}
