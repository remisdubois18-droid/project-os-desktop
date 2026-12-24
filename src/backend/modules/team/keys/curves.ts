/**
 * Clés Ed25519 (signature) et X25519 (échange) d'un ordinateur, sous leur forme brute de 32 octets, celle du contrat d'équipe.
 * `node:crypto` n'accepte pas les 32 octets seuls : les enveloppes DER fixes de la RFC 8410 les entourent.
 */
import { createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';

type Curve = 'ed25519' | 'x25519';
const RAW_BYTES = 32;
const SPKI: Readonly<Record<Curve, Buffer>> = { ed25519: Buffer.from('302a300506032b6570032100', 'hex'), x25519: Buffer.from('302a300506032b656e032100', 'hex') };
const PKCS8: Readonly<Record<Curve, Buffer>> = { ed25519: Buffer.from('302e020100300506032b657004220420', 'hex'), x25519: Buffer.from('302e020100300506032b656e04220420', 'hex') };

export interface Pair {
  privateKey: KeyObject;
  /** Partie publique brute, en base64. */
  publicKey: string;
}

const rawOf = (key: KeyObject, type: 'spki' | 'pkcs8'): Buffer => (key.export({ format: 'der', type } as { format: 'der'; type: 'spki' }) as Buffer).subarray(-RAW_BYTES);
const pairOf = (privateKey: KeyObject): Pair => ({ privateKey, publicKey: rawOf(createPublicKey(privateKey), 'spki').toString('base64') });

function raw(text: string): Buffer {
  const bytes = Buffer.from(text, 'base64');
  if (bytes.length !== RAW_BYTES || bytes.toString('base64') !== text) throw new TypeError('Clé de 32 octets attendue.');
  return bytes;
}
const importPublic = (curve: Curve, text: string): KeyObject => createPublicKey({ key: Buffer.concat([SPKI[curve], raw(text)]), format: 'der', type: 'spki' });

export const drawPair = (curve: Curve): Pair => pairOf(curve === 'ed25519' ? generateKeyPairSync('ed25519').privateKey : generateKeyPairSync('x25519').privateKey);

/** Partie secrète brute, en base64 : pour le coffre du poste seulement. */
export const secretOf = (pair: Pair): string => rawOf(pair.privateKey, 'pkcs8').toString('base64');
export const pairFrom = (curve: Curve, secret: string): Pair => pairOf(createPrivateKey({ key: Buffer.concat([PKCS8[curve], raw(secret)]), format: 'der', type: 'pkcs8' }));

export const signBytes = (pair: Pair, message: Uint8Array): string => sign(null, message, pair.privateKey).toString('base64');

/** Faux, sans jamais lever, pour une clé ou une signature mal formée. */
export function verifyBytes(publicKey: string, message: Uint8Array, signature: string): boolean {
  try {
    return verify(null, message, importPublic('ed25519', publicKey), Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}

const probe = drawPair('x25519');
/** Une clé d'échange qui donne un secret nul bloquerait toute remise de clé à l'équipe : la réponse est la même sur chaque ordinateur. */
export function isExchangeKey(text: string): boolean {
  try {
    agree(probe, text);
    return true;
  } catch {
    return false;
  }
}

/** Secret commun X25519. Lève si la clé de l'autre est mal formée ou donne un secret nul (point d'ordre faible, refusé par OpenSSL). */
export const agree = (mine: Pair, theirs: string): Buffer => diffieHellman({ privateKey: mine.privateKey, publicKey: importPublic('x25519', theirs) });
