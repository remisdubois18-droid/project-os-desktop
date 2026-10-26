/**
 * Essai R-12 de CF1a, inversé par CONN-S2b (fiche `connecteurs-familles` §3.2, point 11) : avec l'entrée « Redmine » (testée
 * sur serveur simulé) au catalogue de la version, le formulaire « Nouvelle connexion » propose « Depuis un outil » pour un
 * tableur, jamais pour un agenda. Parcours de bout en bout (UC-39) contre un Redmine simulé local : connexion, clé d'API
 * dans le coffre, test de connexion, analyse sur 2 pages, application confirmée, relance sans doublon, lecture seule.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { REDMINE_API_KEY, redmineIssues, startSimulatedRedmine } from '../helpers/simulated/rest-profiles/redmine';
import { ensureTestVault, launch, sandbox } from './app';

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
    await page.getByLabel('Nom de l’espace').fill('Espace sources');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Sources'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sources');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    const where = page.getByRole('group', { name: 'Emplacement du fichier' });
    // Tableur (genre par défaut) : les emplacements d'avant, plus « Depuis un outil ».
    await expect(page.getByRole('radio', { name: 'Tableur d’échange (CSV ou Excel)', exact: true })).toBeChecked();
    await expect(where.locator('label')).toHaveText(['Sur ce poste', 'Sur un serveur WebDAV (dont Nextcloud)', 'Depuis un outil']);
    // Création d'une source Redmine : adresse de l'instance, jeton, correspondances proposées d'office.
    await page.getByLabel('Nom de la connexion').fill('Demandes Redmine');
    await page.getByLabel('Depuis un outil').click();
    // Le sous-formulaire de la source s'affiche ; l'état coché du bouton n'est pas vérifié (ConnectionForm.tsx:277, demande au coordinateur).
    await expect(page.getByText('Depuis un outil : Redmine : demandes')).toBeVisible();
    await expect(page.getByText('Lecture seule : rien n’est jamais écrit dans l’outil.')).toBeVisible();
    await page.getByLabel('Adresse de base de l’outil (API)').fill(redmine.url);
    // Redmine n'a aucun paramètre obligatoire : le sous-formulaire n'enregistre les valeurs de la source qu'à la première saisie
    // (RestSourceForm.tsx, demande au coordinateur) ; on touche donc un filtre facultatif, puis on le vide.
    await page.getByLabel('Projet Redmine (identifiant) (filtre facultatif)').fill('x');
    await page.getByLabel('Projet Redmine (identifiant) (filtre facultatif)').fill('');
    await page.getByLabel('Authentification').selectOption('bearer');
    await page.getByLabel('Liaison non chiffrée (http) vers un autre poste acceptée').check().catch(() => undefined);
    for (const label of ['Description', 'Début', 'Échéance', 'Priorité', 'Responsable', 'Statut']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Demandes Redmine »' })).toBeVisible();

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

test('R-12 inversé (agenda) : jamais « Depuis un outil » pour un agenda', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace sources');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Sources'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sources');
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    const where = page.getByRole('group', { name: 'Emplacement du fichier' });
    await expect(where.locator('label')).toHaveText(['Sur ce poste', 'Sur un serveur WebDAV (dont Nextcloud)', 'Depuis un outil']);
    await page.getByRole('radio', { name: 'Agenda (ICS)', exact: true }).check();
    await expect(where.locator('label')).toHaveText(['Sur ce poste', 'Sur un serveur WebDAV (dont Nextcloud)', 'Dans un agenda CalDAV']);
    await expect(page.getByText('Depuis un outil')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
