/**
 * Audit du 18/12/2026, RES-02 (chantier S4), dans l'application assemblée : « Une IA installée sur ce poste » quand le
 * logiciel du poste (Ollama) propose un modèle calculé en ligne. Le serveur simulé joue Ollama sur 127.0.0.1 et liste
 * un modèle de ce poste et deux modèles « cloud ». Attendu à l'écran : la liste dit quels modèles sont en ligne ; un
 * modèle en ligne choisi est annoncé hors du poste (bandeau, accord), un modèle de ce poste garde « ce poste ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('IA de ce poste : un modèle « cloud » d’Ollama est annoncé hors du poste, un modèle téléchargé reste sur le poste', async () => {
  const server = await startSimulatedAssistantServer({ key: null, models: ['llama3.2', 'gpt-oss:120b-cloud', 'gemma4:cloud'] });
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace IA');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace IA'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace IA');
    // Connexion Ollama posée sur le serveur simulé de ce poste (l'adresse proposée, localhost:11434, n'y répond pas).
    await api(page, 'providers.create', { providerId: 'ollama', baseUrl: server.base.openai });

    await rubrique(page.getByRole('navigation', { name: 'Navigation de l’espace' }), 'Assistant IA');
    const ways = page.locator('[data-assistant-ways]');
    await expect(ways.getByLabel(/Une IA installée sur ce poste/)).toBeVisible();
    await expect(ways).toContainText('Rien ne quitte le poste si le modèle y tourne.');
    await ways.getByLabel(/Une IA installée sur ce poste/).check();
    const local = page.locator('[data-local-ai-setup]');
    await expect(local).toContainText('Certains modèles d’Ollama passent par Internet');
    await local.getByRole('button', { name: 'Détecter' }).click();
    const model = local.getByLabel('Modèle', { exact: true });
    await expect(model.locator('option')).toHaveText([
      'Choisissez un modèle',
      'gemma4:cloud — en ligne, les données quittent le poste',
      'gpt-oss:120b-cloud — en ligne, les données quittent le poste',
      'llama3.2',
    ]);

    // Modèle en ligne : bandeau, titre et phrase d'accord disent que les données partent.
    await model.selectOption('gemma4:cloud');
    await expect(local.locator('[data-online-model]')).toContainText('vos données quittent le poste, après masquage des noms de personnes');
    const consent = local.locator('[data-claude-consent]');
    await expect(consent).toContainText('Ce qui peut partir chez le service en ligne de ce modèle');
    await expect(consent).toContainText('partent chez le service en ligne du modèle « gemma4:cloud », hors de ce poste, après masquage des noms de personnes');
    await shot(page, 'res02-01-modele-en-ligne');
    let cfg = (await api<{ providerId: string; sendsOutside: boolean; destination: string }[]>(page, 'providers.list', {})).find((c) => c.providerId === 'ollama')!;
    expect(cfg.sendsOutside).toBe(true);
    expect(cfg.destination).toMatch(/^hors du poste : modèle en ligne/);

    // Modèle téléchargé : plus de bandeau, l'accord parle de l'IA de ce poste.
    await model.selectOption('llama3.2');
    await expect(local.locator('[data-online-model]')).toHaveCount(0);
    await expect(consent).toContainText('Ce que l’IA de ce poste pourra lire');
    await expect(consent).toContainText('rien ne quitte le poste si ce programme fait lui-même le calcul');
    await shot(page, 'res02-02-modele-du-poste');
    cfg = (await api<{ providerId: string; sendsOutside: boolean; destination: string }[]>(page, 'providers.list', {})).find((c) => c.providerId === 'ollama')!;
    expect(cfg.sendsOutside).toBe(false);
    expect(cfg.destination).toMatch(/^ce poste \(/);
  } finally {
    await app.close();
    await server.close();
  }
});
