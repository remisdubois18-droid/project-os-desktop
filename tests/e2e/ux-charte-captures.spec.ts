/**
 * Chantier U, U2 — captures de la charte proposée (`docs/ergonomie/CHARTE.md`) : option A (base actuelle) et option B
 * (barre latérale claire, bleu principal #2b5797), sur les mêmes écrans. L'option B est **injectée seulement dans la
 * page de cet essai** (`addStyleTag`) : rien n'est appliqué à l'application (choix du propriétaire attendu, R-50 Q7).
 * Images : `test-results/screens/u2-charte-<a|b>-*.png`, recopiées sous `docs/ergonomie/2026-10-05-charte/`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';

/** Option B : surcharge des couleurs, limitée à cette page d'essai. */
const OPTION_B = `
:root { --primary: #2b5797; --primary-hover: #234a80; --focus: #2b5797; --info: #2b5797; }
.sidebar { background: #ffffff; color: #1f2937; border-right: 1px solid var(--border); }
.sidebar-ws { border-bottom-color: var(--border); }
.sidebar-ws-label, .sidebar-footer .muted { color: #4a5465; }
.nav-item:hover, .nav-sub:hover { background: #eef2f7; }
.nav-item.active, .nav-sub.active { background: #e3ebf7; color: #1b3d6e; }
.sidebar-footer { border-top-color: var(--border); }
.sidebar-link, .sidebar-footer .btn-ghost { color: #2b5797; }
.sidebar-footer .btn-ghost:hover { background: #eef2f7; }
.sidebar :focus-visible { outline-color: #2b5797; }
`;

async function screens(page: Page, option: 'a' | 'b'): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card').first()).toBeVisible();
  await shot(page, `u2-charte-${option}-1-projets`, { hideNotifications: true });
  await nav.getByRole('button', { name: 'Projet de démonstration' }).click();
  await page.getByRole('tab', { name: 'Tableau de bord' }).click();
  await shot(page, `u2-charte-${option}-2-tableau-de-bord`, { hideNotifications: true });
  await page.getByRole('tab', { name: 'Actions' }).click();
  await expect(page.locator('tr[data-item-ref="A-1"]')).toBeVisible();
  await shot(page, `u2-charte-${option}-3-actions`, { hideNotifications: true });
  await page.getByRole('button', { name: 'Préparer la recette' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, `u2-charte-${option}-4-fiche`, { hideNotifications: true });
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
}

test('charte proposée : mêmes écrans en option A et en option B (rien n’est appliqué à l’application)', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Démonstration');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Demonstration'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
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

  await screens(page, 'a');
  await page.addStyleTag({ content: OPTION_B });
  await screens(page, 'b');
  await app.close();
});
