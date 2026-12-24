/**
 * D-585 — GLPI 11 par sa page de connexion, à l'écran, dans l'application assemblée, contre un GLPI simulé local (aucun
 * GLPI réel). Parcours : choix du connecteur → identifiant et secret du client → page de GLPI → test → analyse →
 * application → déconnexion.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { GLPI_CLIENT, GLPI_CLIENT_SECRET, startSimulatedGlpi11 } from '../helpers/simulated/rest-profiles/glpi11';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { browserSeen, stubBrowser } from './helpers/navigateur-m365';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} → ${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('GLPI 11 : connexion par la page de GLPI, puis tickets du projet repris', async () => {
  const glpi = await startSimulatedGlpi11();
  glpi.tickets.push({ id: 41, name: 'Borne Wi-Fi en panne', status: 2, projects: [12] }, { id: 42, name: 'Ticket d’un autre projet', status: 2, projects: [99] });
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace GLPI');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'GLPI'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace GLPI');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Déploiement Wi-Fi', methodKey: 'builtin.simple' });
    await stubBrowser(app);

    // 1. Connexion créée avec l'identifiant du client.
    await rubrique(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    await page.getByLabel('Nom de la connexion').fill('Tickets GLPI');
    await page.getByLabel('Depuis un outil').click();
    await page.getByLabel('Connecteur', { exact: true }).selectOption({ label: 'GLPI 11 : tickets d’un projet, par sa page de connexion' });
    await page.getByLabel(/^Numéro du projet GLPI/).fill('12');
    await page.getByLabel('Adresse de base de l’outil (API)').fill(glpi.url);
    await page.getByLabel(/^Identifiant du client/).fill(GLPI_CLIENT);
    await shot(page, 'd585-01-creation', { hideNotifications: true });
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Tickets GLPI »' })).toBeVisible();

    // 2. Secret du client, puis page de GLPI dans le navigateur.
    const login = page.locator('[data-tool-login]');
    await expect(login).toContainText('http://127.0.0.1/project-os');
    await expect(login.getByRole('button', { name: 'Se connecter à l’outil' })).toBeDisabled();
    const secret = page.getByLabel(/^Secret du client/);
    await expect(secret).toHaveAttribute('type', 'password');
    await secret.fill(GLPI_CLIENT_SECRET);
    await page.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
    await login.getByRole('button', { name: 'Se connecter à l’outil' }).click();
    await expect(page.locator('[data-tool-login="pending"]')).toBeVisible();
    await shot(page, 'd585-02-connexion', { hideNotifications: true });
    expect((await glpi.approve((await browserSeen(app)).opened[0]!)).status).toBe(200);
    await expect(page.locator('[data-tool-login="connected"]')).toBeVisible({ timeout: 15_000 });

    // 3. Test, analyse, application : le ticket du projet seulement.
    await page.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(page.locator('[data-remote-test="ok"]')).toBeVisible();
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByText('Borne Wi-Fi en panne').first()).toBeVisible();
    await shot(page, 'd585-03-analyse', { hideNotifications: true });
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect
      .poll(async () => (await api<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title).filter((t) => t.includes('Wi-Fi') || t.includes('autre projet')))
      .toEqual(['Borne Wi-Fi en panne']);
    const text = await page.locator('body').innerText();
    for (const v of [GLPI_CLIENT_SECRET, ...glpi.issued]) expect(text).not.toContain(v);

    // 4. Déconnexion : plus rien n'est lu.
    await login.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page.locator('[data-tool-login="disconnected"]')).toBeVisible();
  } finally {
    await app.close();
    await glpi.close();
  }
});
