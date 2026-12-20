/**
 * Export d'une version vers les formats Office anciens ou Draw, avec le convertisseur déjà utilisé par le produit.
 * D-288 (Doc-C, ajout) : copie à l'identique d'une version de tout format, sans convertisseur (`identicalVersionCopy`,
 * `exportVersionCopy`).
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import type { ApiParams, ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { openCfb } from '../../../core/documents/cfb';
import { identicalCopyExtension, OFFICE_EXPORTS } from '../../../core/documents/office-exports';
import { isOutboundPresentation } from '../../../core/documents/pptx-outbound';
import { readBoundedFile } from '../../util/bounded-file';
import { sha256 } from '../../util/hash';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { convertFile, converterFamilyOf, requireConverter } from './converter';
import { checkFileName } from './export-board';
import { withOutboundSource } from './pptx-outbound';
import { readerFor } from './readers';
import type { DocumentService } from './service';
import { exportXlsbValues, XLSB_LIMITS, XLSB_WARNINGS, type XlsbExportResult } from './xlsb';

export async function exportOfficeFile(ctx: ModuleContext, d: DocumentService, p: ApiParams<'documents.exportOfficeFile'>): Promise<ApiResult<'documents.exportOfficeFile'>> {
  const session = ctx.requireSession();
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le document exporté', example: `C:\\Users\\vous\\Documents\\document.${p.format}` });
  if (extname(target.path).toLowerCase() !== `.${p.format}`) throw new PosError('VALIDATION', `Le fichier de destination doit porter l’extension .${p.format}.`);
  const v = d.versionFile(p.documentId, p.versionId);
  const format = OFFICE_EXPORTS[p.format];
  if (converterFamilyOf(v.fileName) !== format.family) throw new PosError('UNSUPPORTED', `Export ${format.label} : le document source n’appartient pas à cette famille de formats.`);
  if (p.format === 'xlsb') {
    if (p.acknowledgeLosses !== true) throw new PosError('VALIDATION', 'Confirmez les limites de l’export XLSB avant de choisir sa destination. Rien n’a été écrit.');
    const actorId = session.actor.id;
    const source = readBoundedFile(v.path, XLSB_LIMITS.sourceBytes, 'La version source XLSB', { noFollow: true, checkMtime: true });
    if (sha256(source) !== v.sha256) throw new PosError('WORKSPACE_INVALID', 'Les octets de la version ne correspondent pas à son empreinte enregistrée. Rien n’a été écrit.');
    let result: XlsbExportResult | undefined;
    let failure: unknown;
    try { result = await exportXlsbValues({ source, fileName: v.fileName }); } catch (error) { failure = error; }
    // Avertissement d'un dossier de travail resté (copie du classeur ; `runInWorkDirectory` dans xlsb.ts) : tout
    // avertissement de la conversion autre que les limites fixes du profil. Il accompagne le résultat publié, et aussi
    // chacun des refus qui suivent (relecture du correctif cleanup-readonly : il était abandonné, dossier laissé sans
    // avertissement ni trace).
    const leftover = result?.warnings.filter((w) => !(XLSB_WARNINGS as readonly string[]).includes(w)) ?? [];
    const requireCurrentSession = () => {
      if (session.isClosed || ctx.requireSession() !== session || session.actor.id !== actorId) throw new PosError('FORBIDDEN', 'L’espace ou le compte a changé pendant l’export XLSB. Rien n’a été écrit.');
    };
    try {
      requireCurrentSession();
      await ctx.app.checkAccess('documents.exportOfficeFile', p);
      requireCurrentSession();
    } catch (error) {
      // Espace, compte ou droits changés pendant la conversion : rien de la conversion n'est transmis, ni son refus (règle
      // ci-dessous), ni l'emplacement d'une copie du classeur restée, que le compte qui reçoit ce refus n'a peut-être pas
      // le droit de lire. Trace au journal du poste seulement ; un refus de conversion y porte son propre avertissement.
      if (leftover.length) console.error(`[documents] export XLSB refusé après la conversion : ${leftover.join(' ')}`);
      if (failure !== undefined) console.error('[documents] export XLSB : refus de la conversion non transmis (espace, compte ou droits changés) :', PosError.is(failure) ? failure.message : failure);
      throw error;
    }
    // Even conversion refusals may reveal document characteristics; check access before returning them.
    if (failure !== undefined) throw failure;
    if (!result) throw new PosError('INTERNAL', 'L’export XLSB n’a pas produit de résultat. Rien n’a été écrit.');
    try {
      const current = d.versionFile(p.documentId, p.versionId);
      if (current.version !== v.version || current.path !== v.path || current.fileName !== v.fileName || current.sha256 !== v.sha256 ||
        sha256(source) !== result.sourceSha256 ||
        sha256(readBoundedFile(current.path, XLSB_LIMITS.sourceBytes, 'La version source XLSB', { noFollow: true, checkMtime: true })) !== result.sourceSha256) {
        throw new PosError('CONFLICT', 'La version source a changé pendant l’export XLSB. Rien n’a été écrit.');
      }
      // Revalidate the chosen destination after the asynchronous conversion, then publish synchronously.
      const currentTarget = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: target.replacing && p.overwrite, what: 'Le document exporté', example: `C:\\Users\\vous\\Documents\\document.xlsb` });
      const written = writeExportFile(currentTarget, result.bytes, 'Le classeur XLSB n’a pas pu être écrit à cet emplacement.');
      return { ...written, version: v.version, converter: result.engine, warnings: result.warnings };
    } catch (error) {
      throw leftover.length ? withLeftoverNotice(error, leftover.join(' ')) : error;
    }
  }
  const sameDrawing = format.family === 'drawing' && extname(v.fileName).toLowerCase() === `.${p.format}`;
  const converter = sameDrawing ? null : await requireConverter(format.family, `Export ${format.label}`);
  // Dessin dans son propre format : copie à l'identique par la règle unique `identicalVersionCopy` (D-288, Doc-C), octets relus
  // et comparés à l'empreinte de la version.
  const bytes = converter
    ? await withOutboundSource(v, `Export ${format.label}`, (src) => convertFile(converter.path, src, format.filter, `Export ${format.label}`, { received: d.receivedFromOutside(p.documentId) })) // FIC-03.
    : (await identicalVersionCopy(v, `Export ${format.label}`)).bytes;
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

/**
 * Refus après une conversion dont le dossier de travail est resté : même règle que `runInWorkDirectory` (util/files.ts,
 * où elle n'est pas exportée) — une `PosError` garde son code et ses détails, son message suivi de l'avertissement ;
 * toute autre erreur devient `INTERNAL` (« Erreur interne inattendue », avertissement, code système seul en détail comme
 * à la frontière de l'API, erreur d'origine en `cause` pour le journal du poste).
 */
function withLeftoverNotice(e: unknown, notice: string): PosError {
  if (PosError.is(e)) return new PosError(e.code, `${e.message} ${notice}`, e.details);
  const code = (e as { code?: unknown } | null)?.code;
  const error = new PosError('INTERNAL', `Erreur interne inattendue. ${notice}`, typeof code === 'string' && code !== '' ? { systemCode: code } : undefined);
  return Object.assign(error, { cause: e });
}

/**
 * D-288 (Doc-C, ajout) — octets d'une **copie à l'identique** d'une version (règle unique des copies `docx` et `original` de
 * `documents.exportNative` et du dessin exporté dans son propre format par `exportOfficeFile`) : fichier de la version relu et comparé à son empreinte (`WORKSPACE_INVALID` sinon, rien n'est écrit),
 * aucun convertisseur. Seule exception, décidée (D-255/D-256) : une présentation OOXML qui porte des repères invisibles sort sans
 * eux (`withOutboundSource`, copie nettoyée et contrôlée dans un dossier de travail privé) ; la version de l'espace n'est jamais
 * réécrite. `what` : début des messages de refus du nettoyage (« Copie de la version »…).
 */
export async function identicalVersionCopy(v: { path: string; fileName: string; version: number; sha256: string }, what: string): Promise<{ bytes: Buffer; markersRemoved: boolean }> {
  const read = (path: string): Buffer => readFileSync(path);
  const check = (bytes: Buffer): Buffer => {
    if (sha256(bytes) !== v.sha256) throw new PosError('WORKSPACE_INVALID', `Le fichier de la version ${v.version} a changé pendant sa lecture : rien n’a été écrit.`);
    return bytes;
  };
  const bytes = check(read(v.path));
  if (!isOutboundPresentation(v.fileName)) return { bytes, markersRemoved: false };
  const out = await withOutboundSource(v, what, async (path) => ({ cleaned: path !== v.path, bytes: path === v.path ? bytes : read(path) }));
  return { bytes: out.bytes, markersRemoved: out.cleaned };
}

/**
 * D-288 (Doc-C, ajout) — `documents.exportNative` au format `original` : copie à l'identique d'une version de **tout** format
 * (XLSX, PPTX, DOCX, PDF, ODT…) à l'emplacement choisi, pour un destinataire. Destination d'abord (R-41, aide commune : jamais
 * dans l'espace, remplacement seulement confirmé, nom utilisable) ; puis la version (contrôlée par `versionFile`) ; la destination
 * doit porter l'extension du fichier de la version (règle `identicalCopyExtension`, partagée avec l'écran). Aucun programme tiers.
 */
export async function exportVersionCopy(ctx: ModuleContext, d: DocumentService, p: ApiParsedParams<'documents.exportNative'>): Promise<ApiResult<'documents.exportNative'>> {
  const session = ctx.requireSession();
  const what = 'La copie de la version';
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what, example: 'C:\\Users\\vous\\Documents\\document.xlsx', refuseTypedDirectory: true });
  checkFileName(target.path);
  const v = d.versionFile(p.documentId, p.versionId);
  const extension = identicalCopyExtension(v.fileName);
  if (identicalCopyExtension(target.path) !== extension) {
    throw new PosError('VALIDATION', extension
      ? `Le fichier de destination doit porter l’extension ${extension}, celle de la version ${v.version} : rien n’a été écrit.`
      : `La version ${v.version} n’a pas d’extension : le fichier de destination ne doit pas en porter. Rien n’a été écrit.`);
  }
  const copy = await identicalVersionCopy(v, 'Copie de la version');
  const w = writeExportFile(target, copy.bytes, `${what} n’a pas pu être écrite à cet emplacement.`);
  return { path: w.path, format: 'original', version: v.version, sha256: w.sha256, size: w.size, replaced: w.replaced, engine: 'Project OS', identical: !copy.markersRemoved, markersRemoved: copy.markersRemoved };
}
