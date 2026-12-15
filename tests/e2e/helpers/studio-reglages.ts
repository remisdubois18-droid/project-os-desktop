/**
 * SM-09 — Les 9 onglets de l'éditeur de brouillon sont sous « Plus d’options ▸ Réglages détaillés » : deux éléments `details`
 * repliés à l'ouverture (classes `studio-more` et `studio-reglages`). Un parcours qui ouvre un onglet appelle d'abord cette
 * aide : elle ouvre ce qui est fermé, une seule fois chacun (jamais deux fois : un second clic refermerait). Le harnais
 * (`app.ts`, `depliages`) peut les ouvrir seul comme il ouvre déjà le menu « Plus » : l'aide ne change alors rien.
 */
import type { Page } from '@playwright/test';

export async function ouvrirReglagesDetailles(page: Page): Promise<void> {
  // SM-12 (passage accordé) : la recherche est bornée à l'éditeur ouvert. La galerie (absente quand l'éditeur est affiché) et les
  // fenêtres de création (`role="dialog"`) ont aussi un résumé « Plus d’options » : on ne retient que celui qui n'est dans aucune
  // fenêtre. « Réglages détaillés » n'existe qu'une fois « Plus d’options » ouvert, et seulement dans l'éditeur.
  // D-360 : la galerie reste affichée un instant après « Créer le brouillon » ; son « Plus d’options » (classe studio-gallery-more)
  // était alors ouvert à la place de celui de l'éditeur, puis remplacé par l'éditeur au rendu suivant (essai instable, ~1 fois sur 2).
  const plus = 'details.studio-more:not(.studio-gallery-more):not([role="dialog"] *)';
  const niveaux = [
    { resume: page.locator(`${plus} > summary`, { hasText: /^Plus d’options$/ }), ouvert: page.locator(`${plus}[open] > summary`, { hasText: /^Plus d’options$/ }) },
    { resume: page.locator(`${plus} details.studio-reglages > summary`, { hasText: /^Réglages détaillés$/ }), ouvert: page.locator(`${plus} details.studio-reglages[open] > summary`, { hasText: /^Réglages détaillés$/ }) },
  ];
  for (const { resume, ouvert } of niveaux) {
    await resume.waitFor();
    if ((await ouvert.count()) === 0) await resume.click();
    await ouvert.waitFor();
  }
}
