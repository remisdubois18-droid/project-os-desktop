/**
 * SM-09 — Les 9 onglets de l'éditeur de brouillon sont sous « Plus d’options ▸ Réglages détaillés » (fermés à l'ouverture).
 * Un parcours qui ouvre un onglet appelle d'abord cette aide : elle déplie les deux boutons à bascule, une seule fois chacun.
 */
import type { Page } from '@playwright/test';

export async function ouvrirReglagesDetailles(page: Page): Promise<void> {
  for (const name of ['Plus d’options', 'Réglages détaillés']) {
    const bouton = page.getByRole('button', { name, exact: true });
    if ((await bouton.getAttribute('aria-expanded')) !== 'true') await bouton.click();
  }
}
