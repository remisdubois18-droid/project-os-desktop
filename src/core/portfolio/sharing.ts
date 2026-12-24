/** Partage du portefeuille entre administrateurs (D-543), demandé à l'équipe sans que le portefeuille importe son module. */
import type { PortfolioSharing } from '../contracts/api/portfolio-demand';

/** Inscrit par le module `team`. */
export const PORTFOLIO_SHARING_SERVICE = 'team.portfolioSharing';
export type PortfolioSharingOf = () => PortfolioSharing;
/** Sans équipe. */
export const NOT_SHARED: PortfolioSharingOf = () => 'none';

/** Critères de priorité de l'équipe, et ce qu'elle partage : un projet, ou une demande. `null` : pas d'équipe. */
export interface TeamCriteria {
  ids: ReadonlySet<string>;
  isShared(kind: 'project' | 'request', id: string): boolean;
}
export const TEAM_CRITERIA_SERVICE = 'team.criteria';
export type TeamCriteriaOf = () => TeamCriteria | null;
export const NO_TEAM_CRITERIA: TeamCriteriaOf = () => null;

/**
 * Critères qui ne comptent pas ici. Entrer dans une équipe ne retire pas leur rang aux projets gardés pour soi : un critère de l'équipe n'y compte qu'une
 * fois noté, et un critère personnel de même dans un projet partagé. Sans critère de son côté, ceux de l'autre comptent tous.
 */
export function uncountedCriteria(active: readonly { id: string }[], team: TeamCriteria | null, isShared: boolean, scores: Readonly<Record<string, number>>): ReadonlySet<string> | undefined {
  if (!team) return undefined;
  const others = active.filter((c) => team.ids.has(c.id) !== isShared);
  return others.length === active.length ? undefined : new Set(others.filter((c) => scores[c.id] === undefined).map((c) => c.id));
}
