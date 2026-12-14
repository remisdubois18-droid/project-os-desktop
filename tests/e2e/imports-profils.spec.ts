/**
 * UC-06 (CONN-S1a) — profils d'export d'outils de gestion de projet, dans l'application assemblée, sur des fichiers
 * **fabriqués** (aucun export réel : noms de colonnes à confirmer en recette). Jira : premier import, second export
 * modifié avec la colonne « Référence ProjectOS » (statut changé, titre changé, ligne ajoutée) → mises à jour sans
 * doublon, annulation du lot. Asana : même parcours sans référence (rapprochement par titre).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const FIXTURES = join(__dirname, '..', 'fixtures', 'imports');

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

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Ouvre l'assistant sur `file`, pour le projet `project`, et applique le profil `profile`. */
async function openWithProfile(app: ElectronApplication, page: Page, projectId: string, file: string, profile: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByLabel('Projet', { exact: true }).selectOption(projectId);
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByLabel('Type d’élément à importer').selectOption('action');
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  // CORR-UC06-MENU : le menu part sur l'entrée neutre, rien n'est appliqué sans choix explicite.
  await expect(page.getByLabel('Profil d’outil', { exact: true })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Appliquer le profil' })).toBeDisabled();
  await page.getByLabel('Profil d’outil', { exact: true }).selectOption({ label: profile });
  await page.getByRole('button', { name: 'Appliquer le profil' }).click();
  await expect(page.getByText(/Profil « .* » appliqué/)).toBeVisible();
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const counts = (page: Page) => page.getByRole('list', { name: 'Synthèse de l’aperçu' });

test('profils d’outils : Jira puis Asana, second export, mises à jour sans doublon, annulation du lot', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Profils d’outils');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Profils d’outils'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Profils d’outils');
  const projectJira = (await api<{ id: string }>(page, 'projects.create', { name: 'Suivi Jira', methodKey: 'builtin.simple' })).id;
  const projectAsana = (await api<{ id: string }>(page, 'projects.create', { name: 'Suivi Asana', methodKey: 'builtin.simple' })).id;
  const jiraProfile = 'Jira (Cloud ou Data Center : même export)';
  const asanaProfile = 'Asana (export CSV d’un projet)';

  // 1. Jira, premier export : le profil propose les destinations et les états ; la clé de ticket alimente la clé externe (jamais la référence).
  await openWithProfile(app, page, projectJira, join(FIXTURES, 'jira', 'export-1.csv'), jiraProfile);
  await expect(page.getByLabel('Destination de la colonne « Summary »')).toHaveValue('title');
  await expect(page.getByLabel('Destination de la colonne « Status »')).toHaveValue('state');
  await expect(page.getByLabel('Destination de la colonne « Assignee »')).toHaveValue('field:responsable');
  await expect(page.getByLabel('Destination de la colonne « Due date »')).toHaveValue('field:echeance');
  await expect(page.getByLabel('Destination de la colonne « Issue key »')).toHaveValue('externalKey');
  await expect(page.locator('[data-imports="profil-outil"] [role="alert"]')).toContainText('« Issue Type »');
  await expect(page.locator('[data-imports="profil-outil"]')).toContainText('Essayé sur fichier fabriqué');
  await shot(page, 'conn-s1a-01-profil-jira');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('4 à créer');
  await page.getByRole('button', { name: 'Importer 4 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 4 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 0 en erreur.');
  const first = await api<{ ref: string; title: string; state: string }[]>(page, 'items.list', { projectId: projectJira, typeKeys: ['action'] });
  expect(first.map((i) => [i.ref, i.state])).toEqual([
    ['A-1', 'a_faire'],
    ['A-2', 'en_cours'],
    ['A-3', 'terminee'],
    ['A-4', 'bloquee'],
  ]);

  // 2. Jira, second export modifié : statut changé (A-1), titre changé (A-3, retrouvé par la référence), ligne ajoutée.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await openWithProfile(app, page, projectJira, join(FIXTURES, 'jira', 'export-2.csv'), jiraProfile);
  await expect(page.getByLabel('Destination de la colonne « Référence ProjectOS »')).toHaveValue('ref');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="update"]')).toHaveText('2 à mettre à jour');
  await expect(counts(page).locator('[data-count="unchanged"]')).toHaveText('2 inchangée');
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('1 à créer');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 1 créé, 2 mis à jour, 2 inchangés, 0 ignoré, 0 en erreur.');
  const second = await api<{ ref: string; title: string; state: string }[]>(page, 'items.list', { projectId: projectJira, typeKeys: ['action'] });
  expect(second).toHaveLength(5); // aucun doublon
  expect(second.find((i) => i.ref === 'A-1')!.state).toBe('en_cours');
  expect(second.find((i) => i.ref === 'A-3')!.title).toBe('Former les utilisateurs finaux');
  await shot(page, 'conn-s1a-02-jira-second-export');

  // 3. Le noyau n'annule pas par lot un changement de statut (il passe par le workflow) : le dit à l'écran.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Imports');
  await expect(page.locator('.imports-batch[data-batch="export-2.csv"]').getByRole('button', { name: 'Annuler ce lot…' })).toBeDisabled();

  // 3b. Troisième export (échéance changée, ligne ajoutée, aucun statut changé) : le lot s'annule.
  await nav(page).getByRole('button', { name: 'Import', exact: true }).click();
  await openWithProfile(app, page, projectJira, join(FIXTURES, 'jira', 'export-3.csv'), jiraProfile);
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="update"]')).toHaveText('1 à mettre à jour');
  await expect(counts(page).locator('[data-count="unchanged"]')).toHaveText('4 inchangée');
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('1 à créer');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 1 créé, 1 mis à jour, 4 inchangés, 0 ignoré, 0 en erreur.');
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Imports');
  const lot = page.locator('.imports-batch[data-batch="export-3.csv"]');
  await lot.getByRole('button', { name: 'Annuler ce lot…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif de l’annulation').fill('Essai du profil');
  await dialog.getByRole('button', { name: 'Annuler le lot' }).click();
  await expect(dialog).toBeHidden();
  const undone = await api<{ ref: string; title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: projectJira, typeKeys: ['action'] });
  expect(undone).toHaveLength(5);
  expect(undone.find((i) => i.ref === 'A-1')!.fields.echeance).toBe('2026-09-30');

  // 4. Asana : la section tient lieu de statut ; second export (statut changé, ligne ajoutée) rapproché par titre.
  await openWithProfile(app, page, projectAsana, join(FIXTURES, 'asana', 'export-1.csv'), asanaProfile);
  await expect(page.getByLabel('Destination de la colonne « Section/Column »')).toHaveValue('state');
  await expect(page.getByLabel('Destination de la colonne « Name »')).toHaveValue('title');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('3 à créer');
  await page.getByRole('button', { name: 'Importer 3 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 3 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 0 en erreur.');

  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await openWithProfile(app, page, projectAsana, join(FIXTURES, 'asana', 'export-2.csv'), asanaProfile);
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="update"]')).toHaveText('1 à mettre à jour');
  await expect(counts(page).locator('[data-count="unchanged"]')).toHaveText('2 inchangée');
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('1 à créer');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 1 créé, 1 mis à jour, 2 inchangés, 0 ignoré, 0 en erreur.');
  const asana = await api<{ ref: string; title: string; state: string }[]>(page, 'items.list', { projectId: projectAsana, typeKeys: ['action'] });
  expect(asana).toHaveLength(4);
  expect(asana.find((i) => i.title === 'Rédiger la charte graphique')!.state).toBe('en_cours');
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Imports');
  await expect(page.locator('.imports-batch[data-batch="export-2.csv"]').getByRole('button', { name: 'Annuler ce lot…' })).toBeDisabled();
  await shot(page, 'conn-s1a-03-asana-annule');
  await app.close();
});

test('profils d’outils : numéro de ticket (clé externe), titre modifié retrouvé sans doublon, annulation du lot (CONN-S1b)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Numéros de ticket');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Numéros de ticket'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Numéros de ticket');
  const project = (await api<{ id: string }>(page, 'projects.create', { name: 'Tickets Jira', methodKey: 'builtin.simple' })).id;
  const jiraProfile = 'Jira (Cloud ou Data Center : même export)';

  // 1. Premier export : les numéros de ticket sont gardés dans la provenance des éléments créés.
  await openWithProfile(app, page, project, join(FIXTURES, 'jira', 'export-1.csv'), jiraProfile);
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.locator('[data-imports="cle-externe"]')).toContainText('numéro de ticket de l’outil d’origine');
  await page.getByRole('button', { name: 'Importer 4 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 4 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 0 en erreur.');
  type Row = { ref: string; title: string; origin: { kind: string; externalKey?: string; externalSource?: string } };
  const first = await api<Row[]>(page, 'items.list', { projectId: project, typeKeys: ['action'] });
  expect(first.map((i) => [i.origin.externalKey, i.origin.externalSource])).toEqual([['PRJ-1', 'jira'], ['PRJ-2', 'jira'], ['PRJ-3', 'jira'], ['PRJ-4', 'jira']]);

  // 2. Second export SANS colonne « Référence ProjectOS », deux titres modifiés : retrouvés par le numéro de ticket.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await openWithProfile(app, page, project, join(FIXTURES, 'jira', 'export-4.csv'), jiraProfile);
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="update"]')).toHaveText('2 à mettre à jour');
  await expect(counts(page).locator('[data-count="unchanged"]')).toHaveText('2 inchangée');
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('0 à créer');
  await expect(page.locator('.imports-preview')).toContainText('par numéro de ticket de l’outil');
  await shot(page, 'conn-s1b-01-apercu-cle-externe');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 0 créé, 2 mis à jour, 2 inchangés, 0 ignoré, 0 en erreur.');
  const second = await api<Row[]>(page, 'items.list', { projectId: project, typeKeys: ['action'] });
  expect(second).toHaveLength(4); // aucun doublon
  expect(second.find((i) => i.origin.externalKey === 'PRJ-1')!.title).toBe('Rédiger le cahier des charges détaillé');
  expect(second.find((i) => i.origin.externalKey === 'PRJ-3')!.title).toBe('Former les utilisateurs finaux');

  // 3. Le compte rendu le dit ; le lot (aucun statut changé) s'annule et rend les anciens titres.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Imports');
  const lot = page.locator('.imports-batch[data-batch="export-4.csv"]');
  await lot.getByRole('button', { name: 'Voir le détail' }).click();
  await expect(page.locator('[data-imports="cle-externe-lot"]')).toContainText('4 lignes retrouvées par le numéro de ticket');
  await shot(page, 'conn-s1b-02-compte-rendu');
  await lot.getByRole('button', { name: 'Annuler ce lot…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif de l’annulation').fill('Essai du numéro de ticket');
  await dialog.getByRole('button', { name: 'Annuler le lot' }).click();
  await expect(dialog).toBeHidden();
  const undone = await api<Row[]>(page, 'items.list', { projectId: project, typeKeys: ['action'] });
  expect(undone).toHaveLength(4);
  expect(undone.find((i) => i.origin.externalKey === 'PRJ-1')!.title).toBe('Rédiger le cahier des charges');
  await app.close();
});

test('profil Redmine (CONN-S1a2) : numéro « # » en clé externe, second export modifié sans doublon, annulation du lot', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Demandes Redmine');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Demandes Redmine'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Demandes Redmine');
  const project = (await api<{ id: string }>(page, 'projects.create', { name: 'Portail Redmine', methodKey: 'builtin.simple' })).id;
  const redmine = 'Redmine (liste des demandes exportée en CSV, français ou anglais)';
  type Row = { ref: string; title: string; state: string; fields: Record<string, unknown>; origin: { kind: string; externalKey?: string; externalSource?: string } };
  const list = () => api<Row[]>(page, 'items.list', { projectId: project, typeKeys: ['action'] });

  // 1. Premier export (français, « ; », BOM) : « # » → clé externe, jamais la référence ; Redmine « Fermé » → terminée, « Rejeté » → annulée.
  await openWithProfile(app, page, project, join(FIXTURES, 'redmine', 'export-1.csv'), redmine);
  await expect(page.getByLabel('Destination de la colonne « # »')).toHaveValue('externalKey');
  await expect(page.getByLabel('Destination de la colonne « Sujet »')).toHaveValue('title');
  await expect(page.getByLabel('Destination de la colonne « Statut »')).toHaveValue('state');
  await expect(page.getByLabel('Destination de la colonne « Assigné à »')).toHaveValue('field:responsable');
  await expect(page.getByLabel('Destination de la colonne « Echéance »')).toHaveValue('field:echeance');
  await expect(page.locator('[data-imports="profil-outil"] [role="alert"]')).toContainText('« Tracker »');
  await shot(page, 'conn-s1a2-01-profil-redmine');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('4 à créer');
  await page.getByRole('button', { name: 'Importer 4 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 4 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 0 en erreur.');
  const first = await list();
  expect(first.map((i) => [i.origin.externalKey, i.origin.externalSource, i.state])).toEqual([
    ['101', 'redmine', 'a_faire'],
    ['102', 'redmine', 'en_cours'],
    ['103', 'redmine', 'terminee'],
    ['104', 'redmine', 'annulee'],
  ]);

  // 2. Second export : statut de #101 changé, deux titres modifiés, ligne #105 ajoutée → retrouvés par le numéro, aucun doublon.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await openWithProfile(app, page, project, join(FIXTURES, 'redmine', 'export-2.csv'), redmine);
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="update"]')).toHaveText('2 à mettre à jour');
  await expect(counts(page).locator('[data-count="unchanged"]')).toHaveText('2 inchangée');
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('1 à créer');
  await expect(page.locator('.imports-preview')).toContainText('par numéro de ticket de l’outil');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 1 créé, 2 mis à jour, 2 inchangés, 0 ignoré, 0 en erreur.');
  const second = await list();
  expect(second).toHaveLength(5); // aucun doublon
  expect(second.find((i) => i.origin.externalKey === '101')!.state).toBe('en_cours');
  expect(second.find((i) => i.origin.externalKey === '101')!.title).toBe('Rédiger le cahier des charges détaillé');
  expect(second.find((i) => i.origin.externalKey === '103')!.title).toBe('Former les utilisateurs finaux');
  await shot(page, 'conn-s1a2-02-redmine-second-export');

  // 3. Le changement de statut n'est pas annulable par lot ; le troisième export (échéance et titre changés, aucun statut) l'est.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Imports');
  await expect(page.locator('.imports-batch[data-batch="export-2.csv"]').getByRole('button', { name: 'Annuler ce lot…' })).toBeDisabled();
  await nav(page).getByRole('button', { name: 'Import', exact: true }).click();
  await openWithProfile(app, page, project, join(FIXTURES, 'redmine', 'export-3.csv'), redmine);
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="update"]')).toHaveText('1 à mettre à jour');
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('0 à créer');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 0 créé, 1 mis à jour, 4 inchangés, 0 ignoré, 0 en erreur.');
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Imports');
  await page.locator('.imports-batch[data-batch="export-3.csv"]').getByRole('button', { name: 'Annuler ce lot…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif de l’annulation').fill('Essai du profil Redmine');
  await dialog.getByRole('button', { name: 'Annuler le lot' }).click();
  await expect(dialog).toBeHidden();
  const undone = await list();
  expect(undone).toHaveLength(5);
  expect(undone.find((i) => i.origin.externalKey === '102')!.title).toBe('Installer les serveurs');
  expect(undone.find((i) => i.origin.externalKey === '102')!.fields.echeance).toBe('2026-10-15');
  await shot(page, 'conn-s1a2-03-redmine-annule');
  await app.close();
});
