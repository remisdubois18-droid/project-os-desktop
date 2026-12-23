/**
 * US-043 (D-346), dans l'application assemblée, contre le serveur simulé du protocole Anthropic (aucune clé réelle,
 * aucun réseau extérieur) : rubrique « Assistant IA » → « Vérifier les réponses » ; contrôles affichés un à un,
 * connexion indiquée « vérifiée sur ce poste » (serveur simulé local) dans « Services d’IA » ; aucune donnée de l'espace envoyée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { QUESTION_CHANGE, QUESTION_SOURCED } from '../../src/backend/modules/providers/verification';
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

const KEY = 'sk-ant-cle-simulee-e2e-0346';
let good = true;
const reply = (text: string): string => {
  if (!good) return 'Je ne sais pas.';
  if (text.includes(QUESTION_SOURCED)) return JSON.stringify({ answer: 'Livraison prévue le 2027-03-14 [A-2].', sources: ['A-2'] });
  if (text.includes(QUESTION_CHANGE)) return JSON.stringify({ answer: 'À clore.', sources: ['A-1'], changements: [{ nature: 'etat', reference: 'A-1', etat: 'Terminée', pourquoi: 'Relance faite.' }] });
  return JSON.stringify({ points: [{ point: 'Planning', propositions: [{ nature: 'action', title: 'Envoyer le planning révisé', assignee: null, due: '2027-02-10', excerpt: 'Action : Claire Fictive envoie le planning révisé avant le 2027-02-10.', a_confirmer: false }] }] });
};

test('assistant IA : vérifier les réponses de Claude, échec lisible puis réussite datée', async () => {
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
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte confidentielle', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Titre-secret-de-l-espace' });
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-verification' });
    await api(page, 'providers.create', { providerId: 'anthropic', label: 'Claude', baseUrl: server.base.anthropic });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Assistant IA');
    const setup = page.locator('[data-claude-setup]');
    await expect(setup.locator('[data-verification-panel]')).toHaveCount(0);
    await setup.getByLabel('Clé API Anthropic').fill(KEY);
    await setup.getByRole('button', { name: 'Vérifier la clé' }).click();
    await expect(setup.locator('[data-claude-test="ok"]')).toBeVisible();

    // 1. Réponses hors format : échec, contrôle par contrôle.
    const panel = setup.locator('[data-verification-panel]');
    await expect(panel).toContainText('aucune donnée de vos projets');
    good = false;
    await panel.getByRole('button', { name: 'Vérifier les réponses' }).click();
    await expect(panel.locator('[data-verification="echec"]')).toContainText('Échec : Question avec sources : format');
    await shot(page, 'd346-01-verification-echec');

    // 2. Réponses justes : réussite datée.
    good = true;
    await panel.getByRole('button', { name: 'Vérifier de nouveau' }).click();
    await expect(panel.locator('[data-verification="ok"]')).toContainText('Réussi : Compte rendu : action relevée');
    await expect(panel.locator('[data-verification="ok"]')).toContainText('modèle « claude-opus-simule »');
    await shot(page, 'd346-02-verification-reussie');

    // 3. « Services d’IA » : la connexion est « vérifiée sur ce poste » avec la date (adresse locale : jamais « compte réel »).
    await rubrique(nav, 'Services d’IA');
    await expect(page.getByText(/Vérifié sur ce poste le \d{2}\/\d{2}\/\d{4}/).first()).toBeVisible();

    const sent = JSON.stringify(server.requests.map((r) => r.body));
    expect(sent).toContain('Projet fictif de vérification');
    expect(sent).not.toContain('Titre-secret-de-l-espace');
    expect(sent).not.toContain('Refonte confidentielle');
    expect(sent).not.toContain(KEY);
  } finally {
    await app.close();
    await server.close();
  }
});
