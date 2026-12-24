/**
 * D-354 (US-049) dans l'application assemblée, contre le serveur simulé du protocole Anthropic (aucune clé réelle, aucun
 * réseau extérieur ; la compatibilité avec le service réel n'est pas vérifiée ici) :
 * - rubrique « Assistant IA », « Tous mes projets » choisi par défaut : aperçu à la première question (projets en cours,
 *   éléments à surveiller, éléments trouvés), réponse citée, source qui ouvre l'élément dans son projet ;
 * - connexion activée avant D-354 (accord sans « Tous les projets ») : l'accord est demandé, puis la conversation s'ouvre.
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

const KEY = 'sk-ant-cle-simulee-e2e-d354';
/** Réponse simulée : cite la première ligne trouvée qui parle des switchs, et le projet de la fibre. */
const reply = (text: string): string => {
  const found = /\[(T-\d+)\][^\n]*Commander les switchs/.exec(text)?.[1];
  const project = /\[(P-\d+)\] Projet : Déploiement fibre écoles/.exec(text)?.[1];
  if (!found || !project) return JSON.stringify({ answer: 'Je ne sais pas.', sources: [] });
  return JSON.stringify({ answer: `Le bon de commande des switchs reste à signer [${found}] dans le projet de la fibre [${project}].`, sources: [found, project] });
};

test('assistant « Tous mes projets » : aperçu, réponse citée, source ouverte dans son projet, accord étendu', async () => {
  const server = await startSimulatedAssistantServer({ key: KEY, models: ['claude-opus-simule-2'], reply });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace portefeuille');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace portefeuille'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace portefeuille');
    const intranet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const fibre = await api<{ id: string }>(page, 'projects.create', { name: 'Déploiement fibre écoles', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: intranet.id, typeKey: 'action', title: 'Relancer le prestataire pour la maquette' });
    await api(page, 'items.create', { projectId: fibre.id, typeKey: 'action', title: 'Commander les switchs', fields: { description: 'Bon de commande à signer par la direction.' } });
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-assistant-ia' });
    await api(page, 'providers.create', { providerId: 'anthropic', label: 'Claude', baseUrl: server.base.anthropic });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Assistant IA');
    const setup = page.locator('[data-key-setup]');
    await setup.getByLabel('Clé API Anthropic').fill(KEY);
    await setup.getByRole('button', { name: 'Vérifier la clé' }).click();
    await expect(setup.locator('[data-claude-test="ok"]')).toBeVisible();
    const consent = setup.locator('[data-claude-consent]');
    await consent.getByLabel(/J’accepte que mes questions/).check();
    await consent.getByRole('button', { name: 'Activer l’assistant' }).click();
    await expect(setup.locator('[data-claude-state="success"]')).toContainText('Assistant prêt');

    // « Tous mes projets » par défaut ; première question : aperçu, rien ne part avant la confirmation.
    await expect(page.locator('[data-assistant-scope]').getByLabel('Tous mes projets')).toBeChecked();
    const conv = page.locator('[data-portfolio-assistant]');
    await conv.getByLabel('Votre question').fill('Qui doit signer le bon de commande ?');
    await conv.getByRole('button', { name: 'Envoyer', exact: true }).click();
    const pending = conv.locator('[data-pending-preview]');
    await expect(pending.locator('[data-ask-preview]')).toContainText('Projets en cours : 2');
    await expect(pending.locator('[data-ask-preview]')).toContainText('Éléments trouvés pour la question');
    expect(chats()).toHaveLength(0);
    await shot(page, 'd354-01-apercu');
    await pending.getByRole('button', { name: 'Envoyer à Claude' }).click();
    const current = conv.locator('[data-answer-current]');
    await expect(current).toContainText('Le bon de commande des switchs reste à signer');
    await expect(current.locator('[data-source^="T-"]')).toContainText('Déploiement fibre écoles · A-1 Commander les switchs — vérifiée');
    await expect(current.locator('[data-source^="P-"]')).toContainText('Déploiement fibre écoles — vérifiée');
    // La question, qui n'a pas de projet, est aussitôt dans les envois de la rubrique (UC-41).
    await expect(page.getByRole('region', { name: 'Envois de « Tous mes projets »' }).locator('tbody tr')).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Envois de « Tous mes projets »' })).toContainText('Question sur tous les projets');
    expect(chats()).toHaveLength(1);
    await shot(page, 'd354-02-reponse');

    // La source ouvre l'élément dans son projet.
    await current.locator('[data-source^="T-"]').getByRole('button', { name: /^Voir T-/ }).click();
    await expect(page.locator('.modal-backdrop')).toContainText('Commander les switchs');
    await shot(page, 'd354-03-source-ouverte');
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal-backdrop')).toHaveCount(0);

    // Connexion dont l'accord ne nomme pas « Tous les projets » (activée avant D-354) : accord demandé, puis conversation.
    const cfg = (await api<{ id: string; rev: number; providerId: string }[]>(page, 'providers.list', {})).find((c) => c.providerId === 'anthropic')!;
    await api(page, 'providers.enable', { id: cfg.id, rev: cfg.rev, consent: true, assistants: ['project'] });
    await rubrique(nav, 'Assistant IA');
    const extend = page.locator('[data-portfolio-consent]');
    await expect(extend).toContainText('ne couvre pas encore');
    await expect(extend.getByRole('button', { name: 'Donner l’accord' })).toBeDisabled();
    await extend.getByRole('checkbox').check();
    await extend.getByRole('button', { name: 'Donner l’accord' }).click();
    await expect(page.locator('[data-portfolio-assistant]')).toBeVisible();
    expect(JSON.stringify(server.requests.map((r) => r.body))).not.toContain(KEY);
  } finally {
    await app.close();
    await server.close();
  }
});
