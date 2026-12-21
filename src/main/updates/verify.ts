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
export function verifyUpdateManifest(text: string, keys: readonly TrustedUpdateKey[], now: Date = new Date()): UpdatePayload {
  const envelope = parseUpdateEnvelope(text);
  const trusted = keys.find((k) => k.id === envelope.keyId);
  if (!trusted) throw new Error('L’avis de version est signé par une clé que cette version de Project OS ne connaît pas : il est refusé.');
  if (keyExpired(trusted, now)) {
    throw new Error('L’avis de version est signé par une clé de publication arrivée à sa date de fin : il est refusé. Installez la version suivante à la main.');
  }
  const key = createPublicKey(trusted.publicKeyPem);
  if (key.asymmetricKeyType !== 'ed25519' || updateKeyIdOf(key) !== trusted.id) {
    throw new Error('La clé de publication enregistrée dans cette version est incohérente : mise à jour refusée.');
  }
  const ok = verify(null, Buffer.from(envelope.payload, 'utf8'), key, Buffer.from(envelope.signature, 'base64'));
  if (!ok) throw new Error('La signature de l’avis de version est fausse : il a été modifié ou ne vient pas de l’éditeur. Mise à jour refusée.');
  return parseUpdatePayload(envelope.payload);
}

/**
 * Clé de publication arrivée à sa date de fin (EFC-12) : le jour `expiresAt` est encore valable, le lendemain non, à l'heure
 * locale du poste. Une date illisible vaut clé périmée (jamais une clé sans fin par erreur de saisie).
 */
export function keyExpired(key: TrustedUpdateKey, now: Date): boolean {
  if (key.expiresAt === undefined) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.expiresAt);
  if (!m) return true;
  const [year, month, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const last = new Date(year, month, day);
  if (last.getFullYear() !== year || last.getMonth() !== month || last.getDate() !== day) return true;
  // Fin de validité : minuit qui suit le dernier jour, heure locale.
  return now.getTime() >= new Date(year, month, day + 1).getTime();
}
