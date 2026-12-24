/**
 * Éditeur de brouillon d'une méthode : une bascule visible « Vue simple | Réglages avancés » (audit du 21/12/2026, ERG-01 ; elle
 * remplace les deux replis « Plus d’options ▸ Réglages détaillés » de SM-09). Les dix parties de la méthode sont dans les
 * réglages avancés ; la frise et le panneau de l'étape sont dans la vue simple. Un parcours qui ouvre une partie appelle d'abord
 * `ouvrirReglagesDetailles` ; un parcours qui revient à la frise ou au panneau de l'étape appelle `ouvrirVueSimple`. Chaque aide
 * ne clique que si la vue demandée n'est pas déjà affichée.
 */
import type { Page } from '@playwright/test';

async function ouvrirVue(page: Page, vue: 'simple' | 'advanced'): Promise<void> {
  // L'éditeur seul porte la bascule : la galerie, encore affichée un instant après « Créer le brouillon » (D-360), n'en a pas.
  const bouton = page.locator(`#studio-mode-${vue}`);
  await bouton.waitFor();
  if ((await bouton.getAttribute('aria-pressed')) !== 'true') await bouton.click();
  await page.locator(`#studio-mode-${vue}[aria-pressed="true"]`).waitFor();
}

/** Ouvre les réglages avancés de l'éditeur (les dix parties de la méthode) ; ne fait rien s'ils sont déjà affichés. */
export async function ouvrirReglagesDetailles(page: Page): Promise<void> {
  await ouvrirVue(page, 'advanced');
}

/** Revient à la vue simple de l'éditeur (frise et panneau de l'étape) ; ne fait rien si elle est déjà affichée. */
export async function ouvrirVueSimple(page: Page): Promise<void> {
  await ouvrirVue(page, 'simple');
}

/**
 * Avant un clic sur une partie de la méthode (« Types d’éléments », « Étapes », « Vues »…) dans un parcours écrit avant la
 * bascule : si l'éditeur de brouillon est à l'écran, ouvre ses réglages avancés ; ailleurs (onglets d'un projet, qui portent
 * parfois les mêmes noms), ne fait rien. Attend d'abord que l'écran porte la bascule ou des onglets : la galerie reste
 * affichée un instant après « Créer le brouillon » (D-360).
 */
export async function ouvrirReglagesSiEditeur(page: Page): Promise<void> {
  await page.locator('#studio-mode-advanced, [role="tab"]').first().waitFor();
  if ((await page.locator('#studio-mode-advanced').count()) > 0) await ouvrirVue(page, 'advanced');
}

/** « Archiver ce brouillon… », dans le menu « … » en haut de l'éditeur. */
export async function archiverBrouillon(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Autres gestes sur ce brouillon' }).click();
  await page.getByRole('menuitem', { name: 'Archiver ce brouillon…' }).click();
}
