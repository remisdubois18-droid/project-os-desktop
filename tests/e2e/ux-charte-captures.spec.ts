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
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { deplierGroupes, partie, rubrique, nouveauProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

async function screens(page: Page): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  // Menu avec ses icônes, sur « Mon travail » (pointeur écarté : aucune entrée survolée).
  await rubrique(nav, 'Mon travail');
  await page.mouse.move(1200, 780);
  await shot(page, 'u2-charte-0-menu', { hideNotifications: true });
  await rubrique(nav, 'Projets');
  await expect(page.locator('.project-card').first()).toBeVisible();
  await shot(page, `u2-charte-1-projets`, { hideNotifications: true });
  await rubrique(nav, 'Projet de démonstration');
  await ongletProjet(page, 'Tableau de bord');
  await shot(page, `u2-charte-2-tableau-de-bord`, { hideNotifications: true });
  await ongletProjet(page, 'Liste des tâches');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toBeVisible();
  await shot(page, `u2-charte-3-actions`, { hideNotifications: true });
  await page.getByRole('button', { name: 'Préparer la recette' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, `u2-charte-4-fiche`, { hideNotifications: true });
  await fermerFiche(page.getByRole('dialog'));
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
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  // Nom fictif à la place du compte système dans les captures (MC86-U-5), avant toute modification de l'espace.
  await page.getByRole('button', { name: 'Modifier mon nom' }).click();
  await page.getByLabel('Nom affiché dans l’historique').fill('Personne de démonstration');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Personne de démonstration').first()).toBeVisible();
  await nouveauProjet(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /Méthode simple/ }).check();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill('Projet de démonstration');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  for (const [title, due] of [
    ['Relancer le fournisseur', addDays(today, -3)],
    ['Préparer la recette', addDays(today, 5)],
  ] as const) {
    await page.getByRole('button', { name: '+ Tâche' }).click();
    await dialog.getByLabel('Titre').fill(title);
    await dialog.getByLabel('Échéance').fill(due);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  }

  await screens(page);
  // Règles des icônes (Q-22) : une par entrée principale de chaque partie (D-348), cachée aux lecteurs d'écran ; aucune sur
  // les sous-entrées (projets en cours). Libellés courants sur une ligne, icône comprise (MC86-COORD-1).
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  let total = 0;
  for (const p of ['Ma journée', 'Portefeuille', 'Studio', 'Paramètres'] as const) {
    await partie(page, p);
    await deplierGroupes(page); // « Avancé » replié (audit du 18/12/2026, C3)
    const entries = nav.locator('[data-space-menu] .nav-item, .sidebar-bottom .nav-item');
    const count = await entries.count();
    total += count;
    for (let i = 0; i < count; i++) await expect(entries.nth(i).locator('svg[aria-hidden="true"]')).toHaveCount(1);
    await expect(nav.locator('.sidebar-sub svg')).toHaveCount(0);
    for (let i = 0; i < count; i++) {
      const label = entries.nth(i).locator('.nav-label');
      const box = await label.boundingBox();
      expect(box!.height, await label.innerText()).toBeLessThan(28);
    }
  }
  expect(total).toBeGreaterThan(10);
  await partie(page, 'Ma journée');
  await expect(nav.getByRole('button', { name: 'Mon travail', exact: true })).toBeVisible();
  await app.close();
});
