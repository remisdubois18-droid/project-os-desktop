/**
 * Sortie d'une présentation hors de l'espace sans ses repères invisibles — chantier FMT-PPTX2 (UC-28).
 *
 * Réponse du propriétaire du 2026-11-18 (D-255) : quand une présentation `.pptx` générée sort de l'espace (export en
 * PDF, aperçu fidèle, visionneuse, copie exportée vers `.ppt`/`.pot`/`.pps`, copie du fichier d'un modèle), le fichier
 * produit ne contient plus aucun repère. Le fichier de l'espace n'est **jamais** réécrit : la sortie part d'une copie
 * nettoyée, écrite dans un dossier de travail privé retiré ensuite (`runInWorkDirectory`), ou de la copie temporaire
 * que l'appelant a déjà faite (modèle).
 *
 * Règles :
 * - présentation OOXML (`OUTBOUND_PRESENTATION_EXTENSIONS`) qui porte au moins un repère : toutes ses parties XML sont
 *   nettoyées (`stripOutboundMarkers` : textes, attributs, commentaires), réencodées comme à l'origine (`encodeLike`) ;
 * - sinon (autre format, présentation sans repère) : le chemin d'origine est rendu tel quel, aucune copie, **quelle que
 *   soit la taille du fichier et l'encodage de ses parties** (décision Q2 de l'orchestrateur, 2026-11-18 : la détection
 *   ne lit que les parties XML, sans plafond de taille du fichier) ;
 * - présentation qui porte des repères mais qu'on ne peut pas nettoyer (trop grosse pour l'outil de lecture, partie
 *   illisible qui peut porter un repère) : sortie refusée, message rattaché à l'export concerné ; un paquet qu'on ne sait
 *   pas ouvrir est refusé de même (on ne peut pas dire qu'il est sans repère) ;
 * - **contrôle final** sur le fichier écrit : une partie XML qui porte encore un repère fait refuser la sortie (« rien
 *   n'a été écrit »). Jamais une sortie douteuse.
 *
 * Limite : une partie binaire incorporée (classeur d'un graphique, objet OLE) n'est pas nettoyée.
 */
import { lstatSync } from '../../util/fs';
import { extname, join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { isOutboundPresentation, OUTBOUND_PRESENTATION_FORMATS, rawXmlHasMarker, stripOutboundMarkers } from '../../../core/documents/pptx-outbound';
import { serializeXml } from '../../../core/documents/xml';
import { runInWorkDirectory } from '../../util/files';
import { ZipReader } from '../../util/zip';
import { decodeXmlPart, encodeLike, isRelsPart, isToolCapacityError, ooxmlXmlParts, PACKAGE_EXPANDED_MAX_BYTES, parsePart, readEntries, writeEntries, type Entry } from './package';
import { officePassword, passwordRefusal } from '../../util/file-password';
import { temporaryFolder } from '../../util/private-dir';

const CONTENT_TYPES = '[Content_Types].xml';
const WORK_PREFIX = 'project-os-sortie-';
/**
 * ATQ-01 (audit du 21/12/2026) : plafond de la partie `[Content_Types].xml`, vérifié sur sa taille déclarée avant toute
 * décompression. Une vraie présentation en déclare quelques Kio ; un fichier piégé de 3,6 Mo en déclarait 3,5 Gio.
 */
export const CONTENT_TYPES_MAX_BYTES = 1024 * 1024;

/** Refus d'une sortie : la présentation porte (ou peut porter) des repères qui n'ont pas pu être retirés ; rien n'a été écrit. */
function refusal(what: string, detail: string): PosError {
  return new PosError(
    'UNSUPPORTED',
    `${what} : les repères invisibles de cette présentation n’ont pas pu être retirés (${detail}) ; rien n’a été écrit. Ouvrez-la dans l’éditeur du poste.`,
    { detail, markers: 'not_removed' },
  );
}

/**
 * Refus d'une sortie : la présentation n'a pas pu être lue, on ne peut donc pas vérifier qu'elle ne porte pas de repères ; rien
 * n'a été écrit (coordination, relecture de suivi de D-256 : message distinct de « repères non retirés », qui serait faux pour un
 * fichier qui n'en porte peut-être aucun).
 */
function unreadable(what: string, detail: string): PosError {
  return new PosError(
    'UNSUPPORTED',
    `${what} : cette présentation n’a pas pu être lue pour vérifier qu’elle ne porte pas de repères invisibles (${detail}) ; rien n’a été écrit. Ouvrez-la dans l’éditeur du poste.`,
    { detail, markers: 'unverified' },
  );
}

/** Repères possibles dans les **octets** d'une partie que l'application ne sait pas décoder (encodage inconnu). */
const UTF8_MARK = [Buffer.from('\u{E007B}', 'utf8'), Buffer.from('\u{E007D}', 'utf8'), Buffer.from('\u{E0023}', 'utf8')];
const UTF16_MARK = ['\u{E007B}', '\u{E007D}', '\u{E0023}'].flatMap((c) => {
  const le = Buffer.from(c, 'utf16le');
  const be = Buffer.from(le);
  be.swap16();
  return [le, be];
});

/**
 * Détection **prudente** sur les octets bruts d'une partie illisible (relance 1, I1 ; décision Q2 du 2026-11-18) :
 * vrai dès qu'un début, une fin ou un `#` de repère peut s'y trouver — caractère en UTF-8 ou UTF-16 (deux ordres
 * d'octets), ou référence numérique écrite en ASCII (tout encodage compatible ASCII). Faux : la partie ne porte aucun
 * repère et sort telle quelle. Un faux positif ne fait que refuser la sortie (jamais une sortie douteuse).
 */
function rawBytesMayHaveMarker(data: Buffer): boolean {
  if (UTF8_MARK.some((m) => data.includes(m)) || UTF16_MARK.some((m) => data.includes(m))) return true;
  return /&#(?:[xX]0*[eE]00(?:7[bBdD]|23)|0*(?:91762[79]|917539));/.test(data.toString('latin1'));
}

/** Vrai si une partie XML porte (ou, illisible, peut porter) un repère. */
function partMayHaveMarker(data: Buffer): boolean {
  const d = decodeXmlPart(data);
  return 'text' in d ? rawXmlHasMarker(d.text) : rawBytesMayHaveMarker(data);
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Parties XML qui portent (ou peuvent porter) un repère — relance 1, I1 (décision Q2 du 2026-11-18). **Aucun plafond de
 * taille du fichier** : seules les parties XML sont décompressées et lues (jamais les médias ni les parties binaires),
 * une à une ; leur total décompressé reste borné (`PACKAGE_EXPANDED_MAX_BYTES`, garde contre une archive piégée). Une
 * partie d'encodage inconnu est examinée sur ses octets (`rawBytesMayHaveMarker`). Un paquet qu'on ne sait pas ouvrir
 * est refusé : on ne peut pas dire qu'il est sans repère.
 */
function markedParts(file: string, what: string): string[] {
  let zip: ZipReader;
  try {
    zip = ZipReader.open(file);
  } catch (e) {
    if (officePassword(file)) throw passwordRefusal(file);
    throw unreadable(what, `présentation illisible : ${message(e)}`);
  }
  try {
    const types = zip.find(CONTENT_TYPES);
    // ATQ-01 : taille déclarée bornée AVANT toute décompression (jamais plusieurs Gio en mémoire pour un aperçu ou un PDF) ; une
    // partie de types démesurée n'est pas « illisible » mais piégée : refus, sans la lire par l'autre chemin.
    if (types && types.size > CONTENT_TYPES_MAX_BYTES) throw new Error('partie [Content_Types].xml démesurée une fois décompressée');
    let isXml: (name: string) => boolean;
    try {
      isXml = ooxmlXmlParts(types ? [{ name: CONTENT_TYPES, data: zip.read(types, { maxBytes: CONTENT_TYPES_MAX_BYTES }) }] : []);
    } catch {
      // Types illisibles : toutes les parties nommées en XML et les relations sont lues, sous le plafond global ci-dessous.
      isXml = (name) => /\.xml$/i.test(name) || isRelsPart(name);
    }
    let total = 0;
    const out: string[] = [];
    for (const entry of zip.entries) {
      if (!isXml(entry.name)) continue;
      total += entry.size;
      if (total > PACKAGE_EXPANDED_MAX_BYTES) throw new Error('parties XML trop volumineuses une fois décompressées');
      if (partMayHaveMarker(zip.read(entry, { maxBytes: PACKAGE_EXPANDED_MAX_BYTES }))) out.push(entry.name);
    }
    return out;
  } catch (e) {
    throw unreadable(what, `présentation illisible : ${message(e)}`);
  } finally {
    zip.close();
  }
}

/** Parties XML d'une présentation, nettoyées (seules celles qui portent un repère sont réécrites). */
function cleanedEntries(entries: Entry[], what: string): Entry[] {
  let isXml: (name: string) => boolean;
  try {
    isXml = ooxmlXmlParts(entries);
  } catch (e) {
    throw refusal(what, message(e));
  }
  return entries.map((e) => {
    if (!isXml(e.name) || !partMayHaveMarker(e.data)) return e;
    const d = decodeXmlPart(e.data);
    if ('error' in d) throw refusal(what, `partie ${e.name} illisible : ${d.error}`);
    const doc = parsePart(e, (detail) => refusal(what, `partie ${e.name} illisible : ${detail}`));
    stripOutboundMarkers(doc);
    return { name: e.name, data: encodeLike(e, serializeXml(doc)) };
  });
}

/**
 * Entrées d'un paquet **qui porte des repères**, pour le nettoyer ; un paquet trop gros pour l'outil de lecture ou
 * illisible est refusé, avec le message rattaché à l'export concerné (`what`).
 */
function entriesOf(file: string, what: string): Entry[] {
  try {
    return readEntries(file, (detail) => refusal(what, `présentation illisible : ${detail}`), [CONTENT_TYPES]);
  } catch (e) {
    if (PosError.is(e) && (e.details as { markers?: string } | undefined)?.markers === 'not_removed') throw e;
    if (isToolCapacityError(e)) throw refusal(what, `présentation trop grosse pour être nettoyée : ${message(e)}`);
    throw refusal(what, `présentation illisible : ${message(e)}`);
  }
}

/** Phrase du refus d'une présentation piégée à l'import (ATQ-01). */
export const INFLATED_PRESENTATION_REFUSAL =
  'Cette présentation annonce un contenu démesuré une fois décompressée (fichier piégé ou endommagé) : elle n’est pas importée. Rien n’a été modifié.';

/**
 * ATQ-01 (audit du 21/12/2026) : refus, **à l'import**, d'une présentation OOXML dont les parties XML déclarent plus que ce
 * que l'aperçu fidèle et l'export PDF accepteront de lire (`PACKAGE_EXPANDED_MAX_BYTES`, ou une partie `[Content_Types].xml`
 * de plus de 1 Mio). Seul le répertoire de l'archive est lu : rien n'est décompressé. Les médias et parties binaires ne
 * comptent pas (une vidéo incorporée reste importable). Un fichier qui n'est pas une archive lisible n'est pas refusé ici :
 * l'import garde sa règle d'avant (le fichier est rangé tel quel ; la sortie le refusera, illisible).
 */
export function refuseInflatedPresentation(path: string, fileName: string = path): void {
  if (!isOutboundPresentation(fileName)) return;
  let zip: ZipReader;
  try {
    // Un lien n'est jamais suivi ici (D234-IMPORT-DOCUMENT-SANS-LIEN) : la suite de l'import garde sa propre règle.
    if (lstatSync(path).isSymbolicLink()) return;
    zip = ZipReader.open(path);
  } catch {
    return;
  }
  try {
    let total = 0;
    for (const e of zip.entries) {
      if (e.name === CONTENT_TYPES && e.size > CONTENT_TYPES_MAX_BYTES) throw new PosError('VALIDATION', INFLATED_PRESENTATION_REFUSAL, { reason: 'inflated_package' });
      if (/\.xml$/i.test(e.name) || isRelsPart(e.name)) total += e.size;
    }
    if (total > PACKAGE_EXPANDED_MAX_BYTES) throw new PosError('VALIDATION', INFLATED_PRESENTATION_REFUSAL, { reason: 'inflated_package' });
  } finally {
    zip.close();
  }
}

/** Contrôle final du fichier écrit : aucune partie XML ne porte encore un repère (même lecture que la détection). */
function checkOutbound(file: string, what: string): void {
  const left = markedParts(file, what);
  if (left.length) throw refusal(what, `la partie ${left[0]} porte encore un repère`);
}

/** Écrit la copie nettoyée puis la contrôle (`checkOutbound`). */
function writeCleaned(file: string, entries: Entry[], what: string): void {
  writeEntries(file, entries, [CONTENT_TYPES]);
  checkOutbound(file, what);
}

const leftoverNotice = (directory: string): string =>
  `Le dossier de travail temporaire n’a pas pu être supprimé : il peut contenir une copie de la présentation, supprimez-le (${directory}).`;

/**
 * Exécute `task` sur le fichier qui sort de l'espace : la copie sans repère d'une présentation OOXML qui en porte
 * (dossier de travail privé, retiré avant de rendre la main), sinon `source.path` tel quel — **quelle que soit sa taille
 * et l'encodage de ses parties** (décision Q2). Une présentation qui porte des repères mais qu'on ne peut pas nettoyer
 * (trop grosse pour l'outil de lecture, partie illisible) est refusée ; le message commence par `what` (« Export PDF »,
 * « Aperçu fidèle »…). Le fichier `source.path` n'est jamais modifié.
 */
export async function withOutboundSource<T>(source: { path: string; fileName: string }, what: string, task: (path: string) => Promise<T>): Promise<T> {
  if (!isOutboundPresentation(source.fileName)) return task(source.path);
  if (markedParts(source.path, what).length === 0) return task(source.path);
  const entries = cleanedEntries(entriesOf(source.path, what), what);
  const { value, leftover } = await runInWorkDirectory(
    temporaryFolder(WORK_PREFIX),
    async (dir) => {
      // Même extension que la source : le convertisseur choisit son filtre d'après elle.
      const copy = join(dir, `presentation${extname(source.path).toLowerCase()}`);
      writeCleaned(copy, entries, what);
      return task(copy);
    },
    leftoverNotice,
  );
  if (leftover) console.warn(`[documents:nettoyage] ${what} : ${leftover}`);
  return value;
}

/**
 * Nettoie **en place** une copie temporaire déjà faite par l'appelant (fichier d'un modèle de présentation exporté :
 * `exportTemplateFile`) ; `format` : format de l'adaptateur du modèle. Rend `true` si des repères ont été retirés ; sans
 * repère, le fichier n'est pas touché. Ne jamais l'appeler sur un fichier de l'espace.
 */
export function stripOutboundCopy(file: string, format: string, what: string): boolean {
  if (!OUTBOUND_PRESENTATION_FORMATS.includes(format)) return false;
  if (markedParts(file, what).length === 0) return false;
  writeCleaned(file, cleanedEntries(entriesOf(file, what), what), what);
  return true;
}
