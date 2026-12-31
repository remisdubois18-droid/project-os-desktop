/**
 * Finitions de la version 2, dans l'application assemblée : réglage du retard (D-620) et place gardée au clavier (retour d'une fiche,
 * ligne reportée, F8, bord d'une liste à ranger, Échap dans les vues enregistrées du Kanban).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const jour = (ecart: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + ecart);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('D-620 : retard au choix, et la place gardée au clavier', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Finitions');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Finitions'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Finitions');
    const { id } = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' });
    for (const n of [1, 2, 3, 4]) await api(page, 'items.create', { projectId: id, typeKey: 'action', title: `Action ${n}`, fields: { echeance: jour(-14), responsable: 'Claire' } });

    // Retard : jours de travail au départ (deux semaines entières, moins d'éventuels fériés), jours du calendrier après le choix.
    await rubrique(page, 'Mon travail');
    const lignes = page.locator('.my-work-today-list li');
    await expect(lignes).toHaveCount(4);
    await expect(lignes.first()).toContainText(/\d+ jours de travail de retard/);
    await rubrique(page, 'Mes jours de travail');
    await expect(page.getByRole('radio', { name: 'En jours de travail' })).toBeChecked();
    await page.getByRole('radio', { name: 'En jours du calendrier' }).click();
    await expect(page.getByRole('radio', { name: 'En jours du calendrier' })).toBeChecked();
    await rubrique(page, 'Mon travail');
    await expect(lignes.first()).toContainText('14 jours de retard');

    // Une fiche ouverte puis fermée rend la même ligne.
    const ligne = lignes.filter({ hasText: 'Action 2' }).locator('button.link-button').first();
    await ligne.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(ligne).toBeFocused();

    // Une ligne reportée laisse le focus sur le menu de la suivante ; F8 va à l'avis, et y revient.
    const menu = (titre: string) => page.getByRole('button', { name: new RegExp(`^Actions pour .*«\\s${titre}\\s»`) });
    await menu('Action 2').focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: /^Reporter l’échéance (à demain|au prochain jour de travail)$/ }).focus();
    await page.keyboard.press('Enter');
    await expect(menu('Action 3')).toBeFocused();
    await page.keyboard.press('F8');
    await expect(page.locator('.toasts').getByRole('button', { name: 'Annuler' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(lignes).toHaveCount(4);
    await expect(menu('Action 3')).toBeFocused();

    // Bord d'une liste à ranger : le bouton garde le focus et ne fait plus rien.
    await page.getByRole('button', { name: 'Personnaliser' }).click();
    const monter = page.getByRole('button', { name: /^Monter/ });
    await monter.nth(1).focus();
    const nom = await monter.nth(1).getAttribute('aria-label');
    await page.keyboard.press('Enter');
    await expect(monter.first()).toHaveAttribute('aria-label', nom!);
    await expect(monter.first()).toBeFocused();
    await expect(monter.first()).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Enter');
    await expect(monter.first()).toHaveAttribute('aria-label', nom!);

    // Vues enregistrées du Kanban : Échap annule le geste en cours, pas la fenêtre.
    await ouvrirProjet(page, 'Portail');
    await ongletProjet(page, 'Kanban', { exact: true });
    await page.getByRole('button', { name: 'Affichage', exact: true }).click();
    const fenetre = page.getByRole('dialog');
    await fenetre.getByLabel(/^Enregistrer cette vue/).fill('Mon équipe');
    await fenetre.getByRole('button', { name: 'Enregistrer la vue' }).click();
    const renommer = fenetre.getByRole('button', { name: 'Renommer « Mon équipe »' });
    await renommer.focus();
    await page.keyboard.press('Enter');
    await expect(fenetre.getByLabel('Nouveau nom de « Mon équipe »')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(renommer).toBeFocused();
    await expect(fenetre).toBeVisible();
  } finally {
    await app.close();
  }
});
