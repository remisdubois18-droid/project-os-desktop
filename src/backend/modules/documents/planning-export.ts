/**
 * Export en XML de projet (MSPDI) d'une version de planning importée comme pièce (mission 4 de L, part de L dans FMT-6,
 * réponse L-13 (3)) : lecture unique de R (`readers.ts`, `planningOf`), écriture pure `core/formats/mspdi-writer.ts`,
 * fichier dérivé écrit par l'aide commune des exports (R-41, `util/export-target.ts`), jamais une nouvelle version.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { mspdiXml } from '../../../core/formats/mspdi-writer';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { planningOf } from './readers';
import type { DocumentService } from './service';

const WHAT = 'Export en XML de projet';

export function exportProjectXml(ctx: ModuleContext, d: DocumentService, p: ApiParams<'documents.exportProjectXml'>): ApiResult<'documents.exportProjectXml'> {
  const session = ctx.requireSession();
  // Destination : aide commune R-41 (jamais dans l'espace ; remplacement seulement s'il est confirmé ; dossier existant).
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier XML de projet exporté', example: 'C:\\Users\\vous\\Documents\\planning.xml' });
  const v = d.versionFile(p.documentId, p.versionId);
  const model = planningOf(v.path, v.fileName, WHAT);
  const w = writeExportFile(target, mspdiXml(model), 'Le fichier XML de projet n’a pas pu être écrit à cet emplacement.');
  return { path: w.path, sha256: w.sha256, size: w.size, version: v.version, tasks: model.tasks.length, resources: model.resources.length, replaced: w.replaced };
}
