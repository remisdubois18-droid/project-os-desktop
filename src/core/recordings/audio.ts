/**
 * Fichiers audio importés (UC-30) : contrôle de la signature du format (le contenu doit correspondre à l'extension ;
 * M2-M-7) et nom conservé tronqué **sans perdre l'extension** (M2-M-6). Fonctions pures.
 */
import { portableFileName } from '../domain/archive-paths';

/** Nombre d'octets de tête lus pour reconnaître le format. */
export const AUDIO_SIGNATURE_BYTES = 16;

const ascii = (b: Uint8Array, at: number, s: string) => s.split('').every((c, i) => b[at + i] === c.charCodeAt(0));
const id3 = (b: Uint8Array) => ascii(b, 0, 'ID3');
/** Trame MPEG audio (synchronisation sur 11 bits). */
const mpegFrame = (b: Uint8Array) => b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0;
/** En-tête ADTS (AAC brut). */
const adts = (b: Uint8Array) => b[0] === 0xff && ((b[1] ?? 0) & 0xf6) === 0xf0;

const SIGNATURES: Record<string, { label: string; test: (b: Uint8Array) => boolean }> = {
  '.wav': { label: 'RIFF/WAVE', test: (b) => ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE') },
  '.mp3': { label: 'ID3 ou trame MPEG', test: (b) => id3(b) || mpegFrame(b) },
  '.m4a': { label: 'conteneur MP4 (ftyp)', test: (b) => ascii(b, 4, 'ftyp') },
  '.aac': { label: 'ADTS, ADIF ou ID3', test: (b) => adts(b) || ascii(b, 0, 'ADIF') || id3(b) },
  '.ogg': { label: 'Ogg (OggS)', test: (b) => ascii(b, 0, 'OggS') },
  '.oga': { label: 'Ogg (OggS)', test: (b) => ascii(b, 0, 'OggS') },
  '.opus': { label: 'Ogg (OggS)', test: (b) => ascii(b, 0, 'OggS') },
  '.webm': { label: 'EBML (WebM)', test: (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  '.mp4': { label: 'conteneur MP4 (ftyp)', test: (b) => ascii(b, 4, 'ftyp') },
  '.flac': { label: 'fLaC ou ID3', test: (b) => ascii(b, 0, 'fLaC') || id3(b) },
};

/**
 * Problème de signature d'un fichier audio (`null` si le début du fichier correspond au format de son extension).
 * Seule la signature est contrôlée : un fichier bien signé peut rester illisible ou tronqué (limite écrite).
 */
export function audioSignatureProblem(ext: string, head: Uint8Array): string | null {
  const sig = SIGNATURES[ext.toLowerCase()];
  if (!sig) return `Format audio non accepté (${ext || 'sans extension'}).`;
  return sig.test(head) ? null : `Le contenu du fichier ne correspond pas au format ${ext} (signature ${sig.label} attendue) : rien n’a été enregistré.`;
}

/** Nom conservé d'un audio : portable, tronqué à `max` caractères en gardant l'extension. */
export function audioStoredName(original: string, ext: string, max = 120): string {
  const base = original.toLowerCase().endsWith(ext.toLowerCase()) ? original.slice(0, original.length - ext.length) : original;
  return `${portableFileName(base, 'audio', Math.max(1, max - ext.length))}${ext.toLowerCase()}`;
}
