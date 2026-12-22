/**
 * Vérification de l'avis de version (D-338) : signature Ed25519 du texte signé par une clé de publication connue, puis relecture
 * de son contenu. Aucune lecture de fichier ni de réseau ici.
 */
import { createPublicKey, verify, type KeyObject } from 'node:crypto';
import { dayIsOver, parseUpdateEnvelope, parseUpdatePayload, type UpdatePayload } from '../../core/updates/manifest';
import type { TrustedUpdateKey } from './trusted-keys';
import { sha256 } from '../../backend/util/hash';

/** Avis bien signé mais arrivé à sa date de fin (SAP-14) : signalé dès le lancement, comme un avis plus ancien. */
export class ExpiredNoticeError extends Error {}

/** Empreinte courte d'une clé publique Ed25519 : 16 premiers caractères hexadécimaux du sha256 de sa forme DER (SPKI). */
export function updateKeyIdOf(publicKey: KeyObject | string): string {
  const key = typeof publicKey === 'string' ? createPublicKey(publicKey) : publicKey;
  return sha256(key.export({ type: 'spki', format: 'der' })).slice(0, 16);
}

/**
 * Vérifie l'avis lu (texte UTF-8) et rend son contenu signé. Refus (erreur à message lisible) : forme illisible, clé inconnue
 * de cette version, clé dont l'empreinte ne correspond pas, signature fausse, contenu signé refusé, avis arrivé à sa date de fin.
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
  const payload = parseUpdatePayload(envelope.payload);
  // SAP-14 (audit du 21/12/2026) : un vieil avis, même bien signé, ne prouve plus qu'il n'existe rien de plus récent.
  if (dayIsOver(payload.expiresAt, now)) {
    throw new ExpiredNoticeError(
      `L’avis de version n’est plus valable depuis le ${payload.expiresAt.split('-').reverse().join('/')} : il est refusé, car une version plus récente peut exister. Vérifiez la date de ce poste ; si elle est juste, demandez un avis à jour à l’éditeur.`,
    );
  }
  return payload;
}

/**
 * Clé de publication arrivée à sa date de fin (EFC-12) : le jour `expiresAt` est encore valable, le lendemain non, à l'heure
 * locale du poste. Une date illisible vaut clé périmée (jamais une clé sans fin par erreur de saisie).
 */
export function keyExpired(key: TrustedUpdateKey, now: Date): boolean {
  return key.expiresAt !== undefined && dayIsOver(key.expiresAt, now);
}
