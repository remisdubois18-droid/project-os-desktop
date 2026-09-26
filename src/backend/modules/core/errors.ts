import { PosError } from '../../../core/contracts/errors';

export function notFound(what: string, id: string): PosError {
  return new PosError('NOT_FOUND', `${what} introuvable.`, { id });
}

export function requireRev(current: number, expected: number): void {
  if (current !== expected) {
    throw new PosError(
      'CONFLICT',
      'Cet élément a été modifié entre-temps. Rechargez-le puis recommencez.',
      { currentRev: current, expectedRev: expected },
    );
  }
}
