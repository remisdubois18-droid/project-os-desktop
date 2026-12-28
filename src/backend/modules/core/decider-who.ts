/** Blocage strict du décideur (D-770 à D-772) : la règle est dans `core/domain/decider-who.ts`, ce fichier dit qui est qui. */
import { PosError } from '../../../core/contracts/errors';
import type { MilestoneApprovalView, ReceivedDecision, StrictDecider } from '../../../core/contracts/entities';
import { receivedText, STRICT_ROLE_NOTE, strictDecider, strictRefusal } from '../../../core/domain/decider-who';
import type { WorkspaceSession } from '../../workspace/session';
import { isMeIn } from './passage-who';
import { guardedRoles, ownsHere } from './strict-roles';

export const strictDeciderOf = (s: WorkspaceSession, projectId: string, approval: MilestoneApprovalView): StrictDecider =>
  strictDecider(approval, { isMe: isMeIn(s, projectId), owner: ownsHere(s, projectId) });

export interface DecisionAuthor {
  /** Texte à garder à la suite du commentaire ; `null` : la personne décide elle-même. */
  received: string | null;
  data: Record<string, unknown>;
  /** Fin de la ligne d'historique ; `null` : celle d'avant le blocage strict. */
  summary: string | null;
}

/** Refuse la décision d'une personne que le jalon n'attend pas ; à appeler avant toute écriture. */
export function assertDecider(s: WorkspaceSession, projectId: string, approval: MilestoneApprovalView | null, received: ReceivedDecision | undefined): DecisionAuthor {
  if (!approval?.strict) {
    if (received) throw new PosError('VALIDATION', 'Une décision reçue ne s’inscrit que pour un jalon réservé à son décideur.');
    return { received: null, data: {}, summary: null };
  }
  const refusal = strictRefusal(approval.strict, received, ownsHere(s, projectId));
  if (refusal) throw new PosError('FORBIDDEN', refusal);
  if (!received) return { received: null, data: { strict: true }, summary: '' };
  const source = received.source.trim();
  return { received: receivedText(received, s.actor.name), data: { strict: true, receivedDecision: { person: received.person, source } }, summary: ` — décision de ${received.person}, inscrite par ${s.actor.name} (${source})` };
}

/** Dans un projet partagé, seule la personne responsable attribue un rôle qui dit qui peut valider, ou déclare l'absence de qui le tient. */
export function assertRoleNamed(s: WorkspaceSession, projectId: string, roleKey: string): void {
  if (guardedRoles(s, projectId).has(roleKey)) throw new PosError('FORBIDDEN', STRICT_ROLE_NOTE);
}
