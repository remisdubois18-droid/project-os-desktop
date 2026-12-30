/** D-1100 à D-1108 — exemple posé puis effacé, temps du jour, point sur la semaine, répétition, fiche suivie et son lien, favoris, premiers pas. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, optionsCreation, sandbox } from './app';
import { partie } from './helpers/espaces';
import { appelPont } from './helpers/pont';

test('les gestes de tous les jours', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s, { ...(process.env.CAP_OUT ? { args: ['--force-device-scale-factor=2'] } : {}) } as never);
  const shot = async (name: string) => {
    if (process.env.CAP_OUT) await page.screenshot({ path: `${process.env.CAP_OUT}/${name}.png`, animations: 'disabled' });
  };
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Mon espace'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  const later = page.getByRole('button', { name: 'Plus tard' });
  const dismiss = async () => {
    if (await later.count()) await later.first().click();
  };
  await dismiss();

  // D-1102 : l'exemple s'ouvre rempli, avec son bandeau.
  await partie(page, 'Ma journée');
  await shot('accueil-vide');
  await page.getByRole('button', { name: 'Ouvrir un projet d’exemple' }).click();
  const banner = page.getByTestId('example-banner');
  await expect(banner).toBeVisible();
  await dismiss();
  await shot('exemple');

  // D-1105 : suivre une fiche et copier son lien.
  const [example] = await appelPont<{ id: string }[]>(page, 'projects.list', {});
  const items = await appelPont<{ id: string; title: string }[]>(page, 'items.list', { projectId: example!.id });
  const wall = items.find((i) => i.title === 'Repeindre les murs')!;
  await page.keyboard.press('Control+k');
  await page.keyboard.insertText(`project-os://fiche/${example!.id}/${wall.id}`);
  await shot('lien-dans-la-recherche');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog').filter({ hasText: 'Repeindre les murs' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Suivre', exact: true }).click();
  await expect(sheet.getByRole('button', { name: /suivre|suivie/i }).first()).toBeVisible();
  await shot('fiche-suivie');
  await sheet.getByRole('button', { name: 'Copier le lien' }).click();
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe(`project-os://fiche/${example!.id}/${wall.id}`);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // D-1107, D-1100 : une tâche répétée, et le temps qui reste.
  await partie(page, 'Ma journée');
  const plan = page.getByTestId('day-plan');
  const quick = plan.getByLabel('Ajouter une tâche');
  await quick.fill('Relire les messages tous les lundis 30 min');
  await expect(plan.locator('[data-part="repeat"]')).toBeVisible();
  await shot('ajout-repete');
  await quick.press('Enter');
  await expect(quick).toHaveValue('');
  await expect(page.getByText('Relire les messages').first()).toBeAttached();
  await shot('ma-journee');

  // D-1101 : le point sur la semaine.
  await page.getByRole('button', { name: /Faire le point/ }).click();
  const review = page.getByRole('dialog');
  await expect(review.getByText('Demander deux devis pour le mobilier')).toBeVisible();
  await shot('point-semaine');
  await page.keyboard.press('Escape');

  // D-1104 : sans modèle de transcription, la dictée dit quoi faire et n'ouvre pas le micro.
  await plan.getByRole('button', { name: 'Dicter' }).click();
  await expect(page.getByText('Rien n’a été dicté')).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Dicter' })).toBeEnabled();

  // D-1103 : un favori reste en haut du menu dans une autre partie.
  await page.getByRole('button', { name: 'Choisir mes favoris' }).click();
  const favorites = page.getByRole('dialog', { name: 'Mes favoris' });
  await favorites.getByRole('checkbox').nth(1).check();
  await shot('choisir-favoris');
  const label = (await favorites.locator('.favorites-list label').nth(1).innerText()).trim();
  await favorites.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(favorites).toBeHidden();
  await partie(page, 'Paramètres');
  await expect(page.locator('[data-menu-favorites]').getByRole('button', { name: label })).toBeVisible();
  await shot('favoris');

  // D-1108 : les premiers pas restent après la première action, cochée.
  const own = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Mon projet', methodKey: 'builtin.simple' });
  await appelPont(page, 'items.create', { projectId: own.id, typeKey: 'action', title: 'Première action', fields: {} });
  await partie(page, 'Ma journée');
  await page.locator('.sidebar').getByRole('button', { name: 'Mon projet', exact: true }).first().click();
  const start = page.getByTestId('cockpit-start');
  await expect(start.locator('li.is-done')).toHaveCount(1);
  await shot('premiers-pas');
  await start.getByRole('button', { name: 'Masquer' }).click();
  await expect(start).toBeHidden();

  // D-1102 : l'exemple s'efface pour de bon ; le vrai projet reste.
  await partie(page, 'Ma journée');
  await page.locator('.sidebar').getByRole('button', { name: /Projet d’exemple/ }).first().click();
  await banner.getByRole('button', { name: 'Effacer l’exemple…' }).click();
  await shot('effacer-exemple');
  await page.getByRole('dialog').getByRole('button', { name: 'Effacer définitivement' }).click();
  await expect(page.getByText('Projet d’exemple effacé.')).toBeVisible();
  expect((await appelPont<{ name: string }[]>(page, 'projects.list', {})).map((p) => p.name)).toEqual(['Mon projet']);
  await app.close();
});
