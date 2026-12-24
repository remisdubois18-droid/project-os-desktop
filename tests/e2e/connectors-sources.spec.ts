/**
 * Essai R-12 de CF1a, inversé par CONN-S2b (fiche `connecteurs-familles` §3.2, point 11) : avec l'entrée « Redmine » (testée
 * sur serveur simulé) au catalogue de la version, « Nouvelle connexion » propose « Un outil » dès la première question
 * (G-connecteurs-7), et le formulaire d'un fichier ne parle que de fichiers. Parcours de bout en bout (UC-39) contre un Redmine simulé local : connexion, clé d'API
 * dans le coffre, test de connexion, analyse sur 2 pages, application confirmée, relance sans doublon, lecture seule.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { REDMINE_API_KEY, redmineIssues, startSimulatedRedmine } from '../helpers/simulated/rest-profiles/redmine';
import { ensureTestVault, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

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

test('parcours Redmine de bout en bout (UC-39)', async () => {
  const redmine = await startSimulatedRedmine();
  redmine.issues.push(...redmineIssues(120));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace sources');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Sources'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sources');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    await rubrique(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    // Un outil se choisit dès la première question : ni genre de fichier, ni emplacement à trouver ensuite.
    await page.getByRole('radio', { name: 'Un outil (GLPI, Jira…)', exact: true }).check();
    await expect(page.getByRole('heading', { name: 'Nouvelle connexion à un outil' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Emplacement du fichier' })).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Genre de connecteur' })).toHaveCount(0);
    // Création d'une source Redmine : adresse de l'instance, jeton, correspondances proposées d'office.
    await page.getByLabel('Nom de la connexion').fill('Demandes Redmine');
    // Le sous-formulaire de la source s'affiche, et l'aide de l'adresse vient du descripteur.
    await expect(page.getByText('Depuis un outil : Redmine : demandes')).toBeVisible();
    await expect(page.getByText('La lecture n’écrit jamais rien dans l’outil.')).toBeVisible();
    await page.getByLabel('Adresse de base de l’outil (API)').fill(redmine.url);
    await page.getByLabel('Authentification').selectOption('bearer');
    await page.getByLabel('Liaison non chiffrée (http) vers un autre poste acceptée').check().catch(() => undefined);
    // Correspondances proposées d'office : seules les colonnes que lit Redmine sont cochées, la première validation passe.
    await expect(page.getByLabel('Synchroniser « Titre »')).toBeChecked();
    await expect(page.getByLabel('Synchroniser « Description »')).not.toBeChecked();
    // « Statut » demande une correspondance de valeurs propre à l'outil : il n'est plus proposé d'office (D-50).
    await expect(page.getByLabel('Synchroniser « Statut »')).not.toBeChecked();
    // Coché sans correspondance de valeurs : l'écran l'explique avant toute synchronisation.
    await page.getByLabel('Synchroniser « Statut »').check();
    await expect(page.getByText('Pour synchroniser le statut, indiquez d’abord comment les valeurs de l’outil correspondent aux états du projet.')).toBeVisible();
    await page.getByLabel('Synchroniser « Statut »').uncheck();
    await expect(page.getByText(/Colonne du fichier|aucun réseau/i)).toHaveCount(0);
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Demandes Redmine »' })).toBeVisible();
    // Un outil seulement lu : aucune politique d'écriture à régler, le service la refuserait.
    await expect(page.getByText('Chaque lecture de l’outil est confirmée par vous.')).toBeVisible();
    await expect(page.getByText('Appliquer selon une politique')).toHaveCount(0);

    // Clé d'API dans le coffre du poste, puis test de connexion (un seul GET).
    await page.getByLabel('Jeton', { exact: true }).fill(REDMINE_API_KEY);
    await page.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
    await expect(page.getByText('Secret dans le coffre du poste')).toBeVisible();
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toBeVisible();
    expect(redmine.log.map((l) => l.method)).toEqual(['GET']);

    // Analyse (2 pages), application confirmée, relance sans doublon.
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    expect(await api<{ title: string }[]>(page, 'items.list', { projectId: project.id })).toHaveLength(120);
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.getByText('Rien à synchroniser').first()).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(120);
    expect(new Set(redmine.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(redmine.log.every((l) => l.headers['x-redmine-api-key'] === REDMINE_API_KEY && l.headers.authorization === undefined)).toBe(true);
  } finally {
    await app.close();
    await redmine.close();
  }
});

test('R-12 inversé : le formulaire d’un fichier ne propose pas d’outil, pour un tableur comme pour un agenda', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace sources');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Sources'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sources');
    await rubrique(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    const where = page.getByRole('group', { name: 'Emplacement du fichier' });
    await expect(page.getByRole('radio', { name: 'Tableur d’échange (CSV ou Excel)', exact: true })).toBeChecked();
    await expect(where.locator('label')).toHaveText(['Sur ce poste', 'Sur un serveur WebDAV (dont Nextcloud)']);
    await page.getByRole('radio', { name: 'Agenda (ICS)', exact: true }).check();
    await expect(where.locator('label')).toHaveText(['Sur ce poste', 'Sur un serveur WebDAV (dont Nextcloud)', 'Dans un agenda CalDAV']);
    await expect(page.getByText('Depuis un outil')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
