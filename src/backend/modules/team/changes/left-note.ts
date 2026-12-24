/** Mot signé qu'un ordinateur laisse à la place qu'il quitte : les autres y lisent que l'équipe échange ailleurs (D-546). */
import type { TeamTransport } from '../../../../core/contracts/team';
import { closeContent, contentName, notePlace, openNote } from '../keys/content';
import { signBytes, verifyBytes } from '../keys/curves';
import type { DeviceIdentity } from '../keys/identity';
import { ifThere } from './relay';

/** Note que laisse un ordinateur à une place où il ne passe plus (`leave`). */
export const ELSEWHERE = 'ailleurs';
/** Mot « échange ailleurs » : `at` est le dernier signe de cet ordinateur à la place qu'il quitte, d'après l'heure de celle-ci. */
export const leftText = (teamId: string, deviceId: string, at: string): Buffer => Buffer.from(`project-os/team-left/1\n${teamId}\n${deviceId}\n${at}`);
export function leftAt(text: Buffer | null, teamId: string, deviceId: string, signKey: string): string | null {
  try {
    const { at, signature } = JSON.parse(text?.toString('utf8') ?? '') as Record<string, unknown>;
    return typeof at === 'string' && typeof signature === 'string' && verifyBytes(signKey, leftText(teamId, deviceId, at), signature) ? at : null;
  } catch {
    return null;
  }
}
/** Laisse ce mot à la place que quitte cet ordinateur. */
export async function putLeft(transport: TeamTransport, signal: AbortSignal, { teamId, deviceId, signing }: DeviceIdentity, key: Buffer): Promise<void> {
  const place = notePlace(teamId, ELSEWHERE, deviceId);
  const at = (await transport.signs(signal)).find((sign) => sign.deviceId === deviceId)?.at ?? '';
  const word = JSON.stringify({ at, signature: signBytes(signing, leftText(teamId, deviceId, at)) });
  await transport.putBlob({ scope: 'team', kind: 'file', name: contentName(place, key) }, closeContent(place, key, Buffer.from(word, 'utf8')), signal);
}
/** Qui est revenu, ou dont la place a été copiée avec son mot, le retire lui-même. */
export async function readLeft(transport: TeamTransport, signal: AbortSignal, there: ReadonlySet<string>, { teamId, deviceId, devices, keys }: { teamId: string; deviceId: string; devices: readonly string[]; keys: readonly Buffer[] }, signKeysOf: () => Promise<ReadonlyMap<string, string>>): Promise<string | null> {
  const nameOf = (id: string, key: Buffer): string => contentName(notePlace(teamId, ELSEWHERE, id), key);
  for (const key of keys) if (there.has(nameOf(deviceId, key))) await ifThere(transport.removeBlob({ scope: 'team', kind: 'file', name: nameOf(deviceId, key) }, signal));
  const words = devices.flatMap((id) => keys.map((key) => ({ id, key }))).filter(({ id, key }) => there.has(nameOf(id, key)));
  let left: string | null = null;
  if (words.length > 0) {
    const [signs, signKeys] = [new Map((await transport.signs(signal)).map((sign) => [sign.deviceId, sign.at])), await signKeysOf()];
    for (const { id, key } of words) {
      if (left !== null) break;
      // Signé par celui qu'il nomme, et pas suivi d'un autre signe de lui : personne ne le pose à sa place, ni ne le remet après son retour. Sans signe de lui, rien ne le confirme.
      const isTrue = (closed: Uint8Array): boolean => {
        const at = leftAt(openNote(notePlace(teamId, ELSEWHERE, id), key, closed), teamId, id, signKeys.get(id) ?? '');
        return at !== null && (signs.get(id) ?? '~') <= at;
      };
      await ifThere(transport.getBlob({ scope: 'team', kind: 'file', name: nameOf(id, key) }, signal, isTrue).then((bytes) => void (left = bytes === null ? left : id)));
    }
  }
  return left;
}
