/** D-897 : la feuille de temps d'un long projet s'affiche par tranches de 200 ; totaux entiers, suite en défilant, saisie gardée. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, optionsCreation, sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const ME = 'Camille Martin';
const NOMBRE = 230;

test('longue feuille de temps : par tranches, rien de caché', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Mon espace'));
  await page.getByLabel('Votre nom').fill(ME);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  await appelPont(page, 'people.add', { name: ME });
  await appelPont(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  let last = { id: '', ref: '' };
  for (let i = 1; i <= NOMBRE; i++) last = await appelPont(page, 'items.create', { projectId: project.id, typeKey: 'action', title: `Action ${i}`, fields: {} });
  await appelPont(page, 'timesheets.set', { projectId: project.id, entries: [{ itemId: last.id, day: isoToday(), quantity: 1 }] });

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Temps', { exact: true });
  const week = page.locator('[data-timesheets="grille"]');
  const rows = week.locator('tbody tr[data-item]');
  await expect(rows).toHaveCount(200);
  // Le total compte aussi la ligne qui n'est pas encore dessinée.
  await expect(week.locator('[data-timesheets="total-semaine"]')).toHaveText('1');
  await expect(page.locator('.timesheets-summary tbody tr[data-item]')).toHaveCount(200);

  const more = week.getByRole('button', { name: `Afficher plus de lignes de la semaine (${NOMBRE - 200} restantes)` });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(NOMBRE);
  await expect(more).toHaveCount(0);
  const cell = week.locator(`tr[data-item="${last.ref}"] input:not(:disabled)`).first();
  await cell.fill('0,5');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();
  await app.close();
});
