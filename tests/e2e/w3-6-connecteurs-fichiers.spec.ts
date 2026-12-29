/**
 * W3-6 (D-220) — parcours d'une personne : connecteurs par fichier (tableur d'échange CSV, classeur XLSX), par l'écran,
 * fenêtre de 1366 × 768 : fichier existant choisi par le dialogue natif (simulé), correspondances, première
 * synchronisation, conflit tranché, décision « prise » à confirmer (opération sensible), refus clairs (UTF-16), relance.
 * Décor préparé par l'API : le projet (rien à l'écran pour le créer ici) ; fichiers fabriqués par le harnais.
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { excelSerial, writeXlsx } from '../fixtures/imports/xlsx-builder';
import { launch, sandbox, shot } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { api, aucuneEntorse, creerEspace, focusVisible, nav, petiteFenetre, sansDefilementHorizontal, stubOpenDialog } from './w3-6-aide';

test('W3-6 tableur CSV : correspondances, première synchronisation, conflit, UTF-16 refusé, relance', async () => {
  const s = sandbox();
  const csv = join(s.root, 'suivi-equipe.csv');
  const utf16 = join(s.root, 'ancien-suivi.csv');
  writeFileSync(csv, CSV_BOM + csvLines([['Titre', 'Statut', 'Échéance'], ['Recenser les besoins', 'À faire', '01/10/2026'], ['Choisir le prestataire', 'En cours', '10/10/2026']]));
  writeFileSync(utf16, Buffer.from('﻿Titre;Statut\r\nPremière ligne;À faire\r\n', 'utf16le'));

  let { app, page } = await launch(s);
  await petiteFenetre(app);
  await creerEspace(page, s, 'Espace tableur');
  await api(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });

  await nav(page, 'Connecteurs');
  await aucuneEntorse(page, 'Connecteurs');
  await sansDefilementHorizontal(page, 'Connecteurs');
  const nouvelle = page.getByRole('button', { name: 'Nouvelle connexion' }).first();
  await tabUntilFocused(page, nouvelle, 200);
  await focusVisible(page, 'Nouvelle connexion');
  await page.keyboard.press('Enter');
  await page.getByLabel('Nom de la connexion').fill('Suivi de l’équipe');

  // Refus clair d'un fichier UTF-16 : conseil en français.
  await stubOpenDialog(app, utf16);
  await page.getByRole('button', { name: 'Fichier existant…' }).click();
  await expect(page.getByText(/enregistrez-le en «\sCSV UTF-8\s»/)).toBeVisible();
  await aucuneEntorse(page, 'fichier UTF-16 refusé');

  // Bon fichier : colonnes lues, correspondances, maître par champ.
  await stubOpenDialog(app, csv);
  await page.getByRole('button', { name: 'Fichier existant…' }).click();
  await expect(page.getByLabel('Fichier d’échange (CSV ou Excel .xlsx)')).toHaveValue(csv);
  await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
  // Cases relues : le formulaire se redessine encore à la lecture des colonnes sur un poste lent (recette du PC du 18/12,
  // « Clicking the checkbox did not change its state ») ; la case est décochée de nouveau tant qu'elle ne l'est pas.
  for (const label of ['Description', 'Début', 'Priorité', 'Responsable']) {
    const box = page.getByLabel(`Synchroniser « ${label} »`);
    await expect(async () => {
      if (await box.isChecked()) await box.click();
      await expect(box).not.toBeChecked({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
  }
  await page.getByLabel('Maître de « Échéance »').selectOption('file');
  await page.getByLabel('Maître de « Statut »').selectOption('file');
  await aucuneEntorse(page, 'formulaire de connexion');
  await sansDefilementHorizontal(page, 'formulaire de connexion');
  await shot(page, 'w3-6-csv-connexion');
  await page.getByRole('button', { name: 'Créer la connexion' }).click();
  await expect(page.getByRole('heading', { name: 'Connexion « Suivi de l’équipe »' })).toBeVisible();

  // Première synchronisation : analyse sans rien écrire, application, objets créés avec leur provenance.
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  await expect(page.getByText(/Première synchronisation avec «\ssuivi-equipe.csv\s»/)).toBeVisible();
  await aucuneEntorse(page, 'analyse de la première synchronisation');
  await sansDefilementHorizontal(page, 'analyse de la première synchronisation');
  expect(await api<unknown[]>(page, 'items.list', { projectId: (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id })).toEqual([]);
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toContainText('2 lignes reportées dans le projet');
  await aucuneEntorse(page, 'synchronisation appliquée');

  // Relance au milieu du parcours : la connexion et son état sont conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await petiteFenetre(app);
  await nav(page, 'Connecteurs');
  await expect(page.locator('tr[data-connection="Suivi de l’équipe"]')).toContainText('Appliquée');

  // Les deux côtés changent : conflit sur l'échéance, tranché à l'écran ; une nouvelle ligne.
  const items = await api<{ id: string; ref: string; rev: number; title: string }[]>(page, 'items.list', { projectId: (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id });
  const prestataire = items.find((i) => i.title === 'Choisir le prestataire')!;
  await api(page, 'items.update', { id: prestataire.id, rev: prestataire.rev, fields: { echeance: '2026-10-12' } });
  const recenser = items.find((i) => i.title === 'Recenser les besoins')!;
  writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre', 'Statut', 'Échéance'], [recenser.ref, 'Recenser les besoins', 'Terminée', '01/10/2026'], [prestataire.ref, 'Choisir le prestataire', 'En cours', '20/10/2026']]));
  await page.getByRole('button', { name: 'Détail de « Suivi de l’équipe »' }).click();
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  const conflit = page.getByRole('group', { name: /Conflit sur «\sÉchéance\s»/ });
  await expect(conflit).toBeVisible();
  await aucuneEntorse(page, 'conflit à trancher');
  await sansDefilementHorizontal(page, 'conflit à trancher');
  await expect(page.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeEnabled();
  await conflit.getByLabel('Prendre la valeur du fichier').check();
  await shot(page, 'w3-6-csv-conflit');
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
  await app.close();
});

test('W3-6 classeur XLSX : feuille choisie, décision « prise » à confirmer avant application', async () => {
  const s = sandbox();
  const book = join(s.root, 'decisions.xlsx');
  writeXlsx(book, [
    { name: 'Notes', rows: [['Notes libres']] },
    { name: 'Décisions', rows: [['Titre', 'Statut', 'Décideur', 'Date de décision'], ['Retenir l’hébergeur interne', 'Prise', 'Camille Test', { date: excelSerial('2026-10-05'), style: 'custom' }]] },
  ]);
  const { app, page } = await launch(s);
  await petiteFenetre(app);
  await creerEspace(page, s, 'Espace classeur');
  await api(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
  await nav(page, 'Connecteurs');
  await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
  await page.getByLabel('Nom de la connexion').fill('Décisions du comité');
  await stubOpenDialog(app, book);
  await page.getByRole('button', { name: 'Fichier existant…' }).click();
  // Liste des feuilles lue après le choix du fichier : champ libre d'ici là (lu trop tôt sur le PC de la recette du 18/12).
  await expect(page.getByLabel('Feuille synchronisée').locator('option', { hasText: 'Décisions' })).toHaveCount(1, { timeout: 15_000 });
  await page.getByLabel('Feuille synchronisée').selectOption('Décisions');
  await page.getByLabel('Type d’élément synchronisé').selectOption({ label: 'Décision' });
  await aucuneEntorse(page, 'formulaire de classeur');
  await sansDefilementHorizontal(page, 'formulaire de classeur');
  await page.getByLabel('Maître de « Statut »').selectOption('file');
  await page.getByRole('button', { name: 'Créer la connexion' }).click();
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  // Opération sensible : une décision arrive « prise » ; l'application reste bloquée tant que la case n'est pas cochée.
  const confirmation = page.getByLabel(/Je confirme que 1 décision arrive/);
  await expect(confirmation).toBeVisible();
  await expect(page.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeDisabled();
  await aucuneEntorse(page, 'décision à confirmer');
  await shot(page, 'w3-6-xlsx-decision');
  await confirmation.check();
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
  await app.close();
});
