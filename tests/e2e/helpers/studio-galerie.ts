/**
 * SM-12 — La page « Méthodes » montre une galerie de cartes ; le tableau de toutes les versions est rangé sous « Plus d’options »
 * (un `details` de classe `studio-more`, replié à l'ouverture). Le harnais (`app.ts`, `depliages`) l'ouvre seul ; un parcours
 * lancé avec `depliages: false`, qui a besoin du tableau, appelle d'abord cette aide : elle ouvre ce qui est fermé, une seule fois
 * (un second clic refermerait). Mêmes règles que `studio-reglages.ts`.
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** Ouvre « Plus d’options » de la page « Méthodes » s'il est replié ; ne fait rien s'il est déjà ouvert. */
export async function ouvrirToutesLesVersions(page: Page): Promise<void> {
  const resume = page.locator('details.studio-more > summary', { hasText: /^Plus d’options$/ });
  const ouvert = page.locator('details.studio-more[open] > summary', { hasText: /^Plus d’options$/ });
  await resume.waitFor();
  if ((await ouvert.count()) === 0) await resume.click();
  await ouvert.waitFor();
}

/** Carte de la galerie d'une méthode, par son nom exact (titre de niveau 3). */
export function carte(page: Page, nom: string): Locator {
  return page.locator('[data-gallery-card]').filter({ has: page.getByRole('heading', { level: 3, name: nom, exact: true }) });
}

/** Rubrique de la galerie : `provided`, `space`, `imported`, `archived` ou `ready`. */
export function rubrique(page: Page, id: 'provided' | 'space' | 'imported' | 'archived' | 'ready'): Locator {
  return page.locator(`[data-gallery-section="${id}"]`);
}

/** Attend que chaque carte ait fini de lire son contenu (lu, ou dit illisible). */
export async function cartesCompletes(page: Page): Promise<void> {
  await page.locator('[data-gallery-card]').first().waitFor();
  // Attente par localisateur, jamais par chaîne évaluée : la politique de sécurité du contenu refuse l'évaluation dynamique.
  await expect(page.locator('[data-gallery-content="loading"]')).toHaveCount(0);
}

/**
 * Audit de simplicité (S4, D-448) : les quatre façons de créer une méthode sont repliées sous « Nouvelle méthode ▾ » (ERG-22 : flèche de dépliage, plus de points de suspension) (un
 * `details.studio-more`, ouvert d'office par le harnais). Un parcours lancé avec `depliages: false` l'ouvre par cette aide, une
 * seule fois (un second clic refermerait).
 */
export async function nouvelleMethode(page: Page): Promise<void> {
  const resume = page.locator('details.studio-gallery-new > summary');
  await resume.waitFor();
  if ((await page.locator('details.studio-gallery-new[open]').count()) === 0) await resume.click();
  await page.locator('[data-gallery-paths]').waitFor();
}
