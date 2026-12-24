/** Images d'une page Word (D-608) : octets lus dans le paquet, contrôlés avant tout affichage, ajoutés ou retirés à l'enregistrement. */
import type { NativePictureInput, NativePictures } from '../../../core/contracts/api/documents-native';
import { PosError } from '../../../core/contracts/errors';
import { inspectWhiteboardImage, whiteboardImageBytes } from '../../../core/diagrams/whiteboard-image';
import { sha256 } from '../../util/hash';
import { NATIVE_LIMITS } from '../../../core/contracts/api/documents';
import type { NativeBody } from '../../../core/documents/wordml';
import type { NativeParts, PictureReader } from '../../../core/documents/wordml-parts';
import { entryByPartName, isRelsPart, partText, type Entry } from './package';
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

const cited = (blocks: readonly { kind: string; picture?: string }[]) => new Set(blocks.flatMap((b) => (b.kind === 'image' && b.picture !== undefined ? [b.picture] : [])));

/** Octets des images que la page montre ; rien s'il n'y en a pas. */
export function shownPictures(entries: Entry[], body: NativeBody): { pictures?: NativePictures } {
  const found = mediaOf(entries, cited(body.blocks.map((b) => b.parsed)));
  return found.size === 0 ? {} : { pictures: Object.fromEntries([...found].map(([id, p]) => [id, { mime: p.mime, data: p.data.toString('base64') }])) };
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
    if (!read.ok || !verdict.ok) throw new PosError('VALIDATION', `Une image n’est pas acceptée : ${verdict.ok ? '' : verdict.problem} Rien n’a été enregistré.`);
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
  const relations = entries.filter((e) => isRelsPart(e.name) && !/^word\/_rels\/document\.xml\.rels$/i.test(e.name)).map((e) => partText(e) ?? '');
  const gone = new Set(dropped.flatMap((name) => (relations.some((r) => r.includes(base(name))) ? [] : [entryByPartName(entries, name)])));
  const kept = entries.filter((e) => !gone.has(e));
  const added = new Set(parts.newPictures().map((p) => p.part));
  return [...kept, ...[...added].flatMap((name) => (entryByPartName(kept, name) ? [] : offered.filter((o) => o.name === name).slice(0, 1)))];
}

export function assertPageSize(content: Buffer): void {
  if (content.length > NATIVE_LIMITS.fileBytes) throw new PosError('VALIDATION', `Avec ses images, ce document dépasserait ${NATIVE_LIMITS.fileBytes / 1024 / 1024} Mio et ne s’ouvrirait plus ici. Retirez une image ; rien n’a été enregistré.`);
}
