/** D-637, D-638 : une tâche part dans un autre projet puis revient ; les risques de tous les projets sur une page. Application assemblée. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('déplacer une tâche vers un autre projet, annuler, et voir les risques de tous les projets', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Essai');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Essai'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essai');
  const projet = async (name: string, methodKey: string) => (await appelPont<{ id: string }>(page, 'projects.create', { name, methodKey, fields: {} })).id;
  const [site, paie] = [await projet('Nouveau site', 'builtin.simple'), await projet('Paie 2027', 'builtin.phases')];
  const cree = (projectId: string, typeKey: string, title: string) => appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey, title, fields: {} });
  await cree(site, 'action', 'Rédiger les pages');
  await cree(site, 'risque', 'Hébergeur en retard');
  await cree(paie, 'risque', 'Bulletins faux');
  const titres = async (projectId: string) => (await appelPont<{ title: string; typeKey: string; deletedAt: string | null }[]>(page, 'items.list', { projectId })).filter((i) => !i.deletedAt && i.typeKey === 'action').map((i) => i.title);

  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('checkbox', { name: 'Choisir toutes les lignes' }).check({ force: true });
  await page.getByTestId('list-bulk-more').click();
  await page.getByRole('menuitem', { name: 'Vers un autre projet…' }).click();
  const fenetre = page.getByRole('dialog', { name: 'Vers un autre projet' });
  await fenetre.getByLabel('Projet d’arrivée').selectOption({ label: 'Paie 2027' });
  await expect(fenetre.getByTestId('transfer-notes')).toContainText('commentaires');
  await fenetre.getByRole('button', { name: 'Déplacer', exact: true }).click();
  await expect(page.getByText('est maintenant dans « Paie 2027 »')).toBeVisible();
  expect([await titres(site), await titres(paie)]).toEqual([[], ['Rédiger les pages']]);
  await page.locator('.toast', { hasText: 'est maintenant dans' }).getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByText('C’est annulé.')).toBeVisible();
  expect([await titres(site), await titres(paie)]).toEqual([['Rédiger les pages'], []]);

  await rubrique(page, 'Risques et problèmes');
  await expect(page.locator('main').getByText('Hébergeur en retard')).toBeVisible();
  await expect(page.locator('main').getByText('Bulletins faux')).toBeVisible();
  await app.close();
});
