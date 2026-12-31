/**
 * Vues du portefeuille qui réunissent tous les projets (D-447, D-1287) : chacune est une rubrique, avec sa place dans le menu, la recherche
 * et les favoris (`src/core/ui/spaces.ts`), et reste sous « Autres vues » de la vue d'ensemble. Fichier sans écran : `index.tsx` le lit
 * sans charger les pages.
 */
export type PortfolioViewKey = 'roadmap' | 'releases' | 'workload' | 'budget' | 'dependencies' | 'priorities' | 'programs' | 'selection' | 'arbitrations';

export interface PortfolioView {
  view: PortfolioViewKey;
  /** Clé de la rubrique. */
  key: `portfolio-${PortfolioViewKey}`;
  label: string;
  /** Phrase sous le titre : ce que la page montre. */
  lead: string;
  /** « Inclure les projets clôturés et archivés » n'est proposé que là où la case change quelque chose. */
  withClosed: boolean;
}

const view = (v: PortfolioViewKey, label: string, lead: string, withClosed = true): PortfolioView => ({ view: v, key: `portfolio-${v}`, label, lead, withClosed });

export const PORTFOLIO_VIEWS: readonly PortfolioView[] = [
  view('roadmap', 'Feuille de route', 'Les étapes et les jalons de tous vos projets, sur une même ligne de temps.'),
  // Mises en production et périodes interdites (D-1062 à D-1064) : sur les projets actifs.
  view('releases', 'Mises en production', 'Ce qui part en production dans tous vos projets, et les périodes à éviter.', false),
  view('workload', 'Charge partagée', 'Le travail de chaque personne, tous projets réunis.'),
  // D-1535 : les budgets des projets, réunis année par année.
  view('budget', 'Budget par année', 'L’argent prévu, commandé et payé dans tous vos projets, année par année.'),
  view('dependencies', 'Dépendances', 'Ce qu’un projet attend d’un autre.'),
  view('priorities', 'Priorités', 'Vos critères, et la note de chaque projet.'),
  // Programmes, objectifs et directions (FUN-03, D-578) : sur tous les projets d'un programme.
  view('programs', 'Programmes et objectifs', 'Les projets qui servent un même but, et où ils en sont.', false),
  // Un essai ne porte que sur ce qui reste à décider.
  view('selection', 'Choix selon le budget', 'Quels projets lancer avec l’argent et les personnes dont vous disposez.', false),
  // Arbitrages enregistrés (FUN-08).
  view('arbitrations', 'Arbitrages', 'Les décisions de comité qui touchent plusieurs projets, gardées avec les priorités du jour.', false),
];

/** « Inclure les projets clôturés et archivés » : gardé d'une vue à l'autre, oublié quand l'Espace de travail se ferme (`WorkspaceLayout`). */
export const portfolioChoices = { withClosed: false };
