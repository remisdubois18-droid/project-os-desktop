/**
 * Projet que l'équipe partage avec cet ordinateur, alors qu'une copie reçue par fichier y était déjà (D-619) : les deux ne se mélangent pas. Le module `team`
 * inscrit la réponse ; une copie rendue, qui ne se modifie plus, peut alors se supprimer pour laisser la place.
 */
export const TEAM_DOUBLE_SERVICE = 'team.double';
export type TeamDouble = (projectId: string) => boolean;
export const NO_TEAM_DOUBLE: TeamDouble = () => false;
