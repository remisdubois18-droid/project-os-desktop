/**
 * W3-6 (D-220) — parcours d'une personne : fournisseur et assistant sur serveur simulé local, par l'écran, fenêtre de
 * 1366 × 768 : adresse inaccessible (message utile), essai de connexion, activation refusée sans accord, accord, assistant
 * d'un projet (aperçu, envoi, panne du serveur dite en français, propositions), retrait (désactivation : plus d’envoi possible), relance au
 * milieu. Décor préparé par l'API : le projet et son action de départ (rien à l'écran pour les créer ici).
 */
import { expect, test } from '@playwright/test';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { api, aucuneEntorse, creerEspace, focusVisible, nav, petiteFenetre, sansDefilementHorizontal } from './w3-6-aide';
import { ongletProjet } from './helpers/onglets-projet';

test('W3-6 fournisseurs et assistants : essai, accord, refus sans accord, panne, retrait, relance', async () => {
  const server = await startSimulatedAssistantServer();
  const s = sandbox();
  try {
    let { app, page } = await launch(s);
    await petiteFenetre(app);
    await creerEspace(page, s, 'Espace assistants');
    await api(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });

    await nav(page, 'Services d’IA');
    await expect(page.getByRole('heading', { name: 'Services d’IA', exact: true })).toBeVisible();
    await aucuneEntorse(page, 'Services d’IA');
    await sansDefilementHorizontal(page, 'Services d’IA');

    // Clavier : « Configurer… » s'atteint par Tab (focus visible), Entrée ouvre, Échap ferme.
    const configurer = page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' });
    await tabUntilFocused(page, configurer, 200);
    await focusVisible(page, 'Configurer… (Ollama)');
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await aucuneEntorse(page, 'réglage du fournisseur');
    await sansDefilementHorizontal(page, 'réglage du fournisseur');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Adresse où personne n'écoute : un message en français, sans clé technique ni trace.
    await configurer.click();
    await dialog.getByLabel('Adresse du point d’accès').fill('http://127.0.0.1:1/v1');
    await dialog.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
    await dialog.getByRole('button', { name: 'Tester la connexion' }).click();
    const echec = dialog.locator('[data-test-ok="non"]');
    await expect(echec).toBeVisible();
    await aucuneEntorse(page, 'échec du test de connexion');
    await expect(echec).not.toContainText(/ECONNREFUSED|fetch failed|TypeError|Error:/);

    // Bonne adresse : essai réussi.
    await dialog.getByLabel('Adresse du point d’accès').fill(server.base.openai);
    await dialog.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(dialog.locator('[data-test-ok="oui"]')).toBeVisible();
    await aucuneEntorse(page, 'essai réussi');
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();

    // Activation : refus sans accord (rien d'enregistré), puis accord à un assistant.
    const row = page.locator('tr[data-provider-config="Ollama (local)"]');
    await expect(row).toContainText('Désactivée');
    await row.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(`!!document.activeElement && !!document.activeElement.closest('[role="dialog"]')`), `Tab n° ${i + 1} : le focus a quitté la fenêtre d’accord`).toBe(true);
    }
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(consent.getByRole('alert')).toContainText('Cochez au moins un assistant');
    await expect(row).toContainText('Désactivée');
    await aucuneEntorse(page, 'accord refusé');
    await consent.getByLabel('Réunion — actions', { exact: true }).focus();
    await page.keyboard.press('Space');
    await expect(consent.getByLabel('Réunion — actions', { exact: true })).toBeChecked();
    await shot(page, 'w3-6-fournisseur-accord');
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');

    // Relance au milieu : la connexion reste activée.
    await app.close();
    ({ app, page } = await launch(s));
    await petiteFenetre(app);
    await nav(page, 'Services d’IA');
    await expect(page.locator('tr[data-provider-config="Ollama (local)"]')).toContainText('Activée');

    // Assistant du projet : aperçu des données, envoi ; panne du serveur dite en français.
    await nav(page, 'Projets');
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await page.getByLabel('Compte rendu (texte envoyé)').fill('Comité du lundi : Alice envoie le compte rendu avant le 5 octobre.');
    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await aucuneEntorse(page, 'aperçu des données envoyées');
    await sansDefilementHorizontal(page, 'assistant du projet');
    server.set({ mode: 'server-error' });
    await page.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    const alerte = page.getByRole('alert').first();
    await expect(alerte).toBeVisible();
    await aucuneEntorse(page, 'panne du serveur d’assistant');
    await expect(alerte).not.toContainText(/ECONN|TypeError|Error:|HTTP 5|stack/);
    await shot(page, 'w3-6-assistant-panne');
    server.set({ mode: 'ok' });
    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await page.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'propositions à valider.' })).toBeVisible();
    await aucuneEntorse(page, 'propositions de l’assistant');
    await sansDefilementHorizontal(page, 'propositions de l’assistant');
    await page.locator('[data-proposal="Préparer le budget révisé"]').getByRole('button', { name: 'Rejeter' }).click();

    // Retrait : désactivation ; l'onglet « Assistants » disparaît.
    await nav(page, 'Services d’IA');
    await page.locator('tr[data-provider-config="Ollama (local)"]').getByRole('button', { name: 'Désactiver' }).click();
    await expect(page.locator('tr[data-provider-config="Ollama (local)"]')).toContainText('Désactivée');
    await nav(page, 'Projets');
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    // Le projet a déjà des envois : l'onglet reste (historique), mais n'offre plus d'envoi sans connexion activée.
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await expect(page.getByText('Aucun assistant activé')).toBeVisible();
    await expect(page.getByLabel('Compte rendu (texte envoyé)')).toHaveCount(0);
    await aucuneEntorse(page, 'assistants sans connexion activée');
    await app.close();
  } finally {
    await server.close();
  }
});
