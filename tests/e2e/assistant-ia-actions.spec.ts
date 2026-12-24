/**
 * D-324 (chantier ASSISTANT-IA-ACTIONS), dans l'application assemblée, contre le serveur simulé du protocole Anthropic
 * (aucune clé réelle, aucun réseau extérieur ; la compatibilité avec le service réel d'Anthropic n'est pas vérifiée ici) :
 * l'assistant propose des changements dans la conversation ; rien n'est appliqué avant « Accepter » ; accepter crée
 * l'action ou change l'état, rejeter ne change rien.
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

const KEY = 'sk-ant-cle-simulee-e2e-actions-0042';
const reply = (): string =>
  JSON.stringify({
    answer: 'Je propose de passer [A-1] en cours, de préparer le comité et de noter une décision.',
    sources: ['A-1'],
    changements: [
      { nature: 'etat', reference: 'A-1', etat: 'En cours', pourquoi: 'La relance est commencée' },
      { nature: 'creer', type: 'Action', titre: 'Préparer le comité de pilotage', echeance: '2027-01-15', pourquoi: 'Comité dans un mois' },
      { nature: 'creer', type: 'Décision', titre: 'Retenir la solution B', pourquoi: 'Moins chère' },
    ],
  });

test('assistant IA : changements proposés dans la conversation, validés un par un', async () => {
  const server = await startSimulatedAssistantServer({ key: KEY, models: ['claude-opus-simule'], reply });
  const s = sandbox();
  const { app, page } = await launch(s);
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
    const action = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le prestataire' });
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-assistant-ia' });
    const r = await api<{ config: { id: string; rev: number } }>(page, 'providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic });
    await api(page, 'providers.enable', { id: r.config.id, rev: r.config.rev, consent: true, assistants: ['project', 'administration', 'meeting-actions', 'meeting-summary'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const conv = page.locator('[data-project-assistant]');
    await conv.getByRole('button', { name: 'Proposer les prochaines actions' }).click();
    await conv.locator('[data-pending-preview]').getByRole('button', { name: 'Envoyer à Claude' }).click();

    const proposals = conv.locator('[data-turn-proposals]');
    await expect(proposals.getByTestId('proposal')).toHaveCount(3);
    await expect(proposals).toContainText('rien n’est appliqué sans vous');
    await expect(proposals.getByTestId('proposal-transition')).toContainText('À faire');
    await expect(proposals.getByTestId('proposal-reason').first()).toContainText('La relance est commencée');
    // Rien n'est appliqué avant la validation.
    expect((await api<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title)).toEqual(['Relancer le prestataire']);
    await shot(page, 'assistant-ia-actions-01-propositions');

    // Accepter le changement d'état, puis la nouvelle action ; rejeter la décision.
    await proposals.getByRole('button', { name: /^Accepter la proposition — A-1/ }).click();
    await expect.poll(async () => (await api<{ state: string }>(page, 'items.get', { id: action.id })).state).toBe('en_cours');
    await proposals.getByRole('button', { name: 'Accepter la proposition — Préparer le comité de pilotage' }).click();
    await proposals.getByRole('button', { name: 'Rejeter la proposition — Retenir la solution B' }).click();
    await expect(proposals.locator('[data-status="pending"]')).toHaveCount(0);
    await expect(proposals.locator('[data-status="accepted"]')).toHaveCount(2);
    await expect(proposals.locator('[data-status="rejected"]')).toHaveCount(1);
    const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
    expect(items.map((i) => i.title).sort()).toEqual(['Préparer le comité de pilotage', 'Relancer le prestataire']);
    expect(items.find((i) => i.title === 'Préparer le comité de pilotage')!.fields.echeance).toBe('2027-01-15');
    await shot(page, 'assistant-ia-actions-02-validees');
  } finally {
    await app.close();
    await server.close();
  }
});
