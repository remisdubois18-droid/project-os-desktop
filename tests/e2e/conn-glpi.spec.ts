/**
 * Parcours GLPI de bout en bout (US-042, D-347) dans l'application assemblée, contre le GLPI simulé local
 * (`tests/helpers/simulated/rest-profiles/glpi.ts`) : choix du connecteur « GLPI : tickets d'un projet », numéro du projet
 * GLPI, adresse de GLPI, authentification « Clé d'accès personnelle » (la seule offerte), clé et jeton d'application saisis
 * dans deux champs masqués, test de connexion, analyse (aperçu), application confirmée, relance sans doublon. Tickets d'un
 * projet GLPI importés **sans fichier** ; chaque session ouverte est fermée ; la clé ne part qu'à l'ouverture et n'est
 * jamais affichée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { GLPI_APP_TOKEN, GLPI_USER_TOKEN, glpiTickets, startSimulatedGlpi } from '../helpers/simulated/rest-profiles/glpi';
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

test('parcours GLPI de bout en bout : tickets d’un projet par la clé d’accès (US-042)', async () => {
  const glpi = await startSimulatedGlpi();
  glpi.appToken = GLPI_APP_TOKEN;
  glpi.tickets.push(...glpiTickets(55, 1, 12, 1), ...glpiTickets(3, 200, 99, 1));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace GLPI');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'GLPI'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace GLPI');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Déploiement Wifi', methodKey: 'builtin.simple' });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Tickets GLPI');
    await page.getByLabel('Depuis un outil').click();
    await page.getByLabel('Connecteur', { exact: true }).selectOption({ label: 'GLPI : tickets d’un projet' });
    await page.getByLabel(/^Numéro du projet GLPI/).fill('12');
    await page.getByLabel('Adresse de base de l’outil (API)').fill(glpi.url);
    const auth = page.getByLabel('Authentification');
    await expect(auth.locator('option')).toHaveCount(1);
    await expect(auth.locator('option')).toHaveText('Clé d’accès personnelle (session ouverte à chaque lecture)');
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Titre');
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Tickets GLPI »' })).toBeVisible();

    const key = page.getByLabel('Clé d’accès personnelle (Jeton d’API)', { exact: true });
    const appToken = page.getByLabel(/^Jeton d’application/);
    await expect(key).toHaveAttribute('type', 'password');
    await expect(appToken).toHaveAttribute('type', 'password');
    await key.fill(` ${GLPI_USER_TOKEN} `);
    await appToken.fill(GLPI_APP_TOKEN);
    await page.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
    await expect(page.getByText('Secret dans le coffre du poste')).toBeVisible();
    expect(glpi.log).toHaveLength(0);

    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toBeVisible();
    await expect(page.getByText(/Session — Session ouverte avec la clé d’accès/)).toBeVisible();

    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeVisible();
    expect(await api<unknown[]>(page, 'items.list', { projectId: project.id })).toHaveLength(0);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    const list = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(list).toHaveLength(55);
    expect(list.map((i) => i.title)).toContain('Ticket 55');
    expect(list.map((i) => i.title)).not.toContain('Ticket 200');
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.getByText('Rien à synchroniser').first()).toBeVisible();

    // Sessions toutes fermées ; GET seulement ; clé seulement à l'ouverture ; jeton d'application partout.
    expect(glpi.openSessions.size).toBe(0);
    expect(new Set(glpi.log.map((l) => l.method))).toEqual(new Set(['GET']));
    for (const l of glpi.log) {
      expect(l.path).not.toContain(GLPI_USER_TOKEN);
      expect(l.headers['app-token']).toBe(GLPI_APP_TOKEN);
      if (!l.path.includes('/initSession/')) expect(l.headers.authorization).toBeUndefined();
    }
    const shown = await page.locator('body').innerText();
    expect(shown.includes(GLPI_USER_TOKEN) || shown.includes(GLPI_APP_TOKEN)).toBe(false);
    const summaries = JSON.stringify(await api<unknown[]>(page, 'connectors.list', { projectId: project.id }));
    expect(summaries.includes(GLPI_USER_TOKEN) || summaries.includes(GLPI_APP_TOKEN)).toBe(false);
  } finally {
    await app.close();
    await glpi.close();
  }
});
