/**
 * Passages réservés (D-631) : un changement de statut peut revenir à un rôle du projet, ou à une autre personne que la précédente. Fonctions
 * pures : la partie locale dit qui tient chaque rôle et qui fait le geste.
 *
 * Dans un projet partagé avec une équipe, le passage est refusé aux autres. Sur un ordinateur seul, la personne décide toujours : la réserve
 * est dite à l'écran et gardée au Journal, comme pour une étape à approbation réservée.
 */
import type { TransitionDef } from '../contracts/method';

export interface PassageReserve {
  /** À qui revient le passage, en une phrase. */
  text: string;
  /** Vrai : refusé à cette personne. */
  blocks: boolean;
}
/** Rend la réserve d'un passage que cette personne ne remplit pas, sinon `null`. `again` : elle vient de faire elle-même le changement précédent. */
export type PassageWho = (t: TransitionDef, again?: boolean) => PassageReserve | null;

const joinOr = (parts: readonly string[]): string => parts.join(' ou ');

export interface PassageFacts {
  /** Projet partagé avec une équipe : la réserve bloque. */
  shared: boolean;
  roleLabel(key: string): string;
  /** Personne qui tient le rôle ; `null` : personne. */
  holderOf(key: string): string | null;
  isMe(name: string): boolean;
  /** Personne du dernier changement de statut qui tient encore, ou de la création. Lue seulement si un passage le demande. */
  lastAuthor(): { name: string; created: boolean };
}

export const reservationOf = (t: Pick<TransitionDef, 'roles' | 'otherPerson'>): { roles: string[]; otherPerson: boolean } => ({ roles: [...(t.roles ?? [])].sort(), otherPerson: t.otherPerson === true });

export function passageWho(facts: PassageFacts): PassageWho {
  let last: { name: string; created: boolean } | undefined;
  return (t, again) => {
    const said: string[] = [];
    if (t.roles?.length) {
      const holders = t.roles.map((key) => ({ label: facts.roleLabel(key), person: facts.holderOf(key) }));
      if (!holders.some((h) => h.person !== null && facts.isMe(h.person))) {
        const names = joinOr(holders.map((h) => `« ${h.label} »${h.person === null ? '' : ` (${h.person})`}`));
        const nobody = holders.every((h) => h.person === null);
        said.push(`Ce passage est réservé au rôle ${names}.${nobody ? ' Personne ne le tient dans ce projet : renseignez « Rôles du projet ».' : ''}`);
      }
    }
    if (t.otherPerson) {
      last ??= facts.lastAuthor();
      if (again || facts.isMe(last.name)) said.push(`Ce passage revient à une autre personne : vous avez ${last.created && !again ? 'créé cet élément' : 'fait le changement de statut précédent'}.`);
    }
    return said.length ? { text: said.join(' '), blocks: facts.shared } : null;
  };
}

/** La réserve d'un passage, en mots, pour le Studio et la lecture d'une méthode ; vide : ouvert à tous. */
export function reservationWords(t: Pick<TransitionDef, 'roles' | 'otherPerson'>, roles: readonly { key: string; label: string }[]): string[] {
  return [...(t.roles?.length ? [`réservé au rôle ${joinOr(t.roles.map((k) => `« ${roles.find((r) => r.key === k)?.label ?? k} »`))}`] : []), ...(t.otherPerson ? ['par une autre personne que la précédente'] : [])];
}
