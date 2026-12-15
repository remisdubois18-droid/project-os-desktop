/**
 * Chantier ASSISTANT-IA-CLAUDE, dans l'application assemblée, contre le serveur simulé du protocole Anthropic (aucune
 * clé réelle, aucun réseau extérieur ; la compatibilité avec le service réel d'Anthropic n'est pas vérifiée ici) :
 * - rubrique « Assistant IA » : explication abonnement / clé API, clé vérifiée en un clic, modèle proposé, accord ;
 * - conversation : aperçu à la première question seulement, question de suite envoyée directement avec l'échange
 *   précédent, sources citées avec leur titre, réponse sans source refusée, source qui ouvre la fiche dans le projet ;
 * - onglet « Assistant IA » du projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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

const KEY = 'sk-ant-cle-simulee-e2e-0042';
const reply = (text: string): string => {
  if (text.includes('SANS-SOURCE')) return JSON.stringify({ answer: 'Je pense que tout va bien.', sources: [] });
  if (text.includes('Question précédente')) return JSON.stringify({ answer: 'Ensuite, relancer le prestataire [A-1].', sources: ['A-1'] });
  return JSON.stringify({ answer: 'Le projet avance ; une action reste ouverte [A-1].', sources: ['A-1'] });
};

test('assistant IA : brancher Claude, accord, conversation citée, suite sans nouvel aperçu, refus sans source', async () => {
  const server = await startSimulatedAssistantServer({ key: KEY, models: ['claude-haiku-simule', 'claude-opus-simule-2', 'claude-sonnet-simule'], reply });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace IA');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace IA'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace IA');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le prestataire' });
    // Poste d'essai sans trousseau du système : coffre applicatif pour la clé (comme `providers-assistants-accord`).
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-assistant-ia' });
    // Adresse du serveur simulé à la place d'api.anthropic.com (la connexion simplifiée reprend la connexion existante).
    await api(page, 'providers.create', { providerId: 'anthropic', label: 'Claude', baseUrl: server.base.anthropic });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Assistant IA', exact: true }).click();
    const setup = page.locator('[data-claude-setup]');
    await expect(setup.locator('[data-subscription-note]')).toContainText('il ne donne pas accès à l’API');
    await expect(setup.locator('[data-claude-state]')).toContainText('Clé à saisir');
    await shot(page, 'assistant-ia-01-cle');

    // 1. Clé vérifiée en un clic : modèles lus, premier « Opus » proposé, test réussi.
    await setup.getByLabel('Clé API Anthropic').fill(KEY);
    await setup.getByRole('button', { name: 'Vérifier la clé' }).click();
    await expect(setup.locator('[data-claude-test="ok"]')).toBeVisible();
    await expect(setup.getByLabel('Modèle')).toHaveValue('claude-opus-simule-2');
    expect(chats()).toHaveLength(0);

    // 2. Accord : rien n'est activé sans la case.
    const consent = setup.locator('[data-claude-consent]');
    await expect(consent.getByRole('button', { name: 'Activer l’assistant' })).toBeDisabled();
    await expect(consent.getByLabel(/Descriptions et textes longs/)).toBeChecked();
    await consent.getByLabel(/J’accepte que mes questions/).check();
    await shot(page, 'assistant-ia-02-accord');
    await consent.getByRole('button', { name: 'Activer l’assistant' }).click();
    await expect(setup.locator('[data-claude-state="success"]')).toContainText('Assistant prêt');
    const cfg = (await api<{ providerId: string; enabled: boolean; consent: { assistants?: string[] } | null }[]>(page, 'providers.list', {})).find((c) => c.providerId === 'anthropic')!;
    expect(cfg.enabled).toBe(true);
    expect(cfg.consent?.assistants).toContain('project');

    // 3. Première question : aperçu exact, rien ne part avant « Envoyer à Claude ». « Tous mes projets » est choisi par
    //    défaut (D-354) : on interroge ici un projet.
    await page.locator('[data-assistant-scope]').getByLabel('Un projet').check();
    const conv = page.locator('[data-project-assistant]');
    await conv.getByRole('button', { name: 'Faire le point sur le projet' }).click();
    const pending = conv.locator('[data-pending-preview]');
    await expect(pending.locator('[data-ask-preview]')).toContainText('Action : 1');
    expect(chats()).toHaveLength(0);
    await pending.getByRole('button', { name: 'Envoyer à Claude' }).click();
    const current = conv.locator('[data-answer-current]');
    await expect(current).toContainText('Le projet avance');
    await expect(current.locator('[data-source="A-1"]')).toContainText('Relancer le prestataire');
    expect(chats()).toHaveLength(1);
    await expect(conv.locator('[data-answer-region]')).toBeFocused();

    // 4. Question de suite : part directement, avec l'échange précédent ; corps envoyé = aperçu.
    await conv.getByLabel('Votre question').fill('Et ensuite ?');
    await conv.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(conv.locator('[data-answer-current]')).toContainText('Ensuite, relancer le prestataire');
    await expect(conv.locator('[data-pending-preview]')).toHaveCount(0);
    expect(chats()).toHaveLength(2);
    expect(chats()[1]!.body).toContain('Question précédente');
    await expect(conv.locator('[data-turn]')).toHaveCount(2);
    await shot(page, 'assistant-ia-03-conversation');

    // 5. Réponse sans source vérifiée : refusée à l'écran, texte consultable sous un dépli.
    await conv.getByLabel('Votre question').fill('SANS-SOURCE : et la météo ?');
    await conv.getByRole('button', { name: 'Envoyer', exact: true }).click();
    const refused = conv.locator('[data-answer-current]');
    await expect(refused.locator('[data-unsourced-refusal]')).toContainText('je préfère ne pas répondre');
    await expect(refused.locator('[data-answer-text]')).toBeHidden();
    await shot(page, 'assistant-ia-04-refus');

    // 6. Nouvelle conversation : l'aperçu revient à la première question.
    await conv.getByRole('button', { name: 'Nouvelle conversation' }).click();
    await expect(conv.locator('[data-turn]')).toHaveCount(0);
    await conv.getByLabel('Votre question').fill('Qui relancer ?');
    await conv.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(conv.locator('[data-pending-preview]')).toBeVisible();
    await conv.locator('[data-pending-preview]').getByRole('button', { name: 'Annuler' }).click();
    expect(chats()).toHaveLength(3);

    // 7. Onglet « Assistant IA » du projet : même conversation, source qui ouvre la fiche.
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const tab = page.locator('[data-project-assistant]');
    await tab.getByLabel('Votre question').fill('Où en est-on ?');
    await tab.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await tab.locator('[data-pending-preview]').getByRole('button', { name: 'Envoyer à Claude' }).click();
    await tab.locator('[data-answer-current]').getByRole('button', { name: 'Voir A-1' }).click();
    await expect(page.getByText('Relancer le prestataire').last()).toBeVisible();
    expect(JSON.stringify(server.requests.map((r) => r.body))).not.toContain(KEY);
  } finally {
    await app.close();
    await server.close();
  }
});
