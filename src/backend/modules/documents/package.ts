/**
 * Paquets documentaires à base d'archive ZIP et de XML (OOXML, ODF) : lecture contrôlée, écriture atomique, analyse
 * des parties. Commun à tous les adaptateurs du module Documents (lot FMT-1 : généralisé depuis l'adaptateur DOCX, sans
 * second moteur ZIP — CH-07). Chaque adaptateur fournit son libellé d'erreur et ses parties obligatoires.
 */
import { closeSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from '../../util/fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import type { TemplateRemark, UnreadablePart } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { findActiveContent, type PackagePart, type WorkbookInside } from '../../../core/documents/active-content';
import { anonymizePart, findIdentifyingMetadata } from '../../../core/documents/library';
import { depthError, sizeError } from '../../../core/documents/active-content';
import { attr, depthExceeds, depthMessage, elements, parseXml, rawElementsExceed, rawNodeCount, rootElement, walk, XmlError, type XmlDocument } from '../../../core/documents/xml';
import { readBoundedFile } from '../../util/bounded-file';
import { officePassword, openDocumentPassword, passwordRefusal } from '../../util/file-password';
import { removeTreeSync, writeFileAtomic } from '../../util/files';
import { samePlace } from '../../util/place';
import { readRefusal, rethrowSilence } from '../../util/temp-files';
import { ZipReader, ZipWriter } from '../../util/zip';
import { plural } from '../../../core/domain/text';
import { sha256 } from '../../util/hash';
import { temporaryFolder } from '../../util/private-dir';

/**
 * Capacité des outils de lecture du module (paquets ZIP ou XML, lecteurs en lecture seule, ODF à plat, RTF, lecture des
 * publications) : au-delà, l'outil ne lit pas le fichier. C'est la borne d'un **outil**, jamais celle d'un document
 * (D-SD-5 du propriétaire, 18 octobre 2026 : aucune limite de taille d'un document en usage individuel) : un document
 * plus gros est accepté, conservé en entier, et son texte et son aperçu sont indisponibles (`PREVIEW_TOO_LARGE`). Un
 * modèle n'est utilisable que lu par ces outils : il reste borné par elle.
 */
export const READ_TOOL_MAX_BYTES = 50 * 1024 * 1024;

/**
 * Protection contre un paquet qui se décompresse démesurément : total des parties décompressées (200 Mio), exprimé sur
 * l'extraction et non sur la taille du fichier (même valeur qu'avant T2b : quatre fois l'ancienne borne).
 */
export const PACKAGE_EXPANDED_MAX_BYTES = 200 * 1024 * 1024;

/**
 * Ancien nom de `READ_TOOL_MAX_BYTES`, gardé pour les appelants existants (contrats par ajout seulement).
 * @deprecated N'est plus la borne d'un document (D-SD-5) : employer `READ_TOOL_MAX_BYTES`, capacité des outils de lecture.
 */
export const MAX_DOCUMENT_BYTES = READ_TOOL_MAX_BYTES;

/** Message d'un document plus gros que la capacité d'un outil de lecture (aperçu, texte, conversion) : document accepté. */
export const PREVIEW_TOO_LARGE = 'Aperçu indisponible pour ce fichier (trop gros pour le lecteur)';

const MO = (bytes: number) => Math.round(bytes / 1024 / 1024);

/** Un schéma s'ouvre dans sa rubrique : ni la visionneuse, ni l'aperçu du texte, ni un programme du poste ne le lisent. */
export const DIAGRAM_ELSEWHERE = 'Ce document est un schéma : ouvrez-le dans la rubrique « Schémas » du projet.';

/**
 * Aperçu (texte ou PDF) d'un document plus gros que la capacité de l'outil qui le lirait : indisponible, document intact.
 * `UNSUPPORTED` : l'opération n'est pas disponible pour ce fichier, rien n'est en faute.
 */
export function previewTooLarge(fileName: string, maxBytes = READ_TOOL_MAX_BYTES): PosError {
  return new PosError(
    'UNSUPPORTED',
    `${PREVIEW_TOO_LARGE} : « ${fileName} » dépasse ${MO(maxBytes)} Mo, capacité de l’outil de lecture. Le document est conservé en entier ; ouvrez-le dans l’éditeur du poste.`,
    { fileName, toolCapacity: true, maxBytes },
  );
}

/** Note d'une version dont le texte n'a pas été lu parce que le fichier dépasse la capacité de l'outil de lecture. */
export function textTooLargeNote(maxBytes = READ_TOOL_MAX_BYTES): string {
  return `${PREVIEW_TOO_LARGE} : texte non indexé pour la recherche (fichier de plus de ${MO(maxBytes)} Mo, capacité de l’outil de lecture). Le fichier est conservé en entier.`;
}

/**
 * Refus d'un outil de lecture au-delà de sa capacité. `details.toolCapacity` le distingue d'un fichier inexploitable :
 * le module Documents en fait « aperçu indisponible », jamais un refus du document. Message inchangé pour un modèle.
 */
export function readCapacityError(size: number): PosError {
  return new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${READ_TOOL_MAX_BYTES / 1024 / 1024} Mo.`, { toolCapacity: true, size, maxBytes: READ_TOOL_MAX_BYTES });
}

/** Vrai pour un refus dû à la capacité d'un outil (`readCapacityError`, ODF à plat, sortie du convertisseur). */
export function isToolCapacityError(e: unknown): boolean {
  return PosError.is(e) && typeof e.details === 'object' && e.details !== null && (e.details as { toolCapacity?: unknown }).toolCapacity === true;
}

export interface Entry {
  name: string;
  data: Buffer;
}

/** Erreur « fichier inexploitable » propre à un format (ex. « un document Word (.docx) »). */
export type InvalidPackage = (detail: string) => PosError;

export function invalidPackage(what: string): InvalidPackage {
  return (detail) => new PosError('VALIDATION', `Ce fichier n’est pas ${what} exploitable.`, { detail });
}

/** Lit toutes les entrées d'un paquet (tailles bornées, CRC contrôlés) ; `required` : parties obligatoires. */
export function readEntries(file: string, invalid: InvalidPackage, required: string[]): Entry[] {
  let size: number;
  try {
    const st = statSync(file);
    if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.', { path: file });
    size = st.size;
  } catch (e) {
    throw readRefusal(e, file);
  }
  if (size > READ_TOOL_MAX_BYTES) throw readCapacityError(size);
  let zip: ZipReader;
  try {
    zip = ZipReader.open(file);
  } catch (e) {
    rethrowSilence(e, file);
    if (PosError.is(e) && e.code === 'NOT_FOUND') throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: file });
    if (officePassword(file)) throw passwordRefusal(file);
    throw invalid(e instanceof Error ? e.message : String(e));
  }
  try {
    if (openDocumentPassword(zip)) throw passwordRefusal(file);
    return entriesOf(zip, invalid, required);
  } catch (e) {
    rethrowSilence(e, file);
    if (PosError.is(e) && e.code === 'VALIDATION') throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  } finally {
    zip.close();
  }
}

function entriesOf(zip: ZipReader, invalid: InvalidPackage, required: string[]): Entry[] {
  let total = 0;
  const entries: Entry[] = [];
  for (const entry of zip.entries) {
    total += entry.size;
    if (total > PACKAGE_EXPANDED_MAX_BYTES) throw invalid('contenu décompressé trop volumineux');
    entries.push({ name: entry.name, data: zip.read(entry) });
  }
  const missing = required.filter((r) => !entries.some((e) => e.name === r));
  if (missing.length) throw invalid(`parties ${missing.join(' ou ')} absentes`);
  checkNodeBudget(entries);
  return entries;
}

const SHEET_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
const WORKBOOK_PART = 'xl/workbook.xml';

/**
 * Lecture des classeurs rangés dans un document, pour la détection du contenu actif (D-1494). Tous ensemble, ils ne dépassent pas la borne d'un
 * seul paquet ; un classeur avec macros, chiffré, abîmé ou d'une autre forme rend `null`, et l'alerte reste.
 */
export function workbooksInside(entries: Entry[]): WorkbookInside {
  let left = PACKAGE_EXPANDED_MAX_BYTES;
  return (name) => {
    const found = entries.find((e) => e.name === name);
    if (!found) return null;
    const invalid = invalidPackage('un classeur');
    try {
      const zip = ZipReader.fromBytes(found.data);
      left -= zip.entries.reduce((n, e) => n + e.size, 0);
      if (left < 0) return null;
      const inner = entriesOf(zip, invalid, ['[Content_Types].xml', WORKBOOK_PART]);
      return overrideType(inner, WORKBOOK_PART, invalid) === SHEET_MAIN ? findActiveContent(packageParts(inner, ooxmlXmlParts(inner))) : null;
    } catch {
      return null;
    }
  };
}

/* ------------------------------------------------------------------ Budget de nœuds XML (EC-49, relance 5 de L) */

/** Nœuds XML au plus par partie et pour tout le fichier (éléments, attributs, textes, commentaires, instructions). */
export const MAX_PART_NODES = 2_000_000;
export const MAX_FILE_NODES = 4_000_000;

/**
 * Budget de nœuds contrôlé à la lecture du paquet, avant toute analyse (EC-49) : chaque partie au plus
 * `MAX_PART_NODES` nœuds, l'ensemble au plus `MAX_FILE_NODES` ; refus `VALIDATION` en français. Décompte linéaire sur
 * les octets (`rawNodeCount`), arrêté dès le dépassement. Toutes les parties sont comptées, quel que soit leur début
 * (relance 6, M2R5-L-2 : une partie précédée de texte ou de blancs reste analysable) ; en UTF-16, les octets nuls ne
 * font que majorer le décompte.
 */
export function checkNodeBudget(entries: Entry[]): void {
  let total = 0;
  for (const e of entries) {
    const n = rawNodeCount(e.data, Math.min(MAX_PART_NODES, MAX_FILE_NODES - total));
    if (n > MAX_PART_NODES) {
      throw new PosError('VALIDATION', `Ce fichier ne peut pas être analysé : la partie ${e.name} contient plus de ${MAX_PART_NODES.toLocaleString('fr-FR')} nœuds XML (éléments, attributs, textes ; fichier anormal ou fabriqué).`, { part: e.name, maxNodes: MAX_PART_NODES });
    }
    total += n;
    if (total > MAX_FILE_NODES) {
      throw new PosError('VALIDATION', `Ce fichier ne peut pas être analysé : ses parties XML comptent plus de ${MAX_FILE_NODES.toLocaleString('fr-FR')} nœuds au total (atteint à la partie ${e.name} ; fichier anormal ou fabriqué).`, { part: e.name, maxNodes: MAX_FILE_NODES });
    }
  }
}

/* ------------------------------------------------------------------ Décodage des parties XML (relance 2 de L) */

type XmlEncoding = 'utf8' | 'utf16le' | 'utf16be';

/**
 * Texte d'une partie XML : UTF-8 (avec ou sans BOM) ou UTF-16 (BOM, ou octets `<` nuls), les deux encodages admis par
 * l'OPC et l'ODF ; un encodage déclaré autre qu'UTF-8 ou UTF-16 rend la partie illisible (jamais lue comme de l'UTF-8).
 */
export function decodeXmlPart(data: Buffer): { text: string; encoding: XmlEncoding; bom: boolean } | { error: string } {
  const swap = (b: Buffer) => {
    const out = Buffer.from(b);
    out.swap16();
    return out;
  };
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) return { text: data.subarray(2).toString('utf16le'), encoding: 'utf16le', bom: true };
  if (data.length >= 2 && data[0] === 0xfe && data[1] === 0xff) {
    if ((data.length - 2) % 2) return { error: 'UTF-16 tronqué' };
    return { text: swap(data.subarray(2)).toString('utf16le'), encoding: 'utf16be', bom: true };
  }
  if (data.length >= 2 && data[0] === 0x3c && data[1] === 0x00) return { text: data.toString('utf16le'), encoding: 'utf16le', bom: false };
  if (data.length >= 2 && data[0] === 0x00 && data[1] === 0x3c) {
    if (data.length % 2) return { error: 'UTF-16 tronqué' };
    return { text: swap(data).toString('utf16le'), encoding: 'utf16be', bom: false };
  }
  const bom = data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf;
  const text = data.subarray(bom ? 3 : 0).toString('utf8');
  const declared = /^\s*<\?xml\b[^>]*?\bencoding\s*=\s*["']([^"']+)["']/.exec(text)?.[1];
  if (declared && !/^(utf-?8|utf-?16)$/i.test(declared)) return { error: `encodage déclaré « ${declared.slice(0, 40)} » non pris en charge (UTF-8 ou UTF-16 attendu)` };
  return { text, encoding: 'utf8', bom };
}

/** Réencode une partie modifiée dans l'encodage (et avec le BOM) d'origine. */
export function encodeXmlPart(text: string, encoding: XmlEncoding, bom: boolean): Buffer {
  if (encoding === 'utf8') return Buffer.concat([bom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(text, 'utf8')]);
  const le = Buffer.concat([bom ? Buffer.from([0xff, 0xfe]) : Buffer.alloc(0), Buffer.from(text, 'utf16le')]);
  if (encoding === 'utf16le') return le;
  le.swap16();
  return le;
}

/** Texte d'une partie, pour les contrôles qui lisent le texte brut ; `undefined` si illisible. */
export function partText(e: Entry): string | undefined {
  const d = decodeXmlPart(e.data);
  return 'text' in d ? d.text : undefined;
}

/** Parties transmises à la détection du contenu actif : texte décodé des parties choisies, ou motif d'illisibilité. */
export function packageParts(entries: Entry[], withText: RegExp | ((name: string) => boolean)): PackagePart[] {
  const test = typeof withText === 'function' ? withText : (name: string) => withText.test(name);
  return entries.map((e) => {
    if (!test(e.name)) return { name: e.name };
    const d = decodeXmlPart(e.data);
    return 'error' in d ? { name: e.name, error: d.error } : { name: e.name, text: d.text };
  });
}

/** Partie de relations au sens de l'OPC : un fichier `*.rels` rangé dans un dossier `_rels/` (M2R2-L-1). */
export const isRelsPart = (name: string) => /(^|\/)_rels\/[^/]*\.rels$/i.test(name);

/**
 * Type d'une partie selon `[Content_Types].xml` (règle de l'OPC) : son `Override` (nom de partie comparé en casse
 * ASCII), sinon le `Default` de son extension ; `undefined` s'il n'y a ni l'un ni l'autre (relance 2 de la mission 3,
 * R1-L-3 : le type de la partie PRINCIPALE, jamais un type cité ailleurs dans le fichier ; relance 3, LL3-5).
 */
export function overrideType(entries: Entry[], partName: string, invalid: InvalidPackage): string | undefined {
  const types = entries.find((e) => e.name === '[Content_Types].xml');
  if (!types) return undefined;
  const want = asciiLower(partName.startsWith('/') ? partName : `/${partName}`);
  const ext = asciiLower(want.slice(want.lastIndexOf('.') + 1));
  let byDefault: string | undefined;
  for (const e of elements(rootElement(parsePart(types, invalid)))) {
    const local = e.name.replace(/^.*:/, '');
    if (local === 'Override' && asciiLower((attr(e, 'PartName') ?? '').trim()) === want) return (attr(e, 'ContentType') ?? '').trim();
    // Règle de l'OPC (relance 3, LL3-5) : sans `Override`, le type d'une partie est celui du `Default` de son extension.
    if (local === 'Default' && byDefault === undefined && asciiLower((attr(e, 'Extension') ?? '').trim()) === ext) byDefault = (attr(e, 'ContentType') ?? '').trim();
  }
  return byDefault;
}

/**
 * Contrôle du type de la partie principale d'une variante OOXML (R1-L-3, R1-L-10) : refus explicite, par exemple pour
 * un modèle sans macros renommé en `.docm` et importé avant la relance 1 (refusé alors à la génération).
 */
export function checkMainType(entries: Entry[], partName: string, accepted: string[], what: string, expected: string, invalid: InvalidPackage): void {
  const type = overrideType(entries, partName, invalid);
  if (type !== undefined && accepted.includes(type)) return;
  throw new PosError('VALIDATION', `Ce fichier n’est pas ${what} exploitable : le type de sa partie principale (${type ?? 'non déclaré'}) ne correspond pas à son extension.`, {
    detail: `type non reconnu (${expected} attendu)`,
    mainType: type ?? null,
  });
}

/** Minuscules ASCII seulement (l'OPC compare les noms de parties sans tenir compte de la casse ASCII : M2R3-L-2). */
export const asciiLower = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** Type de contenu XML au sens de la RFC 7303 : `application/xml`, `text/xml` ou suffixe `+xml` (paramètres ignorés). */
export function isXmlContentType(type: string): boolean {
  const t = asciiLower(type.split(';')[0]!.trim());
  return t === 'application/xml' || t === 'text/xml' || t.endsWith('+xml');
}

/**
 * Parties XML d'un paquet OOXML (relances 2 à 4 de la mission 2 : M2R1-L-4, M2R2-L-1, M2R2-L-5, M2R3-L-1, M2R3-L-2).
 * Une partie est analysée si l'une de ces règles la retient : lue par l'adaptateur (`read`, ex. feuilles désignées par
 * les relations du classeur), nom en `.xml`, partie de relations (`_rels/*.rels`), Override d'un type XML (RFC 7303 ;
 * une partie déclarée plusieurs fois est retenue si l'une des déclarations est XML) ; à défaut d'Override, Default d'un
 * type XML pour son extension. Une image (`image/*`, SVG compris) ou un type binaire, même « openxmlformats »
 * (réglages d'impression, objet OLE, police incorporée, classeur incorporé), n'est jamais analysé comme XML, sauf si une
 * règle précédente retient la partie. Noms comparés en casse ASCII seulement.
 */
export function ooxmlXmlParts(entries: Entry[], read: string[] = []): (name: string) => boolean {
  const byRead = new Set(read.map(asciiLower));
  /** Nom de partie → au moins une déclaration XML. */
  const overrides = new Map<string, boolean>();
  const xmlExtensions = new Set<string>();
  const types = entries.find((e) => e.name === '[Content_Types].xml');
  const text = types ? decodeXmlPart(types.data) : null;
  // Nombre d'éléments borné avant l'analyse des types (M2R4-L-2 b).
  if (text && !('error' in text) && rawElementsExceed(text.text)) throw sizeError('[Content_Types].xml');
  if (text && !('error' in text)) {
    try {
      walk(rootElement(parseXml(text.text, { externalDoctype: true })), (el) => {
        const local = el.name.replace(/^.*:/, '');
        const type = attr(el, 'ContentType') ?? '';
        // Une image n'est jamais lue comme XML, même `image/svg+xml` (M2R2-L-5).
        const xml = isXmlContentType(type) && !/^\s*image\//i.test(type);
        if (local === 'Override') {
          const n = asciiLower((attr(el, 'PartName') ?? '').replace(/^\//, ''));
          overrides.set(n, (overrides.get(n) ?? false) || xml);
        }
        if (local === 'Default' && xml) xmlExtensions.add(asciiLower(attr(el, 'Extension') ?? ''));
      });
    } catch {
      // Types illisibles : la détection les signale ; seuls les noms `.xml`, les relations et les parties lues restent.
    }
  }
  return (name) => {
    const n = asciiLower(name);
    if (byRead.has(n) || /\.xml$/.test(n) || isRelsPart(n)) return true;
    const declared = overrides.get(n);
    if (declared !== undefined) return declared;
    return xmlExtensions.has(n.slice(n.lastIndexOf('.') + 1));
  };
}

/** Parties lues pour les métadonnées d'un paquet OOXML : parties XML au sens du type déclaré, hors relations (M2R2-L-9). */
export const ooxmlMetadataParts = (entries: Entry[]): ((name: string) => boolean) => {
  const xml = ooxmlXmlParts(entries);
  return (name) => xml(name) && !isRelsPart(name);
};

/** Entrée d'un paquet désignée par un nom de partie, comparé sans tenir compte de la casse ASCII (règle de l'OPC). */
export function entryByPartName(entries: Entry[], name: string): Entry | undefined {
  return entries.find((e) => e.name === name) ?? entries.find((e) => asciiLower(e.name) === asciiLower(name));
}

/** Texte réécrit d'une partie, dans l'encodage (et avec le BOM) de la partie d'origine. */
export function encodeLike(e: Entry, text: string): Buffer {
  const d = decodeXmlPart(e.data);
  return 'error' in d ? Buffer.from(text, 'utf8') : encodeXmlPart(text, d.encoding, d.bom);
}

/** Remplace un texte dans une partie XML en conservant son encodage (type de paquet d'un modèle → document). */
export function replaceInPart(e: Entry, from: string, to: string): Entry {
  const d = decodeXmlPart(e.data);
  if ('error' in d || !d.text.includes(from)) return e;
  return { name: e.name, data: encodeXmlPart(d.text.split(from).join(to), d.encoding, d.bom) };
}

export function parsePart(e: Entry, invalid: InvalidPackage): XmlDocument {
  const d = decodeXmlPart(e.data);
  if ('error' in d) throw invalid(`${e.name} : ${d.error}`);
  // Nombre d'éléments borné avant l'analyse (EC-49).
  if (rawElementsExceed(d.text)) throw sizeError(e.name);
  let doc: XmlDocument;
  try {
    doc = parseXml(d.text);
  } catch (err) {
    throw invalid(`${e.name} : ${err instanceof XmlError ? err.message : String(err)}`);
  }
  // Imbrication anormale : refus expliqué avant tout parcours récursif (M2R1-L-5).
  if (depthExceeds(rootElement(doc))) throw invalid(`${e.name} : ${depthMessage()}`);
  return doc;
}

/**
 * Écrit un paquet (archive composée en mémoire, puis écriture atomique commune `writeFileAtomic`) ; `first` : parties placées en tête, dans cet ordre
 * (`[Content_Types].xml` pour l'OOXML, `mimetype` pour l'ODF), les autres dans leur ordre d'origine ; `stored` :
 * parties stockées sans compression (`mimetype` de l'ODF, option `store` de l'utilitaire ZIP, réponse L-2).
 */
export function writeEntries(out: string, entries: Entry[], first: string[] = [], stored: string[] = []): void {
  // Archive composée en mémoire puis écriture atomique commune (relance 1 de la mission 3, M3-L-1) : aucun fichier
  // voisin de la cible n'est touché (un `<cible>.part` de l'utilisateur est conservé) ; dossier absent : créé, comme
  // pour toute écriture atomique du produit.
  writeFileAtomic(out, packageBytes(entries, first, stored), { failure: 'Le fichier n’a pas pu être écrit à cet emplacement.' });
}

/** Archive d'un paquet composée en mémoire (mêmes règles que `writeEntries`) ; pour les exports par l'aide commune R-41. */
export function packageBytes(entries: Entry[], first: string[] = [], stored: string[] = []): Buffer {
  const w = ZipWriter.inMemory();
  const head = first.flatMap((n) => entries.filter((e) => e.name === n));
  for (const e of [...head, ...entries.filter((e) => !first.includes(e.name))]) w.add(e.name, e.data, undefined, { store: stored.includes(e.name) });
  w.finish();
  return w.bytes();
}

/**
 * Paquets ODF seulement : parties qui ne portent jamais de métadonnées identifiantes (bibliothèques de macros et de
 * boîtes de dialogue, configuration de l'interface, manifeste), casse exacte comme la détection des macros. Cette
 * exemption ne vaut QUE pour la valeur `metadata` d'une partie ILLISIBLE, et jamais pour les flux fixes d'un
 * sous-document (`<dossier>/content.xml`, `styles.xml`, `meta.xml`, `settings.xml`, ex. objet incorporé `./Scripts`).
 * Détection et retrait des métadonnées lisent TOUTE partie `.xml` lisible, quel que soit son nom (relance 4, R3-L-1).
 */
export function odfNoMetadataPart(name: string): boolean {
  if (/(^|\/)(content|styles|meta|settings)\.xml$/.test(name)) return false;
  return /^(Basic|Dialogs|Scripts|Configurations2)\//.test(name) || name === 'META-INF/manifest.xml';
}
/** Règle d'exemption d'un format (par défaut : aucune partie exemptée, ex. OOXML). */
export type NoMetadataRule = (name: string) => boolean;
const NONE: NoMetadataRule = () => false;


/**
 * Parties XML illisibles : encodage non pris en charge, XML mal formé, déclaration de type AVEC sous-ensemble interne.
 * Une partie vide et une déclaration de type sans sous-ensemble interne (bibliothèques Basic de LibreOffice) ne sont
 * pas des parties illisibles (relance 2 de L, R1-L-1).
 */
/** Parties XML par défaut : nom en `.xml` (paquets ODF) ; les paquets OOXML passent `ooxmlMetadataParts`. */
const XML_NAME = (name: string) => /\.xml$/i.test(name);

export function unreadableParts(entries: Entry[], noMetadata: NoMetadataRule = NONE, xmlPart: (name: string) => boolean = XML_NAME): UnreadablePart[] {
  const out: UnreadablePart[] = [];
  for (const e of entries) {
    if (!xmlPart(e.name)) continue;
    const d = decodeXmlPart(e.data);
    let reason: string | null = null;
    if ('error' in d) reason = d.error;
    else if (d.text.trim() !== '') {
      if (rawElementsExceed(d.text)) throw sizeError(e.name);
      let doc: XmlDocument | null = null;
      try {
        doc = parseXml(d.text, { externalDoctype: true });
      } catch (err) {
        reason = err instanceof XmlError ? err.message : String(err);
      }
      // Imbrication anormale : refus expliqué (M2R1-L-5), même pour une partie sans métadonnée reconnue.
      if (doc && depthExceeds(rootElement(doc))) throw depthError(e.name);
    }
    if (reason !== null) out.push({ part: e.name, reason, metadata: !noMetadata(e.name) });
  }
  return out;
}

/** Métadonnées identifiantes des parties XML lisibles d'un paquet (« Auteur : … »), sans doublon. */
export function identifyingOf(entries: Entry[], xmlPart: (name: string) => boolean = XML_NAME): string[] {
  const found = entries.filter((e) => xmlPart(e.name)).flatMap((e) => {
    const text = partText(e);
    return text === undefined ? [] : findIdentifyingMetadata(e.name, text);
  });
  return [...new Set(found.map((f) => `${f.label} : ${f.value}`))];
}

/**
 * Copie d'un paquet sans ses métadonnées identifiantes : seules les parties qui en contiennent sont réécrites, dans
 * leur encodage d'origine ; rien à retirer : copie à l'identique (mêmes octets, mêmes dates des parties), jamais une
 * archive réécrite. Une partie illisible qui peut porter des métadonnées rend le retrait impossible à garantir : refus
 * explicite, aucune copie ; une autre partie illisible est signalée à l'inspection (`unreadable`), sans refus.
 */
export function anonymizedCopy(
  source: string,
  out: string,
  entries: Entry[],
  write: (out: string, entries: Entry[]) => void,
  noMetadata: NoMetadataRule = NONE,
  xmlPart: (name: string) => boolean = XML_NAME,
): string[] {
  const blocking = unreadableParts(entries, noMetadata, xmlPart).filter((u) => u.metadata);
  if (blocking.length) {
    throw new PosError(
      'VALIDATION',
      `Retrait des métadonnées identifiantes impossible : ${blocking.map((u) => `la partie ${u.part} est illisible (${u.reason})`).join(' ; ')}. Aucune copie n’a été faite : corrigez le fichier, ou conservez explicitement ses métadonnées.`,
      { unreadable: blocking },
    );
  }
  const removed: string[] = [];
  const cleaned = entries.map((e) => {
    if (!xmlPart(e.name)) return e;
    const d = decodeXmlPart(e.data);
    if ('error' in d) return e;
    const found = findIdentifyingMetadata(e.name, d.text);
    if (found.length === 0) return e;
    const part = anonymizePart(e.name, d.text);
    if (part === null) return e;
    removed.push(...found.map((f) => `${f.label} : ${f.value}`));
    return { name: e.name, data: encodeXmlPart(part, d.encoding, d.bom) };
  });
  // Rien à retirer : mêmes octets, relus puis écrits (fichier créé avec les droits par défaut), jamais par
  // `copyFileSync`, qui reporte la protection de la source sur la copie (audit du 2026-10-16, B1) :
  // - vérifié sous Linux (exécuté, `documents-readonly-real.test.ts`) : le mode 0o444 d'une version publiée était repris ;
  // - hypothèse forte, non exécutée sous Windows : `CopyFileW` copie l'attribut lecture seule (documentation Win32), que
  //   le `rmSync` du processus principal (Node d'Electron, lié à libc++) refuse de retirer (lu dans leurs sources).
  //
  // `out` est créé en **création exclusive** (`'wx'`) dans les deux branches (D231-PAQUET-WX, constat m6 de la revue de
  // D229-COPIES-SANS-LIEN ; même règle que la décision D-226 point 8, option a) : un lien posé à la place de `out`, même
  // sans cible, ou un fichier déjà présent n'est jamais suivi ni remplacé (refus `CONFLICT`, fichier visé intact). La
  // branche « métadonnées retirées » passe par l'écriture `write` de l'adaptateur (atomique : son renommage remplacerait
  // un lien posé entre-temps) : son résultat est produit dans un **dossier privé neuf** du système (nom court : la
  // longueur du nom de `out` n'y compte pas, relance 1), relu sans suivre de lien, puis déposé dans `out` en création
  // exclusive ; le dossier est retiré dans tous les cas.
  //
  // Comportement par rapport à l'avant-tranche, dit exactement (relances 2 et 3) :
  // - « métadonnées retirées » : le dossier de `out` manquant était déjà créé par `writeFileAtomic` (adaptateur) ; il
  //   l'est toujours (`mkdirSync` récursif), mais l'adaptateur n'écrit plus le fichier final : un échec d'écriture de
  //   `out` rend `INTERNAL` « Le fichier n’a pas pu être écrit à cet emplacement. » (texte générique, plus
  //   « Écriture du document impossible » pour l'ODT à plat), un échec du résultat intermédiaire rend `INTERNAL` qui
  //   nomme le dossier temporaire du système (`writtenBytes`), et `out` sous un fichier rend `INTERNAL` au lieu d'une
  //   erreur `mkdir` brute ;
  // - « rien à retirer » : un dossier absent donnait `ENOENT` ; il est maintenant créé (demande d'ORCH) ; les erreurs
  //   restantes sont l'erreur système brute (`out` sous un fichier : `ENOTDIR` sous Linux, `ENOENT` sous Windows).
  // Limite (D-232) : l'ouverture exclusive, comme `mkdirSync` récursif, suit le dossier de `out` s'il est un lien (déjà
  // présent, ou posé entre la création du dossier et l'ouverture) ; le contrôle du chemin réel ne le voit pas (ses deux
  // côtés suivent le même lien). La protection repose sur l'appelant, qui écrit dans un dossier privé neuf : l'import
  // (`storeTemplateFile`, D231-MODELES-SANS-LIEN) et l'export.
  const metadataRemoved = removed.length > 0;
  const bytes = metadataRemoved ? writtenBytes(cleaned, write) : readFileSync(source);
  const folder = dirname(out);
  if (!existsSync(folder)) {
    try {
      mkdirSync(folder, { recursive: true });
    } catch (e) {
      throw metadataRemoved ? writeFailure(e) : e;
    }
  }
  let fd: number;
  try {
    fd = createExclusive(out);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw metadataRemoved ? writeFailure(e) : e;
  }
  try {
    writeFileSync(fd, bytes);
  } catch (e) {
    // `out` vient d'être créé ici, en création exclusive : une copie partielle n'est jamais laissée.
    try {
      closeSync(fd);
    } catch {
      /* l'échec de l'écriture prime */
    }
    fd = -1;
    try {
      unlinkSync(out);
    } catch {
      /* rien de plus à faire : l'échec de l'écriture prime */
    }
    throw metadataRemoved ? writeFailure(e) : e;
  } finally {
    if (fd >= 0) closeSync(fd);
  }
  return [...new Set(removed)];
}

/** Refus **avant** l'ouverture (relevé de `lstat`, `EEXIST`) : rien n'a été ouvert, remplacé ni suivi. */
const occupied = (out: string): PosError => new PosError('CONFLICT', 'Un fichier ou un lien existe déjà à l’emplacement de la copie : rien n’a été remplacé ni suivi.', { target: out });

/**
 * Refus **après** l'ouverture (recoupement ou contrôle de place) : l'emplacement n'est pas celui qu'on a ouvert. Le texte est
 * neutre (relance 4) : le lien ou la jonction peut être là avant l'appel, sans rien qui ait « changé » ; il ne dit pas « ni
 * suivi » : un fichier vide a pu être créé à la cible d'un lien (limite de `createExclusive`). Le chemin est dans `details`.
 */
const displaced = (out: string): PosError =>
  new PosError('CONFLICT', 'L’emplacement de la copie n’est pas celui attendu (lien, jonction ou autre volume) : la copie n’a pas été faite. Un fichier vide a pu être créé à la cible.', { target: out, emptyFileMayRemain: true });

/**
 * Relevés du contrôle de place de `out` (D231-PAQUET-WX relance 3, sur le modèle de `COPY_PLACE` de `documents/service.ts`) :
 * chemin réel de Node et plate-forme du processus pour le produit ; un essai les remplace pour jouer une jonction vers un
 * chemin de volume (Windows), la casse d'un autre système ou la plate-forme (qui décide du contrôle d'appareil, relance 4) ; paramètres, jamais une variable d'environnement.
 */
export const ANON_PLACE: { realpath(path: string): string; platform?: NodeJS.Platform } = { realpath: (path) => realpathSync.native(path) };

/**
 * `out`, ouvert sous le descripteur `fd` de l'appareil `dev`, est-il à sa place ? Sous Windows, une jonction vers un chemin
 * de volume (`\\?\Volume{…}\…`) n'est pas vue comme un lien par `lstat` de Node (repli sur `stat`, qui la suit) : relevé et
 * recoupement la passent. Deux contrôles, sans lien à reconnaître :
 * - appareil, **sous Windows seulement** (`ANON_PLACE.platform`, sinon la plate-forme du processus) : celui du descripteur est
 *   celui du dossier de `out` (un autre volume est refusé) ; dossier illisible : pas de refus (`stat`, qui suit un dossier
 *   lui-même lié : jamais un faux refus). Règle et raison : sous overlayfs (Linux), un fichier rend l'appareil de sa couche
 *   et un dossier celui de l'overlay (couches sur deux systèmes de fichiers, xino désactivé, réglage par défaut du noyau) :
 *   la comparaison y refuserait à tort toute copie saine (régression de la relance 3, relevée à la relance 4). Sous Linux et
 *   macOS, `O_EXCL` refuse déjà tout lien au dernier élément : le contrôle n'y apporterait rien. Hypothèses non éprouvées
 *   sous Windows : le numéro de série du volume (`st_dev`) est le même pour un fichier et son dossier, et différent pour
 *   deux volumes ; deux volumes au même numéro de série (clones d'une image disque) ne sont pas distingués, et un volume
 *   sans lettre rend le chemin réel illisible : la jonction vers un tel clone passerait (limite écrite en D-232) ;
 * - chemin réel (toutes plates-formes) : celui de `out` est celui du dossier de `out` suivi du nom (`samePlace`, casse près sous Windows, forme
 *   Unicode près sous macOS) ; chemin réel qui ne se relève pas : pas de refus (jamais un faux refus).
 */
function atItsPlace(out: string, dev: bigint): boolean {
  const folder = dirname(out);
  if ((ANON_PLACE.platform ?? process.platform) === 'win32') {
    try {
      if (statSync(folder, { bigint: true }).dev !== dev) return false;
    } catch {
      /* appareil du dossier illisible : le chemin réel décide */
    }
  }
  let expected: string;
  let actual: string;
  try {
    expected = join(ANON_PLACE.realpath(folder), basename(out));
    actual = ANON_PLACE.realpath(out);
  } catch {
    return true;
  }
  return samePlace(actual, expected, ANON_PLACE.platform ?? process.platform);
}

/**
 * Crée `out` en création exclusive et rend son descripteur ; un fichier, un lien (même sans cible) ou un lien posé à
 * l'instant de l'ouverture est refusé (`CONFLICT`), jamais suivi.
 * - Sous Linux, `'wx'` (`O_EXCL`) refuse déjà tout lien au dernier élément ; le relevé de `lstat` qui précède le dit
 *   avant d'ouvrir et sert surtout à Windows ;
 * - sous Windows, `'wx'` devient `CREATE_NEW` sans `FILE_FLAG_OPEN_REPARSE_POINT` (libuv, `fs__open`) : doute fort, non
 *   exécuté, qu'il suive un lien sans cible et crée le fichier à sa cible. D'où : `lstat(out)` juste avant l'ouverture
 *   (quelque chose existe : refus sans ouvrir), puis, après l'ouverture, `lstat(out)` doit être un fichier ordinaire,
 *   pas un lien, de même appareil et même numéro que `fstat` du descripteur ; les identités sont lues en `bigint`
 *   (valeur exacte : le numéro de fichier NTFS tient sur 64 bits, au-delà de 2^53) ; sinon le descripteur est fermé et le
 *   refus rendu. Puis le **contrôle de place** (`atItsPlace`) : une jonction vers un chemin de volume, que `lstat` de Node
 *   suit, passe le relevé et le recoupement (même fichier vu des deux côtés) ; le chemin réel la trahit partout, l'appareil sous Windows seulement (voir `atItsPlace`).
 *   Écart : descripteur fermé, refus (`displaced`).
 *   Limite : un lien posé entre le relevé et l'ouverture, ou une jonction de ce genre, peut, sous Windows, faire créer un
 *   fichier **vide** à sa cible (Node n'a pas d'ouverture sans suivi sous Windows) ; aucun octet de la copie n'y est écrit,
 *   et ce fichier vide n'est jamais retiré (rien ne prouve qu'il soit le nôtre). Non éprouvé sous Windows.
 */
function createExclusive(out: string): number {
  if (lstatSync(out, { throwIfNoEntry: false })) throw occupied(out);
  let fd: number;
  try {
    fd = openSync(out, 'wx');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw occupied(out);
    throw e;
  }
  let ours = false;
  try {
    const placed = lstatSync(out, { bigint: true });
    const opened = fstatSync(fd, { bigint: true });
    ours = placed.isFile() && !placed.isSymbolicLink() && placed.dev === opened.dev && placed.ino === opened.ino && atItsPlace(out, opened.dev);
  } catch {
    ours = false;
  }
  if (!ours) {
    try {
      closeSync(fd);
    } catch {
      /* le refus prime */
    }
    throw displaced(out);
  }
  return fd;
}

/** Échec d'écriture de la copie : texte générique (l'écriture finale n'est plus celle de l'adaptateur). */
function writeFailure(e: unknown): PosError {
  return new PosError('INTERNAL', 'Le fichier n’a pas pu être écrit à cet emplacement.', { message: e instanceof Error ? e.message : String(e) });
}

/**
 * Octets qu'écrit `write` pour `entries`, produits dans un dossier privé neuf (`mkdtemp`, droits du propriétaire seul) du
 * système et jamais à côté de `out` : nom court (`c`), donc aucune contrainte de longueur de nom de `out` (relance 1 :
 * le temporaire voisin allongeait le nom de 61 octets et refusait en ENAMETOOLONG un modèle au nom long non latin) ;
 * personne d'autre ne peut y poser un lien. Relu **sans suivre de lien** (D-226 point 8, option a) : un lien posé à la
 * place du résultat est refusé (`CONFLICT`), jamais lu. Dossier retiré dans tous les cas (`removeTreeSync`, sans `rmSync`) ;
 * un retrait impossible n'efface ni le résultat ni l'erreur d'origine : il est tracé (`[documents:nettoyage]`, comme
 * `runInWorkDirectory`) en disant que le dossier contient une copie du modèle, sans prétendre que la copie est faite (il est
 * émis aussi sur un échec). Dépendance : le retrait des métadonnées exige un dossier temporaire du système utilisable ; si
 * `mkdtemp` échoue, ou si l'écriture du résultat intermédiaire échoue en `INTERNAL` (dossier plein : relance 3), `INTERNAL`
 * qui nomme ce dossier (rien n'est copié) ; toute autre erreur de l'écriture reste intacte.
 */
function writtenBytes(entries: Entry[], write: (out: string, entries: Entry[]) => void): Buffer {
  const unusable = (e: unknown): PosError =>
    new PosError('INTERNAL', `Le dossier temporaire du système est inutilisable ou plein (${tmpdir()}) : les métadonnées n’ont pas pu être retirées, rien n’a été copié. Libérez de la place ou corrigez ce dossier, ou conservez explicitement les métadonnées.`, {
      message: e instanceof Error ? e.message : String(e),
    });
  let directory: string;
  try {
    directory = temporaryFolder('project-os-anon-');
  } catch (e) {
    throw unusable(e);
  }
  const temp = join(directory, 'c');
  try {
    try {
      write(temp, entries);
    } catch (e) {
      // Un échec d'écriture dans ce dossier du système (plein, refusé) : l'adaptateur le rend en `INTERNAL` générique, qui
      // désignerait l'emplacement de la copie ; toute autre erreur (validation, conflit, erreur de l'appelant) reste intacte.
      throw PosError.is(e) && e.code === 'INTERNAL' ? unusable(e) : e;
    }
    try {
      return readBoundedFile(temp, Number.MAX_SAFE_INTEGER, 'La copie intermédiaire', { noFollow: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ELOOP') {
        throw new PosError('CONFLICT', 'Le résultat intermédiaire a été remplacé par un lien : rien n’a été copié.', { target: temp });
      }
      throw e;
    }
  } finally {
    try {
      removeTreeSync(directory);
    } catch (e) {
      console.warn(`[documents:nettoyage] Le dossier temporaire de la copie anonymisée n’a pas pu être supprimé : il contient une copie du modèle, supprimez-le (${directory}).`, e);
    }
  }
}

/**
 * Remarques non bloquantes d'une inspection, communes à tous les formats (CH-37) : contenu actif (EC-31), parties
 * illisibles (relance 2), métadonnées identifiantes (contrôle R-16 : leur retrait ne modifie pas le contenu visible),
 * images (logo possible).
 */
export function packageRemarks(activeContent: string[], identifying: string[], images: number, unreadable: UnreadablePart[] = []): TemplateRemark[] {
  const remarks: TemplateRemark[] = activeContent.map((a) => ({ code: 'active_content', message: `Contenu actif : ${a}` }));
  for (const u of unreadable) {
    remarks.push({
      code: 'unreadable_part',
      message: `Partie illisible (${u.part} : ${u.reason}) : elle n’est pas analysée. ${
        u.metadata
          ? 'Elle peut contenir des métadonnées identifiantes : leur retrait sera refusé ; conservez-les explicitement ou corrigez le fichier.'
          : 'Elle ne porte pas de métadonnées identifiantes (macros, configuration de l’interface ou manifeste) : leur retrait reste possible.'
      }`,
    });
  }
  const blocking = unreadable.filter((u) => u.metadata).map((u) => u.part);
  if (identifying.length) {
    remarks.push({
      code: 'identifying_metadata',
      message: blocking.length
        ? `Métadonnées identifiantes présentes (${identifying.join(' ; ')}) : leur retrait est impossible tant que ${blocking.join(', ')} reste illisible ; conservez-les explicitement ou corrigez le fichier. Le contenu visible (texte, noms, logos, images) reste à relire.`
        : `Métadonnées identifiantes présentes (${identifying.join(' ; ')}) : faites une copie qui les retire si le modèle doit rester sans appartenance ; ce retrait ne modifie pas le contenu visible (texte, noms, logos, images), qui reste à relire.`,
    });
  }
  if (images) remarks.push({ code: 'images', message: `${plural(images, 'image', 'images')} dans le modèle : vérifiez qu’il ne s’agit pas d’un logo ou d’une donnée réelle.` });
  return remarks;
}

/* ------------------------------------------------------------------ D-288 (Doc-F) : relevé de préservation */

/** Refus nommé d'un relevé de préservation (paquet hostile, hors bornes ou illisible) : jamais un gel, jamais une exception. */
export class PackageDigestRefusal extends Error {}

/** Repères de session de Word : attributs d'une balise, et réglages du document. */
const WORD_MARK_ATTRIBUTES = / (?:w:rsid[A-Za-z]*|w14:(?:paraId|textId|anchorId)|w15:paraId)="[0-9A-Fa-f]*"/g;
const WORD_MARK_PARENT = / w15:paraIdParent="[0-9A-Fa-f]*"/g;
const WORD_MARK_SETTINGS = /<w:rsids>(?:<w:rsid(?:Root)? w:val="[0-9A-Fa-f]*"\/>)*<\/w:rsids>|<w1[45]:docId w1[45]:val="[^"<>]*"\/>/g;
/** Description d'une police dans `word/fontTable.xml` : ce que Word en sait sur ce poste ce jour-là, pas ce que contient le document. */
const FONT_DESCRIPTION = /<w:(?:altName|panose1|charset|family|notTrueType|pitch|sig)(?: [^<>]*)?\/>/g;

/**
 * Partie de Word sans les repères tirés au hasard à chaque enregistrement (`w:rsid…`, `w14:paraId`, `w14:docId`…) : deux conversions
 * du même `.doc` ne diffèrent que par eux (recette du 26/12/2026), et le texte n'a pas changé pour autant. Remplacés dans les balises
 * seulement, jamais dans le texte. Table des polices : les noms et les polices incorporées comptent, leur description non. Une partie en UTF-16 reste comparée telle quelle.
 */
function withoutWordMarks(name: string, data: Buffer): Buffer {
  if (name === 'word/fonttable.xml') return Buffer.from(data.toString('latin1').replace(FONT_DESCRIPTION, ''), 'latin1');
  if (!/^word\/[^/]+\.xml$/.test(name) || !['w:rsid', 'w14:', 'w15:'].some((mark) => data.includes(mark))) return data;
  // latin1 : un caractère par octet, rien n'est perdu à l'aller ni au retour.
  const kept = data.toString('latin1').replace(WORD_MARK_SETTINGS, '').replace(/<[^<>]*>/g, (tag) =>
    // Commentaire répondant à un autre : le lien reste vu, sans son repère.
    tag.replace(WORD_MARK_ATTRIBUTES, '').replace(WORD_MARK_PARENT, ' w15:paraIdParent=""'),
  );
  return Buffer.from(kept, 'latin1');
}

/**
 * D-288 (Doc-F) — empreintes des parties d'un paquet Office (nom, taille, SHA-256 des octets décompressés, hors repères de session de Word), pour le relevé de
 * préservation (`core/documents/package-diff.ts`). Lecture seule et bornée avant toute décompression (`limits`) : taille du
 * fichier, nombre de parties, total **déclaré** décompressé (la décompression est elle-même bornée à la taille déclarée et le
 * CRC contrôlé, `ZipReader.read`) ; échéance `deadline` (horloge `now`) relevée entre deux parties. Aucun XML n'est analysé.
 * Paquet sans `[Content_Types].xml`, nom de partie en double (casse ASCII), partie illisible : refus nommé
 * (`PackageDigestRefusal`), message en français.
 */
export function packageDigests(
  path: string,
  limits: { fileBytes: number; expandedBytes: number; parts: number },
  deadline: number,
  now: () => number = Date.now,
): Array<{ name: string; size: number; digest: string }> {
  const MiB = (n: number) => `${Math.round(n / 1024 / 1024)} Mio`;
  let size: number;
  try {
    size = statSync(path).size;
  } catch (e) {
    rethrowSilence(e, path);
    throw new PackageDigestRefusal('le fichier de la version est introuvable ou illisible');
  }
  if (size > limits.fileBytes) throw new PackageDigestRefusal(`le fichier dépasse ${MiB(limits.fileBytes)}, borne du relevé`);
  let zip: ZipReader;
  try {
    zip = ZipReader.open(path);
  } catch (e) {
    rethrowSilence(e, path);
    throw new PackageDigestRefusal(`ce n’est pas un paquet Office lisible (${PosError.is(e) ? e.message : 'archive illisible'})`);
  }
  try {
    if (zip.entries.length > limits.parts) throw new PackageDigestRefusal(`le paquet compte ${zip.entries.length.toLocaleString('fr-FR')} parties, au-delà de ${limits.parts.toLocaleString('fr-FR')}`);
    const declared = zip.entries.reduce((n, e) => n + e.size, 0);
    if (declared > limits.expandedBytes) throw new PackageDigestRefusal(`son contenu décompressé dépasse ${MiB(limits.expandedBytes)} (paquet anormal ou fabriqué)`);
    const seen = new Set<string>();
    const out: Array<{ name: string; size: number; digest: string }> = [];
    for (const entry of zip.entries) {
      if (entry.name.endsWith('/')) continue; // dossier : aucune partie
      const key = asciiLower(entry.name.replace(/^\/+/, ''));
      if (seen.has(key)) throw new PackageDigestRefusal(`la partie ${entry.name.slice(0, 200)} figure deux fois (paquet anormal)`);
      seen.add(key);
      if (now() > deadline) throw new PackageDigestRefusal('la lecture dépasse la durée allouée au relevé');
      let data: Buffer;
      try {
        data = zip.read(entry);
      } catch (e) {
        rethrowSilence(e, path);
        throw new PackageDigestRefusal(`la partie ${entry.name.slice(0, 200)} est illisible (${PosError.is(e) ? String((e.details as { detail?: unknown } | undefined)?.detail ?? e.message) : 'archive endommagée'})`);
      }
      const compared = withoutWordMarks(key, data);
      out.push({ name: entry.name, size: compared.length, digest: sha256(compared) });
    }
    if (!seen.has('[content_types].xml')) throw new PackageDigestRefusal('la partie [Content_Types].xml manque : ce n’est pas un paquet Office');
    return out;
  } finally {
    zip.close();
  }
}
