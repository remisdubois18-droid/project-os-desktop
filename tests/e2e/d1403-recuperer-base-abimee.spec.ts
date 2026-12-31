/**
 * D-1403 sur l'application construite : la base d'un Espace de travail est abîmée. L'accueil propose de restaurer, puis de récupérer ce qui se
 * lit encore ; le compte rendu dit ce qui a été refait et ce qui manque, l'espace récupéré s'ouvre, et l'original n'a pas bougé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { closeSync, openSync, readFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot, type Sandbox } from './app';
import { appelPont } from './helpers/pont';

const PW = 'essai-chiffrement';
/** Premières pages de la base : nom et réglages, personnes, projets. */
const PAGES = [4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Espace de travail à deux projets, fermé, dont des pages de la base sont abîmées. */
async function abime(s: Sandbox, remember: boolean): Promise<{ base: string; before: Buffer }> {
  const directory = join(s.workspaces, 'Agence');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Agence');
  await page.getByLabel('Dossier de l’Espace de travail').fill(directory);
  await page.locator('#ws-password').fill(PW);
  await page.locator('#ws-password2').fill(PW);
  if (remember) await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Agence');
  for (const name of ['Déménagement', 'Téléphonie']) {
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple' });
    await appelPont(page, 'items.create', { projectId, typeKey: 'action', title: `Préparer ${name}` });
  }
  await app.close();
  const base = join(directory, 'workspace.sqlite');
  const fd = openSync(base, 'r+');
  for (const n of PAGES) writeSync(fd, Buffer.alloc(200, 0xa5), 0, 200, (n - 1) * 4096 + 500);
  const before = readFileSync(fd);
  closeSync(fd);
  return { base, before };
}
const fenetre = (page: Page) => page.getByRole('dialog');

/** De la fenêtre ouverte à l'espace récupéré, ouvert. */
async function recupere(page: Page, app: ElectronApplication, { base, before }: { base: string; before: Buffer }): Promise<void> {
  await expect(fenetre(page).getByRole('status').first()).toContainText('2 projets', { timeout: 60_000 });
  await expect(fenetre(page)).toContainText('refaits d’après l’historique');
  await expect(fenetre(page)).toContainText('L’Espace de travail abîmé n’a pas été modifié.');
  await fenetre(page).getByRole('button', { name: 'Voir lesquels' }).first().click();
  await expect(fenetre(page).getByTestId('salvage-rebuilt')).toContainText('Déménagement');
  await shot(page, 'd1403-compte-rendu');
  await fenetre(page).getByRole('button', { name: 'Ouvrir l’Espace de travail récupéré' }).click();
  await expect(page.locator('.sidebar-ws-name')).toBeVisible();
  const projects = await appelPont<{ name: string }[]>(page, 'projects.list', {});
  expect(projects.map((p) => p.name).sort()).toEqual(['Déménagement', 'Téléphonie']);
  expect(readFileSync(base).equals(before)).toBe(true);
  await app.close();
}

test('au lancement : la récupération est proposée, dit ce qui manque et rouvre les projets', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const was = await abime(s, true);
  const { app, page } = await launch(s);
  const advice = page.locator('[data-restore-advice]');
  await expect(advice.getByRole('button')).toHaveText(['Restaurer une sauvegarde…', 'Récupérer ce qui se lit encore…']);
  await shot(page, 'd1403-accueil');
  await advice.getByRole('button', { name: 'Récupérer ce qui se lit encore…' }).click();
  await expect(fenetre(page)).toContainText('« Agence »');
  await expect(fenetre(page).getByLabel('Dossier du nouvel Espace de travail')).toHaveValue(/Agence \(récupéré\)$/);
  await expect(fenetre(page).getByLabel('Mot de passe de l’Espace de travail')).toHaveCount(0);
  await shot(page, 'd1403-fenetre');
  // Une sauvegarde rend tout : on y passe d'un clic, et on revient.
  await fenetre(page).getByRole('button', { name: 'restaurez-la' }).click();
  await expect(page.getByRole('dialog', { name: 'Restaurer une sauvegarde' })).toBeVisible();
  await fenetre(page).getByRole('button', { name: 'Fermer' }).last().click();
  await advice.getByRole('button', { name: 'Récupérer ce qui se lit encore…' }).click();
  await fenetre(page).getByRole('button', { name: 'Récupérer', exact: true }).click();
  await recupere(page, app, was);
});

test('clé pas gardée sur ce poste : le mot de passe est demandé, un mauvais est refusé', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const was = await abime(s, false);
  const { app, page } = await launch(s);
  await page.locator('[data-workspace-key-prompt] input[type="password"]').fill(PW);
  await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: /^Ouvrir|^Déverrouiller/ }).click();
  await page.getByRole('button', { name: 'Récupérer ce qui se lit encore…' }).click();
  const go = fenetre(page).getByRole('button', { name: 'Récupérer', exact: true });
  await expect(fenetre(page).getByLabel('Dossier du nouvel Espace de travail')).toHaveValue(/récupéré/);
  await go.click();
  const field = fenetre(page).getByLabel('Mot de passe de l’Espace de travail');
  await expect(field).toBeFocused();
  await expect(fenetre(page).getByRole('alert')).toHaveCount(0);
  await field.fill('pas le bon mot');
  await go.click();
  await expect(fenetre(page).getByRole('alert')).toContainText('Récupération impossible');
  await field.fill(PW);
  await go.click();
  await recupere(page, app, was);
});
