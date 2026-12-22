/**
 * Opérations du module Documents qui passent par le convertisseur facultatif (mission 4 de L) :
 * - FMT-4 : export PDF d'une version de document ;
 * - FMT-5 : import des formats binaires anciens (`.doc`, `.dot`, `.xls`, `.xlt`, `.xlsb`, `.ppt`, `.pot`, `.pps`) par
 *   conversion vers le format OOXML de la même famille ; le fichier converti suit ensuite le chemin ordinaire (adaptateur,
 *   budget de nœuds, contenu actif, métadonnées), comme un fichier importé : le résultat du convertisseur n'est jamais cru.
 */
import { chmodSync, closeSync, lstatSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync, writeSync } from '../../util/fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { ConverterFamily } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { openCfb } from '../../../core/documents/cfb';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { readPdfText } from '../../util/pdf-text';
import type { ModuleContext } from '../types';
import { convertFile, converterFamilyOf, requireConverter } from './converter';
import { isOfficeConverter } from './office-converter';
import { readerFor } from './readers';
import { isToolCapacityError, previewTooLarge, READ_TOOL_MAX_BYTES, textTooLargeNote } from './package';
import type { ConvertedPieceText } from './service-support';
import type { Documents } from './on-shares';
import type { DocumentService } from './service';
import { slideNotes } from './pptx';
import { withOutboundSource } from './pptx-outbound';
import { LIBREOFFICE_MISSING, libreOfficeModuleMissing } from '../../../core/documents/view-formats';
import { removeTreeSync } from '../../util/files';

const WHAT = 'Export PDF';

/**
 * Aperçus fidèles (PDF produits pour être montrés dans leur dossier, puis ouverts dans la visionneuse du poste ; mission
 * 4, FMT-4 ; MC10-L-1) : un dossier **privé par session** dans le dossier temporaire du système (`mkdtemp`, droits 0700),
 * jamais dans l'espace ; fichiers 0600 ; un dossier devenu un lien symbolique ou appartenant à un autre compte est
 * refusé ; un aperçu de la même version remplace le précédent (jamais en suivant un lien). Le dossier est vidé quand la
 * session de l'espace est libérée (`dispose`, L-12 faite par la coordination) et, au plus tard, à la sortie du processus.
 * Après un arrêt brutal, le dossier resté en place (PDF du document en clair) est retiré au lancement suivant
 * (`cleanStalePreviews`, FDP-05) : chaque dossier porte le numéro de son processus ; celui d'un processus disparu, ou
 * sans numéro (version d'avant), est retiré.
 * Le magasin libéré ne s'écrit plus jamais (V-07) : une conversion qui finit après la fermeture, le verrouillage ou le
 * changement d'espace ne recrée pas de dossier ; son résultat est abandonné et l'appel le dit.
 */
export const PREVIEW_PREFIX = 'project-os-apercus-';

/**
 * Retire du dossier temporaire du système les dossiers d'aperçus laissés par un arrêt brutal (FDP-05, audit du 21/12/2026) :
 * marqueur d'un processus disparu, ou aucun marqueur (versions d'avant). Appelé au lancement par le processus principal,
 * avant la partie locale : l'application n'a qu'une instance par compte, aucun aperçu n'est en cours. Le dossier d'un
 * autre compte n'est pas lisible et reste en place. Rend les dossiers retirés ; ne lève jamais.
 */
export function cleanStalePreviews(parent: string = tmpdir()): string[] {
  const removed: string[] = [];
  let names: string[];
  try {
    names = readdirSync(parent);
  } catch {
    return removed;
  }
  const uid = typeof process.getuid === 'function' ? process.getuid() : null;
  for (const name of names) {
    if (!name.startsWith(PREVIEW_PREFIX)) continue;
    const dir = join(parent, name);
    try {
      const st = lstatSync(dir);
      // Un lien ou un dossier d'un autre compte n'est jamais parcouru.
      if (!st.isDirectory() || st.isSymbolicLink() || (uid !== null && st.uid !== uid)) continue;
      const owner = previewOwner(dir);
      if (owner !== null && processAlive(owner)) continue;
      removeTreeSync(dir);
      removed.push(dir);
    } catch {
      /* dossier retenu (antivirus, visionneuse ouverte) : repris au lancement suivant */
    }
  }
  return removed;
}

/** Fichier qui porte le numéro du processus propriétaire d'un dossier d'aperçus. */
const PREVIEW_OWNER_FILE = '.processus';

/** Numéro du processus noté dans le dossier, ou `null` (aucun marqueur, marqueur illisible). */
function previewOwner(dir: string): number | null {
  try {
    const pid = Number(readFileSync(join(dir, PREVIEW_OWNER_FILE), 'utf8').trim());
    return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/** Processus vivant (signal 0 : rien n'est envoyé) ; un refus de droits veut dire qu'il existe. */
function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export class PreviewStore {
  private dir: string | null = null;
  private disposed = false;
  private readonly onExit = () => this.dispose();

  /** Refus si l'espace de ces aperçus est fermé, verrouillé ou remplacé : à appeler après toute attente (V-07). */
  assertOpen(what: string): void {
    if (this.disposed) throw new PosError('CONFLICT', `${what} : l’espace n’est plus ouvert. Rien n’a été gardé ; rouvrez l’espace puis recommencez.`);
  }

  /** Dossier privé, créé à la première écriture, contrôlé à chaque écriture. */
  private privateDir(): string {
    if (!this.dir) {
      this.dir = mkdtempSync(join(tmpdir(), PREVIEW_PREFIX));
      chmodSync(this.dir, 0o700);
      process.once('exit', this.onExit);
      // Marqueur du processus : après un arrêt brutal, le lancement suivant reconnaît ce dossier abandonné (FDP-05).
      writeFileSync(join(this.dir, PREVIEW_OWNER_FILE), String(process.pid), { flag: 'wx', mode: 0o600 });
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
    this.assertOpen('Aperçu');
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

  /** Vide et retire le dossier des aperçus ; plus aucune écriture ensuite. */
  dispose(): void {
    this.disposed = true;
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

/** Refus d'un format que la conversion ne prend pas en charge : le format est nommé par son extension, jamais par le nom interne du fichier de la version. */
export function unsupportedPdfFormat(what: string, fileName: string): PosError {
  const extension = extname(fileName).toLowerCase();
  return new PosError('UNSUPPORTED', `${what} : le format « ${extension || 'sans extension'} » n’est pas pris en charge par la conversion en PDF.`, { extension });
}

export async function exportPdf(ctx: ModuleContext, d: Documents, p: ApiParams<'documents.exportPdf'>): Promise<ApiResult<'documents.exportPdf'>> {
  const session = ctx.requireSession();
  // Destination : aide commune R-41 (jamais dans l'espace ; remplacement seulement s'il est confirmé ; dossier existant).
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier PDF exporté', example: 'C:\\Users\\vous\\Documents\\document.pdf' });
  const v = await d.versionFile(p.documentId, p.versionId);
  const family = converterFamilyOf(v.fileName);
  if (!family) throw unsupportedPdfFormat(WHAT, v.fileName);
  const converter = await requireConverter(family, WHAT);
  const pdf = await withOutboundSource(v, WHAT, (src) => convertFile(converter.path, src, 'pdf', WHAT));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', `${WHAT} : le convertisseur a produit un fichier qui n’est pas un PDF ; il n’a pas été gardé.`);
  // Un fichier apparu depuis le contrôle n'est jamais remplacé sans confirmation (`writeExportFile`, R-7).
  const w = writeExportFile(target, pdf, 'Le fichier PDF n’a pas pu être écrit à cet emplacement.');
  return { path: w.path, sha256: w.sha256, size: w.size, version: v.version, converter: converter.title, replaced: w.replaced };
}

/** Aperçu fidèle d'une version de document : PDF écrit dans le dossier temporaire du système, chemin rendu. */
export async function previewPdf(d: Documents, store: PreviewStore, p: ApiParams<'documents.previewPdf'>): Promise<ApiResult<'documents.previewPdf'>> {
  const what = 'Aperçu fidèle';
  const v = await d.versionFile(p.documentId, p.versionId);
  const family = converterFamilyOf(v.fileName);
  if (!family) throw unsupportedPdfFormat(what, v.fileName);
  // Capacité de l'outil (D-SD-5) : un document plus gros reste accepté et intact ; son aperçu est dit indisponible avant
  // tout lancement du convertisseur.
  if ((regularFileSize(v.path) ?? 0) > READ_TOOL_MAX_BYTES) throw previewTooLarge(v.fileName);
  const converter = await requireConverter(family, what);
  // V-07 : l'espace a pu se fermer pendant la détection (rien n'est alors copié) ou pendant la conversion (rien n'est gardé).
  store.assertOpen(what);
  let pdf: Buffer;
  try {
    pdf = await withOutboundSource(v, what, (src) => convertFile(converter.path, src, 'pdf', what));
  } catch (e) {
    if (isToolCapacityError(e)) throw previewTooLarge(v.fileName);
    throw e;
  }
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', `${what} : le convertisseur a produit un fichier qui n’est pas un PDF ; il n’a pas été gardé.`);
  store.assertOpen(what);
  const target = store.write(`${p.documentId}-v${v.version}.pdf`, pdf);
  return { path: target, version: v.version, converter: converter.title };
}

/** PDF produit pour être montré : octets contrôlés (`%PDF-`, plafond de l'outil), convertisseur et famille. */
export interface DerivedPdf {
  pdf: Buffer;
  converter: string;
  family: ConverterFamily;
}

/**
 * Dérivation **commune** du PDF d'un fichier (B1-VISIONNEUSE-DOCUMENTS ; séance et visionneuse des documents) : famille
 * reconnue (et, si `only` est donné, égale à celle-ci), capacité de l'outil (D-SD-5), convertisseur capable de la
 * famille, contrôle `%PDF-` et plafond du résultat. Rien n'est écrit : l'appelant décide quoi faire des octets. Sans
 * LibreOffice ou avec un module manquant : `UNSUPPORTED` en une phrase (`details.converter` : `absent` ou `incomplete`,
 * `details.family`). `stillOpen` : refus de l'appelant qui gardera le résultat, si son espace s'est fermé pendant une attente.
 */
/** Nom de l'outil dans les phrases d'échec : Microsoft Office du poste (D-341) ou LibreOffice. */
const engineName = (path: string): string => (isOfficeConverter(path) ? 'Microsoft Office' : 'LibreOffice');

export async function derivePdf(source: { path: string; fileName: string }, what: string, only?: ConverterFamily, stillOpen: () => void = () => {}): Promise<DerivedPdf> {
  const family = converterFamilyOf(source.fileName);
  if (!family || (only && family !== only)) {
    throw new PosError('UNSUPPORTED', `${what} : « ${source.fileName} » n’est pas un fichier que le convertisseur sait rendre en PDF${only === 'presentation' ? ' (présentation attendue)' : ''}.`, { fileName: source.fileName });
  }
  if ((regularFileSize(source.path) ?? 0) > READ_TOOL_MAX_BYTES) throw previewTooLarge(source.fileName);
  let converter: { path: string; title: string };
  try {
    converter = await requireConverter(family, what);
  } catch (e) {
    if (e instanceof PosError && e.code === 'UNSUPPORTED') {
      const incomplete = (e.details as { converter?: string } | undefined)?.converter === 'incomplete';
      throw new PosError('UNSUPPORTED', incomplete ? libreOfficeModuleMissing(family) : LIBREOFFICE_MISSING, { ...(e.details as object), converter: incomplete ? 'incomplete' : 'absent', family });
    }
    throw e;
  }
  stillOpen();
  let pdf: Buffer;
  try {
    pdf = await withOutboundSource(source, what, (src) => convertFile(converter.path, src, 'pdf', what));
  } catch (e) {
    if (isToolCapacityError(e)) throw previewTooLarge(source.fileName);
    // Phrase pour la personne (le message d'origine, technique, reste dans `details.cause`) ; le code d'origine est gardé.
    if (e instanceof PosError && (e.code === 'VALIDATION' || e.code === 'INTERNAL')) {
      const slow = /délai/.test(e.message);
      // D-373 : motif rendu par Word, Excel ou PowerPoint (`details.officeReason`), dit à la personne : sans lui, un refus vu
      // sur un poste ne se diagnostique pas.
      const reason = (e.details as { officeReason?: unknown } | undefined)?.officeReason;
      const motif = isOfficeConverter(converter.path) && typeof reason === 'string' && reason ? reason : undefined;
      throw new PosError(
        e.code,
        slow
          ? `${what} : la conversion par ${engineName(converter.path)} a pris trop de temps et a été arrêtée. Ouvrez le fichier dans l’éditeur du poste.`
          : `${what} : ${engineName(converter.path)} n’a pas réussi à convertir ce fichier${motif ? ` (motif donné : ${motif})` : ''}. Ouvrez-le dans l’éditeur du poste.`,
        { fileName: source.fileName, cause: e.message },
      );
    }
    throw e;
  }
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', `${what} : ${engineName(converter.path)} n’a pas produit un PDF lisible pour ce fichier ; rien n’a été gardé. Ouvrez-le dans l’éditeur du poste.`);
  stillOpen();
  // La fenêtre est isolée du disque : elle reçoit les octets du PDF (plafond du lecteur, comme la pièce source).
  if (pdf.length > READ_TOOL_MAX_BYTES) throw previewTooLarge(source.fileName);
  return { pdf, converter: converter.title, family };
}

/**
 * Port de conversion ouvert au module des réunions (D-42, SCR-E5b ; exception nominative de `check-boundaries.mjs`) : PDF
 * dérivé d'un fichier de la famille « présentation » (pièce jointe de réunion, qui n'est pas un document), écrit dans le
 * dossier privé `store`. Rien n'est gardé ni synchronisé ; sans convertisseur pour les présentations : `UNSUPPORTED`.
 * Appelle la dérivation commune `derivePdf`.
 */
export async function deriveSlideDeckPdf(
  store: PreviewStore,
  source: { path: string; fileName: string; key: string },
): Promise<{ path: string; converter: string; pdfBase64: string; notes?: Array<string | null> }> {
  const { pdf, converter } = await derivePdf(source, 'Diapositives', 'presentation', () => store.assertOpen('Diapositives'));
  return { path: store.write(`diapositives-${source.key}.pdf`, pdf), converter, pdfBase64: pdf.toString('base64'), notes: notesOf(source) };
}

/** Notes de l'orateur par diapositive (E5c) : `.pptx` seulement ; toute autre famille ou lecture impossible → champ absent. */
export function notesOf(source: { path: string; fileName: string }): Array<string | null> | undefined {
  if (extname(source.fileName).toLowerCase() !== '.pptx') return undefined;
  try {
    return slideNotes(source.path);
  } catch {
    return undefined;
  }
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

/**
 * Pièces binaires dont le texte n'est lu que par conversion (décision R-44, preuve sur des fichiers d'essai sous licence
 * libre) : extension → format ODF produit par le convertisseur (lu ensuite par le lecteur en lecture seule de ce format).
 */
export const CONVERTED_PIECES: Readonly<Record<string, string>> = { '.vsd': 'odg', '.pub': 'odg' };

export const PUB_TEXT_LIMITS = { paragraphs: 20_000, chars: 5_000_000 };
const PUB_TEXT_NOTICE = 'Texte lu par conversion en ODG : mise en page, images et objets incorporés non indexés. Le fichier PUB original est conservé.';

/**
 * Octets d'une publication pour sa lecture par conversion. `READ_TOOL_MAX_BYTES` est la capacité de cette lecture, jamais
 * la taille d'un document (D-SD-5) : une publication plus grosse est importée sans texte (`withPublisherText`) et son
 * aperçu est dit indisponible (`previewFileText`) ; ce refus ne protège plus qu'un fichier grossi entre-temps.
 */
function publicationBytes(sourcePath: string): Buffer {
  const stat = statSync(sourcePath);
  if (!stat.isFile()) throw new PosError('VALIDATION', 'La publication doit être un fichier ordinaire.');
  if (stat.size > READ_TOOL_MAX_BYTES) throw previewTooLarge(basename(sourcePath));
  const content = readFileSync(sourcePath);
  if (content.length > READ_TOOL_MAX_BYTES) throw previewTooLarge(basename(sourcePath));
  return content;
}

/** Taille d'un fichier ordinaire, ou `null` (absent, autre chose qu'un fichier) : le refus revient au chemin ordinaire. */
function regularFileSize(path: string): number | null {
  try {
    const st = statSync(path);
    return st.isFile() ? st.size : null;
  } catch {
    return null;
  }
}

/** Contrôle de famille par le lecteur OLE existant, sans interprétation du binaire Publisher. */
function checkPublisher(bytes: Uint8Array): void {
  const root = openCfb(bytes);
  const stream = (name: string) => root.children.find((entry) => entry.type === 'stream' && entry.name === name)?.read();
  if (!stream('Contents')?.length || !Buffer.from(stream('\u0001CompObj') ?? []).includes(Buffer.from('MSPublisher.'))) {
    throw new PosError('VALIDATION', 'Ce fichier ne contient pas une publication Publisher lisible ; rien n’a été importé.');
  }
}

/**
 * Conversion puis lecture ODF contrôlée ; le convertisseur ne décide jamais seul que le résultat est exploitable.
 * `preview` (nom de la version montrée) : aperçu d'un document déjà enregistré ; au-delà de la capacité de l'outil
 * (source, produit du convertisseur ou lecture du produit), l'aperçu est dit indisponible (D-SD-5), le document n'est
 * jamais en cause. Sans `preview` (lecture à l'import d'une publication de la capacité), les refus restent ceux d'avant.
 */
async function convertedPieceText(sourcePath: string, what: string, preview?: string): Promise<{ paragraphs: string[]; converter: string }> {
  const ext = extname(sourcePath).toLowerCase();
  const target = CONVERTED_PIECES[ext];
  if (!target) throw new PosError('INTERNAL', `${what} : aucun format de conversion pour cette pièce.`);
  const capacity = (e: unknown): unknown => (preview !== undefined && isToolCapacityError(e) ? previewTooLarge(preview) : e);
  // Capacité de la lecture par conversion : dite avant tout lancement du convertisseur.
  if (preview !== undefined && (regularFileSize(sourcePath) ?? 0) > READ_TOOL_MAX_BYTES) throw previewTooLarge(preview);
  if (ext === '.pub') checkPublisher(publicationBytes(sourcePath));
  const converter = await requireConverter(converterFamilyOf(sourcePath)!, what);
  let data: Buffer;
  try {
    data = await convertFile(converter.path, sourcePath, `${target}:draw8`, what);
  } catch (e) {
    // Produit plus gros que la capacité du convertisseur : même issue pour un aperçu.
    throw capacity(e);
  }
  const dir = mkdtempSync(join(tmpdir(), 'project-os-piece-'));
  try {
    const converted = join(dir, `piece.${target}`);
    writeFileSync(converted, data, { mode: 0o600 });
    const reader = readerFor(converted);
    if (!reader) throw new PosError('INTERNAL', `${what} : aucun lecteur pour le format produit.`);
    let paragraphs: string[];
    try {
      paragraphs = reader.paragraphs(converted);
    } catch (e) {
      throw capacity(e);
    }
    if (ext === '.pub' && (paragraphs.length > PUB_TEXT_LIMITS.paragraphs || paragraphs.reduce((sum, p) => sum + p.length, 0) > PUB_TEXT_LIMITS.chars)) {
      throw new PosError('VALIDATION', `${what} : le texte dépasse les limites de ${PUB_TEXT_LIMITS.paragraphs.toLocaleString('fr-FR')} paragraphes ou ${PUB_TEXT_LIMITS.chars.toLocaleString('fr-FR')} caractères ; rien n’a été importé.`);
    }
    return { paragraphs, converter: converter.title };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Import Publisher : même instantané privé pour la lecture et la version conservée, jamais de substitution de l’original
 * par sa conversion. La lecture doit réussir avant toute création ; le service synchrone reçoit seulement son texte.
 */
export async function withPublisherText<T>(sourcePath: string, fn: (path: string, read?: ConvertedPieceText) => T | Promise<T>): Promise<T> {
  if (extname(sourcePath).toLowerCase() === '.pdf') return withPdfText(sourcePath, fn);
  if (extname(sourcePath).toLowerCase() !== '.pub') return fn(sourcePath);
  // Publication plus grosse que la capacité de sa lecture (D-SD-5) : document accepté sans texte, copié en flux par le
  // service depuis le fichier choisi ; le convertisseur n'est pas lancé.
  if ((regularFileSize(sourcePath) ?? 0) > READ_TOOL_MAX_BYTES) return fn(sourcePath, { text: '', note: textTooLargeNote() });
  const content = publicationBytes(sourcePath);
  const dir = mkdtempSync(join(tmpdir(), 'project-os-publication-'));
  try {
    const snapshot = join(dir, basename(sourcePath));
    writeFileSync(snapshot, content, { mode: 0o600 });
    const read = await convertedPieceText(snapshot, `Import du texte de « ${basename(sourcePath)} »`);
    return await fn(snapshot, { text: read.paragraphs.filter((p) => p.trim() !== '').join('\n'), note: `${PUB_TEXT_NOTICE} Convertisseur : ${read.converter}.` });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Import d'un PDF (recherche plein texte, audit FUN-09 / US-038) : son texte est lu par pdf.js dans un processus séparé
 * (`util/pdf-text.ts`) sur un **instantané privé**, le même que celui que le service enregistre (aucun écart entre le texte
 * cherché et le fichier gardé). Une lecture qui échoue ne refuse jamais le document : il est importé sans texte et la note de
 * sa version le dit. Au-delà de la capacité de lecture, le fichier choisi part tel quel au service (copie en flux, sans texte).
 */
async function withPdfText<T>(sourcePath: string, fn: (path: string, read?: ConvertedPieceText) => T | Promise<T>): Promise<T> {
  const size = regularFileSize(sourcePath);
  if (size === null) return fn(sourcePath);
  if (size > READ_TOOL_MAX_BYTES) return fn(sourcePath, { text: '', note: textTooLargeNote() });
  const content = readFileSync(sourcePath);
  const dir = mkdtempSync(join(tmpdir(), 'project-os-pdf-'));
  try {
    const snapshot = join(dir, basename(sourcePath));
    writeFileSync(snapshot, content, { mode: 0o600 });
    const read = await readPdfText(snapshot);
    return await fn(snapshot, { text: read.text, note: read.note ?? '' });
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // instantané encore tenu (antivirus, Windows) : l'import reste valable
    }
  }
}

/**
 * Aperçu du texte d'une version (`documents.previewFile`) : lecture directe ; pour une pièce de `CONVERTED_PIECES`,
 * conversion par le convertisseur facultatif (copie isolée, profil jetable) en un fichier temporaire privé, lu par le
 * lecteur du format produit, puis supprimé. Sans convertisseur : refus expliqué (« à faire sur ce poste »).
 */
export async function previewFileText(d: Documents, p: ApiParams<'documents.previewFile'>, resolved?: ReturnType<DocumentService['versionFile']>): Promise<ApiResult<'documents.previewFile'>> {
  const v = resolved ?? await d.versionFile(p.documentId, p.versionId);
  const target = CONVERTED_PIECES[extname(v.fileName).toLowerCase()];
  if (!target) return d.previewFile(p.documentId, p.versionId, v);
  const what = `Aperçu du texte de « ${v.fileName} » (par conversion)`;
  const read = await convertedPieceText(v.path, what, v.fileName);
  return { version: v.version, fileName: v.fileName, paragraphs: extname(v.fileName).toLowerCase() === '.pub' ? [PUB_TEXT_NOTICE, ...read.paragraphs] : read.paragraphs };
}
