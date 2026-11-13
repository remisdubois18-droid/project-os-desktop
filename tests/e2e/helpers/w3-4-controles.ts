import { expect, type Page } from '@playwright/test';
import { motsInterdits } from './w4-3-mots';

/** Contrôle de langue et de mise en page de l’écran courant (D-220) : fenêtre 1366 × 768, pas de défilement horizontal, mots. */
export async function controlerEcran(page: Page, nom: string): Promise<void> {
  await page.setViewportSize({ width: 1366, height: 768 });
  const defilement = await page.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  expect(defilement, `${nom} : défilement horizontal`).toBeLessThanOrEqual(0);
  const texte = await page.evaluate<string>('document.body.innerText');
  // Mêmes règles que le contrôle de W3-1 (apostrophe droite devant une lettre accentuée, clés techniques, identifiants, anglais).
  for (const [regle, motif] of motsInterdits(texte)) {
    const i = texte.search(motif);
    expect(i, `${nom} : ${regle} → « ${texte.slice(Math.max(0, i - 40), i + 60).replace(/\n/g, ' ⏎ ')} »`).toBe(-1);
  }
}

