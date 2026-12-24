/** Partage du portefeuille entre administrateurs (D-543), demandé à l'équipe sans que le portefeuille importe son module. */
import type { PortfolioSharing } from '../contracts/api/portfolio-demand';

/** Inscrit par le module `team`. */
export const PORTFOLIO_SHARING_SERVICE = 'team.portfolioSharing';
export type PortfolioSharingOf = () => PortfolioSharing;
/** Sans équipe. */
export const NOT_SHARED: PortfolioSharingOf = () => 'none';
