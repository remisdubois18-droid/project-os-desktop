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
 * - sinon (autre format, présentation sans repère) : le chemin d'origine est rendu tel quel, aucune copie ;
 * - **contrôle final** sur le fichier écrit : une partie XML qui porte encore un début ou une fin de repère fait refuser
 *   la sortie (« rien n'a été écrit ») ; une présentation illisible (paquet abîmé, partie dans un encodage inconnu) est
 *   refusée de même : on ne sait pas dire qu'elle est sans repère. Jamais une sortie douteuse.
 *
 * Limite : une partie binaire incorporée (classeur d'un graphique, objet OLE) n'est pas nettoyée.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { isOutboundPresentation, OUTBOUND_PRESENTATION_FORMATS, rawXmlHasMarker, stripOutboundMarkers } from '../../../core/documents/pptx-outbound';
import { serializeXml } from '../../../core/documents/xml';
import { runInWorkDirectory } from '../../util/files';
import { decodeXmlPart, encodeLike, isToolCapacityError, ooxmlXmlParts, parsePart, readEntries, writeEntries, type Entry } from './package';

const CONTENT_TYPES = '[Content_Types].xml';
const WORK_PREFIX = 'project-os-sortie-';

/** Refus d'une sortie : la présentation n'a pas pu être lue ou nettoyée ; rien n'a été écrit. */
function refusal(what: string, detail: string): PosError {
  return new PosError(
    'UNSUPPORTED',
    `${what} : les repères invisibles de cette présentation n’ont pas pu être retirés (${detail}) ; rien n’a été écrit. Ouvrez-la dans l’éditeur du poste.`,
    { detail, markers: 'not_removed' },
  );
}

/** Parties XML d'une présentation, nettoyées ; `null` si aucune ne porte de repère (rien à faire). */
function cleanedEntries(entries: Entry[], what: string): Entry[] | null {
  let isXml: (name: string) => boolean;
  try {
    isXml = ooxmlXmlParts(entries);
  } catch (e) {
    throw refusal(what, e instanceof Error ? e.message : String(e));
  }
  let changed = false;
  const out = entries.map((e) => {
    if (!isXml(e.name)) return e;
    const d = decodeXmlPart(e.data);
    if ('error' in d) throw refusal(what, `partie ${e.name} illisible : ${d.error}`);
    if (!rawXmlHasMarker(d.text)) return e;
    const doc = parsePart(e, (detail) => refusal(what, `partie ${e.name} illisible : ${detail}`));
    stripOutboundMarkers(doc);
    changed = true;
    return { name: e.name, data: encodeLike(e, serializeXml(doc)) };
  });
  return changed ? out : null;
}

/** Entrées d'un paquet ; un paquet illisible est refusé (sauf la capacité de l'outil, dite telle quelle). */
function entriesOf(file: string, what: string): Entry[] {
  try {
    return readEntries(file, (detail) => refusal(what, `présentation illisible : ${detail}`), [CONTENT_TYPES]);
  } catch (e) {
    if (isToolCapacityError(e)) throw e;
    if (PosError.is(e) && (e.details as { markers?: string } | undefined)?.markers === 'not_removed') throw e;
    throw refusal(what, `présentation illisible : ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Contrôle final du fichier écrit : aucune partie XML ne porte encore un début ou une fin de repère. */
function checkOutbound(file: string, what: string): void {
  const entries = entriesOf(file, what);
  const isXml = ooxmlXmlParts(entries);
  for (const e of entries) {
    if (!isXml(e.name)) continue;
    const d = decodeXmlPart(e.data);
    if ('error' in d || rawXmlHasMarker(d.text)) throw refusal(what, `la partie ${e.name} porte encore un repère`);
  }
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
 * (dossier de travail privé, retiré avant de rendre la main), sinon `source.path` tel quel. Le fichier `source.path`
 * n'est jamais modifié. `what` : début des messages (« Export PDF », « Aperçu fidèle »…).
 */
export async function withOutboundSource<T>(source: { path: string; fileName: string }, what: string, task: (path: string) => Promise<T>): Promise<T> {
  if (!isOutboundPresentation(source.fileName)) return task(source.path);
  const entries = cleanedEntries(entriesOf(source.path, what), what);
  if (!entries) return task(source.path);
  const { value, leftover } = await runInWorkDirectory(
    mkdtempSync(join(tmpdir(), WORK_PREFIX)),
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
 * `exportTemplateFile`) ; `format` : format de l'adaptateur du modèle. Rend `true` si des repères ont été retirés.
 * Ne jamais l'appeler sur un fichier de l'espace.
 */
export function stripOutboundCopy(file: string, format: string, what: string): boolean {
  if (!OUTBOUND_PRESENTATION_FORMATS.includes(format)) return false;
  const entries = cleanedEntries(entriesOf(file, what), what);
  if (!entries) return false;
  writeCleaned(file, entries, what);
  return true;
}

/**
 * Octets qui sortent de l'espace (pièce jointe d'un envoi, prête pour CONN-M365-2) : ceux d'une copie sans repère pour
 * une présentation OOXML qui en porte, sinon les octets donnés (même objet). Dossier de travail privé retiré ensuite.
 */
export async function outboundBytes(fileName: string, bytes: Buffer, what: string): Promise<Buffer> {
  if (!isOutboundPresentation(fileName)) return bytes;
  const { value, leftover } = await runInWorkDirectory(
    mkdtempSync(join(tmpdir(), WORK_PREFIX)),
    async (dir) => {
      const file = join(dir, `presentation${extname(fileName).toLowerCase()}`);
      writeFileSync(file, bytes, { mode: 0o600 });
      const entries = cleanedEntries(entriesOf(file, what), what);
      if (!entries) return bytes;
      const clean = join(dir, `sortie${extname(fileName).toLowerCase()}`);
      writeCleaned(clean, entries, what);
      return readFileSync(clean);
    },
    leftoverNotice,
  );
  if (leftover) console.warn(`[documents:nettoyage] ${what} : ${leftover}`);
  return value;
}
