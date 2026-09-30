/**
 * Décodage du texte d'un fichier importé (UC-06), sans dépendance : UTF-8 (avec ou sans BOM), Windows-1252
 * (exports Excel « CSV (séparateur : point-virgule) » sous Windows) et UTF-16 LE ou BE (« Texte Unicode »).
 * Détection automatique : BOM (UTF-8, UTF-16 LE `FF FE`, UTF-16 BE `FE FF`), sinon UTF-16 sans BOM reconnu à son motif
 * d'octets nuls quand il est sans ambiguïté (`detectUtf16WithoutBom`, anomalies QA-01 et QA-02), sinon UTF-8 s'il est
 * strictement valide, sinon Windows-1252. Le résultat indique toujours l'encodage retenu, que l'humain peut imposer
 * (sauf un BOM UTF-16, sans ambiguïté). Un motif d'octets nuls ambigu est signalé par l'appelant (`hasNulBytes`).
 */
import type { ImportEncoding } from '../contracts/api/imports';

/** Caractères de Windows-1252 pour les octets 0x80 à 0x9F (les octets non définis gardent leur point de code). */
const CP1252_HIGH = [
  0x20ac, 0x81, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8d, 0x017d, 0x8f,
  0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x9d, 0x017e, 0x0178,
];

export function decodeWindows1252(bytes: Uint8Array): string {
  const parts: string[] = [];
  const chunk: number[] = [];
  for (const b of bytes) {
    chunk.push(b >= 0x80 && b <= 0x9f ? CP1252_HIGH[b - 0x80]! : b);
    if (chunk.length === 8192) {
      parts.push(String.fromCharCode(...chunk));
      chunk.length = 0;
    }
  }
  if (chunk.length) parts.push(String.fromCharCode(...chunk));
  return parts.join('');
}

/** Encode en Windows-1252 (tests et fichiers d'exemple) ; refuse un caractère non représentable. */
export function encodeWindows1252(text: string): Uint8Array {
  const reverse = new Map(CP1252_HIGH.map((cp, i) => [cp, 0x80 + i]));
  const out = new Uint8Array(text.length);
  let i = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const b = cp < 0x80 || (cp >= 0xa0 && cp <= 0xff) ? cp : reverse.get(cp);
    if (b === undefined) throw new Error(`Caractère non représentable en Windows-1252 : ${ch}`);
    out[i++] = b;
  }
  return out.slice(0, i);
}

function isValidUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export interface DecodedText {
  text: string;
  encoding: ImportEncoding;
  bom: boolean;
  /** Vrai si l'encodage a été déterminé automatiquement. */
  detected: boolean;
}

/** Vrai si le début du fichier contient des octets nuls (texte UTF-16 ou binaire) : jamais un texte 8 bits ordinaire. */
export function hasNulBytes(bytes: Uint8Array, sample = 4096): boolean {
  const n = Math.min(bytes.length, sample);
  for (let i = 0; i < n; i++) if (bytes[i] === 0) return true;
  return false;
}

/**
 * UTF-16 sans BOM : reconnu seulement si le motif est net sur l'échantillon (au moins 30 % des paires ont un octet nul
 * du même côté, moins de 2 % de l'autre, longueur paire). Sinon `null` (aucune supposition).
 */
export function detectUtf16WithoutBom(bytes: Uint8Array, sample = 4096): 'utf-16le' | 'utf-16be' | null {
  const n = Math.min(bytes.length, sample) & ~1;
  if (n < 4 || bytes.length % 2 !== 0) return null;
  let evenZeros = 0;
  let oddZeros = 0;
  for (let i = 0; i < n; i += 2) {
    if (bytes[i] === 0) evenZeros++;
    if (bytes[i + 1] === 0) oddZeros++;
  }
  const pairs = n / 2;
  if (oddZeros >= pairs * 0.3 && evenZeros <= pairs * 0.02) return 'utf-16le';
  if (evenZeros >= pairs * 0.3 && oddZeros <= pairs * 0.02) return 'utf-16be';
  return null;
}

/**
 * Décode `bytes`. `forced` impose l'encodage (sauf BOM UTF-16, sans ambiguïté). Un BOM UTF-8 est retiré.
 * Un fichier imposé en UTF-8 mais invalide n'est pas « réparé » : les séquences invalides deviennent U+FFFD et
 * l'appelant le signale.
 */
export function decodeBytes(bytes: Uint8Array, forced: 'auto' | 'utf-8' | 'windows-1252' = 'auto'): DecodedText {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le', bom: true, detected: forced === 'auto' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be', bom: true, detected: forced === 'auto' };
  }
  if (forced === 'auto') {
    const utf16 = detectUtf16WithoutBom(bytes);
    if (utf16) return { text: new TextDecoder(utf16).decode(bytes), encoding: utf16, bom: false, detected: true };
  }
  const utf8Bom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  if (forced === 'windows-1252') return { text: decodeWindows1252(bytes), encoding: 'windows-1252', bom: false, detected: false };
  if (utf8Bom) return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8', bom: true, detected: forced === 'auto' };
  if (forced === 'utf-8') return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8', bom: false, detected: false };
  if (isValidUtf8(bytes)) return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8', bom: false, detected: true };
  return { text: decodeWindows1252(bytes), encoding: 'windows-1252', bom: false, detected: true };
}
