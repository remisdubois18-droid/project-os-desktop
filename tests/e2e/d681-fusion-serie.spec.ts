/** D-680, D-681 : fusionner deux tâches en double et annuler ; une série de réunions évite un jour férié. Application assemblée. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('fusionner deux tâches, annuler, puis une série de réunions passe au jour de travail suivant', async () => {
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
  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', methodKey: 'builtin.simple', fields: {} });
  const cree = (title: string, fields: Record<string, string>) => appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const garde = await cree('Commander les écrans', { echeance: '2027-02-01' });
  const double = await cree('Commander les écrans', { echeance: '2027-02-10', responsable: 'Jeanne Martin' });
  await appelPont(page, 'comment.add', { itemId: double.id, text: 'Devis reçu' });
  const lis = async () => (await appelPont<{ id: string; fields: Record<string, unknown>; deletedAt: string | null }[]>(page, 'items.list', { projectId })).filter((i) => !i.deletedAt);

  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('checkbox', { name: 'Choisir toutes les lignes' }).check({ force: true });
  await page.getByTestId('list-bulk-more').click();
  await page.getByRole('menuitem', { name: 'Fusionner les deux…' }).click();
  const fenetre = page.getByRole('dialog', { name: 'Fusionner deux éléments' });
  await expect(fenetre.getByTestId('merge-notes')).toContainText('1 commentaire');
  await fenetre.getByText('10/02/2027', { exact: true }).click();
  await page.screenshot({ path: test.info().outputPath('fusion.png') });
  await fenetre.getByRole('button', { name: 'Fusionner', exact: true }).click();
  await expect(page.getByText('est fusionné dans')).toBeVisible();
  expect((await lis()).map((i) => [i.id, i.fields.echeance, i.fields.responsable])).toEqual([[garde.id, '2027-02-10', 'Jeanne Martin']]);
  await page.locator('.toast', { hasText: 'est fusionné dans' }).getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByText('C’est annulé.')).toBeVisible();
  expect((await lis()).map((i) => i.fields.echeance).sort()).toEqual(['2027-02-01', '2027-02-10']);

  // Lundi 29 mars 2027 : lundi de Pâques.
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const reunion = page.getByRole('dialog');
  await reunion.getByLabel('Objet').fill('Comité');
  await reunion.getByLabel(/^Date/).first().fill('2027-03-22');
  await reunion.getByLabel('Répétition').selectOption({ label: 'Chaque semaine, le lundi' });
  await reunion.getByLabel('Nombre de réunions').fill('3');
  await expect(reunion.locator('[data-repeat-summary]')).toContainText('Un jour non travaillé : 29/03/2027');
  await reunion.getByLabel('Si le jour n’est pas travaillé').selectOption({ label: 'Passer au jour de travail suivant' });
  await expect(reunion.locator('[data-repeat-summary]')).not.toContainText('non travaillé');
  await page.screenshot({ path: test.info().outputPath('serie.png') });
  await reunion.getByRole('button', { name: 'Planifier' }).click();
  await expect(reunion).toBeHidden();
  const dates = (await lis()).map((i) => i.fields.date_reunion).filter(Boolean).sort();
  expect(dates).toEqual(['2027-03-22', '2027-03-30', '2027-04-05']);
  await app.close();
});
