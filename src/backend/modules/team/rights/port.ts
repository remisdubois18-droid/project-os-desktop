/**
 * Ce que le lot « droits » (D-535) attend de l'équipe rangée sur cet ordinateur. Rempli par les lots « membres » (D-533) et « changements » (D-532) à
 * l'ouverture de l'Espace de travail ; sans eux, il n'y a pas d'équipe et rien n'est limité.
 */
import type { TeamAct, TeamHeads, TeamScope } from '../../../../core/contracts/team';
import type { TeamOpRef, TeamState } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';

export interface TeamHere {
  /** L'équipe d'après tous les lots reçus, ceux de cet ordinateur compris. */
  readonly state: TeamState;
  readonly memberId: string;
  readonly deviceId: string;
  /** Le lot que cet ordinateur écrirait maintenant dans cette portée. */
  nextRef(scope: TeamScope): TeamOpRef;
  /** Dernier lot reçu de chaque ordinateur dans une portée (`teamScopeKey`), ceux de cet ordinateur compris. */
  received(scopeKey: string): TeamHeads;
  /** L'état qu'auraient ces actes, sans rien écrire. */
  preview(acts: readonly TeamAct[]): TeamState;
  /**
   * Signe et range un lot d'actes, avec les remises de clé qui en découlent. Dans la transaction en cours : si elle échoue, l'état d'avant revient.
   * Un acte que les autres ordinateurs refuseraient lève une erreur, et rien n'est écrit.
   */
  act(acts: readonly TeamAct[]): void;
}

const providers = new WeakMap<WorkspaceSession, () => TeamHere | null>();

export function provideTeam(session: WorkspaceSession, read: () => TeamHere | null): void {
  providers.set(session, read);
}

/** `null` : cet Espace de travail n'a pas d'équipe, ou en a été retiré. */
export const teamHere = (session: WorkspaceSession): TeamHere | null => providers.get(session)?.() ?? null;
