import { expect, type Page } from '@playwright/test';

/** Contrôle de langue et de mise en page de l’écran courant (D-220) : fenêtre 1366 × 768, pas de défilement horizontal, mots. */
export async function controlerEcran(page: Page, nom: string): Promise<void> {
  await page.setViewportSize({ width: 1366, height: 768 });
  const defilement = await page.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  expect(defilement, `${nom} : défilement horizontal`).toBeLessThanOrEqual(0);
  const texte = await page.evaluate<string>('document.body.innerText');
  expect(texte, `${nom} : « (s) »`).not.toMatch(/\w\(s\)/);
  expect(texte, `${nom} : apostrophe droite`).not.toMatch(/\w'\w/);
  expect(texte, `${nom} : mot interdit`).not.toMatch(/dérogation|\bPhase\b|\bundefined\b|\[object|Error:|ENOENT|EPERM|EACCES/i);
}

