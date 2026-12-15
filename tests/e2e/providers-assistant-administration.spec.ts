/**
 * UC-41, tranche ap-T7 — écran de l'assistant Administration, dans l'application assemblée (serveur simulé local par
 * protocole, aucune clé réelle, aucun réseau extérieur ; statut maximal « intégré (Linux), serveur simulé ») :
 * - modèle de menu « Essentiel » : « Services d’IA » n'est plus au menu, on l'ouvre par « Toutes les rubriques » ;
 * - accord : le panneau est absent sans accord « Administration » (accord à « Projet » seul), la case « Administration »
 *   existe, non cochée d'avance ; la limite « par poste » est écrite ;
 * - question, aperçu exact (rien n'est envoyé avant la confirmation) : versions publiées, mention fixe des textes de
 *   configuration, coûts « inconnu » ; envoi (un double clic n'envoie qu'une fois) ; corps reçu = aperçu ;
 * - réponse en texte brut ; sources = clés de méthode (vérifiée / non vérifiée) ; prose sans source : « aucune source
 *   vérifiée » ;
 * - relance : réponses gardées retrouvées après avoir quitté la rubrique, « Reposer cette question », effacement avec
 *   confirmation ;
 * - échec d'envoi : texte fixe, jamais le message du fournisseur.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';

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

const MARKUP = '<img src=x onerror="window.__pwned=1"> voir [le lien](https://exemple.invalid/piege) et <b>gras</b>';
const reply = (userText: string): string => {
  if (userText.includes('SANS-SOURCE')) return JSON.stringify({ answer: 'Je ne sais pas, rien de précis.', sources: [] });
  return JSON.stringify({ answer: `${MARKUP} La méthode builtin.simple suffit.`, sources: ['builtin.simple', 'zz.inconnue'] });
};

type Cfg = { id: string; consent: { assistants?: string[] } | null };

test('assistant Administration : accord, Essentiel, question, aperçu, envoi, clés de méthode, relance, échec', async () => {
  const server = await startSimulatedAssistantServer({ reply });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace administration');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace administration'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace administration');

    // 0. Modèle « Essentiel » : « Services d’IA » quitte le menu ; on l'ouvre par « Toutes les rubriques ».
    await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Choisir « Essentiel »' }).click();
    await expect(nav.getByRole('button', { name: 'Services d’IA', exact: true })).toHaveCount(0);
    const openProviders = async () => {
      await nav.getByRole('button', { name: 'Toutes les rubriques', exact: true }).click();
      await page.locator('.all-sections-row[data-section="providers"]').getByRole('button', { name: 'Ouvrir' }).click();
      await expect(page.getByRole('heading', { name: 'Services d’IA', exact: true })).toBeVisible();
    };
    await openProviders();

    await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
    const cfg = page.getByRole('dialog');
    await cfg.getByLabel('Adresse du point d’accès').fill(server.base.openai);
    await cfg.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
    await cfg.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(cfg.locator('[data-test-ok="oui"]')).toBeVisible();
    await cfg.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    const row = page.locator('tr[data-provider-config="Ollama (local)"]');
    const configs = () => api<Cfg[]>(page, 'providers.list', {});
    const panel = page.locator('[data-admin-assistant]');

    // 1. Accord à « Projet » seul : pas de panneau Administration.
    await row.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    // Cinq cases depuis D-354 (« Tous les projets »).
    await expect(consent.getByRole('checkbox')).toHaveCount(5);
    const admin = consent.getByLabel('Administration — configuration', { exact: true });
    await expect(admin).not.toBeChecked();
    await shot(page, 'ap-t7-01-cases-accord');
    await consent.getByLabel('Projet — questions et point', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');
    expect((await configs())[0]!.consent!.assistants).toEqual(['project']);
    await expect(panel).toHaveCount(0);
    await row.getByRole('button', { name: 'Désactiver' }).click();
    await expect(row).toContainText('Désactivée');

    // 2. Accord à « Administration » : le panneau apparaît, avec la limite « par poste » (clavier : la case se coche à l'Espace).
    await row.getByRole('button', { name: 'Activer…' }).click();
    await admin.focus();
    await page.keyboard.press('Space');
    await expect(admin).toBeChecked();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');
    expect((await configs())[0]!.consent!.assistants).toEqual(['administration']);
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-device-limit]')).toContainText('Réglages et clés par poste');
    await expect(panel.locator('[data-device-limit]')).not.toContainText('vérifié');
    await panel.scrollIntoViewIfNeeded();
    await shot(page, 'ap-t7-02-panneau-vide');

    // 3. Question et aperçu : rien n'est envoyé avant la confirmation.
    await expect(panel.getByRole('button', { name: 'Voir les données envoyées' })).toBeDisabled();
    await panel.getByLabel('Votre question').fill('Quelle méthode convient à un petit projet ?');
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    const preview = panel.locator('[data-ask-preview]');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('versions publiées des méthodes de l’espace');
    await expect(preview).toContainText('Méthode simple (builtin.simple 1.0.0) : 1');
    await expect(preview).toContainText('builtin.simple');
    await expect(preview).toContainText('envoyés tels que saisis');
    await expect(preview).toContainText('inconnu');
    await expect(preview).toContainText('POST');
    await preview.getByText('Contenu exact de la requête').click();
    const shownBody = (await preview.locator('pre').textContent()) ?? '';
    expect(shownBody).toContain('builtin.simple');
    expect(chats()).toHaveLength(0);
    await preview.scrollIntoViewIfNeeded();
    await shot(page, 'ap-t7-03-apercu');

    // 4. Envoi (double clic : une seule requête), corps reçu = aperçu, focus sur la réponse.
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).dblclick();
    const current = panel.locator('[data-answer-current]');
    await expect(current).toBeVisible();
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(shownBody);
    await expect(panel.locator('[data-answer-region]')).toBeFocused();

    // 5. Texte brut ; sources = clés de méthode.
    const text = current.locator('[data-answer-text]');
    await expect(text).toContainText('<img src=x onerror="window.__pwned=1">');
    await expect(current.locator('img')).toHaveCount(0);
    await expect(current.locator('a')).toHaveCount(0);
    expect(await page.evaluate(() => (globalThis as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
    await expect(current.locator('[data-source="builtin.simple"]')).toContainText('vérifiée');
    await expect(current.locator('[data-source="builtin.simple"]')).not.toContainText('non vérifiée');
    await expect(current.locator('[data-source="zz.inconnue"]')).toContainText('non vérifiée');
    await expect(current.getByRole('button')).toHaveCount(1); // seul « Effacer cette réponse » : une clé ne s'ouvre pas
    await expect(current.locator('[data-no-verified-source="non"]')).toHaveCount(1);
    await expect(panel).toContainText('clés de méthode');
    await current.scrollIntoViewIfNeeded();
    await shot(page, 'ap-t7-04-reponse-sourcee');

    // 6. Prose sans source : « aucune source vérifiée ».
    await panel.getByLabel('Votre question').fill('SANS-SOURCE : et pour un grand projet ?');
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(panel.locator('[data-answer-current] [data-no-verified-source="oui"]')).toBeVisible();
    await panel.locator('[data-answer-region]').scrollIntoViewIfNeeded();
    await shot(page, 'ap-t7-05-sans-source');
    expect(chats()).toHaveLength(2);

    // 7. Relance : en quittant la rubrique puis en y revenant, les réponses gardées sont retrouvées.
    await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
    await openProviders();
    const list = panel.locator('[data-kept-answers] [data-kept-answer]');
    await expect(list).toHaveCount(2);
    await expect(list.first()).toContainText('SANS-SOURCE : et pour un grand projet ?');
    await expect(list.last()).toContainText('Quelle méthode convient à un petit projet ?');
    await expect(list.last().locator('img')).toHaveCount(0);
    await panel.getByRole('heading', { name: 'Réponses gardées pour vous sur ce poste' }).scrollIntoViewIfNeeded();
    await shot(page, 'ap-t7-06-relance');
    await list.last().getByRole('button', { name: 'Reposer cette question' }).click();
    await expect(panel.getByLabel('Votre question')).toHaveValue('Quelle méthode convient à un petit projet ?');
    expect(chats()).toHaveLength(2);

    // 8. Effacement avec confirmation : le contenu est vidé, la trace reste.
    await list.first().getByRole('button', { name: 'Effacer cette réponse' }).click();
    await list.first().getByRole('button', { name: 'Annuler' }).click();
    await expect(list).toHaveCount(2);
    await list.first().getByRole('button', { name: 'Effacer cette réponse' }).click();
    await list.first().getByRole('button', { name: 'Confirmer l’effacement' }).click();
    await expect(list).toHaveCount(1);
    expect(await api<unknown[]>(page, 'providers.answers', {})).toHaveLength(1);
    expect(await api<unknown[]>(page, 'providers.askRuns', { assistant: 'administration' })).toHaveLength(2);

    // 9. Échec d'envoi : texte fixe, jamais le message du fournisseur.
    server.set({ mode: 'server-error' });
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    const failed = panel.locator('[data-answer-failed]');
    await expect(failed).toBeVisible();
    await expect(failed).toContainText('Aucune réponse.');
    await expect(panel).not.toContainText('Panne simulée');
    server.set({ mode: 'ok' });
    await failed.scrollIntoViewIfNeeded();
    await shot(page, 'ap-t7-07-echec');
  } finally {
    await app.close();
    await server.close();
  }
});
