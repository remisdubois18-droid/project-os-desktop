/**
 * Identité de cet ordinateur dans une équipe (D-533) : ses deux clés privées, dans le coffre à mots de passe du poste seulement. Jamais dans
 * la base, une sauvegarde, un export, un journal ni un message : une base restaurée ou copiée ailleurs n'emporte donc pas l'identité.
 *
 * Une entrée par ordinateur déclaré (`team/device.<ordinateur>`) : quand une base restaurée prend une identité neuve, l'ancienne reste
 * jusqu'à ce que la neuve soit admise. La base dit laquelle sert (`team_self.device_id`).
 */
import { z } from 'zod';
import { PosError } from '../../../../core/contracts/errors';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import { isVaultLockedError, type SecretStore } from '../../../app/secrets';
import { drawPair, pairFrom, secretOf, type Pair } from './curves';
import { deviceIdOf, isSheetId } from './envelope';

export interface DeviceIdentity {
  teamId: string;
  deviceId: string;
  signing: Pair;
  exchange: Pair;
}

/** Ce que le coffre dit d'une identité, sans jamais en créer une ni demander à l'ouvrir. */
export type IdentityState = { state: 'ready'; identity: DeviceIdentity } | { state: 'none' } | { state: 'locked' } | { state: 'damaged' } | { state: 'unavailable' };

const storedSchema = z.strictObject({ v: z.literal(1), teamId: z.string(), signing: z.string(), exchange: z.string() });

function entryOf(deviceId: string): string {
  if (!UUID_PATTERN.test(deviceId)) throw new TypeError('Identifiant attendu.');
  return `team/device.${deviceId}`;
}

export const vaultOutOfService = (): PosError =>
  new PosError('VALIDATION', 'Le coffre à mots de passe de cet ordinateur ne peut pas garder les clés de l’équipe. Rien n’a changé. Ouvrez Paramètres, puis « Protection et mots de passe », pour le mettre en service.', { reason: 'teamVault' });

/** Tire une identité et la garde dans le coffre. Coffre verrouillé : son erreur remonte telle quelle (l'écran demande à l'ouvrir) et rien n'est écrit. */
export function drawIdentity(secrets: SecretStore, teamId: string): DeviceIdentity {
  if (!secrets.available()) throw vaultOutOfService();
  let signing = drawPair('ed25519');
  while (isSheetId(deviceIdOf(signing.publicKey))) signing = drawPair('ed25519');
  const identity: DeviceIdentity = { teamId, deviceId: deviceIdOf(signing.publicKey), signing, exchange: drawPair('x25519') };
  keepIdentity(secrets, identity);
  return identity;
}
/** Garde dans le coffre une identité tirée ailleurs : celle d'une feuille de secours (D-547), le temps de s'en servir. */
export function keepIdentity(secrets: SecretStore, identity: DeviceIdentity): void {
  const { teamId } = identity;
  try {
    secrets.set(entryOf(identity.deviceId), JSON.stringify({ v: 1, teamId, signing: secretOf(identity.signing), exchange: secretOf(identity.exchange) }));
  } catch (e) {
    if (isVaultLockedError(e)) throw e;
    throw vaultOutOfService();
  }
}

/** `none` : cet ordinateur n'a pas cette identité (base copiée depuis un autre) ; `damaged` : entrée abîmée, jamais réécrite ; `unavailable` : coffre hors service. */
export function readIdentity(secrets: SecretStore, teamId: string, deviceId: string): IdentityState {
  let text: string | null;
  try {
    text = secrets.get(entryOf(deviceId));
    if (text === null) return secrets.available() ? { state: 'none' } : { state: 'unavailable' };
  } catch (e) {
    return isVaultLockedError(e) ? { state: 'locked' } : { state: 'unavailable' };
  }
  try {
    const stored = storedSchema.parse(JSON.parse(text));
    const signing = pairFrom('ed25519', stored.signing);
    if (stored.teamId !== teamId || deviceIdOf(signing.publicKey) !== deviceId) return { state: 'damaged' };
    return { state: 'ready', identity: { teamId, deviceId, signing, exchange: pairFrom('x25519', stored.exchange) } };
  } catch {
    return { state: 'damaged' };
  }
}

/** Efface une identité qui ne sert plus : demande d'entrée abandonnée, ou ordinateur retiré qui entre de nouveau dans une équipe. */
export const forgetIdentity = (secrets: SecretStore, deviceId: string): boolean => secrets.delete(entryOf(deviceId));
