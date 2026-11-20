/**
 * UC-41, tranche ap-T5 — écran de l'assistant Projet, dans l'application assemblée (serveur simulé local par protocole,
 * aucune clé réelle, aucun réseau extérieur ; statut maximal « intégré (Linux), serveur simulé ») :
 * - accord : le panneau n'existe que pour une connexion accordée à « Projet » ; la limite « par poste » est écrite ;
 * - question, aperçu exact (rien n'est envoyé avant la confirmation), envoi (un double clic n'envoie qu'une fois), focus
 *   sur la réponse ;
 * - réponse rendue en texte brut (balisage, image piégée et lien markdown non interprétés) ; source vérifiée qui ouvre la
 *   fiche, source non vérifiée sans bouton ; réponse sans aucune source vérifiée affichée comme telle ;
 * - relance : les réponses gardées sont retrouvées (`providers.answers`) après avoir quitté l'onglet, « Reposer cette
 *   question », effacement avec confirmation ;
 * - échec d'envoi : texte fixe, jamais le message du fournisseur ;
 * - compte de portée partielle : l'application l'arrête avant l'onglet (notice « vue partielle » de l'écran du projet) et le
 *   serveur refuse l'aperçu par « L'assistant Projet demande la lecture du projet entier. », sans requête au serveur
 *   simulé ; le message à la place du formulaire est éprouvé en rendu (`tests/unit-web/assistant-projet.test.ts`).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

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
const WS = { kind: 'workspace' } as const;
const cap = (method: string) => ({ grant: { kind: 'capability', method }, scope: WS });

test('assistant Projet : accord, question, aperçu, envoi, réponse en texte brut, sources, relance, échec, portée partielle', async () => {
  const server = await startSimulatedAssistantServer({ reply });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace assistant');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace assistant'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace assistant');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const a1 = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action visible alpha' });
    expect(a1.ref).toBe('A-1');

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Fournisseurs', exact: true }).click();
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
      await nav.getByRole('button', { name: 'Projets', exact: true }).click();
      await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
      await ongletProjet(page, 'Assistants', { exact: true });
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
    await nav.getByRole('button', { name: 'Fournisseurs', exact: true }).click();
    await row.getByRole('button', { name: 'Désactiver' }).click();
    await expect(row).toContainText('Désactivée');

    // 2. Accord à « Projet » : le panneau apparaît, avec la limite « par poste » et sans mot « vérifié » pour le fournisseur.
    await row.getByRole('button', { name: 'Activer…' }).click();
    await consent.getByLabel('Projet — questions et point', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');
    expect((await configs())[0]!.consent!.assistants).toEqual(['project']);
    await openTab();
    const panel = page.locator('[data-project-assistant]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-device-limit]')).toContainText('Réglages et clés par poste');
    await expect(panel.locator('[data-device-limit]')).toContainText('testé sur serveur simulé');
    await expect(panel.locator('[data-device-limit]')).not.toContainText('vérifié');
    await shot(page, 'ap-t5-01-panneau-vide');

    // 3. Question et aperçu : rien n'est envoyé avant la confirmation.
    const ask = panel.getByLabel('Votre question');
    await expect(panel.getByRole('button', { name: 'Voir les données envoyées' })).toBeDisabled();
    await ask.fill('Quelles actions restent à faire ?');
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    const preview = panel.locator('[data-ask-preview]');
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
    // Sources : A-1 vérifiée et ouvrante ; Z-99 non vérifiée, sans bouton.
    await expect(current.locator('[data-source="A-1"]')).toContainText('vérifiée');
    await expect(current.locator('[data-source="Z-99"]')).toContainText('non vérifiée');
    await expect(current.getByRole('button', { name: 'Voir Z-99' })).toHaveCount(0);
    await expect(current.locator('[data-no-verified-source="non"]')).toHaveCount(1);
    await expect(current).toContainText('pas qu’elle est exacte');
    await shot(page, 'ap-t5-03-reponse-sourcee');
    await current.getByRole('button', { name: 'Voir A-1' }).click();
    await expect(page.getByText('Action visible alpha').last()).toBeVisible();
    await expect(page.getByRole('button', { name: /Enregistrer|Fermer|Annuler/ }).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // 6. Réponse sans aucune source vérifiée : affichée comme telle.
    await openTab();
    await ask.fill('SANS-SOURCE : et les décisions ?');
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    const bare = panel.locator('[data-answer-current]');
    await expect(bare.locator('[data-no-verified-source="oui"]')).toBeVisible();
    await expect(bare).toContainText('Aucune source vérifiée : cette réponse ne s’appuie sur aucun élément du projet envoyé.');
    await expect(bare.getByRole('button', { name: /^Voir / })).toHaveCount(0);
    await shot(page, 'ap-t5-04-sans-source');
    expect(chats()).toHaveLength(2);

    // 7. Relance : après avoir quitté l'onglet, les réponses gardées sont retrouvées (`providers.answers`).
    const keptApi = await api<{ id: string; question: string; answer: { text: string } | null }[]>(page, 'providers.answers', { projectId: project.id });
    expect(keptApi).toHaveLength(2);
    await nav.getByRole('button', { name: 'Fournisseurs', exact: true }).click();
    await openTab();
    const list = panel.locator('[data-kept-answers] [data-kept-answer]');
    await expect(list).toHaveCount(2);
    await expect(list.first()).toContainText('SANS-SOURCE : et les décisions ?');
    await expect(list.last()).toContainText('Quelles actions restent à faire ?');
    await expect(list.last().locator('img')).toHaveCount(0);
    await shot(page, 'ap-t5-05-relance');
    await list.last().getByRole('button', { name: 'Reposer cette question' }).click();
    await expect(panel.getByLabel('Votre question')).toHaveValue('Quelles actions restent à faire ?');
    expect(chats()).toHaveLength(2);

    // 8. Effacement avec confirmation : le contenu est vidé, la trace reste.
    await list.first().getByRole('button', { name: 'Effacer cette réponse' }).click();
    await expect(list.first().getByRole('group', { name: 'Confirmation de l’effacement' })).toBeVisible();
    await list.first().getByRole('button', { name: 'Annuler' }).click();
    await expect(list).toHaveCount(2);
    await list.first().getByRole('button', { name: 'Effacer cette réponse' }).click();
    await list.first().getByRole('button', { name: 'Confirmer l’effacement' }).click();
    await expect(list).toHaveCount(1);
    expect(await api<unknown[]>(page, 'providers.answers', { projectId: project.id })).toHaveLength(1);
    expect(await api<unknown[]>(page, 'providers.askRuns', { projectId: project.id })).toHaveLength(2);

    // 9. Échec d'envoi : texte fixe, jamais le message du fournisseur.
    server.set({ mode: 'server-error' });
    await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    const failed = panel.locator('[data-answer-failed]');
    await expect(failed).toBeVisible();
    await expect(failed).toContainText('Aucune réponse.');
    await expect(failed).not.toContainText('Panne simulée');
    await expect(panel).not.toContainText('Panne simulée');
    server.set({ mode: 'ok' });
    await shot(page, 'ap-t5-06-echec');

    // 10. Compte de portée partielle (équipe) : aucune requête au serveur simulé.
    const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
    await sansCodeSurCePoste(page);
    const lea = await api<{ id: string }>(page, 'access.createAccount', { name: 'Léa' });
    const role = await api<{ id: string }>(page, 'access.createRole', {
      name: 'Lecture d’un type',
      permissions: [cap('providers.list'), cap('providers.askPreview'), cap('providers.ask'), cap('providers.askRuns'), cap('projects.list'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }],
    });
    await api(page, 'access.assign', { accountId: lea.id, roleId: role.id, scope: WS });
    const before = chats().length;
    await api(page, 'access.selectAccount', { accountId: lea.id });
    await expect(page.getByTestId('current-account')).toContainText('Léa');
    // L'application assemblée arrête ce compte avant l'onglet : l'écran du projet dit déjà qu'il n'en lit qu'une partie.
    // Le message du panneau (« projet entier ») est éprouvé en rendu (`tests/unit-web/assistant-projet.test.ts`) ; ici, le
    // serveur refuse l'aperçu avec ce même message exact et aucune requête n'atteint le serveur simulé.
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await expect(page.getByText('Votre compte ne lit qu’une partie de ce projet.')).toBeVisible();
    await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Assistants');
    await expect(page.locator('[data-project-assistant]')).toHaveCount(0);
    await shot(page, 'ap-t5-07-portee-partielle');
    const config = (await configs())[0]!;
    await expect(
      api(page, 'providers.askPreview', { configId: config.id, assistant: 'project', task: 'project.question', projectId: project.id, perimeter: { typeKeys: ['action'] }, question: 'Que reste-t-il ?' }),
    ).rejects.toThrow('L’assistant Projet demande la lecture du projet entier.');
    expect(chats().length).toBe(before);
    // Le propriétaire retrouve le formulaire ; la réponse gardée de Camille n'est jamais rendue à Léa.
    expect(await api<unknown[]>(page, 'providers.answers', {})).toEqual([]);
    await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
    await expect(page.getByTestId('current-account')).toContainText('Camille');
  } finally {
    await app.close();
    await server.close();
  }
});
