/** Images d'une page Word (D-608) : octets lus dans le paquet, contrôlés avant tout affichage, ajoutés ou retirés à l'enregistrement. */
import type { NativePictureInput, NativePictures } from '../../../core/contracts/api/documents-native';
import { picturesIn, type TemplateDesign, type TemplatePage, type TemplateRunning, type TemplateRunningEdit } from '../../../core/contracts/api/documents-template-editor';
import { PosError } from '../../../core/contracts/errors';
import { inspectWhiteboardImage, whiteboardImageBytes } from '../../../core/diagrams/whiteboard-image';
import { sha256 } from '../../util/hash';
import { NATIVE_LIMITS } from '../../../core/contracts/api/documents';
import type { NativeBody } from '../../../core/documents/wordml';
import type { PageLogo } from '../../../core/documents/charter';
import type { NativeParts, PictureReader } from '../../../core/documents/wordml-parts';
import { MAIN_PART_NAME } from '../../../core/documents/wordml-build';
import { editPage, readPage } from '../../../core/documents/wordml-page';
import { parseXml, serializeXml } from '../../../core/documents/xml';
import { editRunning, readRunning, runningLogo, type LogoFile } from '../../../core/documents/wordml-running';
import { encodeLike, entryByPartName, isRelsPart, partText, type Entry } from './package';
import { IMAGE_MAX_PIXELS, imageDimensions, sniffImage } from './view';

/** Au-delà, une image reste un passage verrouillé : la page garderait trop d'octets en mémoire. */
const SHOWN_MAX_BYTES = 8 * 1024 * 1024;
/** Points de toutes les images d'une page : au-delà, les afficher ensemble épuiserait la mémoire du poste. */
const SHOWN_MAX_PIXELS = 4 * IMAGE_MAX_PIXELS;
const EXTENSION = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif', 'image/webp': 'webp' } as const;
const partName = (id: string, mime: keyof typeof EXTENSION) => `word/media/image-${id.slice(0, 16)}.${EXTENSION[mime]}`;

type Found = { id: string; mime: keyof typeof EXTENSION; data: Buffer };

function pictureIn(entry: Entry | undefined): Found | null {
  if (!entry || entry.data.length > SHOWN_MAX_BYTES) return null;
  const mime = sniffImage(entry.data);
  const size = mime && imageDimensions(entry.data);
  return mime && size && size.width * size.height <= IMAGE_MAX_PIXELS ? { id: sha256(entry.data), mime, data: entry.data } : null;
}

/** Lecteur des images d'un paquet, chaque partie lue une fois. Au-delà de `SHOWN_MAX_PIXELS`, les suivantes restent des passages verrouillés. */
export function pictureReader(entries: Entry[]): PictureReader {
  const read = new Map<string, Found | null>();
  let pixels = 0;
  return (name) => {
    if (!read.has(name)) {
      const found = pictureIn(entryByPartName(entries, name));
      const size = found && imageDimensions(found.data);
      if (size) pixels += size.width * size.height;
      read.set(name, pixels > SHOWN_MAX_PIXELS ? null : found);
    }
    const found = read.get(name);
    return found ? { id: found.id, mime: found.mime } : null;
  };
}

/** Images d'un paquet, par empreinte. Leur dossier n'est pas imposé : tous les logiciels ne les rangent pas dans `word/media`. */
function mediaOf(entries: Entry[], wanted: ReadonlySet<string>): Map<string, Found> {
  const out = new Map<string, Found>();
  for (const e of entries) {
    const found = wanted.size > out.size ? pictureIn(e) : null;
    if (found && wanted.has(found.id)) out.set(found.id, found);
  }
  return out;
}

const apiPictures = (found: ReadonlyMap<string, Found>): NativePictures => Object.fromEntries([...found].map(([id, p]) => [id, { mime: p.mime, data: p.data.toString('base64') }]));
const cited = (blocks: readonly { kind: string; picture?: string }[]) => new Set(blocks.flatMap((b) => (b.kind === 'image' && b.picture !== undefined ? [b.picture] : [])));

/** Octets des images que la page montre ; rien s'il n'y en a pas. */
export function shownPictures(entries: Entry[], body: NativeBody): { pictures?: NativePictures } {
  const found = mediaOf(entries, cited(body.blocks.map((b) => b.parsed)));
  return found.size === 0 ? {} : { pictures: apiPictures(found) };
}

const REFUSED = (problem: string) => new PosError('VALIDATION', `Une image n’est pas acceptée : ${problem} Rien n’a été enregistré.`);

/** D-676 : images d'une présentation composée, lues dans son fichier. */
export function designPictures(entries: Entry[], d: TemplateDesign): NativePictures {
  return apiPictures(mediaOf(entries, new Set(picturesIn(d).map((p) => p.id))));
}

/** D-676 : octets des images que cite une composition, envoyés par l'écran (contrôlés de nouveau) ou déjà dans son fichier. */
export function designBytes(d: TemplateDesign, sent: readonly NativePictureInput[], entries: Entry[]): Map<string, Uint8Array> {
  return knownBytes(new Set(picturesIn(d).map((p) => p.id)), sent, entries);
}

function knownBytes(wanted: ReadonlySet<string>, sent: readonly NativePictureInput[], entries: Entry[]): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>([...mediaOf(entries, wanted)].map(([id, p]) => [id, p.data]));
  for (const { id, data } of sent) {
    if (!wanted.has(id) || out.has(id)) continue;
    const read = whiteboardImageBytes(data);
    if (!read.ok) throw REFUSED(read.problem);
    if (sha256(read.bytes) !== id) throw REFUSED('son contenu ne correspond pas à son empreinte.');
    out.set(id, read.bytes);
  }
  return out;
}

/**
 * Images que la page cite et que la version de départ n'a pas : celles que l'écran envoie, contrôlées de nouveau, puis celles d'une
 * autre version du document (une image effacée puis remise, un brouillon fusionné). `earlier` : paquets des autres versions.
 */
export function offerPictures(parts: NativeParts, blocks: readonly { kind: string; picture?: string }[], sent: readonly NativePictureInput[], earlier: () => Iterable<Entry[]>): Entry[] {
  const out: Entry[] = [];
  const offer = (reference: string, p: Found) => {
    const part = partName(p.id, p.mime);
    parts.offer(reference, { id: p.id, part, mime: p.mime });
    out.push({ name: part, data: p.data });
  };
  const wanted = cited(blocks);
  for (const { id, data } of sent) {
    const read = whiteboardImageBytes(data);
    const verdict = read.ok ? inspectWhiteboardImage(read.bytes, 'stored') : read;
    if (!read.ok || !verdict.ok) throw REFUSED(verdict.ok ? '' : verdict.problem);
    if (wanted.delete(id)) offer(id, { id: sha256(read.bytes), mime: verdict.mime, data: Buffer.from(read.bytes) });
  }
  for (const id of wanted) if (parts.shows(id)) wanted.delete(id);
  if (wanted.size === 0) return out;
  for (const entries of earlier()) {
    for (const [id, p] of mediaOf(entries, wanted)) {
      offer(id, p);
      wanted.delete(id);
    }
    if (wanted.size === 0) break;
  }
  return out;
}

/** Parties du paquet après l'écriture de la page : images citées ajoutées, images que plus rien ne cite retirées. */
export function settlePictures(entries: Entry[], parts: NativeParts, offered: readonly Entry[], dropped: readonly string[]): Entry[] {
  const base = (name: string) => name.slice(name.lastIndexOf('/') + 1);
  const leaving = new Set(dropped.map((name) => entryByPartName(entries, name)));
  const relations = entries.filter((e) => isRelsPart(e.name) && !leaving.has(e) && !/^word\/_rels\/document\.xml\.rels$/i.test(e.name)).map((e) => partText(e) ?? '');
  const gone = new Set(dropped.flatMap((name) => (!isRelsPart(name) && relations.some((r) => r.includes(base(name))) ? [] : [entryByPartName(entries, name)])));
  const kept = entries.filter((e) => !gone.has(e));
  const added = new Set(parts.newPictures().map((p) => p.part));
  return [...kept, ...[...added].flatMap((name) => (entryByPartName(kept, name) ? [] : offered.filter((o) => o.name === name).slice(0, 1)))];
}

export function assertPageSize(content: Buffer): void {
  if (content.length > NATIVE_LIMITS.fileBytes) throw new PosError('VALIDATION', `Avec ses images, ce document dépasserait ${NATIVE_LIMITS.fileBytes / 1024 / 1024} Mio et ne s’ouvrirait plus ici. Retirez une image ; rien n’a été enregistré.`);
}

/* ------------------------------------------------------------------ En-tête et pied de page (D-678) */

const readerOf = (entries: Entry[]) => (name: string) => {
  const e = entryByPartName(entries, name);
  return e ? (partText(e) ?? null) : null;
};
function logoFile(id: string, bytes: Uint8Array): LogoFile | null {
  const verdict = inspectWhiteboardImage(bytes, 'stored');
  return verdict.ok ? { id, part: partName(id, verdict.mime), mime: verdict.mime, width: verdict.width, height: verdict.height } : null;
}

/** En-tête et pied d'un modèle Word, et le logo qu'ils montrent. */
export function runningOf(entries: Entry[]): { running: TemplateRunning; pictures: NativePictures } {
  const running = readRunning(readerOf(entries), (part) => {
    const found = pictureIn(entryByPartName(entries, part));
    return found && logoFile(found.id, found.data);
  });
  const logos = new Set([running.header?.logo, running.footer?.logo].filter((x) => x !== undefined));
  return { running, pictures: apiPictures(mediaOf(entries, logos)) };
}

/** Paquet avec cet en-tête et ce pied ; ce que l'ancien était seul à citer part avec lui. `before` : paquet d'avant la page, une image qui la quitte peut devenir le logo. */
export function withRunning(entries: Entry[], edit: TemplateRunningEdit, sent: readonly NativePictureInput[], before: Entry[]): Entry[] {
  const known = knownBytes(new Set([edit.header?.logo, edit.footer?.logo].filter((x) => x !== undefined)), sent, before);
  const logos = new Map([...known].map(([id, bytes]) => [id, { file: logoFile(id, bytes), bytes }]));
  const changes = editRunning(readerOf(entries), entries.map((e) => e.name), edit, (id) => logos.get(id)?.file ?? null);
  const citedBefore = mediaNames(entries);
  const kept = entries.flatMap((e) => {
    const name = [...changes.keys()].find((n) => entryByPartName(entries, n) === e);
    if (name === undefined) return [e];
    const text = changes.get(name)!;
    changes.delete(name);
    return text === null ? [] : [{ name: e.name, data: encodeLike(e, text) }];
  });
  const written = [...kept, ...[...changes].flatMap(([name, text]) => (text === null ? [] : [{ name, data: Buffer.from(text, 'utf8') }]))];
  for (const { file, bytes } of logos.values()) if (file && !entryByPartName(written, file.part)) written.push({ name: file.part, data: Buffer.from(bytes) });
  const citedNow = mediaNames(written);
  return written.filter((e) => !(citedBefore.has(baseOf(e.name)) && !citedNow.has(baseOf(e.name)) && /^word\/media\//i.test(e.name)));
}

/** Paquet avec cette page. Les places d'un en-tête et d'un pied écrits ici suivent la largeur du texte. */
export function withPage(entries: Entry[], page: TemplatePage): Entry[] {
  const { running } = runningOf(entries);
  const main = entryByPartName(entries, MAIN_PART_NAME)!;
  const doc = parseXml(partText(main) ?? '');
  editPage(doc, page);
  const placed = entries.map((e) => (e === main ? { name: e.name, data: encodeLike(e, serializeXml(doc)) } : e));
  const own = { ...(running.header ? { header: running.header } : {}), ...(running.footer ? { footer: running.footer } : {}) };
  return running.refusal || Object.keys(own).length === 0 ? placed : withRunning(placed, { ...own, skipFirst: running.skipFirst }, [], placed);
}
/** Page d'un paquet Word ; `null` : plusieurs parties, chacune avec la sienne. */
export const pageOf = (entries: Entry[]): TemplatePage | null => readPage(parseXml(partText(entryByPartName(entries, MAIN_PART_NAME)!) ?? ''));
const baseOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1).toLowerCase();
/** Noms des images que citent les relations du paquet. */
const mediaNames = (entries: Entry[]): Set<string> => new Set(entries.filter((e) => isRelsPart(e.name)).flatMap((e) => [...(partText(e) ?? '').matchAll(/Target="([^"]*media\/[^"]+)"/gi)].map((m) => baseOf(m[1]!))));

/** Logo de l'en-tête ou du pied écrit ici, pour l'impression sans convertisseur. */
export function pageLogo(entries: Entry[]): PageLogo | null {
  const logo = runningLogo(readerOf(entries));
  const picture = logo && pictureIn(entryByPartName(entries, logo.part));
  return picture ? { place: logo.kind, url: `data:${picture.mime};base64,${picture.data.toString('base64')}`, skipFirst: logo.skipFirst } : null;
}
