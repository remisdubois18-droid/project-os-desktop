/**
 * Opérations du module Documents qui passent par le convertisseur facultatif (mission 4 de L) : FMT-4, export PDF d'une
 * version de document. Le résultat du convertisseur n'est jamais cru : en-tête PDF contrôlé avant toute écriture.
 */
import { existsSync } from 'node:fs';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';
import { refuseInsideDirectory } from '../../util/paths';
import type { ModuleContext } from '../types';
import { convertFile, converterFamilyOf, requireConverter } from './converter';
import type { DocumentService } from './service';

const WHAT = 'Export PDF';

export async function exportPdf(ctx: ModuleContext, d: DocumentService, p: ApiParams<'documents.exportPdf'>): Promise<ApiResult<'documents.exportPdf'>> {
  const session = ctx.requireSession();
  // Jamais dans le dossier de l'espace ; un fichier existant n'est jamais remplacé (règles des autres exports).
  refuseInsideDirectory(session.info.directory, p.targetPath, 'Le fichier PDF exporté');
  if (existsSync(p.targetPath)) throw new PosError('CONFLICT', 'Un fichier porte déjà ce nom à cet emplacement : choisissez un autre nom.', { path: p.targetPath });
  const v = d.versionFile(p.documentId, p.versionId);
  const family = converterFamilyOf(v.fileName);
  if (!family) throw new PosError('UNSUPPORTED', `${WHAT} : le format de « ${v.fileName} » n’est pas pris en charge par la conversion en PDF.`, { fileName: v.fileName });
  const converter = await requireConverter(family, WHAT);
  const pdf = await convertFile(converter.path, v.path, 'pdf', WHAT);
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', `${WHAT} : le convertisseur a produit un fichier qui n’est pas un PDF ; il n’a pas été gardé.`);
  // Le dossier cible a pu être créé entre-temps : contrôle refait juste avant l'écriture.
  if (existsSync(p.targetPath)) throw new PosError('CONFLICT', 'Un fichier porte déjà ce nom à cet emplacement : choisissez un autre nom.', { path: p.targetPath });
  writeFileAtomic(p.targetPath, pdf, { failure: 'Le fichier PDF n’a pas pu être écrit à cet emplacement.' });
  return { path: p.targetPath, sha256: sha256(pdf), size: pdf.length, version: v.version, converter: converter.title };
}
