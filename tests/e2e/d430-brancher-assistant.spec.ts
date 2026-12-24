/**
 * D-430, dans l'application assemblée : « Brancher l'assistant avec » — compte Claude par un **faux Claude Code**
 * (`tests/fixtures/d430/faux-claude.mjs`, désigné par `POS_CLAUDE_CODE_PROGRAM`) et compte ChatGPT par le service de
 * connexion simulé (`POS_CHATGPT_AUTH_BASE`) et le serveur simulé de l'API Responses (`POS_CHATGPT_API_BASE`). Aucun compte réel, aucun réseau
 * extérieur ; la compatibilité avec les vrais services n'est pas vérifiée ici.
 */
import { expect, test, type Page } from '@playwright/test';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { startSimulatedSiwc } from '../fixtures/d430/simulated-siwc';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { browserSeen, stubBrowser } from './helpers/navigateur-m365';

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

function fauxClaude(): string {
  const fake = resolve(__dirname, '../fixtures/d430/faux-claude.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'pos-faux-claude-'));
  if (process.platform === 'win32') {
    const p = join(dir, 'claude.cmd');
    writeFileSync(p, `@"${process.execPath}" "${fake}" %*\r\n`);
    return p;
  }
  const p = join(dir, 'claude');
  writeFileSync(p, `#!/bin/sh\nexec "${process.execPath}" "${fake}" "$@"\n`);
  chmodSync(p, 0o755);
  return p;
}

// POS_CLAUDE_CODE_PROGRAM, POS_CHATGPT_AUTH_BASE et POS_CHATGPT_API_BASE sont ignorés par l'application installée
// (claude-code-runner.ts, chatgpt-account.ts) : le faux Claude Code et les services simulés n'y sont pas joignables.
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : faux Claude Code et services ChatGPT simulés ignorés (aiguillages réservés aux sources) ; parcours joué sur les sources');

test('brancher l’assistant sur le compte Claude (Claude Code du poste) puis sur le compte ChatGPT', async () => {
  const siwc = await startSimulatedSiwc();
  const server = await startSimulatedAssistantServer({ key: null, accountModels: true });
  const s = sandbox();
  const { app, page } = await launch(s, { env: { POS_CLAUDE_CODE_PROGRAM: fauxClaude(), POS_CHATGPT_AUTH_BASE: siwc.base, POS_CHATGPT_API_BASE: server.base.openai, FAUX_CLAUDE_ETAT: 'connecte' } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace IA');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace IA'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace IA');
    await api(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    // Poste d'essai sans trousseau du système : coffre applicatif pour les jetons du compte ChatGPT.
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-assistant-ia' });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Assistant IA');
    const ways = page.locator('[data-assistant-ways]');
    await expect(ways.getByRole('radio')).toHaveCount(4);
    await shot(page, 'd430-01-facons');

    // 1. Compte Claude : Claude Code vérifié, accord, assistant prêt.
    await ways.getByLabel(/Mon compte Claude/).check();
    const claude = page.locator('[data-claude-account-setup]');
    await expect(claude.locator('[data-claude-code-steps]')).toContainText('Claude Code');
    await claude.getByRole('button', { name: 'Vérifier Claude Code' }).click();
    await expect(claude.locator('[data-claude-test="ok"]')).toContainText('connecté avec votre compte Claude');
    const consent = claude.locator('[data-claude-consent]');
    await expect(consent).toContainText('Ce qui peut partir chez Anthropic');
    await consent.getByLabel(/J’accepte que mes questions/).check();
    await consent.getByRole('button', { name: 'Activer l’assistant' }).click();
    await expect(claude.locator('[data-claude-state="success"]')).toContainText('Claude par votre compte');
    await shot(page, 'd430-02-compte-claude');

    // 2. Compte ChatGPT : la page d'OpenAI (simulée) s'ouvre ; retour, modèles lus, un modèle proposé et essayé.
    await api(page, 'providers.create', { providerId: 'chatgpt-account', label: 'ChatGPT (mon compte)', baseUrl: server.base.openai });
    await stubBrowser(app);
    await ways.getByLabel(/Mon compte ChatGPT/).check();
    const gpt = page.locator('[data-chatgpt-setup]');
    await gpt.getByRole('button', { name: 'Continuer avec ChatGPT' }).click();
    await expect(gpt.locator('[data-chatgpt-pending]')).toContainText('ouverte dans votre navigateur');
    const seen = await browserSeen(app);
    expect(seen.opened).toHaveLength(1);
    server.set({ key: `jeton-acces-${2}` });
    expect((await siwc.approve(seen.opened[0]!)).status).toBe(200);
    await expect(gpt.locator('[data-chatgpt-account]')).toContainText('camille@example.test');
    const model = gpt.getByLabel('Modèle');
    await expect(model.locator('option')).toHaveText(['MODELE-SIMULE-A', 'MODELE-SIMULE-B']);
    await expect(model).toHaveValue('modele-simule-a');
    await expect(gpt.locator('[data-claude-consent]')).toContainText('Ce qui peut partir chez OpenAI');
    await shot(page, 'd430-03-compte-chatgpt');
    const cfg = (await api<{ providerId: string; lastTest: { ok: boolean } | null }[]>(page, 'providers.list', {})).find((c) => c.providerId === 'chatgpt-account')!;
    expect(cfg.lastTest?.ok).toBe(true);
    expect(server.requests.some((r) => r.path === '/openai/v1/responses')).toBe(true);
  } finally {
    await app.close();
    await server.close();
    await siwc.close();
  }
});
