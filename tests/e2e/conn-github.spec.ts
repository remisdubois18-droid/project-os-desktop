/**
 * Parcours GitHub de bout en bout (CF-FINALISATION T3, UC-39, cible D-39) contre le serveur GitHub simulé local
 * (`tests/helpers/simulated/rest-profiles/github.ts`), servi **sous `/api/v3`** comme GitHub Enterprise Server : choix du
 * connecteur « GitHub : tickets d'un dépôt », propriétaire et dépôt exigés, racine de l'API, jeton au coffre, test de
 * connexion, analyse (2 pages, la seconde sous la forme `…/repositories/<id>/issues`), application confirmée, relance sans
 * doublon ; les demandes de fusion ne deviennent jamais des tâches ; lecture seule (GET seulement, jeton dans
 * `Authorization` seulement, jamais dans l'adresse). Aucun appel à github.com.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { GITHUB_OWNER, GITHUB_REPO, GITHUB_REPO_ID, GITHUB_TOKEN, githubIssues, startSimulatedGithub } from '../helpers/simulated/rest-profiles/github';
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

test('parcours GitHub Enterprise Server de bout en bout (UC-39)', async () => {
  const github = await startSimulatedGithub({ enterprise: true });
  // 110 tickets et 20 demandes de fusion mêlés : 130 enregistrements, deux pages de 100.
  github.issues.push(...githubIssues(50), ...githubIssues(20, 51, { pr: true }), ...githubIssues(60, 71));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace GitHub');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'GitHub'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace GitHub');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Tickets GitHub');
    await page.getByLabel('Depuis un outil').click();
    await page.getByLabel('Connecteur', { exact: true }).selectOption({ label: 'GitHub : tickets d’un dépôt' });
    await expect(page.getByText('Depuis un outil : GitHub : tickets d’un dépôt')).toBeVisible();
    await expect(page.getByText('Lecture seule : rien n’est jamais écrit dans l’outil.')).toBeVisible();
    // L'aide de l'adresse vient du descripteur : racine de l'API, « /api/v3 » pour Enterprise Server.
    await expect(page.getByText(/https:\/\/votre-instance\/api\/v3 pour GitHub Enterprise Server/)).toBeVisible();
    const owner = page.getByLabel('Propriétaire du dépôt (compte ou organisation)');
    const repo = page.getByLabel('Nom du dépôt');
    await expect(owner).toHaveAttribute('required', '');
    await expect(repo).toHaveAttribute('required', '');
    await page.getByLabel('Adresse de base de l’outil (API)').fill(github.apiUrl);
    // Le descripteur n'offre que le jeton (Bearer).
    await expect(page.getByLabel('Authentification').locator('option')).toHaveCount(1);
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
    // Sans dépôt, la connexion ne se crée pas : aucune connexion, aucune requête.
    await owner.fill(GITHUB_OWNER);
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Tickets GitHub »' })).toHaveCount(0);
    expect(await api<unknown[]>(page, 'connectors.list', { projectId: project.id })).toHaveLength(0);
    expect(github.log).toHaveLength(0);
    await repo.fill(GITHUB_REPO);
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Tickets GitHub »' })).toBeVisible();

    // Jeton dans le coffre du poste, puis test de connexion (un seul GET).
    await page.getByLabel('Jeton', { exact: true }).fill(GITHUB_TOKEN);
    await page.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
    await expect(page.getByText('Secret dans le coffre du poste')).toBeVisible();
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toBeVisible();
    expect(github.log.map((l) => l.method)).toEqual(['GET']);

    // Aperçu (2 pages), rien d'écrit avant l'accord ; application confirmée ; relance sans doublon.
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(0);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    const list = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(list).toHaveLength(110);
    expect(list.some((i) => i.title.startsWith('Demande de fusion'))).toBe(false);
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.getByText('Rien à synchroniser').first()).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(110);

    // Journal du serveur : GET seulement, sous /api/v3 une seule fois ; page 2 par l'adresse du `Link` ; jeton dans
    // Authorization seulement.
    expect(new Set(github.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(github.log.every((l) => l.path.startsWith('/api/v3/') && !l.path.includes('/api/v3/api/v3'))).toBe(true);
    expect(github.log.some((l) => l.path.startsWith(`/api/v3/repositories/${GITHUB_REPO_ID}/issues?`) && new URL(l.path, 'http://x').searchParams.get('page') === '2')).toBe(true);
    expect(github.log.every((l) => l.headers.authorization === `Bearer ${GITHUB_TOKEN}` && !l.path.includes(GITHUB_TOKEN))).toBe(true);
  } finally {
    await app.close();
    await github.close();
  }
});
