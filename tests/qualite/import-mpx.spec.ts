/**
 * Chantier Q — aperçu et import d'une planification MPX (UC-06, lot R6 du chantier R) dans l'application assemblée,
 * sur un fichier plus exigeant que l'exemple du chantier : séparateur d'enregistrement « ; » déclaré dans l'en-tête,
 * dates au format mois/jour/année (enregistrement 12), séparateur de date « . », année sur deux chiffres, date ambiguë
 * (11.02.26 = 2 novembre en MDY, jamais 11 février), jalon (durée nulle). Données fictives.
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWindows1252 } from '../../src/core/imports';
import { api, createWorkspace, launch, nav, sandbox, stubOpenDialog } from './aides';

const MPX = [
  'MPX;Microsoft Project for Windows;4.0;ANSI',
  '12;0;0;8:00;.;:;am;pm;0;0',
  '30;Refonte de l’accueil',
  '60;Nom;Début;Fin;Durée',
  '61;1;50;51;40',
  '70;Étude préalable;10.16.26 8:00 am;10.22.26 5:00 pm;5d',
  '70;Recette « finale »;11.02.26;11.06.26;5d',
  '70;Mise en service;11.09.26;11.09.26;0d',
  '',
].join('\r\n');

test('planification MPX : « ; », mois/jour/année, séparateur « . », date ambiguë, jalon : aperçu, import, dates exactes', async () => {
  const s = sandbox();
  const file = join(s.root, 'planning-us.mpx');
  writeFileSync(file, encodeWindows1252(MPX));
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace MPX Q');
  await nav(page).getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Planning US');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  console.log('Source MPX :', await page.locator('.imports-source').innerText());
  await expect(page.locator('.imports-source')).toContainText('table « Tâches »');
  // Colonne « Durée » lue (MC18-Q-5) : proposée à la correspondance, avec ses exemples ; aucun champ de durée dans la
  // méthode simple (le jalon n'y est ni un type ni un champ) : non importée, sauf choix contraire.
  const duree = page.getByLabel('Destination de la colonne « Durée »');
  await expect(duree).toHaveValue('');
  const ligneDuree = page.getByRole('row').filter({ has: duree });
  console.log('Colonne Durée :', await ligneDuree.innerText());
  await expect(ligneDuree).toContainText('5d · 5d · 0d'); // valeur du jalon comprise (MC19-Q-3)
  await page.getByLabel('Destination de la colonne « Nom »').selectOption('title');
  await page.getByLabel('Destination de la colonne « Début »').selectOption('field:debut');
  await page.getByLabel('Destination de la colonne « Fin »').selectOption('field:echeance');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  const counts = page.getByRole('list', { name: 'Synthèse de l’aperçu' });
  console.log('Aperçu :', await page.locator('.imports-preview').innerText());
  await expect(counts.locator('[data-count="create"]')).toHaveText('3 à créer');
  console.log('Synthèse :', await counts.innerText());
  await expect(page.locator('.imports-preview tr[data-status="error"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Importer 3 ligne(s)' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('3 créé(s)');
  const project = (await api<{ id: string; name: string }[]>(page, 'projects.list', undefined)).find((p) => p.name === 'Planning US')!;
  const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
  const dates = Object.fromEntries(items.map((i) => [i.title, [i.fields.debut, i.fields.echeance]]));
  console.log('Dates importées :', JSON.stringify(dates));
  expect(dates).toEqual({
    'Étude préalable': ['2026-10-16', '2026-10-22'],
    'Recette « finale »': ['2026-11-02', '2026-11-06'],
    'Mise en service': ['2026-11-09', '2026-11-09'],
  });
  await app.close();
});
