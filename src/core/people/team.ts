/**
 * Fiches de personnes et mode équipe (D-539) : ce que la liste des personnes demande à l'équipe, et ce que l'équipe lui demande, sans que l'un des deux
 * modules importe l'autre. Sans équipe, rien ne change : `NO_TEAM_PEOPLE`.
 */
import type { ProjectFilter } from './fields';

/** Inscrit par le module `team`. */
export const TEAM_PEOPLE_SERVICE = 'team.people';
export interface TeamPeople {
  /** Identifiant d'une fiche neuve, le même sur chaque ordinateur de l'équipe ; `null` : au hasard, comme hors équipe. */
  newCardId(name: string): string | null;
  /** Cette fiche est celle d'un membre, présent ou parti : elle ne se retire pas et ne se fond pas dans une autre. */
  isMember(personId: string): boolean;
  /** Fiche du membre de cet ordinateur ; `null` : hors équipe. */
  mine(): string | null;
  /** Nom des membres qui n'ont pas accès à ce projet, par fiche ; `null` : projet non partagé. */
  without(projectId: string): ReadonlyMap<string, string> | null;
  /** Temps que ces personnes sans accès ont notés sans avoir reçu le retrait de leur accès : reçus, à relire. */
  lateTimes(projectId: string): { personId: string; name: string; entries: number }[];
}
export const NO_TEAM_PEOPLE: TeamPeople = { newCardId: () => null, isMember: () => false, mine: () => null, without: () => null, lateTimes: () => [] };

/** Inscrit par le module `people` ; l'équipe l'appelle après chaque échange. */
export const PEOPLE_FOLLOW_SERVICE = 'people.follow';
export interface PeopleFollow {
  /** La fiche « moi » est celle du membre, et le nouveau nom d'un membre s'écrit aussi dans les projets d'ici. */
  follow(team: PeopleFollowing): void;
}
export interface PeopleFollowing {
  /** Fiches des membres, présents ou partis. */
  members: readonly string[];
  /** Projets dont cet ordinateur réécrit les noms : les siens, et ceux dont la personne est responsable. */
  names: ProjectFilter;
  /** Rangement propre à ce poste : rien de ce que `fn` écrit ne part à l'équipe. */
  locally(fn: () => void): void;
}
export const NO_PEOPLE_FOLLOW: PeopleFollow = { follow: () => undefined };
