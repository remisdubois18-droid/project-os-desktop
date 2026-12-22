/**
 * Valeurs de la règle de conservation des projets (FDP-09, D-469) — **le seul endroit où les changer**. Reprises de la proposition de
 * `docs/exploitation/RGPD.md` ; confirmées par le propriétaire du produit le 22/12/2026. L'écran, les refus, le guide affiché et les essais les
 * lisent ici ; aucune n'est une durée appliquée d'office : tant que la personne n'a rien choisi, rien n'est annoncé ni effacé.
 */
export const RETENTION_RULES = {
  /** Durée la plus courte acceptée, en années entières. */
  minYears: 1,
  /** Borne de saisie, sans valeur de conseil. */
  maxYears: 50,
  /** Jours entre l'annonce d'un effacement et l'effacement. */
  noticeDays: 30,
  /** Jours entre le second rappel et l'effacement : jamais d'effacement sans ce rappel. */
  reminderDays: 7,
  /** Jours de garde de la copie de sécurité faite juste avant un effacement. */
  safetyCopyDays: 30,
} as const;
