/** Ce que les modules demandent de l'équipe sans la connaître : qui en est, et ce qui s'y échange. Inscrit par le module `team`. */
export const TEAM_WHO_SERVICE = 'team.who';
export interface TeamWho {
  /** Tous ses membres, partis compris. `me` : la personne de cet ordinateur, même une fois partie. Vide : pas d'équipe. */
  members(): { id: string; name: string; me: boolean }[];
  /** Cette ligne d'une table commune à toute l'équipe lui est connue ; sinon elle n'est que sur cet ordinateur. */
  isShared(table: string, id: string): boolean;
}
export const NO_TEAM_WHO: TeamWho = { members: () => [], isShared: () => false };
