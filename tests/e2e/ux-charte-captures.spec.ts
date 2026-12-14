/**
 * Chantier U, U2 — charte appliquée (`docs/ergonomie/CHARTE.md`, décision Q-22 : carte blanche ; barre sombre de
 * l'option A, bleu sobre de l'option B) et icônes du menu : règles des icônes vérifiées (une par entrée principale,
 * `aria-hidden`, aucune sur les sous-entrées), libellés sur une ligne, y compris avec « Nouveau » (MC88-U-3), captures
 * des écrans de la proposition plus le menu.
 * Images : `test-results/screens/u2-charte-*.png`, recopiées sous `docs/ergonomie/2026-10-06-charte-appliquee/`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { providedMenu } from '../../src/core/ui/templates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function screens(page: Page): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  // Menu avec ses icônes, sur « Mon travail » (pointeur écarté : aucune entrée survolée).
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await page.mouse.move(1200, 780);
  await shot(page, 'u2-charte-0-menu', { hideNotifications: true });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card').first()).toBeVisible();
  await shot(page, `u2-charte-1-projets`, { hideNotifications: true });
  await nav.getByRole('button', { name: 'Projet de démonstration' }).click();
  await ongletProjet(page, 'Tableau de bord');
  await shot(page, `u2-charte-2-tableau-de-bord`, { hideNotifications: true });
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toBeVisible();
  await shot(page, `u2-charte-3-actions`, { hideNotifications: true });
  await page.getByRole('button', { name: 'Préparer la recette' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, `u2-charte-4-fiche`, { hideNotifications: true });
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
}

test('charte appliquée et icônes du menu : règles des icônes, captures des écrans de la proposition', async () => {
  const s = sandbox();
  const today = isoToday();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Démonstration');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Demonstration'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  // Nom fictif à la place du compte système dans les captures (MC86-U-5), avant toute modification de l'espace.
  await page.getByRole('button', { name: 'Modifier mon nom' }).click();
  await page.getByLabel('Nom affiché dans l’historique').fill('Personne de démonstration');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Personne de démonstration').first()).toBeVisible();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /Méthode simple/ }).check();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill('Projet de démonstration');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  for (const [title, due] of [
    ['Relancer le fournisseur', addDays(today, -3)],
    ['Préparer la recette', addDays(today, 5)],
  ] as const) {
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill(title);
    await dialog.getByLabel('Échéance').fill(due);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  }

  await screens(page);
  // Règles des icônes (Q-22) : une par entrée principale, cachée aux lecteurs d'écran ; aucune sur les sous-entrées.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const entries = nav.locator('.nav-item');
  const count = await entries.count();
  expect(count).toBeGreaterThan(10);
  for (let i = 0; i < count; i++) await expect(entries.nth(i).locator('svg[aria-hidden="true"]')).toHaveCount(1);
  await expect(nav.locator('.nav-sub svg')).toHaveCount(0);
  // Libellés courants des entrées principales sur une ligne, icône comprise (MC86-COORD-1).
  for (let i = 0; i < count; i++) {
    const label = entries.nth(i).locator('.nav-label');
    const box = await label.boundingBox();
    expect(box!.height, await label.innerText()).toBeLessThan(28);
  }
  await expect(nav.getByRole('button', { name: 'Mon travail', exact: true })).toBeVisible();
  // « Nouveau » (MC88-U-3) : disposition dont seules les entrées du cadre sont connues ; après relance, les rubriques
  // portent « Nouveau » sous leur libellé, qui reste sur une ligne.
  const layout = { ...providedMenu('complet'), known: ['shell:my-work'] };
  await page.evaluate(async (data) => {
    const b = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ ok: boolean }> } }).projectOs;
    const r = await b.invoke('ui.setPreferences', { scope: 'menu', data });
    if (!r.ok) throw new Error('ui.setPreferences refusé');
  }, layout);
  await app.close();
  ({ app, page } = await launch(s));
  const nav2 = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await expect(nav2.locator('.nav-new').first()).toBeVisible();
  const withNew = nav2.locator('.nav-item:has(.nav-new)');
  const n = await withNew.count();
  expect(n).toBeGreaterThan(5);
  for (let i = 0; i < n; i++) {
    const label = withNew.nth(i).locator('.nav-label');
    expect((await label.boundingBox())!.height, await label.innerText()).toBeLessThan(28);
  }
  await app.close();
});
