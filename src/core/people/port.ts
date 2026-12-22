/**
 * Port du module `people` pour la règle de conservation (FDP-09, D-469) : quand un projet part, la fiche d'une personne **citée par ce
 * projet** et plus citée nulle part ailleurs part avec lui. Service interne de la session, hors de l'API.
 */
export const PEOPLE_FICHES_PORT = 'people.fiches';

export interface PeopleFichesPort {
  /**
   * Fiches citées quelque part dans l'espace (nom, autre écriture ou rattachement), parmi `among` (toutes si absent). La fiche « moi » n'y
   * est jamais. Prudent : une personne citée dans l'historique d'un autre projet, le portefeuille ou les jours de travail reste citée.
   */
  cited(among?: ReadonlySet<string>): Set<string>;
  /**
   * Efface ces fiches, leurs autres écritures, leurs capacités et leurs taux ; les lignes du Journal qui réglaient ces capacités et ces taux
   * perdent leur contenu (jeton de l'effacement `purgeId`). Rend le nombre de fiches. Appelé pendant l'effacement d'un projet, dans sa transaction.
   */
  erase(ids: ReadonlySet<string>, purgeId: string): number;
}
