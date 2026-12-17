/**
 * Signature des extensions (R-29 ; ADR-N4 de la fiche du chantier N) : vérification Ed25519 par `node:crypto` des
 * octets exacts de `extension.json`, empreinte de la clé de l'éditeur. Aucune dépendance. La signature atteste
 * l'identité (clé) et l'intégrité ; elle n'autorise rien.
 */
import { createHash, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import type { ExtensionSignatureInfo } from '../../../core/contracts/api/extensions';
import {
  EXTENSION_SIGNATURE_ALGORITHM,
  EXTENSION_SIGNATURE_FORMAT,
  EXTENSION_SIGNATURE_FORMAT_VERSION,
  formatFingerprint,
  parseSignatureFile,
  serializeSignatureFile,
} from '../../../core/extensions';

export const UNSIGNED: ExtensionSignatureInfo = {
  status: 'unsigned',
  publisher: null,
  fingerprint: null,
  message: 'Extension non signée : son éditeur et son intégrité ne sont pas vérifiés (« non vérifiée »).',
};

/** Empreinte d'une clé publique : SHA-256 de sa forme SPKI DER. */
export function keyFingerprint(spkiDer: Uint8Array): string {
  return createHash('sha256').update(spkiDer).digest('hex');
}

/** Vérifie la signature `sigText` (contenu de `extension.sig`, ou `null`) des octets du manifeste. */
export function verifyExtensionSignature(manifestBytes: Uint8Array, sigText: string | null): ExtensionSignatureInfo {
  if (sigText === null) return UNSIGNED;
  const parsed = parseSignatureFile(sigText);
  if ('error' in parsed) return { status: 'invalid', publisher: null, fingerprint: null, message: `Signature invalide : ${parsed.error}` };
  const { file } = parsed;
  let key: KeyObject;
  const der = Buffer.from(file.publicKey, 'base64');
  try {
    key = createPublicKey({ key: der, format: 'der', type: 'spki' });
  } catch {
    return { status: 'invalid', publisher: null, fingerprint: null, message: 'Signature invalide : la clé publique de l’éditeur est illisible.' };
  }
  if (key.asymmetricKeyType !== EXTENSION_SIGNATURE_ALGORITHM) {
    return { status: 'invalid', publisher: null, fingerprint: null, message: 'Signature invalide : clé Ed25519 attendue.' };
  }
  const fingerprint = keyFingerprint(der);
  let ok = false;
  try {
    ok = verify(null, manifestBytes, key, Buffer.from(file.signature, 'base64'));
  } catch {
    ok = false;
  }
  if (!ok) {
    return {
      status: 'invalid',
      publisher: null,
      fingerprint,
      message: 'Signature invalide : le manifeste ne correspond pas à la signature de l’éditeur (paquet modifié après signature, ou signature fausse).',
    };
  }
  return {
    status: 'valid',
    publisher: file.publisher,
    fingerprint,
    // SEC-N16, D-378 : la clé d'abord ; le nom n'est que déclaré par le paquet (« éditeur vérifié » : clé approuvée seulement).
    message: `Signée par la clé ${formatFingerprint(fingerprint)} : intégrité du paquet vérifiée. Nom d’éditeur déclaré par le paquet, non prouvé par la signature : « ${file.publisher} ».`,
  };
}

/** Texte de `extension.sig` pour les octets du manifeste (outil d'éditeur, tests). */
export function signExtensionManifest(manifestBytes: Uint8Array, privateKey: KeyObject, publisher: string): string {
  const publicKey = createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
  return serializeSignatureFile({
    format: EXTENSION_SIGNATURE_FORMAT,
    formatVersion: EXTENSION_SIGNATURE_FORMAT_VERSION,
    algorithm: EXTENSION_SIGNATURE_ALGORITHM,
    publisher,
    publicKey: Buffer.from(publicKey).toString('base64'),
    signature: sign(null, manifestBytes, privateKey).toString('base64'),
  });
}
