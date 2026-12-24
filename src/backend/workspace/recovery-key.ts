/**
 * Clé de secours à imprimer (D-485, question 4 ; constat FDP-11 de l'audit du 21/12/2026) : les mots, la paire de clés qu'ils donnent,
 * et l'enveloppe que la paire ferme et ouvre. Aucune dépendance à l'écran, à l'espace ouvert ni au disque : le même module servira aux
 * dossiers de projet et aux sauvegardes.
 *
 * - **Mots** : douze tirés au hasard parmi 2 048 (132 bits), puis un mot de contrôle. Le contrôle (somme pondérée dans le corps à
 *   2 048 éléments) repère à coup sûr un mot remplacé par un autre et deux mots échangés.
 * - **Paire** : les mots donnent la partie secrète (HKDF-SHA-256, puis X25519). L'application ne garde que la partie publique et la
 *   preuve, qui servent seulement à fermer des enveloppes. Pas de calcul volontairement lent : 132 bits au hasard ne se devinent pas par essais.
 * - **Preuve** : seconde valeur tirée des mots (HKDF, autre libellé), à ne garder que chiffrée. La partie publique est lisible de tous dans
 *   le fichier de clé ; sans la preuve, n'importe qui pourrait fermer une enveloppe pour la feuille et lui faire ouvrir une base fabriquée.
 *   Elle ne redonne ni les mots ni la partie secrète, et n'ouvre rien.
 * - **Enveloppe** : paire éphémère neuve pour chacune, secret commun X25519 et preuve, clé HKDF-SHA-256, chiffrement AES-256-GCM. Ce qu'elle
 *   ferme (format, espace, identifiant de clé) entre dans les données associées : déplacée d'un fichier à un autre, elle ne s'ouvre pas.
 *
 * Primitives de `node:crypto` seulement. Rien ici n'écrit, ne journalise ni ne met un mot dans un message d'erreur.
 */
import { createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, randomInt, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import { PosError } from '../../core/contracts/errors';
import { foldRecoveryWord, RECOVERY_WORD_COUNT, splitRecoveryWords } from '../../core/domain/recovery-key';
import { RECOVERY_WORDS } from './recovery-words';

const SEED_INFO = 'project-os/cle-de-secours/1';
const PROOF_INFO = 'project-os/cle-de-secours/preuve/1';
const ENVELOPE_INFO = 'project-os/enveloppe-de-secours/1';
const KEY_BYTES = 32;
/** Enveloppes DER d'une clé X25519 brute (RFC 8410) : `node:crypto` n'accepte pas les 32 octets seuls. */
const PKCS8_X25519 = Buffer.from('302e020100300506032b656e04220420', 'hex');
const SPKI_X25519 = Buffer.from('302a300506032b656e032100', 'hex');

/* ------------------------------------------------------------------ mots */

/** Double dans le corps à 2 048 éléments (x¹¹ + x² + 1). */
const doubled = (v: number): number => ((v << 1) ^ (v & 0x400 ? 0x805 : 0)) & 0x7ff;

/** Mot de contrôle des douze mots tirés : la somme pondérée des treize est nulle. */
function checkIndex(indexes: readonly number[]): number {
  // Schéma de Horner : le premier mot reçoit le poids le plus fort, le mot de contrôle le poids 1.
  let sum = 0;
  for (const i of indexes) sum = doubled(sum ^ i);
  return sum;
}

const indexOf = new Map(RECOVERY_WORDS.map((w, i) => [foldRecoveryWord(w), i]));

/** Ce qu'il faut pour fermer une enveloppe : la partie publique de la feuille, et sa preuve (à ne garder que chiffrée). */
export interface RecoveryRecipient {
  publicKey: string;
  proof: string;
}

/** Mots d'une feuille neuve, contrôle compris ; `drawn` : le rang des douze premiers, dont viennent ses clés (`fromWords`). */
export function drawSheetWords(): { words: string[]; drawn: readonly number[] } {
  const drawn = Array.from({ length: RECOVERY_WORD_COUNT - 1 }, () => randomInt(RECOVERY_WORDS.length));
  return { drawn, words: [...drawn, checkIndex(drawn)].map((i) => RECOVERY_WORDS[i]!) };
}

/** Tire une clé de secours : ses mots, à montrer une seule fois, et de quoi fermer des enveloppes pour elle. */
export function drawRecoveryKey(): RecoveryRecipient & { words: string[] } {
  const { words, drawn } = drawSheetWords();
  return { words, publicKey: publicKeyOf(privateKeyOf(drawn)), proof: proofOf(drawn).toString('base64') };
}

/** Saisie refusée avant tout essai : numéros des mots en cause (à partir de 1), jamais les mots. */
const wordsRefused = (message: string, details: { unknownWords?: number[]; count?: number; check?: true }) => new PosError('VALIDATION', message, { recoveryWords: true, ...details });

/** Partie secrète donnée par les mots recopiés. */
export function readRecoveryKey(text: string): RecoverySecret {
  const drawn = readSheetWords(text);
  return new RecoverySecret(privateKeyOf(drawn), proofOf(drawn));
}
/**
 * Rang des douze premiers mots recopiés d'une feuille. Accents, majuscules et espaces en trop ne comptent pas. Nombre de mots inexact, mot hors
 * de la liste ou contrôle faux : `VALIDATION`, qui dit où regarder.
 */
export function readSheetWords(text: string): readonly number[] {
  const words = splitRecoveryWords(text);
  const indexes = words.map((w) => indexOf.get(foldRecoveryWord(w)));
  const unknown = indexes.flatMap((v, i) => (v === undefined ? [i + 1] : []));
  if (unknown.length > 0) {
    throw wordsRefused(unknown.length === 1 ? `Le mot n° ${unknown[0]} n’est pas un mot de la feuille : relisez-le.` : `Les mots n° ${unknown.join(', ')} ne sont pas des mots de la feuille : relisez-les.`, { unknownWords: unknown });
  }
  if (words.length !== RECOVERY_WORD_COUNT) throw wordsRefused(`La feuille porte ${RECOVERY_WORD_COUNT} mots ; vous en avez saisi ${words.length}.`, { count: words.length });
  const all = indexes as number[];
  const drawn = all.slice(0, -1);
  if (checkIndex(drawn) !== all.at(-1)) {
    throw wordsRefused('Un mot a été mal recopié, ou deux mots sont inversés : relisez la feuille mot par mot.', { check: true });
  }
  return drawn;
}

/* ------------------------------------------------------------------ paire */

/** 32 octets tirés des douze mots, propres à l'usage `info`. */
export function fromWords(drawn: readonly number[], info: string): Buffer {
  const packed = Buffer.alloc(drawn.length * 2);
  drawn.forEach((v, i) => packed.writeUInt16BE(v, i * 2));
  try {
    return Buffer.from(hkdfSync('sha256', packed, Buffer.alloc(0), info, KEY_BYTES));
  } finally {
    packed.fill(0);
  }
}

const proofOf = (drawn: readonly number[]): Buffer => fromWords(drawn, PROOF_INFO);

function privateKeyOf(drawn: readonly number[]): KeyObject {
  const seed = fromWords(drawn, SEED_INFO);
  const der = Buffer.concat([PKCS8_X25519, seed]);
  try {
    return createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
  } finally {
    seed.fill(0);
    der.fill(0);
  }
}

const rawPublic = (key: KeyObject): Buffer => (key.type === 'public' ? key : createPublicKey(key)).export({ format: 'der', type: 'spki' }).subarray(-KEY_BYTES);
const publicKeyOf = (key: KeyObject): string => rawPublic(key).toString('base64');

function importPublic(raw: Buffer): KeyObject {
  if (raw.length !== KEY_BYTES) throw new TypeError('Clé publique invalide.');
  return createPublicKey({ key: Buffer.concat([SPKI_X25519, raw]), format: 'der', type: 'spki' });
}

/** Partie secrète d'une feuille, tenue le temps d'une ouverture. Ne se transforme pas en texte. */
export class RecoverySecret {
  readonly #key: KeyObject;
  readonly #proof: Buffer;
  readonly publicKey: string;
  constructor(key: KeyObject, proof: Buffer) {
    this.#key = key;
    this.#proof = proof;
    this.publicKey = publicKeyOf(key);
  }
  /** Contenu de l'enveloppe ; `null` si elle n'a pas été fermée pour cette feuille ou pour ce contexte, ou si elle est abîmée. */
  open(envelope: RecoveryEnvelope, context: EnvelopeContext): Buffer | null {
    try {
      const ephemeral = Buffer.from(envelope.ephemeral, 'base64');
      const key = envelopeKey(diffieHellman({ privateKey: this.#key, publicKey: importPublic(ephemeral) }), this.#proof, ephemeral, Buffer.from(this.publicKey, 'base64'));
      const tag = Buffer.from(envelope.tag, 'base64');
      const d = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'), { authTagLength: 16 });
      d.setAAD(contextBytes(context));
      d.setAuthTag(tag);
      return Buffer.concat([d.update(Buffer.from(envelope.data, 'base64')), d.final()]);
    } catch {
      return null;
    }
  }
}

/**
 * Repère court d'une feuille, tiré de sa partie publique : dit de quelle feuille il s'agit, sans rien apprendre des mots. Lettres et
 * chiffres qui ne se confondent pas à la lecture (ni O, 0, I, 1).
 */
export function recoveryMark(publicKey: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const digest = createHash('sha256').update(Buffer.from(publicKey, 'base64')).digest();
  const chars = [...digest.subarray(0, 6)].map((b) => alphabet[b % alphabet.length]!).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/* ------------------------------------------------------------------ enveloppe */

const b64 = (bytes: number) => z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).refine((s) => Buffer.from(s, 'base64').length === bytes);

export const PublicKeySchema = b64(KEY_BYTES);
export const ProofSchema = b64(KEY_BYTES);
export const RecoveryEnvelopeSchema = z.strictObject({
  kind: z.literal('x25519-hkdf-sha256-aes-256-gcm'),
  /** Partie publique de la paire éphémère, neuve à chaque enveloppe. */
  ephemeral: b64(KEY_BYTES),
  iv: b64(12),
  data: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).max(256),
  tag: b64(16),
});
export type RecoveryEnvelope = z.infer<typeof RecoveryEnvelopeSchema>;

/** Ce que ferme l'enveloppe : format du fichier qui la porte, espace, identifiant de la clé enfermée. */
export interface EnvelopeContext {
  format: string;
  workspaceId: string;
  keyId: string;
}

const contextBytes = (c: EnvelopeContext): Buffer => Buffer.from(JSON.stringify([ENVELOPE_INFO, c.format, c.workspaceId, c.keyId]), 'utf8');

function envelopeKey(shared: Buffer, proof: Buffer, ephemeral: Buffer, recipient: Buffer): Buffer {
  return Buffer.from(hkdfSync('sha256', Buffer.concat([shared, proof]), Buffer.concat([ephemeral, recipient]), ENVELOPE_INFO, KEY_BYTES));
}

/** Ferme `secret` (une clé) pour la feuille `to`. */
export function sealRecoveryEnvelope({ publicKey, proof }: RecoveryRecipient, secret: Uint8Array, context: EnvelopeContext): RecoveryEnvelope {
  const recipient = Buffer.from(publicKey, 'base64');
  const pair = generateKeyPairSync('x25519');
  const ephemeral = rawPublic(pair.publicKey);
  const key = envelopeKey(diffieHellman({ privateKey: pair.privateKey, publicKey: importPublic(recipient) }), Buffer.from(proof, 'base64'), ephemeral, recipient);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(contextBytes(context));
  const data = Buffer.concat([c.update(secret), c.final()]);
  return { kind: 'x25519-hkdf-sha256-aes-256-gcm', ephemeral: ephemeral.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64'), tag: c.getAuthTag().toString('base64') };
}
