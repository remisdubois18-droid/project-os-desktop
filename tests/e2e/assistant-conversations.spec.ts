/**
 * Assistant IA, conversation gardée hors de l'écran, dans l'application assemblée et contre le serveur simulé (aucune clé
 * réelle, aucun réseau extérieur) : quitter la rubrique pendant une réponse lente puis revenir retrouve la question,
 * « Arrêter » et la réponse ; l'aperçu accepté vaut toujours ; une demande arrêtée rend sa question ; fermer l'Espace de
 * travail oublie tout. Rien n'est écrit dans le stockage de la page.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

const KEY = 'sk-ant-cle-simulee-e2e-conversations-0042';
const reply = (): string => JSON.stringify({ answer: 'Il reste à relancer le prestataire [A-1].', sources: ['A-1'] });

test('assistant IA : quitter l’écran pendant une réponse lente, revenir, « Arrêter » toujours là, réponse affichée', async () => {
  const server = await startSimulatedAssistantServer({ key: KEY, models: ['claude-opus-simule'], reply });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace IA');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace IA'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace IA');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le prestataire' });
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-assistant-ia' });
    const r = await api<{ config: { id: string; rev: number } }>(page, 'providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic });
    await api(page, 'providers.enable', { id: r.config.id, rev: r.config.rev, consent: true, assistants: ['project'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    const conv = page.locator('[data-project-assistant]');
    const ask = conv.getByLabel('Votre question');
    const send = conv.getByRole('button', { name: 'Envoyer', exact: true });
    const stop = conv.getByRole('button', { name: 'Arrêter', exact: true });
    const openTab = async () => {
      await rubrique(nav, 'Projets');
      await ouvrirProjet(page, 'Refonte intranet');
      await ongletProjet(page, 'Assistant IA', { exact: true });
    };
    const leaveAndReturn = async () => {
      await rubrique(nav, 'Services d’IA');
      await expect(conv).toHaveCount(0);
      await openTab();
    };

    // 1. Réponse lente : l'écran quitté puis retrouvé montre la question, « Arrêter », puis la réponse.
    await openTab();
    await ask.fill('Qui faut-il relancer ?');
    await send.click();
    server.set({ mode: 'delay', delayMs: 12_000 });
    await conv.locator('[data-pending-preview]').getByRole('button', { name: 'Envoyer à Claude' }).click();
    await expect.poll(() => chats().length).toBe(1);
    await leaveAndReturn();
    await expect(conv.locator('[data-turn-question]')).toContainText('Qui faut-il relancer ?');
    await expect(stop).toBeVisible();
    await shot(page, 'assistant-conversations-01-retour');
    await expect(conv.locator('[data-answer-current]')).toContainText('Il reste à relancer le prestataire', { timeout: 20_000 });
    await expect(stop).toHaveCount(0);
    await conv.getByText('Réponses gardées sur ce poste').click();
    await expect(conv.locator('[data-kept-answer]')).toHaveCount(1);

    // 2. L'aperçu accepté vaut toujours : la suite part directement ; « Arrêter » agit après un nouvel aller-retour.
    server.set({ mode: 'delay', delayMs: 60_000 });
    await ask.fill('Et ensuite ?');
    await send.click();
    await expect.poll(() => chats().length).toBe(2);
    await expect(conv.locator('[data-pending-preview]')).toHaveCount(0);
    await leaveAndReturn();
    await stop.click();
    await expect(conv.locator('[data-answer-failed]')).toContainText('Vous avez arrêté cette demande');
    await expect(ask).toHaveValue('Et ensuite ?');
    server.set({ mode: 'ok' });
    await shot(page, 'assistant-conversations-02-arret');

    // La rubrique « Assistant IA » rouvre sur le projet interrogé, avec sa conversation, pas sur « Tous mes projets ».
    await rubrique(nav, 'Assistant IA');
    await page.getByRole('radio', { name: 'Un projet' }).check();
    await expect(conv.locator('[data-turn]')).toHaveCount(2);
    await rubrique(nav, 'Services d’IA');
    await expect(conv).toHaveCount(0);
    await rubrique(nav, 'Assistant IA');
    await expect(page.getByRole('radio', { name: 'Un projet' })).toBeChecked();
    await expect(conv.locator('[data-turn]')).toHaveCount(2);

    // 3. Rien dans le stockage de la page ; fermer l'Espace de travail oublie la conversation.
    const stored = await page.evaluate(() => JSON.stringify([{ ...globalThis.localStorage }, { ...globalThis.sessionStorage }]));
    expect(stored).not.toContain('relancer');
    expect(stored).not.toContain('Et ensuite');
    await api(page, 'workspace.close');
    await expect(conv).toHaveCount(0);
    await api(page, 'workspace.open', { directory: join(s.workspaces, 'Espace IA'), password: 'essai-chiffrement' });
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace IA');
    await openTab();
    await expect(ask).toHaveValue('');
    await expect(conv.locator('[data-turn]')).toHaveCount(0);
  } finally {
    await app.close();
    await server.close();
  }
});
