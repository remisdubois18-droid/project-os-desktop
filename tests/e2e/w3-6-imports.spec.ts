/**
 * W3-6 (D-220) — parcours d'une personne qui reprend un projet déjà commencé, par l'écran, fenêtre de 1366 × 768 : CSV,
 * classeur XLSX, planification MPX et XML de projet (un nouveau projet chacun), puis un `.mpp` binaire refusé clairement.
 * À chaque écran : mots, absence de défilement horizontal ; clavier sur le premier geste ; relance après les imports.
 * Fichiers fabriqués par le harnais (impossible à fabriquer à l'écran) ; dialogue natif de fichier simulé.
 */
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { encodeWindows1252 } from '../../src/core/imports/encoding';
import { excelSerial, writeXlsx } from '../fixtures/imports/xlsx-builder';
import { launch, sandbox, shot } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { aucuneEntorse, creerEspace, focusVisible, nav, petiteFenetre, sansDefilementHorizontal, stubOpenDialog } from './w3-6-aide';

const MPX = [
  'MPX,Microsoft Project for Windows,4.0,ANSI',
  '12,1,0,8:00,/,:,am,pm,0,0',
  '40,Nom,Initiales',
  '41,1,2',
  '50,Camille Martin,CM',
  '60,Nom,Début,Fin',
  '61,1,50,51',
  '70,Étude préalable,16/10/26 08:00,22/10/26 17:00',
  '70,Recette,02/11/26,06/11/26',
  '',
].join('\r\n');

async function ouvrirImport(page: Page, nom: string): Promise<void> {
  await nav(page, 'Import');
  await expect(page.getByRole('heading', { name: 'Importer un projet déjà commencé' })).toBeVisible();
  const encore = page.getByRole('button', { name: 'Nouvel import' });
  if (await encore.isVisible()) await encore.click();
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill(nom);
  await page.getByLabel('Méthode').selectOption('builtin.simple');
}

test('W3-6 imports : CSV, XLSX, MPX, XML de projet importés ; .mpp refusé clairement ; relance', async () => {
  const s = sandbox();
  const csv = join(s.root, 'suivi.csv');
  const xlsx = join(s.root, 'suivi.xlsx');
  const mpx = join(s.root, 'planning.mpx');
  const xml = join(s.root, 'planning.xml');
  const mpp = join(s.root, 'planning.mpp');
  writeFileSync(csv, CSV_BOM + csvLines([['Titre', 'Échéance'], ['Recenser les besoins', '01/10/2026'], ['Choisir le prestataire', '10/10/2026']]));
  writeXlsx(xlsx, [{ name: 'Suivi', rows: [['Titre', 'Échéance'], ['Former les agents', { date: excelSerial('2026-11-02'), style: 'custom' }], ['Recetter', { date: excelSerial('2026-11-20'), style: 'custom' }]] }]);
  writeFileSync(mpx, encodeWindows1252(MPX));
  copyFileSync(join(process.cwd(), 'tests/fixtures/formats/pieces/planning-projet.xml'), xml);
  writeFileSync(mpp, Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(2048, 0x41)]));

  let { app, page } = await launch(s);
  await petiteFenetre(app);
  await creerEspace(page, s, 'Espace reprise');

  const importer = async (fichier: string, nom: string, attendu: RegExp, nombre: number, destinationTitre: string) => {
    await ouvrirImport(page, nom);
    await stubOpenDialog(app, fichier);
    await page.getByRole('button', { name: 'Parcourir…' }).click();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
    await expect(page.locator('.imports-source')).toContainText(attendu);
    await aucuneEntorse(page, `correspondances (${nom})`);
    await sansDefilementHorizontal(page, `correspondances (${nom})`);
    await page.getByLabel(`Destination de la colonne « ${destinationTitre} »`).selectOption('title');
    await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
    await expect(page.getByRole('heading', { name: '3. Aperçu (rien n’est encore enregistré)' })).toBeVisible();
    await aucuneEntorse(page, `aperçu (${nom})`);
    await sansDefilementHorizontal(page, `aperçu (${nom})`);
    await page.getByRole('button', { name: `Importer ${nombre} lignes` }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText(`${nombre} créés`);
    await aucuneEntorse(page, `compte rendu (${nom})`);
  };

  // Clavier : « Parcourir… » s'atteint au clavier, avec un focus visible.
  await ouvrirImport(page, 'Reprise CSV');
  await tabUntilFocused(page, page.getByRole('button', { name: 'Parcourir…' }), 120);
  await focusVisible(page, 'Parcourir…');

  await importer(csv, 'Reprise CSV', /CSV/, 2, 'Titre');
  await importer(xlsx, 'Reprise XLSX', /Excel|XLSX|classeur/i, 2, 'Titre');
  await importer(mpx, 'Reprise MPX', /planification MPX/, 2, 'Nom');
  await importer(xml, 'Reprise XML', /XML|planification/i, 2, 'Nom');
  await shot(page, 'w3-6-import-xml');

  // .mpp binaire : refus en français qui propose une autre voie, sans table de colonnes.
  await ouvrirImport(page, 'Reprise MPP');
  await stubOpenDialog(app, mpp);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  const refus = page.getByRole('alert');
  await expect(refus).toContainText('n’est pas pris en charge');
  await expect(refus).toContainText('XML de projet');
  await aucuneEntorse(page, '.mpp refusé');
  await sansDefilementHorizontal(page, '.mpp refusé');
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toHaveCount(0);

  // Relance : les quatre projets importés sont là.
  await app.close();
  ({ app, page } = await launch(s));
  await petiteFenetre(app);
  await nav(page, 'Projets');
  for (const nom of ['Reprise CSV', 'Reprise XLSX', 'Reprise MPX', 'Reprise XML']) await expect(page.getByRole('button', { name: nom }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reprise MPP' })).toHaveCount(0);
  await app.close();
});
