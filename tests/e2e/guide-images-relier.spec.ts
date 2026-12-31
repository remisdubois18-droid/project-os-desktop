/**
 * Images du guide, chapitres 12, 15 et 16 : les connecteurs, les services d'IA, l'assistant d'un projet, le plan de communication et un
 * projet prêt à donner. GitHub et l'IA sont les serveurs simulés des essais ; leurs adresses locales sont montrées comme les vraies.
 */
import { expect, test, type Locator } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOURCE_ID_COLUMN } from '../../src/core/connectors/descriptor';
import type { ConnectorAnalysis, ConnectorSummary } from '../../src/core/contracts/api/connectors';
import type { AssistantConnection, ProviderConfig } from '../../src/core/contracts/api/providers';
import type { Item } from '../../src/core/contracts/entities';
import { formatDateFr } from '../../src/core/domain/dates';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { GITHUB_OWNER, GITHUB_REPO, GITHUB_TOKEN, githubIssues, startSimulatedGithub } from '../helpers/simulated/rest-profiles/github';
import { ensureTestVault, launch, sandbox } from './app';
import { nouvelleConnexion } from './helpers/connecteurs';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { CAMILLE, creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

// Échéances en semaines entières : prises un jour ouvré, les images ne montrent aucune date de fin de semaine.
const ACTIONS = [
  { title: 'Écrire le cahier des charges', responsable: CAMILLE, fin: -14, statut: 'terminee' },
  { title: 'Choisir le prestataire', responsable: NADIA, fin: -7, statut: 'en_cours' },
  { title: 'Dessiner les maquettes', responsable: HUGO, fin: 14, statut: 'en_cours' },
  { title: 'Préparer les contenus', responsable: CAMILLE, fin: 7, statut: 'en_cours' },
  { title: 'Former les contributeurs', responsable: INES, fin: 28, statut: null },
] as const;

const QUESTION = 'Qu’est-ce qui est en retard, et que faire en premier ?';
const REPONSE = [
  `Une action est en retard : « Choisir le prestataire », attendue le ${formatDateFr(jour(-7))} [A-2].`,
  '',
  'À faire, dans l’ordre :',
  `1. relancer ${NADIA} pour arrêter ce choix [A-2] ;`,
  `2. finir les contenus, attendus le ${formatDateFr(jour(7))} [A-4] ;`,
  '3. faire trancher l’hébergement, encore à décider [D-1].',
].join('\n');

/** Fait défiler l'écran jusqu'à la cible, posée en haut (`start`) ou en bas (`end`) de la fenêtre avec un peu d'air autour. */
const montrer = (cible: Locator, block: 'start' | 'end'): Promise<void> =>
  cible.evaluate((el, block) => {
    const bloc = el as unknown as { style: { scrollMargin: string }; scrollIntoView(o: { block: string }): void };
    bloc.style.scrollMargin = '14px';
    bloc.scrollIntoView({ block });
  }, block);

test('images du guide : connecteurs, services d’IA, assistant, plan de communication, projet à donner', async () => {
  test.setTimeout(150_000);
  const ia = await startSimulatedAssistantServer({ models: ['mistral-small'], reply: () => JSON.stringify({ answer: REPONSE, sources: ['A-2', 'A-4', 'D-1'] }) });
  const github = await startSimulatedGithub();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    await ensureTestVault(page);

    // L'exemple : un projet, ses actions, une décision, ses parties prenantes, quatre textes et un plan de communication.
    for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });
    const projet = (name: string) => appelPont<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple', fields: {} });
    const site = await projet('Refonte du site');
    const accueil = await projet('Nouvel accueil');
    const creer = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => appelPont<Item>(page, 'items.create', { projectId: site.id, typeKey, title, fields });
    const passer = (item: Item, to: string) => appelPont(page, 'items.transition', { id: item.id, rev: item.rev, to });
    for (const a of ACTIONS) {
      const item = await creer('action', a.title, { responsable: a.responsable, echeance: jour(a.fin) });
      if (a.statut) await passer(item, a.statut);
    }
    await creer('decision', 'Choisir l’hébergement du site');
    await appelPont(page, 'meetings.schedule', { projectId: site.id, title: 'Comité de suivi', date: jour(7) });
    const partage = join(s.root, 'Dossier partagé');
    mkdirSync(partage);
    await appelPont(page, 'documents.setFolder', { folderPath: partage });
    const note = join(s.root, 'Note de cadrage.txt');
    writeFileSync(note, 'Refonte du site : objectifs, budget et calendrier.');
    await appelPont(page, 'documents.importFile', { projectId: site.id, typeKey: 'document', sourcePath: note, title: 'Note de cadrage' });
    const comite = await creer('partie_prenante', 'Comité de suivi', { influence: 'forte', interet: 'fort' });
    const redacteurs = await creer('partie_prenante', 'Rédacteurs du site', { influence: 'moyenne', interet: 'fort' });
    const utilisateurs = await creer('partie_prenante', 'Utilisateurs du site', { influence: 'faible', interet: 'moyen' });
    for (const standardKey of ['lancement_projet', 'avancement', 'demande_information', 'bilan_mensuel']) await appelPont(page, 'communications.copyStandard', { projectId: site.id, standardKey });
    const prevue = (title: string, destinataire: Item, communication: string | null, fin: number, porteur: string) => creer('communication_prevue', title, { destinataire: destinataire.id, communication, echeance: jour(fin), porteur });
    await passer(await prevue('Lancement de projet', comite, 'Lancement de projet', -21, CAMILLE), 'faite');
    await prevue('Demander les textes manquants', redacteurs, 'Demande d’information', -7, INES);
    await prevue('Point d’avancement de la semaine', comite, 'Point d’avancement', 7, CAMILLE);
    await prevue('Bilan du mois', comite, 'Bilan mensuel', 21, CAMILLE);
    await prevue('Annoncer l’ouverture du nouveau site', utilisateurs, null, 35, NADIA);

    // Deux connexions déjà synchronisées : un tableur du poste et les tickets d'un outil.
    const appliquer = async (id: string): Promise<void> => {
      const { fingerprint } = await appelPont<ConnectorAnalysis>(page, 'connectors.analyse', { id });
      await appelPont(page, 'connectors.apply', { id, fingerprint });
    };
    const tableur = await appelPont<ConnectorSummary>(page, 'connectors.create', {
      projectId: site.id,
      kind: 'spreadsheet',
      label: 'Suivi partagé des actions',
      filePath: join(s.root, 'Suivi des actions.xlsx'),
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }, { target: 'field:echeance', column: 'Échéance', master: 'project' }] },
    });
    await appliquer(tableur.id);
    github.issues.push(...githubIssues(6));
    const tickets = await appelPont<ConnectorSummary>(page, 'connectors.create', {
      projectId: accueil.id,
      kind: 'spreadsheet',
      label: 'Tickets GitHub',
      remote: { kind: 'rest', url: github.apiUrl, auth: 'bearer', allowInsecure: true, source: { descriptor: 'github-repo-issues', version: 1, params: { owner: GITHUB_OWNER, repo: GITHUB_REPO } } },
      spreadsheet: { typeKey: 'action', idColumn: SOURCE_ID_COLUMN, direction: 'incoming', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    await appelPont(page, 'connectors.setSecret', { id: tickets.id, secret: GITHUB_TOKEN });
    await appliquer(tickets.id);

    // Une IA du poste, essayée et activée, avec les personnes et les textes longs en plus du minimum.
    const { id: iaId } = await appelPont<ProviderConfig>(page, 'providers.create', { providerId: 'ollama', label: 'Ollama', baseUrl: ia.base.openai, model: 'mistral-small' });
    const { config } = await appelPont<AssistantConnection>(page, 'providers.chooseModel', { id: iaId, model: 'mistral-small' });
    await appelPont(page, 'providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: ['project', 'portfolio'] });
    await appelPont(page, 'assistantSettings.setDataClasses', { classes: ['project.long-text', 'project.people'] });
    await appelPont(page, 'assistantSettings.acceptDataClasses', { configId: config.id, classes: ['project.long-text', 'project.people'], consent: true });
    const adresses = [[new URL(ia.url).host, 'localhost:11434'], [github.url, 'https://api.github.com']] as const;

    // L'écran relu ne propose plus la clé de secours.
    await page.reload();

    // Les connecteurs : ce que l'on peut relier, ce qui l'est déjà, et le début d'un nouvel agenda.
    await rubrique(page, 'Connecteurs');
    const etat = page.getByTestId('connections-health');
    if (!(await etat.evaluate((e) => (e as unknown as { open: boolean }).open))) await etat.locator('summary').click();
    await expect(etat.getByRole('row').filter({ hasText: 'Tickets GitHub' })).toBeVisible();
    await reposer(page);
    await photoGuide(page, 'img-etat-connexions', { plis: false, chemins: adresses });
    await etat.locator('summary').click();
    await nouvelleConnexion(page, 'agenda');
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte du site' });
    await expect(page.locator('tr[data-connection="Tickets GitHub"]')).toContainText('Appliquée');
    await reposer(page);
    await photoGuide(page, 'img-connecteurs', { chemins: adresses });

    // Les services d'IA : la connexion active et les services à configurer, puis le cadre des données envoyées.
    await rubrique(page, 'Services d’IA');
    const donnees = page.locator('[data-data-settings]');
    await expect(donnees.locator('[data-accord-state="covered"]')).toBeVisible();
    await expect(page.locator('tr[data-provider-config="Ollama"]')).toContainText('Activée');
    await reposer(page);
    await photoGuide(page, 'img-services-ia', { chemins: adresses });
    await montrer(donnees, 'end');
    await photoGuide(page, 'img-donnees-ia', { chemins: adresses });

    // Une IA du poste : le modèle conseillé, et le temps d'attente mesuré. Le serveur prend le temps d'une vraie IA.
    await partie(page, 'Ma journée');
    await rubrique(page, 'Assistant IA');
    const reglage = page.locator('[data-local-ai-setup]');
    if (!(await reglage.isVisible())) await page.locator('[data-assistant-ways]').getByLabel(/Une IA installée sur ce poste/).check();
    ia.set({ mode: 'delay', delayMs: 1500, loaded: { 'mistral-small': 32_768 }, halfway: () => new Promise((r) => setTimeout(r, 1500)) });
    await reglage.getByRole('button', { name: 'Mesurer cette IA' }).click();
    await expect(reglage.locator('[data-measure]')).toContainText('premier mot après', { timeout: 20_000 });
    ia.set({ mode: 'ok', halfway: async () => undefined });
    await reglage.getByRole('button', { name: 'Quel modèle choisir ?' }).click();
    await montrer(reglage, 'start');
    await reposer(page);
    await photoGuide(page, 'img-choisir-ia-poste', { plis: false, chemins: adresses });

    // L'assistant du projet : une question, sa réponse et ses sources.
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const assistant = page.locator('[data-project-assistant]');
    await assistant.getByLabel('Votre question').fill(QUESTION);
    await assistant.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await assistant.locator('[data-pending-preview]').getByRole('button', { name: 'Envoyer à Ollama' }).click();
    await expect(assistant.locator('[data-answer-current] [data-source="D-1"]')).toContainText('vérifiée');
    await montrer(assistant, 'start');
    await reposer(page);
    await photoGuide(page, 'img-assistant', { chemins: adresses });

    // Le plan de communication.
    await ongletProjet(page, 'Communications', { exact: true });
    const plan = page.locator('[data-comm-plan="plan"]');
    await expect(plan.locator('tr[data-late="true"]')).toContainText('Demander les textes manquants');
    await reposer(page);
    await photoGuide(page, 'img-plan-communication');

    // Un projet prêt à donner : à qui, jusqu'à quand, et ce qui voyage.
    await rubrique(page, 'Partage de projets');
    await page.getByLabel('Projet à donner').selectOption({ label: 'Refonte du site' });
    await page.getByLabel('À qui ? (facultatif)').fill(NADIA);
    await page.getByLabel(/Jusqu’au/).fill(jour(28));
    await page.getByRole('button', { name: 'Voir ce qui voyage' }).click();
    await expect(page.getByRole('button', { name: 'Donner le projet' })).toBeVisible();
    await montrer(page.getByRole('heading', { name: 'Donner un projet', level: 2 }), 'start');
    await reposer(page);
    await photoGuide(page, 'img-partage-fichier', { plis: false });
  } finally {
    await app.close().catch(() => undefined);
    await ia.close();
    await github.close();
  }
});
