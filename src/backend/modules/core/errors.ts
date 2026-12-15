import { PosError } from '../../../core/contracts/errors';
import { formatDateFr } from '../../../core/domain/dates';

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

/**
 * Date prévue d'un jalon changée entre le moment où l'écran l'a montrée et la saisie (DATA-08, US-010, D-351) : refus qui dit la date
 * actuelle, pour que la personne décide en connaissance de cause (jamais « la dernière écriture gagne »).
 */
export function plannedEndConflict(milestone: string, current: string | null, seen: string | null): PosError {
  const now = current === null ? 'n’a plus de date prévue' : `est maintenant prévu le ${formatDateFr(current)}`;
  const before = seen === null ? 'sans date prévue' : `prévu le ${formatDateFr(seen)}`;
  return new PosError(
    'CONFLICT',
    `La date du jalon « ${milestone} » a été changée entre-temps : il ${now} (vous le voyiez ${before}). Votre saisie n’est pas enregistrée ; vérifiez la date affichée puis recommencez si besoin.`,
    { plannedEnd: current, previousPlannedEnd: seen },
  );
}
