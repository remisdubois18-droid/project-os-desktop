/** Mot signé qu'un ordinateur laisse à la place qu'il quitte : les autres y lisent que l'équipe échange ailleurs (D-546). */
import { verifyBytes } from '../keys/curves';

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
