/**
 * Chantier H — parcours réel « import d'un projet déjà commencé » dans l'application assemblée (UC-06) :
 * fichier CSV Windows-1252 à point-virgule (dialogue natif simulé) → nouveau projet avec sa méthode → correspondances
 * proposées, une valeur de statut choisie par l'humain → aperçu avec une erreur signalée (date inexistante), sans
 * écriture → import confirmé → compte rendu exporté → objets visibles dans les vues avec leur provenance, lot et
 * historique → fermer, relancer : tout est conservé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { writeLegacyCsv } from '../fixtures/imports/legacy';
import { excelSerial, writeXlsx } from '../fixtures/imports/xlsx-builder';
import { kanbanSansStatut, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('import d’un projet déjà commencé : correspondances, aperçu avec erreur, import, provenance, relance', async () => {
  const s = sandbox();
  const csv = join(s.root, 'suivi-projet.csv');
  writeLegacyCsv(csv);
  const reportPath = join(s.root, 'compte-rendu.csv');

  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace reprise');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace reprise'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace reprise');

  // 1. Section « Import » : nouveau projet (créé seulement à l'exécution), fichier choisi par le dialogue natif.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Importer un projet déjà commencé' })).toBeVisible();
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Reprise messagerie');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, csv);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(page.getByLabel('Fichier à importer')).toHaveValue(csv);
  await expect(page.getByLabel('Type d’élément à importer')).toHaveValue('action');
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();

  // 2. Correspondances proposées : encodage et séparateur détectés, colonnes associées, valeurs de statut.
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await expect(page.getByText('Détecté : Windows-1252')).toBeVisible();
  await expect(page.getByText('Détecté : point-virgule')).toBeVisible();
  await expect(page.getByLabel('Destination de la colonne « Intitulé »')).toHaveValue('title');
  await expect(page.getByLabel('Destination de la colonne « Échéance »')).toHaveValue('field:echeance');
  await expect(page.getByLabel('Destination de la colonne « Statut »')).toHaveValue('state');
  await expect(page.getByLabel('Destination de la colonne « N° »')).toHaveValue('ref');
  // Aucun champ ne correspond à « Charge (j) » dans cette méthode : colonne non importée, sauf choix contraire.
  await expect(page.getByLabel('Destination de la colonne « Charge (j) »')).toHaveValue('');
  // Modifiable : le responsable n'est pas importé, puis la correspondance est rétablie.
  await page.getByLabel('Destination de la colonne « Responsable »').selectOption('');
  await expect(page.getByLabel('Destination de la colonne « Responsable »')).toHaveValue('');
  await expect(page.getByText('Proposé : Responsable')).toBeVisible();
  await page.getByLabel('Destination de la colonne « Responsable »').selectOption('field:responsable');
  await expect(page.getByText('Proposé : Responsable')).toBeHidden();
  // Statut sans équivalent automatique : choix humain explicite.
  const suspendue = page.getByLabel('Valeur retenue pour « Suspendue » (Statut)');
  await expect(suspendue.locator('option:checked')).toHaveText('— À choisir —');
  await expect(page.getByLabel('Valeur retenue pour « Terminée » (Statut)').locator('option:checked')).toHaveText('Automatique : Terminée');
  await suspendue.selectOption({ label: 'Bloquée' });
  await expect(suspendue).toHaveValue('bloquee');
  await shot(page, 'h01-correspondances');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();

  // 3. Aperçu : une erreur signalée avec sa ligne et sa colonne ; rien n'est encore écrit.
  await expect(page.getByRole('heading', { name: '3. Aperçu (rien n’est encore enregistré)' })).toBeVisible();
  const counts = page.getByRole('list', { name: 'Synthèse de l’aperçu' });
  await expect(counts.locator('[data-count="create"]')).toHaveText('4 à créer');
  await expect(counts.locator('[data-count="error"]')).toHaveText('1 en erreur');
  const errorRow = page.locator('.imports-preview tr[data-line="4"]');
  await expect(errorRow).toHaveAttribute('data-status', 'error');
  await expect(errorRow).toContainText('Erreur (Échéance) : « 31/02/2026 » : cette date n’existe pas.');
  await expect(errorRow).toContainText('Non importée');
  const blocked = page.locator('.imports-preview tr[data-line="5"]');
  await expect(blocked).toContainText('Statut : Bloquée (par les statuts du type)');
  await expect(page.locator('.imports-preview tr[data-line="2"]')).toContainText('15/09/2026');
  expect(await api<unknown[]>(page, 'projects.list', undefined)).toHaveLength(0);
  await shot(page, 'h02-apercu');

  // 4. Import confirmé → compte rendu, exporté en CSV (dialogue d'enregistrement simulé).
  await page.getByRole('button', { name: 'Importer 4 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText(
    'Import terminé : 4 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 1 en erreur.',
  );
  await expect(page.locator('.imports-report tr[data-line="4"]')).toContainText('En erreur');
  await stubSaveDialog(app, reportPath);
  await page.getByRole('button', { name: 'Exporter le compte rendu…' }).click();
  await expect(page.getByText('Compte rendu enregistré.')).toBeVisible();
  const report = readFileSync(reportPath, 'utf8');
  expect(report).toContain('2;Créé;A-1;Recenser les besoins;');
  expect(report).toContain('4;En erreur;;"Choisir le prestataire; consulter";');
  await shot(page, 'h03-compte-rendu');

  // 5. Objets visibles dans les vues du projet, avec leur provenance.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await expect(page.getByRole('heading', { name: /Reprise messagerie/ })).toBeVisible();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Terminée');
  await expect(page.locator('.view-list tr[data-item-ref="A-2"]')).toContainText('En cours');
  await expect(page.locator('.view-list tr[data-item-ref="A-3"]')).toContainText('Bloquée');
  await expect(page.locator('.view-list tr[data-item-ref="A-4"]')).toContainText('Préparer la communication');
  // D-321 : le Kanban suit le statut par défaut ; cet essai éprouve le rangement libre (K-LIBRE).
  await kanbanSansStatut(page, { name: 'Reprise messagerie' });
  await ongletProjet(page, 'Kanban');
  // D-321 : sans réponse du chef de projet, le tableau suit le statut : la carte importée « Bloquée » est dans la colonne de ce statut.
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"] .kanban-card[data-item-ref="A-3"] [data-testid="kanban-card-step"]')).toHaveText('Statut « Bloquée »');
  await page.locator('.kanban-card[data-item-ref="A-3"] .kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Importée depuis suivi-projet.csv, ligne 5 (référence d’origine « T-4 »)');
  await expect(dialog.getByLabel('Responsable', { exact: true })).toHaveValue('Dominique Leroy');
  await shot(page, 'h04-provenance');
  await dialog.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(dialog).toBeHidden();

  // 6. Lot tracé (onglet « Imports ») et historique lisible.
  await ongletProjet(page, 'Imports');
  const lot = page.locator('.imports-batch[data-batch="suivi-projet.csv"]');
  await expect(lot).toContainText('4 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 1 en erreur');
  await expect(lot).toContainText('par Camille Test');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Import de « suivi-projet.csv » (Action) : 4 créés');

  // 7. Fermer, relancer : tout est conservé.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Reprise messagerie' }).first().click();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tbody tr')).toHaveCount(4);
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Terminée');
  await ongletProjet(page, 'Imports');
  await expect(page.locator('.imports-batch[data-batch="suivi-projet.csv"]')).toContainText('4 créés');
  await page.getByRole('button', { name: 'Voir le détail' }).click();
  await expect(page.locator('.imports-report tr[data-line="2"]')).toContainText('A-1');
  await shot(page, 'h05-apres-redemarrage');
  await app.close();
});

test('projet existant : mise à jour rapprochée, annulation du lot, import de documents existants', async () => {
  const s = sandbox();
  const csv = join(s.root, 'suivi-v2.csv');
  writeFileSync(csv, '﻿Titre,Échéance,Responsable\nRédiger le cahier des charges,07/10/2026,Alex Durand\nPlanifier la recette,15/12/2026,Sam Bernard\n');
  const docs = join(s.root, 'Documents existants');
  mkdirSync(docs);
  writeFileSync(join(docs, 'Compte rendu de lancement.txt'), 'Réunion de lancement du 1er septembre.');
  writeFileSync(join(docs, '~$verrou.docx'), 'x');

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace suite');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace suite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace suite');
  // Méthode d'exemple des tests : méthode simple + type « Document » (import de documents existants).
  await api(page, 'methods.importDefinition', { definition: documentsSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'exemple.simple_documents' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Rédiger le cahier des charges', fields: { echeance: '2026-09-30', responsable: 'Alex Durand' } });

  // 1. Projet existant, fichier UTF-8 à virgule : rapprochement par titre, changement affiché avant/après.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByLabel('Projet', { exact: true })).toHaveValue(project.id);
  await stubOpenDialog(app, csv);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByText('Détecté : virgule')).toBeVisible();
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  const updated = page.locator('.imports-preview tr[data-line="2"]');
  await expect(updated).toHaveAttribute('data-status', 'update');
  await expect(updated).toContainText('A-1 Rédiger le cahier des charges');
  await expect(updated).toContainText('Échéance : 30/09/2026 → 07/10/2026');
  await expect(page.getByLabel('Décision pour la ligne 2')).toHaveValue('update');
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('1 créé, 1 mis à jour');

  // 2. Onglet « Imports » du projet : annulation du lot, motif obligatoire, valeurs d'avant remises.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Imports');
  const lot = page.locator('.imports-batch[data-batch="suivi-v2.csv"]');
  await lot.getByRole('button', { name: 'Annuler ce lot…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Annuler le lot' })).toBeDisabled();
  await dialog.getByLabel('Motif de l’annulation').fill('Mauvaise version du fichier');
  await dialog.getByRole('button', { name: 'Annuler le lot' }).click();
  await expect(dialog).toBeHidden();
  await expect(lot).toContainText('motif : « Mauvaise version du fichier »');
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tbody tr')).toHaveCount(1);
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('30/09/2026');
  await shot(page, 'h06-annulation');

  // 3. Documents existants d'un dossier (dialogue natif simulé) : fichier temporaire écarté, compte rendu.
  await ongletProjet(page, 'Imports');
  await page.getByRole('button', { name: 'Importer des documents…' }).click();
  await stubOpenDialog(app, docs);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(page.locator('tr[data-file="~$verrou.docx"]')).toContainText('Fichier temporaire');
  await expect(page.getByLabel('Importer ~$verrou.docx')).toBeDisabled();
  await expect(page.getByLabel('Importer Compte rendu de lancement.txt')).toBeChecked();
  await page.getByRole('button', { name: 'Importer 1 document' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'document importé' })).toHaveText('1 document importé, 1 ignoré, 0 en erreur.');
  await page.getByRole('button', { name: 'Voir les documents' }).click();
  await expect(page.locator('.documents-row[data-item-ref="DOC-1"]')).toContainText('Compte rendu de lancement');
  // Provenance « import » portée par le document (réponse H-3), visible dans sa fiche.
  await page.locator('.documents-row[data-item-ref="DOC-1"]').click();
  await page.getByRole('button', { name: 'Fiche et statut' }).click();
  const fiche = page.getByRole('dialog');
  await expect(fiche).toContainText('Importée depuis Compte rendu de lancement.txt (dossier « Documents existants »)');
  await fiche.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(fiche).toBeHidden();
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Import de documents du dossier « Documents existants » (Document) : 1 document importé');
  await shot(page, 'h07-documents');
  await app.close();
});

test('classeur XLSX : choix de la feuille, dates du tableur, import', async () => {
  const s = sandbox();
  const xlsx = join(s.root, 'planning.xlsx');
  writeXlsx(xlsx, [
    { name: 'Lisez-moi', rows: [['Planning exporté du tableur']] },
    {
      name: 'Actions',
      rows: [
        ['Titre', 'Échéance', 'Priorité'],
        ['Commander les postes', { date: excelSerial('2026-10-12') }, 'Haute'],
        ['Installer les postes', { date: excelSerial('2026-11-03'), style: 'custom' }, 'Normale'],
      ],
    },
  ]);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace classeur');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace classeur'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace classeur');
  await api(page, 'projects.create', { name: 'Postes de travail', methodKey: 'builtin.simple' });
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByLabel('Fichier à importer').fill(xlsx);
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByLabel('Feuille du classeur')).toHaveValue('Lisez-moi');
  await expect(page.getByRole('alert')).toContainText('Associez une colonne au titre');
  await page.getByLabel('Feuille du classeur').selectOption('Actions');
  await expect(page.getByLabel('Destination de la colonne « Échéance »')).toHaveValue('field:echeance');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.locator('.imports-preview tr[data-line="2"]')).toContainText('12/10/2026');
  await expect(page.locator('.imports-preview tr[data-line="3"]')).toContainText('03/11/2026');
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés');
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('12/10/2026');
  await expect(page.locator('.view-list tr[data-item-ref="A-2"]')).toContainText('03/11/2026');
  await shot(page, 'h08-classeur');
  await app.close();
});

test('décisions déjà prises : signalées, confirmation distincte obligatoire, confirmation tracée (réponse H-5)', async () => {
  const s = sandbox();
  const csv = join(s.root, 'decisions.csv');
  writeFileSync(csv, 'Titre;Décideur;Date de décision;Statut\nChoix de l’outil;Direction;12/09/2026;Prise\nHébergement;;;À instruire\n');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace décisions');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace décisions'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace décisions');
  await api(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByLabel('Fichier à importer').fill(csv);
  await page.getByLabel('Type d’élément à importer').selectOption('decision');
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  const taken = page.locator('.imports-preview tr[data-line="2"]');
  await expect(taken).toContainText('Décision importée comme prise');
  await expect(taken).toContainText('Statut : Prise (par les statuts du type)');
  await expect(page.locator('.imports-preview tr[data-line="3"]')).not.toContainText('Décision importée comme prise');
  const importButton = page.getByRole('button', { name: 'Importer 2 lignes' });
  await expect(importButton).toBeDisabled();
  await page.getByLabel(/1 décision signalée « décision importée comme prise »/).check();
  await expect(importButton).toBeEnabled();
  await importButton.click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés');
  await expect(page.locator('[data-decision-confirmation]')).toContainText('1 décision importée comme prise, confirmation distincte de Camille Test');
  await expect(page.locator('.imports-report tr[data-line="2"]')).toContainText('Décision importée comme prise, confirmée par Camille Test.');
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('confirmation distincte de Camille Test');
  await shot(page, 'h09-decisions');
  await app.close();
});

test('dates à barre oblique ambiguës : avertissement non bloquant dans l’aperçu, règle jour/mois gardée (D-47)', async () => {
  const s = sandbox();
  const csv = join(s.root, 'export-americain.csv');
  writeFileSync(csv, 'Titre;Échéance\nCommander les postes;10/09/2026\nInstaller les postes;25/09/2026\n', 'utf8');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace dates');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace dates'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace dates');
  await api(page, 'projects.create', { name: 'Postes de travail', methodKey: 'builtin.simple' });
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByLabel('Fichier à importer').fill(csv);
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  const banner = page.locator('[data-imports="dates-ambigues"]');
  await expect(banner).toContainText('Dates lues jour/mois/année : 1 date de la colonne « Échéance »');
  await expect(banner).toContainText('« 10/09/2026 » = 10 septembre 2026');
  await expect(banner).toContainText('AAAA-MM-JJ');
  await expect(page.locator('.imports-preview tr[data-line="2"]')).toContainText('Attention : Dates lues jour/mois/année');
  await expect(page.locator('.imports-preview tr[data-line="3"]')).not.toContainText('Dates lues jour/mois/année');
  // Non bloquant : l'import s'exécute, la date est lue jour/mois.
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés');
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('10/09/2026');
  await app.close();
});
