/**
 * Blocs AES-256-GCM d'un fichier chiffré : copie d'un projet (`modules/projectcopy/sealed-file.ts`) et magasin des contenus
 * (`content-store/sealed-content.ts`). La clé est propre à un seul fichier : le numéro du bloc suffit donc comme nonce. Chaque bloc est lié à
 * la première ligne du fichier, à son numéro et au fait d'être le dernier : déplacé, retiré, ajouté ou venu d'ailleurs, il est refusé.
 */
import { createCipheriv, createDecipheriv } from 'node:crypto';

export const BLOCK_TAG_BYTES = 16;

function nonceOf(index: number): Buffer {
  const nonce = Buffer.alloc(12);
  nonce.writeUIntBE(index, 6, 6);
  return nonce;
}

function placeOf(line: Uint8Array, index: number, last: boolean): Buffer {
  const place = Buffer.alloc(9);
  place.writeUIntBE(index, 2, 6);
  place[8] = last ? 1 : 0;
  return Buffer.concat([line, place]);
}

/** Ferme un bloc ; l'étiquette le suit. */
export function sealBlock(key: Uint8Array, line: Uint8Array, index: number, last: boolean, plain: Uint8Array): Buffer {
  const c = createCipheriv('aes-256-gcm', key, nonceOf(index));
  c.setAAD(placeOf(line, index, last));
  return Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
}

/** Ouvre un bloc et son étiquette ; `null` : abîmé, déplacé, ou fermé par une autre clé. */
export function openBlock(key: Uint8Array, line: Uint8Array, index: number, last: boolean, sealed: Uint8Array): Buffer | null {
  const length = sealed.length - BLOCK_TAG_BYTES;
  if (length < 0) return null;
  try {
    const d = createDecipheriv('aes-256-gcm', key, nonceOf(index), { authTagLength: BLOCK_TAG_BYTES });
    d.setAAD(placeOf(line, index, last));
    d.setAuthTag(sealed.subarray(length));
    return Buffer.concat([d.update(sealed.subarray(0, length)), d.final()]);
  } catch {
    return null;
  }
}
