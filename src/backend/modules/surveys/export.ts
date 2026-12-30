/**
 * Export d'un sondage en CSV ou en ODS (chantier SONDAGES, D-258 ; résultat attendu 11). Écrivains communs seulement (`toCsv`,
 * `odsTablePackage`) et destination par l'aide commune (`export-target.ts`) : jamais dans l'espace, remplacement seulement s'il
 * est confirmé. Toute valeur est écrite comme du texte.
 *
 * Sondage anonyme : synthèse ou commentaires seuls (mélangés à chaque export), **jamais une ligne par personne** ; refusé avant
 * la clôture et sous le seuil — le fichier ne contiendrait qu'une phrase.
 */
import { randomInt } from 'node:crypto';
import type { ApiParsedParams } from '../../../core/contracts/api';
import type { SurveyExportFormat, SurveyExportResult } from '../../../core/contracts/api/surveys';
import { PosError } from '../../../core/contracts/errors';
import { toCsv } from '../../../core/domain/csv';
import { odsTablePackage } from '../../../core/spreadsheets/ods-write';
import { commentsTable, responsesTable, summaryTable, type ExportTable } from '../../../core/surveys';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
import { markAiFile } from '../../workspace/ai-mark';
import type { WorkspaceSession } from '../../workspace/session';
import type { SurveyService } from './service';

const FAILURE = 'Le fichier du sondage n’a pas pu être écrit à cet emplacement.';
const ODS_MIMETYPE = 'mimetype';

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function write(session: WorkspaceSession, table: ExportTable, sheet: string, format: SurveyExportFormat, targetPath: string, overwrite: boolean | undefined): SurveyExportResult {
  const target = prepareExportTarget(targetPath, { workspaceDir: session.info.directory, overwrite, what: 'Le fichier du sondage exporté', example: `C:\\Users\\vous\\Documents\\sondage.${format}`, extension: `.${format}` });
  let content: string | Buffer;
  if (format === 'csv') content = toCsv(table.header, table.rows);
  else {
    // Classeur ODF : `mimetype` en tête et sans compression, comme l'exige le format.
    const w = ZipWriter.inMemory();
    const parts = odsTablePackage(sheet, table.header, table.rows);
    for (const part of [...parts.filter((x) => x.name === ODS_MIMETYPE), ...parts.filter((x) => x.name !== ODS_MIMETYPE)]) {
      w.add(part.name, Buffer.from(part.text, 'utf8'), undefined, { store: part.name === ODS_MIMETYPE });
    }
    w.finish();
    content = markAiFile(session, w.bytes());
  }
  const written = writeExportFile(target, content, FAILURE);
  return { path: written.path, format, rows: table.rows.length, sha256: written.sha256, replaced: written.replaced };
}

export function exportResults(session: WorkspaceSession, svc: SurveyService, p: ApiParsedParams<'survey.exportResults'>): SurveyExportResult {
  const summary = svc.results(p.id);
  // Avant la clôture ou sous le seuil : refus, avec la phrase de la synthèse (aucun chiffre).
  if (summary.status !== 'ok') throw new PosError('VALIDATION', summary.message ?? 'Ce sondage n’a pas de synthèse à exporter.');
  const table = p.content === 'comments' ? commentsTable(summary, shuffled) : summaryTable(summary);
  return write(session, table, p.content === 'comments' ? 'Commentaires' : 'Synthèse', p.format, p.targetPath, p.overwrite);
}

export function exportResponses(session: WorkspaceSession, svc: SurveyService, p: ApiParsedParams<'survey.exportResponses'>): SurveyExportResult {
  // `responses` refuse un sondage anonyme : il n'a aucune ligne par personne.
  const responses = svc.responses(p.surveyId);
  const survey = svc.get(p.surveyId);
  return write(session, responsesTable(survey.questions, responses, { pseudonyms: p.pseudonyms === true }), 'Réponses', p.format, p.targetPath, p.overwrite);
}
