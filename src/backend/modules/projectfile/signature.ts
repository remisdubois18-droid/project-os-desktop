/**
 * Signature des fichiers du projet (F1B) : le « sceau » de ce poste (une clé Ed25519 gardée dans le coffre), la signature de
 * l'en-tête et sa vérification. `node:crypto` seulement, aucune dépendance. Méthode reprise des extensions (Ed25519, empreinte
 * = SHA-256 de la forme SPKI de la clé publique), sans import de ce module. La signature atteste d'où vient le fichier et qu'il
 * n'a pas changé ; elle n'autorise rien et ne chiffre rien.
 *
 * La clé n'est créée qu'**au premier geste qui signe** (jamais au lancement, jamais en lisant) ; elle n'est que dans le coffre
 * (vue `projectfile/…`), jamais dans l'espace, une sauvegarde, un export, un journal ni un message.
 */
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { PosError } from '../../../core/contracts/errors';
import type { ProjectFileHeader } from '../../../core/contracts/project-file';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import { PLACEHOLDER_SIGNATURE_MEMBER, PROJECT_SIGNATURE_ALGORITHM, PROJECT_SIGNATURE_VERSION, type SignatureMember } from '../../../core/contracts/project-signature';
import { parseSignatureMember, signedMessage, type SignatureEvidence } from '../../../core/domain/project-signature';
import type { SecretStore } from '../../app/secrets';

/** Clé du sceau dans la vue du module (`projectfile/…`). */
export const SIGNING_KEY = 'projectfile/signing-key';

export interface OwnSigner {
  /** SHA-256 de la clé publique (SPKI DER), 64 hexadécimaux minuscules : l'identité du poste. */
  fingerprint: string;
  publicKeyDer: Buffer;
  privateKey: KeyObject;
  createdAt: string;
}

/** Ce que le coffre dit du sceau de ce poste, sans jamais en créer un. */
export type OwnSignerState = { state: 'ready'; signer: OwnSigner } | { state: 'none' } | { state: 'locked' } | { state: 'unavailable' };

export const fingerprintOf = (spkiDer: Uint8Array): string => createHash('sha256').update(spkiDer).digest('hex');

const isLocked = (e: unknown): boolean => PosError.is(e) && (e.details as { vaultLocked?: unknown } | undefined)?.vaultLocked === true;

function unavailable(): PosError {
  return new PosError('VALIDATION', PROJECT_FILE_PHRASES.signing_unavailable, { reason: 'signing_unavailable' });
}

function parseStored(text: string): OwnSigner | null {
  try {
    const v = JSON.parse(text) as { v?: unknown; alg?: unknown; pkcs8?: unknown; createdAt?: unknown };
    if (v.v !== PROJECT_SIGNATURE_VERSION || v.alg !== PROJECT_SIGNATURE_ALGORITHM || typeof v.pkcs8 !== 'string' || typeof v.createdAt !== 'string') return null;
    const privateKey = createPrivateKey({ key: Buffer.from(v.pkcs8, 'base64'), format: 'der', type: 'pkcs8' });
    if (privateKey.asymmetricKeyType !== 'ed25519') return null;
    const publicKeyDer = createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
    return { fingerprint: fingerprintOf(publicKeyDer), publicKeyDer, privateKey, createdAt: v.createdAt };
  } catch {
    return null;
  }
}

/**
 * Lecture pure : rend le sceau s'il existe. Coffre verrouillé : `locked`, **sans** déclencher de déverrouillage ; coffre inutilisable,
 * ou valeur illisible (jamais réécrite) : `unavailable` ; aucune clé : `none`. N'écrit jamais.
 */
export function readOwnSigner(secrets: SecretStore): OwnSignerState {
  let text: string | null;
  try {
    text = secrets.get(SIGNING_KEY);
  } catch (e) {
    return isLocked(e) ? { state: 'locked' } : { state: 'unavailable' };
  }
  if (text === null) return secrets.available() ? { state: 'none' } : { state: 'unavailable' };
  const signer = parseStored(text);
  return signer ? { state: 'ready', signer } : { state: 'unavailable' };
}

/**
 * Le sceau de ce poste, créé s'il n'existe pas encore (geste qui signe). Coffre verrouillé : l'erreur dédiée du coffre remonte
 * telle quelle (l'interface la traduit en invite) et **rien n'est écrit** ; coffre inutilisable ou valeur illisible :
 * `signing_unavailable`, jamais de repli en clair décidé ici, jamais d'écrasement d'une valeur existante.
 */
export function ensureOwnSigner(secrets: SecretStore, now: () => string): OwnSigner {
  const current = secrets.get(SIGNING_KEY); // verrouillé : `vaultLockedError` remonte
  if (current !== null) {
    const signer = parseStored(current);
    if (!signer) throw unavailable();
    return signer;
  }
  if (!secrets.available()) throw unavailable();
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const createdAt = now();
  const pkcs8 = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
  try {
    secrets.set(SIGNING_KEY, JSON.stringify({ v: PROJECT_SIGNATURE_VERSION, alg: PROJECT_SIGNATURE_ALGORITHM, pkcs8, createdAt }));
  } catch (e) {
    if (isLocked(e)) throw e;
    throw unavailable();
  }
  const publicKeyDer = publicKey.export({ format: 'der', type: 'spki' });
  return { fingerprint: fingerprintOf(publicKeyDer), publicKeyDer, privateKey, createdAt };
}

/** Signature de l'en-tête (sans le membre `signature`) : le membre à poser dans l'en-tête. */
export function signHeader(header: ProjectFileHeader, signer: OwnSigner, domain?: string): SignatureMember {
  const { signature: _omitted, ...rest } = header;
  void _omitted;
  const signature = sign(null, Buffer.from(signedMessage(rest, domain), 'utf8'), signer.privateKey);
  return { v: PROJECT_SIGNATURE_VERSION, alg: PROJECT_SIGNATURE_ALGORITHM, publicKey: signer.publicKeyDer.toString('base64'), signature: signature.toString('base64') };
}

/**
 * Ce que l'en-tête dit de sa signature, recalculé à partir de l'en-tête déjà jugé (le message n'est jamais lu dans le fichier) :
 * absente, mauvaise (membre mal formé, clé d'un autre type, point hors courbe, signature fausse ou malléable) ou juste.
 */
export function verifyHeaderSignature(header: ProjectFileHeader, domain?: string): SignatureEvidence {
  if (header.signature === undefined) return { kind: 'absent' };
  const member = parseSignatureMember(header.signature);
  if (!member) return { kind: 'invalid' };
  try {
    const der = Buffer.from(member.publicKey, 'base64');
    const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
    if (key.asymmetricKeyType !== 'ed25519') return { kind: 'invalid' };
    const ok = verify(null, Buffer.from(signedMessage(header, domain), 'utf8'), key, Buffer.from(member.signature, 'base64'));
    return ok ? { kind: 'valid', fingerprint: fingerprintOf(der) } : { kind: 'invalid' };
  } catch {
    return { kind: 'invalid' };
  }
}

/**
 * Comment la fabrication signe. `sign` : le sceau de ce poste, créé s'il n'existe pas encore, **à l'instant où l'en-tête est prêt**
 * (après tous les autres contrôles, avant toute écriture). `placeholder` : l'aperçu d'un don, qui ne fabrique qu'en mémoire — il
 * réserve la taille d'un membre `signature` fictif et **ne touche jamais au coffre**.
 */
export type Signing = { kind: 'sign'; signer: () => OwnSigner; domain?: string | undefined } | { kind: 'placeholder' };

/** `domain` : domaine de signature propre à l'usage (copie déposée dans le dossier d'un projet) ; absent : fichier d'échange. */
export const signingFor = (secrets: SecretStore, now: () => string, domain?: string): Signing => ({ kind: 'sign', signer: () => ensureOwnSigner(secrets, now), domain });
export const PLACEHOLDER_SIGNING: Signing = { kind: 'placeholder' };

/** Pose le membre `signature` (vrai, ou fictif de même longueur) dans l'en-tête. */
export function applySigning(header: ProjectFileHeader, signing: Signing): void {
  header.signature = signing.kind === 'sign' ? signHeader(header, signing.signer(), signing.domain) : { ...PLACEHOLDER_SIGNATURE_MEMBER };
}
