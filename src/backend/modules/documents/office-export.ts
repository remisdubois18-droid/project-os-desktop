/** Export d'une version vers les formats Office anciens ou Draw, avec le convertisseur déjà utilisé par le produit. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { openCfb } from '../../../core/documents/cfb';
import { OFFICE_EXPORTS } from '../../../core/documents/office-exports';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { convertFile, converterFamilyOf, requireConverter } from './converter';
import { readerFor } from './readers';
import type { DocumentService } from './service';

export async function exportOfficeFile(ctx: ModuleContext, d: DocumentService, p: ApiParams<'documents.exportOfficeFile'>): Promise<ApiResult<'documents.exportOfficeFile'>> {
  const session = ctx.requireSession();
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le document exporté', example: `C:\\Users\\vous\\Documents\\document.${p.format}` });
  if (extname(target.path).toLowerCase() !== `.${p.format}`) throw new PosError('VALIDATION', `Le fichier de destination doit porter l’extension .${p.format}.`);
  const v = d.versionFile(p.documentId, p.versionId);
  const format = OFFICE_EXPORTS[p.format];
  if (converterFamilyOf(v.fileName) !== format.family) throw new PosError('UNSUPPORTED', `Export ${format.label} : le document source n’appartient pas à cette famille de formats.`);
  const sameDrawing = format.family === 'drawing' && extname(v.fileName).toLowerCase() === `.${p.format}`;
  const converter = sameDrawing ? null : await requireConverter(format.family, `Export ${format.label}`);
  const bytes = converter ? await convertFile(converter.path, v.path, format.filter, `Export ${format.label}`) : readFileSync(v.path);
  // Ne jamais publier une erreur texte, une archive OOXML renommée ou un binaire d'une autre famille.
  if (format.stream) {
    const root = openCfb(bytes);
    const stream = root.children.find((entry) => entry.type === 'stream' && entry.name === format.stream);
    if (!stream || stream.read().length === 0) throw new PosError('VALIDATION', `Export ${format.label} : le résultat ne contient pas le document attendu ; rien n’a été écrit.`);
  } else {
    const dir = mkdtempSync(join(tmpdir(), 'project-os-export-dessin-'));
    try {
      const file = join(dir, `dessin.${p.format}`);
      writeFileSync(file, bytes, { mode: 0o600 });
      readerFor(file)!.paragraphs(file);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const w = writeExportFile(target, bytes, 'Le document exporté n’a pas pu être écrit à cet emplacement.');
  return { path: w.path, sha256: w.sha256, size: w.size, version: v.version, converter: converter?.title ?? null, replaced: w.replaced };
}
