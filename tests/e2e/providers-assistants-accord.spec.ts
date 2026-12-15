/**
 * UC-41, tranche ap-T4 — écran de l'accord, une case par assistant, dans l'application assemblée (serveur simulé local,
 * aucune clé, aucun réseau extérieur) :
 * - une case par assistant dont le moteur est intégré (« Réunion — actions », « Projet — questions et point », « Administration — configuration »), aucune
 *   cochée d'avance, la case « Administration » (tranche T7) non cochée, cases utilisables au clavier ;
 * - activer sans case : refus en français, rien d'enregistré ;
 * - « Projet » seul : accord sans « Réunion — actions » ; l'envoi de « Réunion — actions » est refusé avant tout réseau et
 *   l'onglet « Assistants » le dit ; « Renouveler l'accord » absent quand aucun genre ne manque ;
 * - accord complet après relance ; connexion de transcription : aucune case (`local-stt.spec.ts`, rejoué sans changement) ;
 * - reste de CORR-UC34-ALERTES : proposition en doublon → alerte, « Valider » ouvre « J'ai vérifié : accepter » ; sans
 *   doublon, un clic.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

type Cfg = { id: string; enabled: boolean; consent: { assistants?: string[]; kinds?: string[] } | null };

test('accord par assistant : cases non cochées, refus sans case, « Projet » seul, accord complet, alerte avant validation', async () => {
  const server = await startSimulatedAssistantServer();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace accord');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace accord'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace accord');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    // Une action déjà saisie : la proposition de l'assistant portant le même titre sera un doublon.
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Envoyer le compte rendu aux participants' });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Services d’IA', exact: true }).click();
    await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
    const cfg = page.getByRole('dialog');
    await cfg.getByLabel('Adresse du point d’accès').fill(server.base.openai);
    await cfg.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
    await cfg.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(cfg.locator('[data-test-ok="oui"]')).toBeVisible();
    await cfg.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    const row = page.locator('tr[data-provider-config="Ollama (local)"]');
    const configs = () => api<Cfg[]>(page, 'providers.list', {});

    // 1. Les cases : une par assistant intégré (cinq depuis D-354 : « Tous les projets »), aucune cochée, pas d'« Administration », étiquettes et descriptions reliées.
    await row.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    const meeting = consent.getByLabel('Réunion — actions', { exact: true });
    const projet = consent.getByLabel('Projet — questions et point', { exact: true });
    await expect(consent.getByRole('checkbox')).toHaveCount(5);
    await expect(meeting).not.toBeChecked();
    await expect(consent.getByLabel('Réunion — résumé', { exact: true })).not.toBeChecked();
    await expect(projet).not.toBeChecked();
    await expect(consent.getByLabel('Administration — configuration', { exact: true })).not.toBeChecked();
    for (const box of [meeting, projet, consent.getByLabel('Administration — configuration', { exact: true })]) {
      const described = await box.getAttribute('aria-describedby');
      expect(described).toBeTruthy();
      await expect(consent.locator(`#${described}`)).toContainText('Données envoyées');
    }
    await expect(consent.locator('input[type="checkbox"]').first().locator('xpath=ancestor::label')).toBeVisible();
    await expect(consent).toContainText('sont celles de ce poste');
    // Clavier : Tab jusqu'à la case, Espace la coche, Espace la décoche.
    await meeting.focus();
    await page.keyboard.press('Space');
    await expect(meeting).toBeChecked();
    await page.keyboard.press('Space');
    await expect(meeting).not.toBeChecked();
    await shot(page, 'ap-t4-01-cases-vides');

    // 2. Activer sans case : refus en français, rien d'enregistré.
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(consent.getByRole('alert')).toContainText('Cochez au moins un assistant');
    expect((await configs())[0]!.enabled).toBe(false);
    await expect(row).toContainText('Désactivée');
    await shot(page, 'ap-t4-02-refus-sans-case');

    // 3. « Projet » seul : accord sans « Réunion — actions ».
    await projet.check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');
    const projetSeul = (await configs())[0]!;
    expect(projetSeul.consent!.assistants).toEqual(['project']);
    expect(projetSeul.consent!.kinds).toContain('project.items');
    expect(projetSeul.consent!.kinds).not.toContain('meeting.text');
    // Aucun genre ne manque : pas de « Renouveler l'accord ».
    await expect(row.getByRole('button', { name: 'Renouveler l’accord' })).toHaveCount(0);

    // L'envoi de « Réunion — actions » est refusé avant tout réseau ; l'onglet du projet l'explique.
    const before = server.requests.length;
    await expect(api(page, 'providers.preview', { configId: projetSeul.id, projectId: project.id, assistant: 'meeting-actions', targetTypeKey: 'action', text: 'Alice envoie le compte rendu.' })).rejects.toThrow(/ne couvre pas cette demande : rien n’a été envoyé/);
    expect(server.requests.length).toBe(before);
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await expect(page.getByText('Aucune connexion activée n’est accordée à « Réunion — actions »')).toBeVisible();
    await expect(page.getByLabel('Compte rendu (texte envoyé)')).toHaveCount(0);
    await shot(page, 'ap-t4-03-onglet-projet-seul');

    // 4. Désactiver puis activer avec les deux cases : accord complet ; l'onglet propose l'envoi.
    await nav.getByRole('button', { name: 'Services d’IA', exact: true }).click();
    await row.getByRole('button', { name: 'Désactiver' }).click();
    await expect(row).toContainText('Désactivée');
    await row.getByRole('button', { name: 'Activer…' }).click();
    await expect(consent.getByLabel('Réunion — actions', { exact: true })).not.toBeChecked();
    await consent.getByLabel('Réunion — actions', { exact: true }).check();
    await consent.getByLabel('Projet — questions et point', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');
    const complet = (await configs())[0]!;
    expect(complet.consent!.assistants).toEqual(['meeting-actions', 'project']);
    expect(complet.consent!.kinds).toEqual(expect.arrayContaining(['meeting.text', 'meeting.transcription', 'project.items', 'project.summary']));
    await expect(row.getByRole('button', { name: 'Renouveler l’accord' })).toHaveCount(0);

    // 5. Alerte avant validation (reste de CORR-UC34-ALERTES) : doublon → « J'ai vérifié : accepter » ; sans doublon, un clic.
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Assistant IA', { exact: true });
    // Deux panneaux (« Projet » et « Réunion — actions ») portent des boutons de même nom : on borne au second.
    const meetingPanel = page.locator('section.card', { has: page.getByRole('heading', { name: 'Assistant « Réunion — actions »' }) });
    await page.getByLabel('Compte rendu (texte envoyé)').fill('Comité du lundi : Alice envoie le compte rendu avant le 5 octobre.');
    await meetingPanel.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await meetingPanel.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(page.getByRole('status').filter({ hasText: '2 propositions à valider.' })).toBeVisible();
    const doublon = page.locator('[data-proposal="Envoyer le compte rendu aux participants"]');
    await expect(doublon).toContainText('Doublon possible');
    await doublon.scrollIntoViewIfNeeded();
    await shot(page, 'ap-t4-04-alerte-doublon');
    await doublon.getByRole('button', { name: 'Valider' }).click();
    // Pas encore accepté : la confirmation est demandée.
    await expect(doublon.getByRole('button', { name: 'J’ai vérifié : accepter' })).toBeVisible();
    const sansConfirmer = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(sansConfirmer.filter((i) => i.title === 'Envoyer le compte rendu aux participants')).toHaveLength(1);
    await doublon.getByRole('button', { name: 'J’ai vérifié : accepter' }).click();
    await expect(doublon).toHaveCount(0);
    const apres = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(apres.filter((i) => i.title === 'Envoyer le compte rendu aux participants')).toHaveLength(2);
    // Sans doublon : un clic.
    const budget = page.locator('[data-proposal="Préparer le budget révisé"]');
    await expect(budget).not.toContainText('Doublon possible');
    await budget.getByRole('button', { name: 'Valider' }).click();
    await expect(budget).toHaveCount(0);
  } finally {
    await app.close();
    await server.close();
  }
});

/**
 * AP-FIN-E (Q3 (1), D6) : Marc ajoute « Projet » à la connexion « Mistral » accordée à « Réunion — actions » par
 * « Modifier l'accord » (mêmes cases, cochées comme l'accord en cours). L'ajout redemande l'accord : tant que Marc ne l'a
 * pas donné, rien ne change ; puis l'accord nomme les deux, signé de Marc. Un retrait s'applique tout de suite, sans
 * étape : l'envoi de l'assistant retiré est refusé avant tout réseau.
 */
test('« Modifier l’accord » : un ajout redemande l’accord, un retrait est immédiat', async () => {
  const server = await startSimulatedAssistantServer();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace Marc');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace Marc'));
    await page.getByLabel('Votre nom').fill('Marc');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Marc');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });

    // Connexion « Mistral » (serveur simulé local, clé au coffre du poste), testée puis accordée à « Réunion — actions ».
    await api(page, 'vault.create', { password: 'mot-de-passe-coffre-ap-fin-e' });
    const created = await api<{ id: string }>(page, 'providers.create', { providerId: 'mistral', label: 'Mistral', baseUrl: server.base.openai, model: 'modele-simule-a' });
    await api(page, 'providers.setKey', { id: created.id, key: 'cle-simulee-ap-fin-e' });
    await api(page, 'providers.test', { id: created.id });
    const tested = await api<{ id: string; rev: number }>(page, 'providers.get', { id: created.id });
    await api(page, 'providers.enable', { id: tested.id, rev: tested.rev, consent: true, assistants: ['meeting-actions'] });
    const current = async () => (await api<(Cfg & { consent: { by?: string } | null })[]>(page, 'providers.list', {})).find((c) => c.id === created.id)!;

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Services d’IA', exact: true }).click();
    const row = page.locator('tr[data-provider-config="Mistral"]');
    await expect(row).toContainText('Activée');
    await expect(row.getByRole('button', { name: 'Renouveler l’accord' })).toHaveCount(0);

    // 1. « Modifier l'accord » rouvre les mêmes cases, cochées comme l'accord en cours.
    await row.getByRole('button', { name: 'Modifier l’accord' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('checkbox')).toHaveCount(5);
    await expect(dialog.getByLabel('Réunion — actions', { exact: true })).toBeChecked();
    await expect(dialog.getByLabel('Projet — questions et point', { exact: true })).not.toBeChecked();

    // 2. Ajouter « Projet » : l'accord est redemandé ; rien n'a changé avant que Marc le donne.
    await dialog.getByLabel('Projet — questions et point', { exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const ask = dialog.getByRole('alert');
    await expect(ask).toContainText('Vous ajoutez à l’accord');
    await expect(ask).toContainText('Projet — questions et point');
    await expect(ask).toContainText('Données envoyées');
    expect((await current()).consent!.assistants).toEqual(['meeting-actions']);
    await shot(page, 'ap-fin-e-01-accord-redemande');
    await ask.getByRole('button', { name: 'Je donne mon accord pour cet ajout' }).click();
    await expect(dialog).toHaveCount(0);
    const added = await current();
    expect(added.enabled).toBe(true);
    expect(added.consent!.assistants).toEqual(['meeting-actions', 'project']);
    expect(added.consent!.kinds).toEqual(expect.arrayContaining(['meeting.text', 'project.items']));
    expect(added.consent!.by).toBe('Marc');

    // 3. Retirer « Réunion — actions » : immédiat, sans étape ; l'envoi de cet assistant est refusé avant tout réseau.
    await row.getByRole('button', { name: 'Modifier l’accord' }).click();
    await expect(dialog.getByLabel('Projet — questions et point', { exact: true })).toBeChecked();
    await dialog.getByLabel('Réunion — actions', { exact: true }).uncheck();
    await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const removed = await current();
    expect(removed.enabled).toBe(true);
    expect(removed.consent!.assistants).toEqual(['project']);
    expect(removed.consent!.kinds).not.toContain('meeting.text');
    const before = server.requests.length;
    await expect(api(page, 'providers.preview', { configId: created.id, projectId: project.id, assistant: 'meeting-actions', targetTypeKey: 'action', text: 'Alice envoie le compte rendu.' })).rejects.toThrow(/ne couvre pas cette demande : rien n’a été envoyé/);
    expect(server.requests.length).toBe(before);
    await shot(page, 'ap-fin-e-02-retrait-immediat');
  } finally {
    await app.close();
    await server.close();
  }
});
