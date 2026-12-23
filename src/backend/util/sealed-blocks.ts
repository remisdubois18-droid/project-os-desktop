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

/**
 * Rend tout de suite la mémoire d'un bloc que plus personne ne lira : sans cela, un gros fichier en laisse des dizaines de Mio au
 * ramasse-miettes. Le bloc est vide ensuite. Un petit tampon, qui partage sa mémoire avec d'autres, est laissé tel quel.
 */
export function releaseBlock(block: Buffer): void {
  const memory = block.buffer as ArrayBuffer & { transfer(length: number): ArrayBuffer };
  if (memory.byteLength === block.byteLength && memory.byteLength > Buffer.poolSize) memory.transfer(0);
}

/** Ferme un bloc ; l'étiquette le suit. */
export function sealBlock(key: Uint8Array, line: Uint8Array, index: number, last: boolean, plain: Uint8Array): Buffer {
  const c = createCipheriv('aes-256-gcm', key, nonceOf(index));
  c.setAAD(placeOf(line, index, last));
  const body = c.update(plain);
  c.final();
  const sealed = Buffer.concat([body, c.getAuthTag()]);
  releaseBlock(body);
  return sealed;
}

/** Ouvre un bloc et son étiquette ; `null` : abîmé, déplacé, ou fermé par une autre clé. */
export function openBlock(key: Uint8Array, line: Uint8Array, index: number, last: boolean, sealed: Uint8Array): Buffer | null {
  const length = sealed.length - BLOCK_TAG_BYTES;
  if (length < 0) return null;
  try {
    const d = createDecipheriv('aes-256-gcm', key, nonceOf(index), { authTagLength: BLOCK_TAG_BYTES });
    d.setAAD(placeOf(line, index, last));
    d.setAuthTag(sealed.subarray(length));
    const plain = d.update(sealed.subarray(0, length));
    // Contrôle l'étiquette : rien n'est rendu avant. En GCM, il ne rend aucun octet.
    d.final();
    return plain;
  } catch {
    return null;
  }
}
