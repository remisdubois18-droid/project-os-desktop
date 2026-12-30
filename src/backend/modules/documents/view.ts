/**
 * Visionneuse de l'onglet Documents (B1-VISIONNEUSE-DOCUMENTS ; UC-26, UC-27, UC-30 ; D-59) : octets à afficher d'une
 * version. PDF et images sont rendus tels quels, leur genre contrôlé sur l'en-tête (jamais sur le seul nom) ; texte,
 * classeur, présentation et dessin passent par la dérivation commune du PDF (`derivePdf`). Rien n'est écrit, aucun cache.
 */
import { ADAPTERS } from './adapters';
import { closeSync, fstatSync, openSync, readSync } from '../../util/fs';
import { extname } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { PosError } from '../../../core/contracts/errors';
import { isDiagramFileName } from '../../../core/diagrams';
import { derivePdf, notesOf } from './conversions';
import { readerFor } from './readers';
import { DIAGRAM_ELSEWHERE, previewTooLarge, READ_TOOL_MAX_BYTES } from './package';
import type { Documents } from './on-shares';
import { viewKindOf, type ViewKind } from '../../../core/documents/view-formats';
import { removeWorkDirectory } from '../../util/files';
import { sha256 as sha256Hex } from '../../util/hash';
import { temporaryFolder } from '../../util/private-dir';

type ImageType = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

const UNREADABLE = 'Ce fichier n’a pas pu être lu : il est abîmé ou n’est pas du format annoncé.';

/** Type d'image annoncé par l'extension. */
const IMAGE_BY_EXTENSION: Readonly<Record<string, ImageType>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/** Type d'image d'après l'en-tête des octets ; `null` si ce n'en est pas une des cinq prises en charge. */
export function sniffImage(b: Uint8Array): ImageType | null {
  const at = (i: number, s: string) => s.split('').every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b.length >= 8 && b[0] === 0x89 && at(1, 'PNG') && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 6 && (at(0, 'GIF87a') || at(0, 'GIF89a'))) return 'image/gif';
  if (b.length >= 12 && at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  return null;
}

/** Au-delà de ce nombre de pixels, une image n'est pas affichée (fenêtre isolée, mémoire du poste). */
export const IMAGE_MAX_PIXELS = 100_000_000;

/** Dimensions annoncées par l'en-tête de l'image (PNG, JPEG, GIF, WebP) ; `null` si elles ne s'y lisent pas. */
export function imageDimensions(b: Buffer): { width: number; height: number } | null {
  const type = sniffImage(b);
  if (type === 'image/png' && b.length >= 24) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (type === 'image/gif' && b.length >= 10) return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  if (type === 'image/webp' && b.length >= 30) {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === 'VP8L' && b[20] === 0x2f) {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8 ' && b.length >= 30) return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    return null;
  }
  if (type === 'image/jpeg') {
    // Premier segment de début de trame (SOF0 à SOF15, hors DHT, JPG et DAC) : hauteur puis largeur.
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      if (marker === 0xff) {
        i += 1;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

/** Vrai si les octets commencent comme un PDF. */
export const isPdfHeader = (b: Uint8Array): boolean => b.length >= 5 && [0x25, 0x50, 0x44, 0x46, 0x2d].every((c, i) => b[i] === c);

/** « Aperçu du texte » sait-il lire ce format (`Documents.previewFile`, et le lecteur OneNote à part) ? */
const hasTextPreview = (fileName: string): boolean => {
  const lower = fileName.toLowerCase();
  return lower.endsWith('.one') || !!readerFor(fileName) || ADAPTERS.some((a) => a.extensions.some((ext) => lower.endsWith(ext)));
};

/**
 * Décision avant toute lecture : format pris en charge (sinon `UNSUPPORTED`, avec la suite possible) et taille dans la
 * capacité de l'outil (sinon « aperçu indisponible », le document reste intact : D-SD-5).
 */
export function decideViewable(fileName: string, size: number): ViewKind {
  const kind = viewKindOf(fileName);
  if (!kind) {
    const ext = extname(fileName).toLowerCase();
    if (isDiagramFileName(fileName)) throw new PosError('UNSUPPORTED', DIAGRAM_ELSEWHERE, { extension: ext });
    // « Aperçu du texte » n'est conseillé que s'il sait lire ce format : un `.md` y était refusé juste après (D-1317).
    const next = hasTextPreview(fileName) ? 'Pour lire le texte, essayez « Aperçu du texte » ; sinon ouvrez' : 'Ouvrez';
    throw new PosError('UNSUPPORTED', `Le format « ${ext || 'sans extension'} » ne peut pas être vu dans l’application. ${next} le fichier dans l’éditeur du poste.`, { extension: ext });
  }
  if (size > READ_TOOL_MAX_BYTES) throw previewTooLarge(fileName);
  return kind;
}

/**
 * Lit le fichier d'une version **une seule fois** et vérifie que ces octets-là portent l'empreinte attendue : le
 * fichier a pu être remplacé entre le contrôle de `versionFile` et cette lecture. La taille est bornée avant lecture
 * et sur ce qui a été lu.
 */
export function readVerifiedBytes(path: string, sha256: string, fileName: string): Buffer {
  const fd = openSync(path, 'r');
  try {
    const st = fstatSync(fd);
    if (!st.isFile()) throw new PosError('NOT_FOUND', `Le fichier « ${fileName} » est introuvable.`, { path });
    if (st.size > READ_TOOL_MAX_BYTES) throw previewTooLarge(fileName);
    const buf = Buffer.alloc(st.size);
    let done = 0;
    while (done < st.size) {
      const n = readSync(fd, buf, done, st.size - done, done);
      if (n === 0) break;
      done += n;
    }
    const bytes = done === st.size ? buf : buf.subarray(0, done);
    if (sha256Hex(bytes) !== sha256) {
      throw new PosError('WORKSPACE_INVALID', `Le fichier « ${fileName} » a été altéré sur le disque : il ne correspond plus à son empreinte.`, { path });
    }
    return bytes;
  } finally {
    closeSync(fd);
  }
}

export async function viewVersion(d: Documents, p: ApiParams<'documents.viewVersion'>): Promise<ApiResult<'documents.viewVersion'>> {
  // `versionFile` contrôle déjà l'empreinte (WORKSPACE_INVALID si altérée) ; la lecture ci-dessous la recontrôle sur les octets envoyés.
  const v = await d.versionFile(p.documentId, p.versionId);
  const kind = decideViewable(v.fileName, size(v.path));
  const base = { fileName: v.fileName, version: v.version };
  if (kind === 'converted') {
    // Les octets du PDF sont ceux que LibreOffice vient de produire (contrôlés `%PDF-`), jamais cru sur parole.
    const d2 = await derivePdf(v, 'Voir le document');
    const notes = notesOf(v);
    return { ...base, kind: 'pdf', converted: true, converter: d2.converter, dataBase64: d2.pdf.toString('base64'), ...(notes ? { notes } : {}) };
  }
  const checked = verifiedPdfOrImage(v.path, v.sha256, v.fileName, kind, (d) => `Cette image est trop grande pour être affichée (plus de 100 millions de pixels : ${d.width} × ${d.height}). Le document est conservé en entier ; ouvrez-le dans l’éditeur du poste.`);
  if (checked.kind === 'pdf') return { ...base, kind: 'pdf', converted: false, dataBase64: checked.bytes.toString('base64') };
  return { ...base, kind: 'image', imageType: checked.imageType, converted: false, dataBase64: checked.bytes.toString('base64') };
}

/** D-675 : pages d'un aperçu de modèle. Le document rempli et son PDF ne vivent que dans un dossier temporaire, retiré à la fin. */
export async function viewTemplate(d: Documents, p: ApiParams<'documents.viewTemplate'>, meeting?: MeetingDetail): Promise<ApiResult<'documents.viewTemplate'>> {
  const dir = temporaryFolder('project-os-apercu-modele-');
  try {
    const file = await d.previewFileOf(p.versionId, { projectId: p.projectId, ...(meeting ? { meeting, minutesVersion: p.minutesVersion } : {}) }, dir);
    const { pdf, converter } = await derivePdf(file, 'Aperçu du modèle');
    const notes = notesOf(file);
    return { fileName: file.fileName, converter, dataBase64: pdf.toString('base64'), ...(notes ? { notes } : {}) };
  } finally {
    await removeWorkDirectory(dir);
  }
}

/**
 * Octets **vérifiés** d'un PDF ou d'une image du poste, sans convertisseur : empreinte relue sur les octets (`readVerifiedBytes`),
 * en-tête `%PDF-` pour un PDF ; pour une image, type annoncé par l'extension et lu sur les octets (identiques), puis plafond de pixels
 * (`tooLarge` dit le refus dans les mots de l'écran appelant). Une seule règle pour la visionneuse des documents et la projection d'une
 * pièce de réunion (mandat D-288, tranche B-4 ; mise en commun par la coordination à l'intégration, CH-12).
 */
export function verifiedPdfOrImage(
  path: string,
  sha256: string,
  fileName: string,
  kind: 'pdf' | 'image',
  tooLarge: (dims: { width: number; height: number }) => string,
): { kind: 'pdf'; bytes: Buffer } | { kind: 'image'; bytes: Buffer; imageType: ImageType } {
  const bytes = readVerifiedBytes(path, sha256, fileName);
  if (kind === 'pdf') {
    if (!isPdfHeader(bytes)) throw new PosError('VALIDATION', UNREADABLE, { fileName });
    return { kind: 'pdf', bytes };
  }
  const announced = IMAGE_BY_EXTENSION[extname(fileName).toLowerCase()];
  if (!announced || sniffImage(bytes) !== announced) throw new PosError('VALIDATION', UNREADABLE, { fileName });
  const dims = imageDimensions(bytes);
  if (dims && dims.width * dims.height > IMAGE_MAX_PIXELS) throw new PosError('UNSUPPORTED', tooLarge(dims), { fileName, ...dims });
  return { kind: 'image', bytes, imageType: announced };
}

function size(path: string): number {
  const fd = openSync(path, 'r');
  try {
    return fstatSync(fd).size;
  } finally {
    closeSync(fd);
  }
}
