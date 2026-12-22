/**
 * Sondages — présents d'une réunion proposés comme répondants d'un sondage **nominatif** (chantier SONDAGES-REUNIONS).
 * Rapprochement « a répondu / pas encore » par la règle unique des noms (`sameName`) ; jamais pour un sondage anonyme.
 */
import { sameName } from '../domain/workcal-resolve';

export interface PresentRespondent {
  name: string;
  answered: boolean;
}

export function presentRespondents(
  participants: readonly { name: string; attendance: string }[],
  responses: readonly { respondentName: string }[],
): PresentRespondent[] {
  return participants
    .filter((p) => p.attendance === 'present')
    .map((p) => ({
      name: p.name,
      answered: responses.some((r) => sameName(r.respondentName, p.name)),
    }));
}
