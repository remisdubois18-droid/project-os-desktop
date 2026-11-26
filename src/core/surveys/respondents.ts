/**
 * Sondages — présents d'une réunion proposés comme répondants d'un sondage **nominatif** (chantier SONDAGES-REUNIONS).
 * Fonction pure. Rapprochement « a répondu / pas encore » : par le compte relié quand le participant et la réponse en portent
 * un ; sinon par la règle unique des noms (`sameName`). **Jamais pour un sondage anonyme** : rien ne rapproche une liste de
 * présents et des bulletins.
 */
import { sameName } from '../domain/workcal-resolve';

export interface PresentRespondent {
  name: string;
  /** Compte relié du participant, transmis tel quel à la saisie ; `null` pour un nom libre. */
  accountId: string | null;
  answered: boolean;
}

export function presentRespondents(
  participants: readonly { name: string; attendance: string; accountId?: string | null }[],
  responses: readonly { respondentName: string; respondentAccountId?: string | null }[],
): PresentRespondent[] {
  return participants
    .filter((p) => p.attendance === 'present')
    .map((p) => {
      const accountId = p.accountId ?? null;
      const answered = responses.some((r) => (accountId !== null && r.respondentAccountId ? r.respondentAccountId === accountId : sameName(r.respondentName, p.name)));
      return { name: p.name, accountId, answered };
    });
}
