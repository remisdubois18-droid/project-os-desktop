/**
 * Enveloppe d'un lot de changements (D-533) : fermée avec la clé de sa portée (AES-256-GCM), puis signée par l'ordinateur (Ed25519). Les textes exacts
 * viennent du contrat (`src/core/contracts/team.ts`). Rien ici ne lit la base, ni ne juge les droits de l'auteur (`src/core/team/acts.ts`).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import {
  teamAssociatedText, teamDeviceText, teamEnvelopeSchema, teamHeaderSchema, TEAM_LIMITS, teamScopeKey, teamOpProblem, teamOpSchema, teamSealText, teamSignedText,
  type TeamDevice, type TeamEnvelope, type TeamHeader, type TeamOp, type TeamSeal,
} from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import type { TeamProofs } from '../../../../core/team/acts';
import { compact, expand } from './compact';
import { isExchangeKey, signBytes, verifyBytes } from './curves';
import type { DeviceIdentity } from './identity';

const sha256 = (data: Uint8Array | string): string => createHash('sha256').update(data).digest('hex');
const utf8 = (text: string): Buffer => Buffer.from(text, 'utf8');

/** Taille au-delà de laquelle une enveloppe n'est pas même lue : corps le plus gros, en base64, et son en-tête. */
export const ENVELOPE_MAX_BYTES = Math.ceil(TEAM_LIMITS.opBytes / 3) * 4 + 256 * 1024;

/** Une enveloppe dont la forme est exacte. Sa signature et son contenu restent à contrôler. */
export interface ReadEnvelope {
  envelope: TeamEnvelope;
  seal: TeamSeal;
  /** Empreinte du lot, celle que citent `previous`, `seen` et `heads`. */
  sha256: string;
}
export interface SealedOp extends ReadEnvelope {
  /** Octets exacts à déposer. */
  bytes: Buffer;
}

const sealOf = ({ header, iv, tag, data, signature }: TeamEnvelope): TeamSeal => ({ header, iv, tag, data: sha256(data), signature });
export const sealDigest = (seal: TeamSeal): string => sha256(teamSealText(seal));
const read = (envelope: TeamEnvelope): ReadEnvelope => {
  const seal = sealOf(envelope);
  return { envelope, seal, sha256: sealDigest(seal) };
};

/** `op` tel que le contrat le range : le même texte, donc les mêmes octets, chez son auteur et chez qui l'a reçu (`closeAgain`). */
function closed(header: TeamHeader, iv: Uint8Array, op: TeamOp, key: Uint8Array): { data: string; tag: string } {
  const body = utf8(JSON.stringify(op));
  if (body.length > TEAM_LIMITS.opBytes) throw new RangeError('Lot trop gros : à partager en morceaux.');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(utf8(teamAssociatedText(header)));
  const data = Buffer.concat([cipher.update(header.version === 1 ? body : compact(body)), cipher.final()]).toString('base64');
  return { data, tag: cipher.getAuthTag().toString('base64') };
}

/** Ferme et signe un lot de cet ordinateur. Lève pour un lot que les autres refuseraient : c'est une faute du programme, jamais de la personne. */
export function sealOp(identity: DeviceIdentity, header: TeamHeader, op: TeamOp, key: Uint8Array): SealedOp {
  teamHeaderSchema.parse(header);
  const sound = teamOpSchema.parse(op);
  const problem = teamOpProblem(header, sound);
  if (problem !== null) throw new Error(problem);
  if (header.deviceId !== identity.deviceId || header.teamId !== identity.teamId) throw new Error('Ce lot est celui d’un autre ordinateur.');
  const iv = randomBytes(12);
  const { data, tag } = closed(header, iv, sound, key);
  const open = { header, iv: iv.toString('base64'), tag };
  const envelope = teamEnvelopeSchema.parse({ ...open, data, signature: signBytes(identity.signing, utf8(teamSignedText({ ...open, data: sha256(data) }))) });
  return { ...read(envelope), bytes: utf8(canonicalJson(envelope)) };
}

/**
 * Refait, octet pour octet, un lot dont il ne reste que le scellé, d'après son contenu gardé au registre (D-546). `null` : ce n'est plus le contenu que
 * son auteur a signé. Ce qui est effacé pour de bon ne peut donc pas revenir par là.
 */
export function closeAgain({ header, iv, tag, signature }: Omit<TeamSeal, 'data'>, op: TeamOp, key: Uint8Array, sha: string): Buffer | null {
  const sound = teamOpSchema.safeParse(op);
  if (!sound.success) return null;
  const { data } = closed(header, Buffer.from(iv, 'base64'), sound.data, key);
  const envelope = { header, iv, tag, data, signature };
  return sealDigest(sealOf(envelope)) === sha ? utf8(canonicalJson(envelope)) : null;
}

/** `null` : illisible, ou écrit autrement que sous sa seule forme admise. */
export function readEnvelope(bytes: Uint8Array): ReadEnvelope | null {
  if (bytes.byteLength > ENVELOPE_MAX_BYTES) return null;
  try {
    const envelope = teamEnvelopeSchema.parse(JSON.parse(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('utf8')));
    return utf8(canonicalJson(envelope)).equals(bytes) ? read(envelope) : null;
  } catch {
    return null;
  }
}

export const isSignedBy = ({ signature, ...rest }: TeamSeal, signKey: string): boolean => verifyBytes(signKey, utf8(teamSignedText(rest)), signature);

/** Lot de cet ordinateur, à sa place dans cette suite, et signé de sa clé ; `signKey` nul : clé pas encore connue, la signature n'est pas jugée. */
export function isLotOf(bytes: Uint8Array, { teamId, deviceId, scope, seq, signKey }: { teamId: string; deviceId: string; scope: string; seq: number; signKey: string | null }): boolean {
  const read = readEnvelope(bytes);
  const header = read?.envelope.header;
  return !!read && header?.teamId === teamId && header.deviceId === deviceId && header.seq === seq && teamScopeKey(header.scope) === scope && (signKey === null || isSignedBy(read.seal, signKey));
}

/** Contenu du lot ; `null` : autre clé, ou contenu abîmé ou mal formé. */
export function openOp({ header, iv, tag, data }: TeamEnvelope, key: Uint8Array): TeamOp | null {
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'), { authTagLength: 16 });
    decipher.setAAD(utf8(teamAssociatedText(header)));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    const body = Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]);
    const op = teamOpSchema.parse(JSON.parse((header.version === 1 ? body : expand(body)).toString('utf8')));
    return teamOpProblem(header, op) === null ? op : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ Identifiants tirés d'une clé, et preuves */

/** Identifiant (UUID version 8) tiré de l'empreinte d'une clé : nul ne peut présenter une autre clé sous le même identifiant. */
export function teamIdOfKey(key: Uint8Array): string {
  const id = createHash('sha256').update(key).digest().subarray(0, 16);
  id[6] = (id[6]! & 0x0f) | 0x80;
  id[8] = (id[8]! & 0x3f) | 0x80;
  const hex = id.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export const deviceIdOf = (signKey: string): string => teamIdOfKey(Buffer.from(signKey, 'base64'));
/**
 * L'identifiant dit lui-même s'il est celui d'une feuille de secours (D-547) : chaque clé se tire jusqu'à tomber du bon côté. Un ordinateur ordinaire ne peut
 * donc jamais se faire passer pour une feuille, même après coup, ni une feuille pour un ordinateur.
 */
export const isSheetId = (deviceId: string): boolean => deviceId.endsWith('ff');

/** Fiche de cet ordinateur, signée par lui, telle que l'équipe l'inscrit. `rescue` : celle d'une feuille de secours (D-547), signée avec le reste. */
export function deviceCard(identity: DeviceIdentity, memberId: string, label: string, rescue = false): TeamDevice {
  const card = { id: identity.deviceId, memberId, label, signKey: identity.signing.publicKey, exchangeKey: identity.exchange.publicKey, proof: '', ...(rescue ? { rescue } : {}) };
  return { ...card, proof: signBytes(identity.signing, utf8(teamDeviceText(identity.teamId, card))) };
}

export const isDeviceCard = (teamId: string, device: TeamDevice): boolean => deviceIdOf(device.signKey) === device.id && isSheetId(device.id) === (device.rescue === true) && isExchangeKey(device.exchangeKey) && verifyBytes(device.signKey, utf8(teamDeviceText(teamId, device)), device.proof);

/** Contrôles de clés que demande le calcul de l'équipe. Il les refait à chaque passage : le résultat est gardé. `signKeyOf` : voir `TeamActs`. */
export function teamProofs(teamId: string, signKeyOf: (deviceId: string) => string | null): TeamProofs {
  const cards = new Map<string, boolean>();
  return {
    device: (device) => {
      const text = canonicalJson(device);
      const known = cards.get(text) ?? isDeviceCard(teamId, device);
      cards.set(text, known);
      return known;
    },
    seals: (first, second) => [first, second].every((seal) => {
      const key = signKeyOf(seal.header.deviceId);
      return seal.header.teamId === teamId && key !== null && isSignedBy(seal, key);
    }),
  };
}
