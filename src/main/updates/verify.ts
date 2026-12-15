/**
 * Vérification de l'avis de version (D-338) : signature Ed25519 du texte signé par une clé de publication connue, puis relecture
 * de son contenu. Aucune lecture de fichier ni de réseau ici.
 */
import { createHash, createPublicKey, verify, type KeyObject } from 'node:crypto';
import { parseUpdateEnvelope, parseUpdatePayload, type UpdatePayload } from '../../core/updates/manifest';
import type { TrustedUpdateKey } from './trusted-keys';

/** Empreinte courte d'une clé publique Ed25519 : 16 premiers caractères hexadécimaux du sha256 de sa forme DER (SPKI). */
export function updateKeyIdOf(publicKey: KeyObject | string): string {
  const key = typeof publicKey === 'string' ? createPublicKey(publicKey) : publicKey;
  return createHash('sha256').update(key.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);
}

/**
 * Vérifie l'avis lu (texte UTF-8) et rend son contenu signé. Refus (erreur à message lisible) : forme illisible, clé inconnue
 * de cette version, clé dont l'empreinte ne correspond pas, signature fausse, contenu signé refusé.
 */
export function verifyUpdateManifest(text: string, keys: readonly TrustedUpdateKey[]): UpdatePayload {
  const envelope = parseUpdateEnvelope(text);
  const trusted = keys.find((k) => k.id === envelope.keyId);
  if (!trusted) throw new Error('L’avis de version est signé par une clé que cette version de Project OS ne connaît pas : il est refusé.');
  const key = createPublicKey(trusted.publicKeyPem);
  if (key.asymmetricKeyType !== 'ed25519' || updateKeyIdOf(key) !== trusted.id) {
    throw new Error('La clé de publication enregistrée dans cette version est incohérente : mise à jour refusée.');
  }
  const ok = verify(null, Buffer.from(envelope.payload, 'utf8'), key, Buffer.from(envelope.signature, 'base64'));
  if (!ok) throw new Error('La signature de l’avis de version est fausse : il a été modifié ou ne vient pas de l’éditeur. Mise à jour refusée.');
  return parseUpdatePayload(envelope.payload);
}
