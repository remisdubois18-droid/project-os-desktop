/**
 * Export en XML de projet (MSPDI) d'une version de planning importée comme pièce (mission 4 de L, part de L dans FMT-6,
 * réponse L-13 (3)) : lecture unique de R (`readers.ts`, `planningOf`), écriture pure `core/formats/mspdi-writer.ts`,
 * fichier dérivé écrit hors de l'espace (règles des autres exports), jamais une nouvelle version.
 */
import { existsSync } from 'node:fs';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { mspdiXml } from '../../../core/formats/mspdi-writer';
import { writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';
import { refuseInsideDirectory } from '../../util/paths';
import type { ModuleContext } from '../types';
import { planningOf } from './readers';
import type { DocumentService } from './service';

const WHAT = 'Export en XML de projet';

export function exportProjectXml(ctx: ModuleContext, d: DocumentService, p: ApiParams<'documents.exportProjectXml'>): ApiResult<'documents.exportProjectXml'> {
  const session = ctx.requireSession();
  refuseInsideDirectory(session.info.directory, p.targetPath, 'Le fichier XML de projet exporté');
  const exists = () => {
    if (existsSync(p.targetPath)) throw new PosError('CONFLICT', 'Un fichier porte déjà ce nom à cet emplacement : choisissez un autre nom.', { path: p.targetPath });
  };
  exists();
  const v = d.versionFile(p.documentId, p.versionId);
  const model = planningOf(v.path, v.fileName, WHAT);
  const data = Buffer.from(mspdiXml(model), 'utf8');
  exists();
  writeFileAtomic(p.targetPath, data, { failure: 'Le fichier XML de projet n’a pas pu être écrit à cet emplacement.' });
  return { path: p.targetPath, sha256: sha256(data), size: data.length, version: v.version, tasks: model.tasks.length, resources: model.resources.length };
}
