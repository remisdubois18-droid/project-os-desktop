/** UC-39 — « Depuis un outil » : les quatre outils contre leur serveur simulé (aucune assertion bloquante : on capture et on journalise). */
import { test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { REDMINE_API_KEY, redmineIssues, startSimulatedRedmine } from '../../../../tests/helpers/simulated/rest-profiles/redmine';
import { GITLAB_TOKEN, gitlabIssues, startSimulatedGitlab } from '../../../../tests/helpers/simulated/rest-profiles/gitlab';
import { OPENPROJECT_API_KEY, openProjectWorkPackages, startSimulatedOpenProject } from '../../../../tests/helpers/simulated/rest-profiles/openproject';
import { AZURE_PAT, azureWorkItems, startSimulatedAzureDevOps } from '../../../../tests/helpers/simulated/rest-profiles/azure-devops-server';
import { ensureTestVault, sandbox } from '../../../../tests/e2e/app';
import { api, createSpace, launch, log, snap, snapAt, step } from './lib';

interface Tool { key: string; label: string; descriptor: string; url: string; auth: 'bearer' | 'basic'; user?: string; secret: string; fill: (p: Page) => Promise<void>; break401: () => void; count: number }

test('UC-39 : quatre outils', async () => {
  const redmine = await startSimulatedRedmine(); redmine.issues.push(...redmineIssues(120));
  const gitlab = await startSimulatedGitlab(); gitlab.issues.push(...gitlabIssues(30));
  const op = await startSimulatedOpenProject(); op.workPackages.push(...openProjectWorkPackages(30));
  const az = await startSimulatedAzureDevOps(); az.revisions.push(...azureWorkItems(30));
  const tools: Tool[] = [
    { key: 'redmine', label: 'Demandes Redmine', descriptor: 'Redmine : demandes', url: redmine.url, auth: 'bearer', secret: REDMINE_API_KEY, fill: async () => undefined, break401: () => { redmine.apiKey = null as never; }, count: 120 },
    { key: 'gitlab', label: 'Tickets GitLab', descriptor: 'GitLab : tickets d’un projet', url: gitlab.url, auth: 'bearer', secret: GITLAB_TOKEN, fill: async (p) => { await p.getByLabel(/^Projet GitLab/).fill('groupe/projet'); }, break401: () => { gitlab.token = null; }, count: 30 },
    { key: 'openproject', label: 'Lots OpenProject', descriptor: 'OpenProject : lots de travaux', url: op.url, auth: 'basic', user: 'apikey', secret: OPENPROJECT_API_KEY, fill: async () => undefined, break401: () => { op.apiKey = null; }, count: 30 },
    { key: 'azure', label: 'Éléments Azure DevOps', descriptor: 'Azure DevOps Server : éléments de travail', url: az.url, auth: 'basic', user: 'moi', secret: AZURE_PAT, fill: async (p) => { await p.getByLabel(/^Projet \(nom exact\)/).fill('Intranet'); }, break401: () => { az.pat = null; }, count: 30 },
  ];
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, s, 'Espace outils');
    await ensureTestVault(page);
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    for (const t of tools.filter((x) => !process.env.ONLY || process.env.ONLY.split(',').includes(x.key))) {
      let alive = true;
      const run = async (label: string, fn: () => Promise<void>, shot: string) => { if (alive) alive = Boolean(await step(label, async () => { await fn(); return true; }, page, shot)); };
      const p = `uc39-${t.key}`;
      log(`##### ${t.key}`);
      const project = await api<{ id: string }>(page, 'projects.create', { name: `Projet ${t.key}`, methodKey: 'builtin.simple' });
      await run(`${t.key}: ouvrir Connecteurs / Nouvelle connexion`, async () => {
        await nav.getByRole('button', { name: 'Connecteurs', exact: true }).click();
        await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
      }, `${p}-00-echec-ouverture`);
      await run(`${t.key}: formulaire`, async () => {
        await page.getByLabel(/^Projet \*/).selectOption(project.id);
        await page.getByLabel('Nom de la connexion').fill(t.label);
        await page.getByLabel('Depuis un outil').click();
        await page.locator('select').filter({ has: page.locator('option', { hasText: 'Redmine : demandes' }) }).selectOption({ label: t.descriptor });
        await snapAt(page, `${p}-01-formulaire-haut`, page.getByRole('heading', { name: 'Nouvelle connexion' }));
        await page.getByLabel('Adresse de base de l’outil (API)').fill(t.url);
        await t.fill(page);
        await page.getByLabel('Authentification').selectOption(t.auth);
        if (t.user) await page.getByLabel('Identifiant', { exact: true }).fill(t.user);
        await page.getByLabel('Liaison non chiffrée (http) vers un autre poste acceptée').check().catch(() => undefined);
        await snapAt(page, `${p}-02-formulaire-aide-adresse`, page.getByLabel('Adresse de base de l’outil (API)'), 'start');
        await snapAt(page, `${p}-03-formulaire-bas`, page.getByRole('button', { name: 'Créer la connexion' }), 'end');
      }, `${p}-01-echec-formulaire`);
      await run(`${t.key}: créer la connexion`, async () => {
        await page.getByRole('button', { name: 'Créer la connexion' }).click();
        // 1re tentative avec les correspondances proposées d'office : constat du message éventuel.
        const created = await page.getByRole('heading', { name: `Connexion « ${t.label} »` }).waitFor({ timeout: 4000 }).then(() => true, () => false);
        log(`      création avec les correspondances par défaut : ${created ? 'acceptée' : 'REFUSÉE — ' + (await page.getByRole('alert').first().innerText().catch(() => '(pas d’alerte)'))}`);
        if (!created) {
          await snapAt(page, `${p}-03b-creation-par-defaut-refusee`, page.getByRole('alert').first(), 'center');
          for (const label of ['Description', 'Début', 'Échéance', 'Priorité', 'Responsable', 'Statut']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
          await snapAt(page, `${p}-03c-correspondances-reduites`, page.getByLabel('Synchroniser « Titre »'), 'center');
          await page.getByRole('button', { name: 'Créer la connexion' }).click();
          await page.getByRole('heading', { name: `Connexion « ${t.label} »` }).waitFor({ timeout: 8000 });
        }
        await snap(page, `${p}-04-connexion-creee`);
      }, `${p}-04-echec-creation`);
      await run(`${t.key}: secret au coffre`, async () => {
        await page.getByLabel('Jeton', { exact: true }).fill(t.secret).catch(async () => { await page.getByLabel(/Mot de passe|Jeton d’accès ou clé d’API/).first().fill(t.secret); });
        await page.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
        await page.getByText('Secret dans le coffre du poste').waitFor({ timeout: 8000 });
        await snap(page, `${p}-05-secret-coffre`);
      }, `${p}-05-echec-secret`);
      await run(`${t.key}: tester la connexion`, async () => {
        await page.getByRole('button', { name: 'Tester la connexion' }).click();
        await page.locator('[data-remote-test]').first().waitFor({ timeout: 10000 });
        await snapAt(page, `${p}-06-test-connexion`, page.locator('[data-remote-test]'), 'center');
      }, `${p}-06-echec-test`);
      await run(`${t.key}: analyser`, async () => {
        await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
        await page.getByRole('button', { name: 'Appliquer la synchronisation' }).waitFor({ timeout: 15000 });
        await snapAt(page, `${p}-07-analyse-apercu`, page.getByRole('button', { name: 'Appliquer la synchronisation' }), 'center');
      }, `${p}-07-echec-analyse`);
      await run(`${t.key}: appliquer`, async () => {
        await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
        await page.getByRole('status').filter({ hasText: 'appliquée' }).waitFor({ timeout: 15000 });
        await snap(page, `${p}-08-appliquee`);
        const n = (await api<unknown[]>(page, 'items.list', { projectId: project.id })).length;
        log(`      éléments créés : ${n} (attendus ${t.count})`);
      }, `${p}-08-echec-application`);
      await run(`${t.key}: nouvelle analyse (sans doublon)`, async () => {
        await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
        // « Statut » est coché d'office : tant que la correspondance de valeurs n'est pas choisie, les lignes restent en erreur
        // (décision du propriétaire en attente) ; la relance aboutit donc à « Rien à synchroniser » ou à des lignes en erreur.
        await page.getByText(/Rien à synchroniser|en erreur/).first().waitFor({ timeout: 15000 });
        log(`      relance : ${(await page.getByText('Rien à synchroniser').count()) > 0 ? 'rien à synchroniser' : 'lignes en erreur (valeurs de « Statut » à faire correspondre)'}`);
        await snap(page, `${p}-09-relance-rien`);
      }, `${p}-09-echec-relance`);
      await run(`${t.key}: refus 401`, async () => {
        t.break401();
        await page.getByRole('button', { name: 'Tester la connexion' }).click();
        await page.waitForTimeout(1500);
        await snapAt(page, `${p}-10-refus-401-test`, page.locator('[data-remote-test]').first(), 'center');
        const analyser = page.getByRole('button', { name: /^(Analyser la synchronisation|Nouvelle analyse|Relancer l’analyse)$/ });
        log(`      boutons d’analyse visibles : ${await analyser.count()}`);
        await analyser.first().click();
        await page.waitForTimeout(2000);
        await snapAt(page, `${p}-11-refus-401-analyse`, page.getByRole('alert').first(), 'center').catch(async () => snap(page, `${p}-11-refus-401-analyse`));
        log(`      alertes après analyse refusée : ${(await page.getByRole('alert').allInnerTexts()).join(' || ')}`);
      }, `${p}-10-echec-401`);
    }
    // Azure : version d'API non prise en charge (paramètre « Version de l'API »), sur une seconde connexion.
    log('##### azure version API');
    az.supportedVersions = ['7.0'];
    await step('azure: version d’API 5.0 refusée par le serveur', async () => {
      az.pat = AZURE_PAT;
      const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet azure-v', methodKey: 'builtin.simple' });
      await nav.getByRole('button', { name: 'Connecteurs', exact: true }).click();
      await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
      await page.getByLabel(/^Projet \*/).selectOption(project.id);
      await page.getByLabel('Nom de la connexion').fill('Azure version 5.0');
      await page.getByLabel('Depuis un outil').click();
      await page.locator('select').filter({ has: page.locator('option', { hasText: 'Redmine : demandes' }) }).selectOption({ label: 'Azure DevOps Server : éléments de travail' });
      await page.getByLabel('Adresse de base de l’outil (API)').fill(az.url);
      await page.getByLabel(/^Projet \(nom exact\)/).fill('Intranet');
      await page.getByLabel(/^Version de l’API/).fill('5.0');
      await page.getByLabel('Authentification').selectOption('basic');
      await page.getByLabel('Identifiant', { exact: true }).fill('moi');
      await page.getByLabel('Liaison non chiffrée (http) vers un autre poste acceptée').check().catch(() => undefined);
      await snapAt(page, 'uc39-azure-12-version-api-saisie', page.getByLabel(/^Version de l’API/), 'start');
      for (const label of ['Description', 'Début', 'Échéance', 'Priorité', 'Responsable', 'Statut']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
      await page.getByRole('button', { name: 'Créer la connexion' }).click();
      await page.getByRole('heading', { name: 'Connexion « Azure version 5.0 »' }).waitFor({ timeout: 8000 });
      await page.getByLabel(/Mot de passe|Jeton/).first().fill(AZURE_PAT); // « Jeton d’accès ou clé d’API » depuis la correction V11c
      await page.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
      await page.getByText('Secret dans le coffre du poste').waitFor();
      await page.getByRole('button', { name: 'Tester la connexion' }).click();
      await page.waitForTimeout(1500);
      await snapAt(page, 'uc39-azure-13-version-api-refusee', page.locator('[data-remote-test]').first(), 'center');
    }, page, 'uc39-azure-12-echec-version');
  } finally {
    await app.close();
    await Promise.all([redmine.close(), gitlab.close(), op.close(), az.close()]);
  }
});
