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
  /** Membre de l'équipe qui a cette fiche. */
  memberOf(personId: string): { name: string; me: boolean } | null;
  /** Fiche du membre de cet ordinateur ; `null` : hors équipe. */
  mine(): string | null;
  /** Nom des membres qui n'ont pas accès à ce projet, par fiche ; `null` : projet non partagé. */
  without(projectId: string): ReadonlyMap<string, string> | null;
}
export const NO_TEAM_PEOPLE: TeamPeople = { newCardId: () => null, memberOf: () => null, mine: () => null, without: () => null };

/** Inscrit par le module `people` ; l'équipe l'appelle après chaque échange. */
export const PEOPLE_FOLLOW_SERVICE = 'people.follow';
export interface PeopleFollow {
  /**
   * Fait suivre ce que la liste reçue de l'équipe a changé : la fiche « moi » est celle du membre, un nom remplacé l'est aussi dans les projets d'ici, et
   * les temps d'une fiche fusionnée ailleurs passent à celle qui reste.
   */
  follow(team: PeopleFollowing): void;
}
export interface PeopleFollowing {
  /** Fiches connues de l'équipe. */
  isTeamCard(personId: string): boolean;
  /** Projets dont cet ordinateur réécrit les noms, et ceux dont il fait suivre les temps : les siens, et ceux dont la personne est responsable. */
  names: ProjectFilter;
  times: ProjectFilter;
  /** Rangement propre à ce poste : rien de ce que `fn` écrit ne part à l'équipe. */
  locally(fn: () => void): void;
}
export const NO_PEOPLE_FOLLOW: PeopleFollow = { follow: () => undefined };
