/**
 * Parcours Jira Cloud de bout en bout (fiche CONN-JT, UC-39) contre le site Jira simulé local
 * (`tests/fixtures/conn-jt/jira-server.ts`) : choix du connecteur « Jira Cloud : tickets d'un projet », **projet Jira exigé**
 * (CONN-JT2 : sans lui, la connexion ne se crée pas), adresse du site, identifiant (adresse électronique) et jeton d'API au
 * coffre, test de connexion, analyse (aperçu, 2 pages), application confirmée, relance sans doublon ; lecture seule (GET
 * seulement, Basic, jeton jamais dans l'adresse) ; les tickets d'un autre projet ne sont pas lus.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { JIRA_EMAIL, JIRA_TOKEN, jiraIssues, startSimulatedJira } from '../fixtures/conn-jt/jira-server';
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

test('parcours Jira Cloud de bout en bout (UC-39)', async () => {
  const jira = await startSimulatedJira();
  jira.issues.push(...jiraIssues(120), ...jiraIssues(4, 1, undefined, 'AUTRE'));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace Jira');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Jira'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Jira');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Tickets Jira');
    await page.getByLabel('Depuis un outil').click();
    // Choix du connecteur parmi les descripteurs fournis.
    await page.getByLabel('Connecteur', { exact: true }).selectOption({ label: 'Jira Cloud : tickets d’un projet' });
    await expect(page.getByText('Depuis un outil : Jira Cloud : tickets d’un projet')).toBeVisible();
    await expect(page.getByText('Lecture seule : rien n’est jamais écrit dans l’outil.')).toBeVisible();
    // Projet exigé (CONN-JT2) : champ obligatoire, plus de requête libre qui lirait tout le site.
    const projet = page.getByLabel('Projet Jira (clé, par exemple ABC)');
    await expect(projet).toHaveAttribute('required', '');
    await expect(page.getByLabel(/Requête JQL/)).toHaveCount(0);
    await page.getByLabel('Adresse de base de l’outil (API)').fill(jira.url);
    // Le descripteur n'offre que Basic : identifiant = adresse électronique, jeton d'API saisi après la création.
    await expect(page.getByLabel('Authentification').locator('option')).toHaveCount(1);
    await page.getByLabel('Identifiant', { exact: true }).fill(JIRA_EMAIL);
    // Le site simulé est sur ce poste (`http://127.0.0.1`) : la liaison locale en http est admise sans case à cocher, et le
    // formulaire ne la montre pas (`remoteInsecure` de `ConnectionForm.tsx`). Ancienne étape `.check().catch(() => undefined)`
    // retirée (relance 1, m5) : elle ne cochait rien et avalait l'échec.
    await expect(page.getByLabel('Liaison non chiffrée (http) vers un autre poste acceptée')).toHaveCount(0);
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
    // Les priorités du site (« Moyenne ») ne sont pas des valeurs de la méthode (Basse, Normale, Haute) : la colonne s'appelle
    // « Priorité Jira » et n'est pas reliée d'office (relance 1, I2) ; rien n'est décoché à la main.
    await expect(page.getByLabel('Synchroniser « Priorité »')).not.toBeChecked();
    await expect(page.getByLabel('Synchroniser « Responsable »')).toBeChecked();
    await expect(page.getByLabel('Synchroniser « Échéance »')).toBeChecked();
    // Sans projet, la connexion ne se crée pas (le champ obligatoire retient le formulaire) : aucune connexion, aucune requête.
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Tickets Jira »' })).toHaveCount(0);
    expect(await api<unknown[]>(page, 'connectors.list', { projectId: project.id })).toHaveLength(0);
    expect(jira.log).toHaveLength(0);
    await projet.fill('INTRA');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Tickets Jira »' })).toBeVisible();

    // Jeton d'API dans le coffre du poste, puis test de connexion (un seul GET).
    await page.getByLabel('Jeton d’accès ou clé d’API', { exact: true }).fill(JIRA_TOKEN);
    await page.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
    await expect(page.getByText('Secret dans le coffre du poste')).toBeVisible();
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toBeVisible();
    expect(jira.log.map((l) => l.method)).toEqual(['GET']);

    // Aperçu (analyse sur 2 pages), rien d'écrit avant l'accord ; application confirmée ; relance sans doublon.
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(0);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    const list = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(list).toHaveLength(120);
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.getByText('Rien à synchroniser').first()).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(120);
    expect(new Set(jira.log.map((l) => l.method))).toEqual(new Set(['GET']));
    const basic = `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`, 'utf8').toString('base64')}`;
    expect(jira.log.every((l) => l.headers.authorization === basic && !l.path.includes(JIRA_TOKEN))).toBe(true);
    expect(jira.log.every((l) => new URL(l.path, 'http://x').searchParams.get('jql') === 'project = "INTRA" ORDER BY created ASC')).toBe(true);
    expect(jira.log.some((l) => new URL(l.path, 'http://x').searchParams.get('nextPageToken') === 'p100')).toBe(true);
  } finally {
    await app.close();
    await jira.close();
  }
});
