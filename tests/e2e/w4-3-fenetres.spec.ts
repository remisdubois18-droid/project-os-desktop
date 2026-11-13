/**
 * W4-3 (vague 4 de l’audit avant diffusion, D-222) — fenêtres, focus et notifications, par l’écran, dans l’application réelle.
 *  1. « Nouveau projet » ouvert d’emblée à l’étape « informations » (méthode déjà choisie, depuis « Méthodes ») : le champ « Nom du
 *     projet » a le focus à l’ouverture, Échap referme et le focus revient au bouton qui a ouvert la fenêtre (D-1 de W3-4).
 * Dit : ni Windows ni une personne devant l’écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

async function creerEspace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(dossier);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('« Nouveau projet » depuis une méthode : le champ du nom a le focus, Échap rend le focus au bouton « Utiliser »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, join(s.workspaces, 'Fenêtres'), 'Fenêtres');
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
    const utiliser = page.locator('[data-gallery-focus^="use:"]').first();
    await utiliser.focus();
    const jeton = await utiliser.getAttribute('data-gallery-focus');
    await page.keyboard.press('Enter');
    const fenetre = page.getByRole('dialog');
    await expect(fenetre.getByLabel('Nom du projet')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(fenetre).toBeHidden();
    await expect(page.locator(`[data-gallery-focus="${jeton}"]`)).toBeFocused();
  } finally {
    await app.close();
  }
});
