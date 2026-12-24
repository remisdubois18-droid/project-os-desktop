/**
 * UC-41, tranche ap-T5 — écran de l'assistant Projet, dans l'application assemblée (serveur simulé local par protocole,
 * aucune clé réelle, aucun réseau extérieur ; statut maximal « intégré (Linux), serveur simulé ») :
 * - accord : la conversation n'existe que pour une connexion accordée à « Projet » ; la connexion utilisée est nommée ;
 * - première question : aperçu exact (rien n'est envoyé avant la confirmation), envoi (un double clic n'envoie qu'une
 *   fois), focus sur la réponse ; question suivante envoyée directement avec l'échange précédent (D-318) ;
 * - réponse rendue en texte brut (balisage, image piégée et lien markdown non interprétés) ; source vérifiée qui ouvre la
 *   fiche, source non vérifiée sans bouton ; sans aucune source vérifiée, refus de répondre (texte consultable) ;
 * - relance : la conversation est retrouvée après avoir quitté l'onglet, et les réponses gardées aussi (`providers.answers`) ;
 *   « Reposer cette question », effacement avec confirmation (la conversation qui montrait la réponse se ferme) ;
 * - échec d'envoi : texte fixe, jamais le message du fournisseur ;
 * (Le cas du compte de portée partielle, équipe, a été retiré avec le travail en équipe, D-313 ; le message à la place du
 *   formulaire reste éprouvé en rendu, `tests/unit-web/assistant-projet.test.ts`.)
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

const MARKUP = '<img src=x onerror="window.__pwned=1"> voir [le lien](https://exemple.invalid/piege) et <b>gras</b>';
const reply = (userText: string): string => {
  if (userText.includes('SANS-SOURCE')) return JSON.stringify({ answer: 'Je ne sais pas, rien de précis.', sources: [] });
  return JSON.stringify({ answer: `${MARKUP} Voir A-1.`, sources: ['A-1', 'Z-99'] });
};

type Cfg = { id: string; consent: { assistants?: string[] } | null };

test('assistant Projet : accord, question, aperçu, envoi, réponse en texte brut, sources, relance, échec, portée partielle', async () => {
  const server = await startSimulatedAssistantServer({ reply });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace assistant');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace assistant'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace assistant');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const a1 = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action visible alpha' });
    expect(a1.ref).toBe('A-1');

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Services d’IA');
    await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
    const cfg = page.getByRole('dialog');
    await cfg.getByLabel('Adresse du point d’accès').fill(server.base.openai);
    await cfg.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
    await cfg.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(cfg.locator('[data-test-ok="oui"]')).toBeVisible();
    await cfg.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    const row = page.locator('tr[data-provider-config="Ollama (local)"]');
    const configs = () => api<Cfg[]>(page, 'providers.list', {});
    const openTab = async () => {
      await rubrique(nav, 'Projets');
      await ouvrirProjet(page, 'Refonte intranet');
      await ongletProjet(page, 'Assistant IA', { exact: true });
    };

    // 1. Accord à « Réunion — actions » seul : l'onglet n'offre pas l'assistant Projet.
    await row.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    await consent.getByLabel('Réunion — actions', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');
    await openTab();
    await expect(page.getByLabel('Compte rendu (texte envoyé)')).toBeVisible();
    await expect(page.locator('[data-project-assistant]')).toHaveCount(0);
    await rubrique(nav, 'Services d’IA');
    await row.getByRole('button', { name: 'Désactiver' }).click();
    await expect(row).toContainText('Désactivée');

    // 2. Accord à « Projet » : la conversation apparaît, avec la connexion utilisée et où partent les données.
    await row.getByRole('button', { name: 'Activer…' }).click();
    await consent.getByLabel('Projet — questions et point', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');
    expect((await configs())[0]!.consent!.assistants).toEqual(['project']);
    await openTab();
    const panel = page.locator('[data-project-assistant]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-connection-line]')).toContainText('Ollama (local), modèle « modele-simule-a »');
    await expect(panel.locator('[data-connection-line]')).toContainText('les données restent sur ce poste');
    await shot(page, 'ap-t5-01-panneau-vide');

    // 3. Première question de la conversation : aperçu exact, rien n'est envoyé avant la confirmation.
    const ask = panel.getByLabel('Votre question');
    const sendBtn = panel.getByRole('button', { name: 'Envoyer', exact: true });
    await expect(sendBtn).toBeDisabled();
    await ask.fill('Quelles actions restent à faire ?');
    await sendBtn.click();
    const preview = panel.locator('[data-pending-preview] [data-ask-preview]');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('Classes de données autorisées');
    await expect(preview).toContainText('Action : 1');
    await expect(preview).toContainText('inconnu');
    await expect(preview).toContainText('POST');
    await preview.getByText('Contenu exact de la requête').click();
    const shownBody = (await preview.locator('pre').textContent()) ?? '';
    expect(shownBody).toContain('Action visible alpha');
    expect(chats()).toHaveLength(0);
    await shot(page, 'ap-t5-02-apercu');

    // 4. Envoi (double clic : une seule requête), corps reçu = aperçu, focus sur la réponse.
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).dblclick();
    const current = panel.locator('[data-answer-current]');
    await expect(current).toBeVisible();
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(shownBody);
    await expect(panel.locator('[data-answer-region]')).toBeFocused();
    await expect(panel.locator('[data-answer-region]')).toHaveAttribute('aria-live', 'polite');

    // 5. Texte brut : aucun élément, aucune image, aucun lien n'est créé par la réponse.
    const text = current.locator('[data-answer-text]');
    await expect(text).toContainText('<img src=x onerror="window.__pwned=1">');
    await expect(text).toContainText('[le lien](https://exemple.invalid/piege)');
    await expect(text).toContainText('<b>gras</b>');
    await expect(current.locator('img')).toHaveCount(0);
    await expect(current.locator('a')).toHaveCount(0);
    await expect(current.locator('b')).toHaveCount(0);
    expect(await page.evaluate(() => (globalThis as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
    // Sources : A-1 vérifiée, avec son titre, et ouvrante ; Z-99 non vérifiée, sans bouton.
    await expect(current.locator('[data-source="A-1"]')).toContainText('A-1 · Action visible alpha — vérifiée');
    await expect(current.locator('[data-source="Z-99"]')).toContainText('non vérifiée');
    await expect(current.getByRole('button', { name: 'Voir Z-99' })).toHaveCount(0);
    await expect(current.locator('[data-no-verified-source="non"]')).toHaveCount(1);
    await expect(current).toContainText('pas qu’elle est exacte');
    await shot(page, 'ap-t5-03-reponse-sourcee');

    // 6. Question suivante de la même conversation : partie directement (sans nouvel aperçu), avec l'échange précédent ;
    //    aucune source vérifiée : l'assistant refuse de répondre, le texte reste consultable à la demande.
    await ask.fill('SANS-SOURCE : et les décisions ?');
    await sendBtn.click();
    await expect(panel.locator('[data-turn]')).toHaveCount(2);
    await expect(panel.locator('[data-pending-preview]')).toHaveCount(0);
    // Les deux questions sont dans « Envois », sans recharger l'écran (UC-41).
    await expect(page.getByRole('region', { name: 'Envois', exact: true }).locator('tbody tr')).toHaveCount(2);
    await expect(page.getByRole('region', { name: 'Envois', exact: true })).toContainText('Question sur le projet · Ollama (local) (modele-simule-a)');
    const bare = panel.locator('[data-answer-current]');
    await expect(bare.locator('[data-unsourced-refusal]')).toBeVisible();
    await expect(bare.locator('[data-no-verified-source="oui"]')).toHaveCount(1);
    await expect(bare.locator('[data-answer-text]')).toBeHidden();
    await bare.getByText('Voir quand même la réponse non sourcée').click();
    await expect(bare.locator('[data-answer-text]')).toContainText('Je ne sais pas, rien de précis.');
    await expect(bare.getByRole('button', { name: /^Voir / })).toHaveCount(0);
    await shot(page, 'ap-t5-04-sans-source');
    expect(chats()).toHaveLength(2);
    expect(chats()[1]!.body).toContain('Quelles actions restent à faire ?');
    // Ce qui est parti pour chaque question reste consultable.
    await panel.locator('[data-turn]').last().getByText('Voir ce qui est parti').click();
    await expect(panel.locator('[data-turn]').last().locator('[data-ask-preview]')).toBeVisible();

    // La source vérifiée de la première réponse ouvre la fiche.
    await panel.locator('[data-turn]').first().getByRole('button', { name: 'Voir A-1' }).click();
    await expect(page.getByText('Action visible alpha').last()).toBeVisible();
    await expect(page.getByRole('button', { name: /Enregistrer|Fermer|Annuler/ }).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // 7. Relance : après avoir quitté l'onglet, la conversation est retrouvée, ainsi que les réponses gardées (`providers.answers`).
    const keptApi = await api<{ id: string; question: string; answer: { text: string } | null }[]>(page, 'providers.answers', { projectId: project.id });
    expect(keptApi).toHaveLength(2);
    await rubrique(nav, 'Services d’IA');
    await openTab();
    await expect(panel.locator('[data-turn]')).toHaveCount(2);
    await panel.getByText('Réponses gardées sur ce poste').click();
    const list = panel.locator('[data-kept-answers] [data-kept-answer]');
    await expect(list).toHaveCount(2);
    await expect(list.first()).toContainText('SANS-SOURCE : et les décisions ?');
    await expect(list.last()).toContainText('Quelles actions restent à faire ?');
    await expect(list.last().locator('img')).toHaveCount(0);
    await shot(page, 'ap-t5-05-relance');
    await list.last().getByRole('button', { name: 'Reposer cette question' }).click();
    await expect(panel.getByLabel('Votre question')).toHaveValue('Quelles actions restent à faire ?');
    expect(chats()).toHaveLength(2);

    // 8. Effacement avec confirmation : le contenu est vidé, la trace reste ; la conversation qui montrait la réponse se ferme.
    await list.first().getByRole('button', { name: 'Effacer cette réponse' }).click();
    await expect(list.first().getByRole('group', { name: 'Confirmation de l’effacement' })).toContainText('La conversation affichée, qui la montre, sera fermée.');
    await list.first().getByRole('button', { name: 'Annuler' }).click();
    await expect(list).toHaveCount(2);
    await list.first().getByRole('button', { name: 'Effacer cette réponse' }).click();
    await list.first().getByRole('button', { name: 'Confirmer l’effacement' }).click();
    await expect(list).toHaveCount(1);
    await expect(panel.locator('[data-turn]')).toHaveCount(0);
    expect(await api<unknown[]>(page, 'providers.answers', { projectId: project.id })).toHaveLength(1);
    expect(await api<unknown[]>(page, 'providers.askRuns', { projectId: project.id })).toHaveLength(2);

    // 9. Échec d'envoi : texte fixe, jamais le message du fournisseur (nouvelle conversation : aperçu, puis envoi).
    server.set({ mode: 'server-error' });
    await sendBtn.click();
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    const failed = panel.locator('[data-answer-failed]');
    await expect(failed).toBeVisible();
    await expect(failed).toContainText('Aucune réponse.');
    await expect(failed).not.toContainText('Panne simulée');
    await expect(panel).not.toContainText('Panne simulée');
    // La question restée sans réponse revient dans le champ.
    await expect(ask).toHaveValue('Quelles actions restent à faire ?');
    server.set({ mode: 'ok' });
    await shot(page, 'ap-t5-06-echec');
  } finally {
    await app.close();
    await server.close();
  }
});
