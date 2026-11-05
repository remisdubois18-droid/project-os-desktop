/**
 * SM-09 — Les 9 onglets de l'éditeur de brouillon sont sous « Plus d’options ▸ Réglages détaillés » : deux éléments `details`
 * repliés à l'ouverture (classes `studio-more` et `studio-reglages`). Un parcours qui ouvre un onglet appelle d'abord cette
 * aide : elle ouvre ce qui est fermé, une seule fois chacun (jamais deux fois : un second clic refermerait). Le harnais
 * (`app.ts`, `depliages`) peut les ouvrir seul comme il ouvre déjà le menu « Plus » : l'aide ne change alors rien.
 */
import type { Page } from '@playwright/test';

export async function ouvrirReglagesDetailles(page: Page): Promise<void> {
  for (const name of ['Plus d’options', 'Réglages détaillés']) {
    const resume = page.locator('summary', { hasText: new RegExp(`^${name}$`) });
    const ouvert = page.locator('details[open] > summary', { hasText: new RegExp(`^${name}$`) });
    await resume.waitFor();
    if ((await ouvert.count()) === 0) await resume.click();
    await ouvert.waitFor();
  }
}
