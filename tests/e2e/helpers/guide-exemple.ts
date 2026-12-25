/**
 * L'exemple commun des images du guide : les mêmes personnes, le même Espace de travail « Mes projets », des dates proches du jour où
 * les images sont prises. Noms neutres : aucune ville, aucun organisme.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { addDays } from '../../../src/core/domain/dates';
import { isoToday } from '../app';

export const CAMILLE = 'Camille Martin';
export const NADIA = 'Nadia Leroy';
export const HUGO = 'Hugo Bernard';
export const INES = 'Inès Petit';
export const PHRASE = 'girafe cartable orage velours';

/** Jour à `n` jours d'aujourd'hui, au format AAAA-MM-JJ. */
export const jour = (n: number): string => addDays(isoToday(), n);

/** Depuis l'accueil d'un poste neuf : crée l'Espace de travail « Mes projets » de Camille Martin. */
export async function creerMesProjets(page: Page): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Votre nom').fill(CAMILLE);
  await page.locator('#ws-password').fill(PHRASE);
  await page.locator('#ws-password2').fill(PHRASE);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
}

/** L'écran au repos avant une photo : la souris hors de tout, aucun champ entouré. */
export async function reposer(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.evaluate('document.activeElement?.blur()');
}

/** Amène le sujet de la photo en haut de l'écran. */
export const cadrer = (cible: Locator): Promise<void> => cible.evaluate((el) => (el as unknown as { scrollIntoView(o: { block: 'start' }): void }).scrollIntoView({ block: 'start' }));
