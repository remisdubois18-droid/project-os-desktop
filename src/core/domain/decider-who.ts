/**
 * Blocage strict du décideur (D-770 à D-772) : quand la méthode le demande pour un jalon (sortie, point ou clôture), qui peut le décider ?
 * Fonctions pures : la partie locale dit qui tient chaque rôle et qui est la personne de cet ordinateur.
 *
 * - Le titulaire du rôle décideur ; pendant son absence déclarée, aussi les délégataires relevés avec elle (`role-absence.ts`).
 * - La personne responsable du projet (sur un projet non partagé : la personne de l'ordinateur) peut inscrire la décision reçue de l'un
 *   d'eux, en disant d'où elle vient, comme pour un visa reçu (D-535). Personne d'autre.
 * - Rôle tenu par personne : refusé, « nommez le décideur » (D-289, Q3).
 */
import type { MilestoneApprovalView, ReceivedDecision, StrictDecider } from '../contracts/entities';
import type { MethodDefinition, MilestoneDef } from '../contracts/method';

type Approval = Pick<MilestoneApprovalView, 'role' | 'holderAbsence'>;

export interface DeciderFacts {
  isMe(name: string): boolean;
  /** Responsable du projet, ou projet non partagé. */
  owner: boolean;
}

const orList = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ou ${names.at(-1)}`);

export function strictDecider(approval: Approval, facts: DeciderFacts): StrictDecider {
  const { role, holderAbsence } = approval;
  const names = role.person === null ? [] : [role.person, ...(holderAbsence?.delegates ?? []).map((d) => d.person)];
  const deciders = [...new Set(names.filter((n): n is string => n !== null))];
  if (deciders.length === 0) {
    return { deciders, mine: false, receive: false, refusal: `Personne ne tient le rôle « ${role.label} », et seul ce rôle peut décider : ${facts.owner ? 'nommez le décideur dans « Rôles du projet »' : 'demandez à la personne responsable du projet de nommer le décideur'}.` };
  }
  const mine = deciders.some((n) => facts.isMe(n));
  const receive = !mine && facts.owner;
  return {
    deciders,
    mine,
    receive,
    refusal: mine || receive ? null : `Cette décision revient à ${orList(deciders)} (rôle « ${role.label} »). La personne responsable du projet peut aussi inscrire sa décision.`,
  };
}

/** Pourquoi cette décision est refusée ; `null` : elle est acceptée. `received` : décision reçue du décideur. */
export function strictRefusal(who: StrictDecider, received: ReceivedDecision | undefined, owner: boolean): string | null {
  if (who.refusal) return who.refusal;
  if (received) {
    if (!owner) return 'Seule la personne responsable du projet peut inscrire une décision reçue.';
    if (!who.deciders.includes(received.person)) return `La décision reçue doit venir de ${orList(who.deciders)}.`;
    return received.source.trim() ? null : 'Précisez où et quand la décision a été prise.';
  }
  return who.mine ? null : `Cette décision revient à ${orList(who.deciders)}. Pour inscrire sa décision, précisez où et quand elle a été prise.`;
}

/** « Décision de Marie Martin, inscrite par Rémi : comité du 12 janvier » : gardée avec la décision, lue partout où elle se lit. */
export const receivedText = (received: ReceivedDecision, by: string): string => `Décision de ${received.person}, inscrite par ${by} : ${received.source.trim()}`;

/**
 * Rôles dont l'attribution décide qui peut valider : décideurs et délégataires des jalons au blocage strict. Dans un projet partagé, seule la
 * personne responsable les attribue (D-772) : sinon chacun lèverait le blocage en se nommant,
 * ou en déclarant absente la personne qui décide.
 */
export function strictRoles(def: Pick<MethodDefinition, 'phases' | 'closure'>): Set<string> {
  const milestones: (MilestoneDef | undefined)[] = [...def.phases.flatMap((p) => [p.exit, ...(p.points ?? [])]), def.closure];
  return new Set(milestones.flatMap((m) => (m?.strict && m.deciderRole ? [m.deciderRole, ...(m.delegateRoles ?? [])] : [])));
}

export const STRICT_ROLE_NOTE = 'Ce rôle dit qui peut valider : dans un projet partagé, seule la personne responsable l’attribue et déclare une absence.';
