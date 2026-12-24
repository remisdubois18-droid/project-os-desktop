import type { MinutesVersion } from '../contracts/api/meetings';
import { PosError } from '../contracts/errors';

/**
 * Le compte rendu publié que la personne a choisi : son numéro, et son identifiant quand l'écran le donne. Dans une équipe, le numéro peut en
 * désigner un autre entre-temps (D-538) : rien n'est alors rangé ni envoyé à sa place. `undefined` : ce numéro n'existe pas.
 */
export function chosenMinutes(versions: readonly MinutesVersion[], want: { version: number; minutesId?: string | undefined }): MinutesVersion | undefined {
  const found = versions.find((v) => v.version === want.version);
  if (found && want.minutesId !== undefined && found.id !== want.minutesId) {
    throw new PosError('CONFLICT', `Un compte rendu est arrivé d’un collègue : le numéro ${want.version} n’est plus celui que vous avez choisi. Relisez la liste, puis recommencez.`);
  }
  return found;
}
