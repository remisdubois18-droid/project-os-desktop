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
