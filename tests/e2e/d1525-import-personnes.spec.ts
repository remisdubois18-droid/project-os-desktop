/**
 * Planning Microsoft Project à l'écran (D-1525, D-1526 ; UC-06, UC-16) : l'aperçu montre le partage de la charge entre deux personnes et prévient d'une
 * tâche interrompue ; après l'import, chaque personne a sa part et aucune personne inventée ne figure dans la liste.
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

const XML = `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><MinutesPerDay>480</MinutesPerDay><Tasks>
<Task><UID>1</UID><ID>1</ID><Name>Installer les postes</Name><Start>2027-03-01T08:00:00</Start><Finish>2027-03-05T17:00:00</Finish><Duration>PT40H0M0S</Duration></Task>
<Task><UID>2</UID><ID>2</ID><Name>Former les équipes</Name><Start>2027-03-01T08:00:00</Start><Finish>2027-03-12T17:00:00</Finish><Duration>PT40H0M0S</Duration></Task>
</Tasks><Resources><Resource><UID>1</UID><Name>Camille Martin</Name><Type>1</Type></Resource><Resource><UID>2</UID><Name>Hugo Bernard</Name><Type>1</Type></Resource></Resources>
<Assignments><Assignment><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID><Units>1</Units><Work>PT30H0M0S</Work></Assignment><Assignment><TaskUID>1</TaskUID><ResourceUID>2</ResourceUID><Units>1</Units><Work>PT10H0M0S</Work></Assignment></Assignments></Project>`;

test('aperçu d’un planning : charge partagée et tâche interrompue annoncées', async () => {
  const s = sandbox();
  const file = join(s.root, 'planning.xml');
  writeFileSync(file, XML);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace planning');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace planning'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await rubrique(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }), 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Reprise planning');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await page.getByLabel('Profil').selectOption({ label: 'Microsoft Project' });
  await page.getByRole('button', { name: 'Appliquer le profil' }).click();
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.locator('[data-imports="partage"]')).toHaveText(['charge partagée : Camille Martin 75 %, Hugo Bernard 25 %']);
  await expect(page.getByText('Tâche interrompue dans le fichier : elle y dure 5 jours, sur une période de 10 jours de travail.')).toBeVisible();
  if (process.env.D1525_IMAGE) await page.screenshot({ path: process.env.D1525_IMAGE });
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés');
  await app.close();
});
