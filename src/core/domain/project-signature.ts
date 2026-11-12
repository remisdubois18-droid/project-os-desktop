/**
 * Fonctions pures de la signature du fichier du projet (F1B) : message signé, état d'un fichier, identifiant court, nom affiché.
 * Aucune base, aucun fichier, aucune cryptographie (elle est dans le module backend). Contrat : `contracts/project-signature.ts`.
 */
import { PROJECT_SIGNATURE_DOMAIN, SIGNER_STATES, type SignerState, signatureMemberSchema, type SignatureMember } from '../contracts/project-signature';
import { canonicalJson } from './canonical';

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

function hasForbiddenKey(value: unknown, depth = 0): boolean {
  if (depth > 64) return true;
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((x) => hasForbiddenKey(x, depth + 1));
  for (const k of Object.keys(value)) if (FORBIDDEN.has(k) || hasForbiddenKey((value as Record<string, unknown>)[k], depth + 1)) return true;
  return false;
}

/**
 * Message signé : étiquette de domaine + forme canonique (`canonicalJson`) de l'en-tête **sans** le membre `signature`. C'est la
 * seule définition, partagée par la fabrication et la vérification. Le lecteur la recalcule toujours à partir de l'en-tête déjà
 * jugé. Lève si une clé interdite est présente à une profondeur quelconque.
 */
export function signedMessage(header: object, domain: string = PROJECT_SIGNATURE_DOMAIN): string {
  if (hasForbiddenKey(header)) throw new Error('En-tête non signable.');
  const { signature: _omitted, ...rest } = header as Record<string, unknown>;
  void _omitted;
  return `${domain}${canonicalJson(rest)}`;
}

/** Membre `signature` bien formé, ou `null` (absent, ou mal formé : forme, longueurs, base64 non canonique, algorithme, champ en plus). */
export function parseSignatureMember(value: unknown): SignatureMember | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const r = signatureMemberSchema.safeParse(value);
  return r.success ? r.data : null;
}

/** Ce que le module backend a constaté du membre `signature` d'un en-tête. */
export type SignatureEvidence =
  | { kind: 'absent' }
  /** Présent mais mal formé, ou formé mais faux (message, clé hors courbe, signature malléable…). */
  | { kind: 'invalid' }
  /** Signature mathématiquement juste ; `fingerprint` = SHA-256 de la clé publique (SPKI), 64 hexadécimaux minuscules. */
  | { kind: 'valid'; fingerprint: string };

export interface RecognizedSigner {
  fingerprint: string;
  retired: boolean;
}

const FINGERPRINT = /^[0-9a-f]{64}$/;

/**
 * État d'un fichier à l'égard de sa signature. Version 1 : `unsigned` sans membre, `invalid` avec un membre (aucune v1 signée n'existe).
 * Version 2 sans membre : `unsigned`. `own` : empreinte de la clé du coffre de ce poste (`null` si coffre verrouillé, inutilisable ou sans clé).
 * `retired` l'emporte sur `recognized`. Seuls `mine` et `recognized` laissent passer une reprise.
 */
export function signerState(input: { formatVersion: number; evidence: SignatureEvidence; recognized: readonly RecognizedSigner[]; own: string | null }): SignerState {
  const { formatVersion, evidence } = input;
  if (formatVersion < 2) return evidence.kind === 'absent' ? 'unsigned' : 'invalid';
  if (evidence.kind === 'absent') return 'unsigned';
  if (evidence.kind === 'invalid' || !FINGERPRINT.test(evidence.fingerprint)) return 'invalid';
  const fp = evidence.fingerprint;
  if (input.own !== null && input.own === fp) return 'mine';
  const rows = input.recognized.filter((r) => r.fingerprint === fp);
  if (rows.some((r) => r.retired)) return 'retired';
  return rows.length > 0 ? 'recognized' : 'unknown';
}

export const canResume = (state: SignerState): boolean => state === 'mine' || state === 'recognized';

export function isSignerState(value: unknown): value is SignerState {
  return typeof value === 'string' && (SIGNER_STATES as readonly string[]).includes(value);
}

/** Identifiant court d'un ordinateur, à comparer à l'œil : 12 premiers signes de l'empreinte, en majuscules, par groupes de quatre. Jamais l'identité (elle reste l'empreinte entière). */
export function shortFingerprint(fingerprint: string): string {
  if (!FINGERPRINT.test(fingerprint)) return '';
  return (fingerprint.slice(0, 12).toUpperCase().match(/.{4}/g) ?? []).join(' ');
}

const NAME_MAX = 40;

/** Nom d'un signataire, abrégé pour l'écran. **Idempotent** : `court(court(x)) = court(x)`. */
export function shortSignerName(name: string, max = NAME_MAX): string {
  const cleaned = name.replace(/\s+/g, ' ').trim();
  const signs = [...cleaned];
  if (signs.length <= max) return cleaned;
  return `${signs.slice(0, max - 1).join('').trimEnd()}…`;
}
