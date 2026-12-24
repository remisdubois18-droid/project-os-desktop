/** Partage du portefeuille entre administrateurs (D-543), demandé à l'équipe sans que le portefeuille importe son module. */
import type { PortfolioSharing } from '../contracts/api/portfolio-demand';

/** Inscrit par le module `team`. */
export const PORTFOLIO_SHARING_SERVICE = 'team.portfolioSharing';
export type PortfolioSharingOf = () => PortfolioSharing;
/** Sans équipe. */
export const NOT_SHARED: PortfolioSharingOf = () => 'none';

/** Critères de priorité dans une équipe. `null` : pas d'équipe. */
export interface TeamCriteria {
  /** Ceux que l'équipe a. */
  ids: ReadonlySet<string>;
  /** Ceux qui viennent d'une autre personne. */
  fromOthers: ReadonlySet<string>;
  /** Ce projet, ou cette demande, est à l'équipe. */
  isShared(kind: 'project' | 'request', id: string): boolean;
}
export const TEAM_CRITERIA_SERVICE = 'team.criteria';
export type TeamCriteriaOf = () => TeamCriteria | null;
export const NO_TEAM_CRITERIA: TeamCriteriaOf = () => null;

type Scores = Readonly<Record<string, number>>;

/**
 * Critères qui ne comptent pas, ligne par ligne. Une équipe ne retire pas leur rang aux projets gardés pour soi : le critère d'une autre personne n'y compte
 * qu'une fois noté. Sans critère à soi, ceux dont on s'est déjà servi en tiennent lieu ; sans aucun, tous comptent. Dans un projet partagé, c'est le
 * critère que l'équipe n'a pas qui ne compte qu'une fois noté.
 */
export function uncountedCriteria(kind: 'project' | 'request', active: readonly { id: string }[], team: TeamCriteria | null, scores: ReadonlyMap<string, Scores>): (id: string) => ReadonlySet<string> | undefined {
  if (!team) return () => undefined;
  const all = active.map((c) => c.id);
  const shared = new Set([...scores.keys()].filter((id) => team.isShared(kind, id)));
  const teams = all.filter((c) => team.ids.has(c));
  let own = all.filter((c) => !team.fromOthers.has(c));
  if (own.length === 0) own = all.filter((c) => [...scores].some(([id, s]) => !shared.has(id) && s[c] !== undefined));
  return (id) => {
    const base = shared.has(id) ? teams : own;
    return base.length === 0 ? undefined : new Set(all.filter((c) => !base.includes(c) && scores.get(id)?.[c] === undefined));
  };
}
