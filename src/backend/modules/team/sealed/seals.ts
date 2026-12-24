/**
 * Fermer et ouvrir une valeur d'un projet partagé pour ses seuls lecteurs (D-544) : AES-256-GCM, sous une clé remise à chacun de leurs ordinateurs comme
 * l'est une clé de portée (`keys/scope-keys.ts`). Chaque texte est lié à sa place : recopié dans une autre case, il ne s'ouvre pas.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { TeamDevice } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import { isSealed, isWrap, SEALED_BYTES } from '../../../../core/team/sealed';
import type { DeviceIdentity } from '../keys/identity';
import { closeKeyFor, openKeyFrom, type ScopeKey } from '../keys/scope-keys';

/** Lecteurs d'une clé : ceux des notes d'une personne, ou des taux du projet (`person` vide). */
export interface Circle {
  project: string;
  person: string;
}
/** Place d'une valeur : sa table et sa clé. */
export interface SealedPlace extends Circle {
  table: 'sealed_notes' | 'sealed_rates';
  key: readonly string[];
}

const keyText = (teamId: string, { project, person }: Circle, keyId: string, deviceId: string) => (ephemeral: string): string =>
  `project-os/team-sealed-key/1\n${canonicalJson({ teamId, project, person, keyId, deviceId, ephemeral })}`;
const valueText = (teamId: string, { table, project, person, key }: SealedPlace, keyId: string): Buffer =>
  Buffer.from(`project-os/team-sealed-value/1\n${canonicalJson({ teamId, table, project, person, key, keyId })}`, 'utf8');

/** Ce que l'ordinateur `to` reçoit pour lire ce cercle. */
export function wrapFor(teamId: string, circle: Circle, { keyId, key }: ScopeKey, to: Pick<TeamDevice, 'id' | 'exchangeKey'>): string {
  const { ephemeral, iv, tag, data } = closeKeyFor(key, to.exchangeKey, keyText(teamId, circle, keyId, to.id));
  return Buffer.concat([ephemeral, iv, tag, data].map((x) => Buffer.from(x, 'base64'))).toString('base64');
}
export function unwrap(identity: DeviceIdentity, circle: Circle, keyId: string, wrap: string): Buffer | null {
  if (!isWrap(wrap)) return null;
  const bytes = Buffer.from(wrap, 'base64');
  const part = (from: number, to: number): string => bytes.subarray(from, to).toString('base64');
  return openKeyFrom(identity, { ephemeral: part(0, 32), iv: part(32, 44), tag: part(44, 60), data: part(60, 92) }, keyId, keyText(identity.teamId, circle, keyId, identity.deviceId));
}

/** Clé sous laquelle ce texte est fermé ; `null` : ce n'en est pas un. */
export const keyIdOf = (sealed: string): string | null => (isSealed(sealed) ? sealed.slice(0, 36) : null);

export function seal(teamId: string, place: SealedPlace, { keyId, key }: ScopeKey, text: string): string {
  const content = Buffer.from(text, 'utf8');
  const padded = Buffer.alloc(SEALED_BYTES);
  if (content.length > SEALED_BYTES - 2) throw new RangeError('Valeur trop longue à fermer.');
  padded.writeUInt16BE(content.length);
  content.copy(padded, 2);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(valueText(teamId, place, keyId));
  const data = Buffer.concat([cipher.update(padded), cipher.final()]);
  return `${keyId}.${Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')}`;
}

/** `null` : autre clé, autre place, ou texte abîmé. */
export function open(teamId: string, place: SealedPlace, key: Uint8Array, sealed: string): string | null {
  const keyId = keyIdOf(sealed);
  if (keyId === null) return null;
  try {
    const bytes = Buffer.from(sealed.slice(37).split('~')[0]!, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(valueText(teamId, place, keyId));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const padded = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
    const length = padded.readUInt16BE();
    return length <= SEALED_BYTES - 2 ? padded.subarray(2, 2 + length).toString('utf8') : null;
  } catch {
    return null;
  }
}
