/**
 * Opérations du module Documents qui passent par le convertisseur facultatif (mission 4 de L) :
 * - FMT-4 : export PDF d'une version de document ;
 * - FMT-5 : import des formats binaires anciens (`.doc`, `.dot`, `.xls`, `.xlt`, `.xlsb`, `.ppt`, `.pot`, `.pps`) par
 *   conversion vers le format OOXML de la même famille ; le fichier converti suit ensuite le chemin ordinaire (adaptateur,
 *   budget de nœuds, contenu actif, métadonnées), comme un fichier importé : le résultat du convertisseur n'est jamais cru.
 */
import { chmodSync, closeSync, existsSync, lstatSync, mkdtempSync, openSync, rmSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';
import { refuseInsideDirectory } from '../../util/paths';
import type { ModuleContext } from '../types';
import { convertFile, converterFamilyOf, requireConverter } from './converter';
import type { DocumentService } from './service';

const WHAT = 'Export PDF';

/**
 * Aperçus fidèles (PDF produits pour être montrés dans leur dossier, puis ouverts dans la visionneuse du poste ; mission
 * 4, FMT-4 ; MC10-L-1) : un dossier **privé par session** dans le dossier temporaire du système (`mkdtemp`, droits 0700),
 * jamais dans l'espace ; fichiers 0600 ; un dossier devenu un lien symbolique ou appartenant à un autre compte est
 * refusé ; un aperçu de la même version remplace le précédent (jamais en suivant un lien). Le dossier est vidé quand la
 * session de l'espace est libérée (`dispose`, L-12 faite par la coordination) et, au plus tard, à la sortie du processus.
 */
export const PREVIEW_PREFIX = 'project-os-apercus-';

export class PreviewStore {
  private dir: string | null = null;
  private readonly onExit = () => this.dispose();

  /** Dossier privé, créé à la première écriture, contrôlé à chaque écriture. */
  private privateDir(): string {
    if (!this.dir) {
      this.dir = mkdtempSync(join(tmpdir(), PREVIEW_PREFIX));
      chmodSync(this.dir, 0o700);
      process.once('exit', this.onExit);
    }
    const st = lstatSync(this.dir);
    const uid = typeof process.getuid === 'function' ? process.getuid() : null;
    if (!st.isDirectory() || st.isSymbolicLink() || (uid !== null && st.uid !== uid) || (process.platform !== 'win32' && (st.mode & 0o077) !== 0)) {
      throw new PosError('VALIDATION', 'Aperçu fidèle : le dossier privé des aperçus a été remplacé ou ouvert à d’autres comptes ; rien n’y a été écrit.', { dir: this.dir });
    }
    return this.dir;
  }

  /** Écrit un aperçu (0600) ; un fichier ou un lien déjà présent sous ce nom est retiré d'abord, jamais suivi. */
  write(name: string, data: Uint8Array): string {
    const target = join(this.privateDir(), name);
    try {
      if (lstatSync(target, { throwIfNoEntry: false })) unlinkSync(target);
      const fd = openSync(target, 'wx', 0o600);
      try {
        writeSync(fd, data);
      } finally {
        closeSync(fd);
      }
    } catch (e) {
      throw new PosError('INTERNAL', 'L’aperçu PDF n’a pas pu être écrit dans le dossier temporaire.', { message: e instanceof Error ? e.message : String(e) });
    }
    return target;
  }

  /** Dossier des aperçus de la session (essais) ; `null` avant le premier aperçu. */
  get directory(): string | null {
    return this.dir;
  }

  /** Vide et retire le dossier des aperçus. */
  dispose(): void {
    process.removeListener('exit', this.onExit);
    if (!this.dir) return;
    try {
      rmSync(this.dir, { recursive: true, force: true });
    } catch {
      /* laissé au nettoyage du dossier temporaire du système */
    }
    this.dir = null;
  }
}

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

/** Aperçu fidèle d'une version de document : PDF écrit dans le dossier temporaire du système, chemin rendu. */
export async function previewPdf(d: DocumentService, store: PreviewStore, p: ApiParams<'documents.previewPdf'>): Promise<ApiResult<'documents.previewPdf'>> {
  const what = 'Aperçu fidèle';
  const v = d.versionFile(p.documentId, p.versionId);
  const family = converterFamilyOf(v.fileName);
  if (!family) throw new PosError('UNSUPPORTED', `${what} : le format de « ${v.fileName} » n’est pas pris en charge par la conversion en PDF.`, { fileName: v.fileName });
  const converter = await requireConverter(family, what);
  const pdf = await convertFile(converter.path, v.path, 'pdf', what);
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', `${what} : le convertisseur a produit un fichier qui n’est pas un PDF ; il n’a pas été gardé.`);
  const target = store.write(`${p.documentId}-v${v.version}.pdf`, pdf);
  return { path: target, version: v.version, converter: converter.title };
}

/** Formats binaires anciens (FMT-5) : format OOXML produit par la conversion, filtre de LibreOffice. */
export const LEGACY_FORMATS: Record<string, { ext: 'docx' | 'xlsx' | 'pptx'; filter: string }> = {
  '.doc': { ext: 'docx', filter: 'docx:MS Word 2007 XML' },
  '.dot': { ext: 'docx', filter: 'docx:MS Word 2007 XML' },
  '.xls': { ext: 'xlsx', filter: 'xlsx:Calc MS Excel 2007 XML' },
  '.xlt': { ext: 'xlsx', filter: 'xlsx:Calc MS Excel 2007 XML' },
  '.xlsb': { ext: 'xlsx', filter: 'xlsx:Calc MS Excel 2007 XML' },
  '.ppt': { ext: 'pptx', filter: 'pptx:Impress MS PowerPoint 2007 XML' },
  '.pot': { ext: 'pptx', filter: 'pptx:Impress MS PowerPoint 2007 XML' },
  '.pps': { ext: 'pptx', filter: 'pptx:Impress MS PowerPoint 2007 XML' },
};

/** Conversion d'un fichier binaire ancien, décrite pour la trace (description du modèle, note de version). */
export interface LegacyConversion {
  from: string;
  converter: string;
}

/** Phrase de trace d'une conversion. */
export function conversionNote(c: LegacyConversion): string {
  return `Converti depuis « ${c.from} » par ${c.converter} : relisez la mise en forme.`;
}

/**
 * Si `sourcePath` est un format binaire ancien, le convertit (copie isolée) en un fichier temporaire du format OOXML de
 * la même famille, portant le même nom de base, puis appelle `fn` avec ce fichier ; sinon appelle `fn` avec le fichier
 * d'origine. Le fichier temporaire est toujours supprimé ; l'original n'est jamais modifié.
 */
export async function withImportableSource<T>(sourcePath: string, fn: (path: string, conversion: LegacyConversion | null) => T | Promise<T>): Promise<T> {
  const legacy = LEGACY_FORMATS[extname(sourcePath).toLowerCase()];
  if (!legacy) return fn(sourcePath, null);
  const from = basename(sourcePath);
  const what = `Import de « ${from} » (format binaire ancien, par conversion)`;
  const converter = await requireConverter(converterFamilyOf(sourcePath)!, what);
  const data = await convertFile(converter.path, sourcePath, legacy.filter, what);
  const dir = mkdtempSync(join(tmpdir(), 'project-os-converti-'));
  try {
    const converted = join(dir, `${basename(from, extname(from))}.${legacy.ext}`);
    writeFileSync(converted, data);
    return await fn(converted, { from, converter: converter.title });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
