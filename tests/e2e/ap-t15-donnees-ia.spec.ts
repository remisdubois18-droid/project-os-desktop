/**
 * AP-T15 (UC-41) — réglage des données envoyées à l'IA, dans l'application assemblée (serveur simulé local, aucune clé
 * réelle, aucun réseau extérieur ; statut maximal « intégré (Linux), serveur simulé ») :
 * - par défaut, aucune des trois cases n'est cochée ; l'aperçu de l'assistant Projet ne contient ni texte long, ni
 *   personne, ni montant et dit ce qui a été retiré ;
 * - « Montants » coché et enregistré : la demande est refusée tant que la connexion n'a pas l'accord, rien n'est envoyé ;
 * - accord donné : le montant figure dans l'aperçu et dans le corps reçu par le serveur simulé, le texte long et la
 *   personne toujours pas.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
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

const LONG = 'Fond du dossier confidentiel 7741-LONG';
const PERSON = 'Mia Durand-PERS';
const AMOUNT = 918273;

test('données envoyées à l’IA : minimum par défaut, case cochée refusée sans accord, montant envoyé après accord', async () => {
  const server = await startSimulatedAssistantServer({ reply: () => JSON.stringify({ answer: 'Voir B-1.', sources: ['B-1'] }) });
  const s = sandbox();
  const { app, page } = await launch(s);
  const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace données');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace données'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace données');
    await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action alpha', fields: { description: LONG, responsable: PERSON } });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: AMOUNT, categorie: 'materiel' } });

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
    await row.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    await consent.getByLabel('Projet — questions et point', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');

    const openTab = async () => {
      await nav.getByRole('button', { name: 'Projets', exact: true }).click();
      await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
      await ongletProjet(page, 'Assistants', { exact: true });
    };
    const askPreview = async () => {
      const panel = page.locator('[data-project-assistant]');
      await panel.getByLabel('Votre question').fill('Où en est le budget ?');
      await panel.getByRole('button', { name: 'Voir les données envoyées' }).click();
      return panel;
    };

    // 1. Par défaut : trois cases décochées, jamais réglé ; rien d'enregistrable sans changement.
    const settings = page.locator('[data-data-settings]');
    await expect(settings).toBeVisible();
    await expect(settings.getByRole('heading', { name: 'Données envoyées à l’IA' })).toBeVisible();
    for (const key of ['project.long-text', 'project.people', 'project.amounts']) await expect(settings.locator(`input[data-class="${key}"]`)).not.toBeChecked();
    await expect(settings.locator('[data-setting-state]')).toContainText('Jamais réglé');
    await expect(settings.getByRole('button', { name: 'Enregistrer le réglage' })).toBeDisabled();
    await expect(settings.locator('[data-station-only]')).toHaveCount(0);
    // Relance 1 (I1, M4) : la portée est dite sans phrase fausse — ce que l'assistant Projet n'envoie jamais, les trois
    // autres chemins d'envoi nommés, et par où un nom peut partir sans la case « Personnes ».
    await expect(settings).toContainText('L’assistant « Projet » n’envoie jamais, quel que soit ce réglage');
    await expect(settings).not.toContainText('Ne partent jamais');
    await expect(settings).toContainText('« Réunion — résumé » et « Réunion — actions » envoient la transcription entière');
    await expect(settings).toContainText('envoie l’enregistrement audio');
    await expect(settings).toContainText('un nom écrit dans le titre d’un élément part toujours');
    await shot(page, 'ap-t15-01-reglage-par-defaut');

    // 2. Aperçu au minimum : ni texte long, ni personne, ni montant ; ce qui est retiré est dit.
    await openTab();
    let panel = await askPreview();
    await expect(panel.locator('[data-data-classes]')).toContainText('le minimum seul');
    const preview = panel.locator('[data-ask-preview]');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('Données retirées avant l’envoi');
    await expect(preview).toContainText('textes longs (1), personnes (1), montants (1)');
    await preview.getByText('Contenu exact de la requête').click();
    const minimal = (await preview.locator('pre').textContent()) ?? '';
    expect(minimal).toContain('Action alpha');
    for (const secret of [LONG, PERSON, String(AMOUNT)]) expect(minimal).not.toContain(secret);
    expect(chats()).toHaveLength(0);
    await shot(page, 'ap-t15-02-apercu-minimum');

    // 3. « Montants » coché et enregistré : sans accord de la connexion, la demande est refusée, rien ne part.
    await nav.getByRole('button', { name: 'Fournisseurs', exact: true }).click();
    await settings.locator('input[data-class="project.amounts"]').check();
    await expect(settings).toContainText('Réglage modifié, non enregistré.');
    await settings.getByRole('button', { name: 'Enregistrer le réglage' }).click();
    await expect(settings.locator('[data-setting-state]')).toContainText('Dernier réglage');
    const accord = settings.locator('[data-class-accord]');
    await expect(accord.locator('[data-accord-state="missing"]')).toContainText('Accord manquant (montants)');
    await expect(accord.getByRole('button', { name: 'Donner l’accord' })).toBeDisabled();
    await shot(page, 'ap-t15-03-accord-manquant');
    await openTab();
    panel = await askPreview();
    await expect(panel).toContainText('ne couvre pas les données cochées par l’administrateur');
    await expect(panel).toContainText('montants');
    await expect(panel.locator('[data-ask-preview]')).toHaveCount(0);
    expect(chats()).toHaveLength(0);

    // 4. Accord donné : le montant part, le texte long et la personne non ; corps reçu = aperçu.
    await nav.getByRole('button', { name: 'Fournisseurs', exact: true }).click();
    await accord.getByRole('checkbox').check();
    await accord.getByRole('button', { name: 'Donner l’accord' }).click();
    await expect(accord.locator('[data-accord-state="covered"]')).toContainText('Accord donné (montants)');
    await shot(page, 'ap-t15-04-accord-donne');
    await openTab();
    panel = await askPreview();
    await expect(panel.locator('[data-data-classes]')).toContainText('le minimum, plus montants');
    const withAmounts = panel.locator('[data-ask-preview]');
    await expect(withAmounts).toContainText('Données ajoutées par le réglage de l’espace : montants (1)');
    await expect(withAmounts).toContainText('textes longs (1), personnes (1)');
    await withAmounts.getByText('Contenu exact de la requête').click();
    const shown = (await withAmounts.locator('pre').textContent()) ?? '';
    expect(shown).toContain(`Montant prévu : ${AMOUNT} €`);
    for (const secret of [LONG, PERSON]) expect(shown).not.toContain(secret);
    await shot(page, 'ap-t15-05-apercu-montants');
    await panel.getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(panel.locator('[data-answer-current]')).toBeVisible();
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(shown);
    for (const r of server.requests) for (const secret of [LONG, PERSON]) expect(r.body).not.toContain(secret);
  } finally {
    await app.close();
    await server.close();
  }
});
