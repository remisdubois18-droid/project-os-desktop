/**
 * Mandat D-288, tranche j3b (EXT-A-5 ; D-290 Q19 : pas de suivi dans la V1, un message prêt à copier), dans l'application assemblée.
 * Départ : le Go MEP strict de j3 (point « Go MEP » réservé au Sponsor, Suppléant délégataire) et la preuve exigée de l2 (« PV de
 * recette », visas nominatifs du Sponsor sur la version courante ; visé en V1, une V2 est arrivée).
 *
 * Geste : Claire ouvre le jalon, clique « Préparer la demande de décision… », lit le message (Marie Martin, le PV de recette en
 * version 2, la preuve exigée, « visa … manquant sur la version 2 »), clique « Copier » : le presse-papiers (lu par le processus
 * principal) contient le message ; le Journal n'a aucune ligne de plus. Pannes : presse-papiers indisponible (le texte reste affiché) ;
 * rôle non nommé (la consigne remplace le bouton) ; version non lisible avec les droits du compte (espace d'équipe simulé, D-291 Q25 :
 * le document n'est pas nommé).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const readClipboard = (app: ElectronApplication) => app.evaluate(({ clipboard }) => clipboard.readText());

/** Espace, méthode « Go MEP strict » avec preuve exigée, projet, rôles nommés, PV visé en V1 puis V2 arrivée. */
async function preparer(page: Page, dossier: string) {
  await page.getByLabel('Nom de l’espace').fill('Go MEP');
  await page.getByLabel('Dossier de l’espace').fill(dossier);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Go MEP');
  const key = 'user.go_mep_demande';
  const definition = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(definition, { key, version: '1.0.0', name: 'Go MEP strict', formatVersion: 2 });
  definition.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }, { key: 'suppleant', label: 'Suppléant' }];
  definition.workflows.push({ key: 'pv', label: 'Cycle des procès-verbaux', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'valide', label: 'Validé', category: 'done' }] });
  definition.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] });
  const phase = definition.phases[0];
  definition.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: phase.key, typeKey: 'pv', obligation: 'required', point: 'pt_go', evidence: { level: 'visa', visaRoles: ['sponsor'] } }];
  phase.points = [{ id: 'pt_go', label: 'Go MEP', level: 'required', deciderRole: 'sponsor', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] }];
  phase.exit = { ...phase.exit, deciderRole: 'sponsor', checks: [] };
  definition.closure = { ...(definition.closure ?? {}), checks: definition.closure?.checks ?? [], deciderRole: 'sponsor' };
  await api(page, 'methods.importDefinition', { definition });
  const projet = await api(page, 'projects.create', { name: 'Mise en production', methodKey: key, methodVersion: '1.0.0' });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: 'Marie Martin' });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'suppleant', person: 'Luc Petit' });
  const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(dossier, '..', 'Modele-PV.docx'), p('Procès-verbal de recette'), 'PV'), name: 'PV', methodKey: key, typeKey: 'pv' });
  await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
  const pv = await api(page, 'items.create', { projectId: projet.id, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' });
  await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: pv.id });
  await api(page, 'items.transition', { id: pv.id, rev: (await api(page, 'items.get', { id: pv.id })).rev, to: 'valide' });
  const v1 = (await api(page, 'documents.get', { documentId: pv.id })).versions[0];
  const c1 = await api(page, 'docReview.open', { documentId: pv.id, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Marie Martin' }] });
  await api(page, 'docReview.inscribeVisa', { reviewerId: c1.circuits[0].reviewers[0].id, verdict: 'favorable', source: 'courriel du 1er décembre' });
  await api(page, 'documents.importVersion', { documentId: pv.id, sourcePath: writeDocx(join(dossier, '..', 'PV-v2.docx'), p('Procès-verbal corrigé'), 'PV') });
  return { projet, pv, phase };
}

async function ouvrir(page: Page) {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Mise en production' }).click();
  await ongletProjet(page, 'Étapes et jalons');
}

test('demande de décision du Go MEP : message prêt à copier, presse-papiers relu, aucune trace ; pannes', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { projet, phase } = await preparer(page, join(s.workspaces, 'GoMEP'));
  const avant = (await api<unknown[]>(page, 'history.list', {})).length;
  const avantProjet = (await api<unknown[]>(page, 'history.list', { projectId: projet.id })).length;

  await ouvrir(page);
  const point = page.locator('li[data-point="pt_go"]');
  await expect(point).toContainText('manquant sur la version 2, visé en version 1 seulement');
  // 1. Ouvrir le jalon et préparer la demande.
  await point.getByRole('button', { name: 'Préparer la demande de décision du point « Go MEP »…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Demande de décision' });
  await expect(dialog).toBeVisible();
  // 2. Le message nomme Marie Martin, le PV de recette en version 2, la preuve exigée et le manque.
  await expect(dialog.locator('[data-decision-request="recipient"]')).toContainText('Destinataire : Marie Martin.');
  await expect(dialog.locator('[data-decision-request="recipient"]')).toContainText('Project OS ne connaît que son nom : choisissez son adresse dans votre messagerie.');
  const apercu = dialog.locator('[data-decision-request="preview"]');
  await expect(apercu).toContainText('Objet : Mise en production — Décision attendue : Go MEP');
  await expect(apercu).toContainText('Bonjour Marie Martin,');
  await expect(apercu).toContainText(`- Jalon : point « Go MEP » de l’étape « ${phase.label} »`);
  await expect(apercu).toContainText('- Délégataires prévus par la méthode : Luc Petit (rôle « Suppléant »)');
  await expect(apercu).toContainText('- PV-1 « PV de recette » : version 2 à transmettre (version validée : 1) ; preuve exigée : Visas nominatifs (Sponsor) sur la version courante');
  await expect(apercu).toContainText('visa de Marie Martin (« Sponsor ») manquant sur la version 2');
  await expect(dialog.locator('[data-decision-request="attach"]')).toContainText('Exporter une copie (.docx)…');
  // Le texte reste sélectionnable.
  expect(await apercu.evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { userSelect: string } }).getComputedStyle(el).userSelect)).not.toBe('none');

  // 3. « Copier » : le presse-papiers, relu par le processus principal, contient le message.
  await dialog.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText('Copié au format « Mail (objet + corps) » : collez-le dans votre messagerie')).toBeVisible();
  const copie = await readClipboard(app);
  expect(copie.startsWith('Objet : Mise en production — Décision attendue : Go MEP\n\nBonjour Marie Martin,')).toBe(true);
  expect(copie).toContain('PV-1 « PV de recette » : version 2 à transmettre (version validée : 1)');
  expect(copie).toContain('manquant sur la version 2');
  expect(copie).not.toContain('{{');

  // Panne : presse-papiers indisponible. L'erreur s'affiche, le texte reste là.
  await app.evaluate(({ clipboard }) => {
    (clipboard as unknown as { write: () => never }).write = () => {
      throw new Error('Presse-papiers indisponible sur ce poste.');
    };
  });
  await dialog.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(apercu).toContainText('Bonjour Marie Martin,');
  await expect(apercu).toContainText('version 2 à transmettre');

  // « Ouvrir le document » : la fiche du PV, où se trouve l'export de la version.
  await dialog.getByRole('button', { name: 'Ouvrir le document PV-1 « PV de recette »' }).click();
  await expect(page.getByRole('dialog').filter({ hasText: 'PV de recette' }).first()).toBeVisible();
  await page.keyboard.press('Escape');

  // 4. Aucune ligne de plus au Journal (ni dans l'espace, ni dans le projet).
  expect((await api<unknown[]>(page, 'history.list', {})).length).toBe(avant);
  expect((await api<unknown[]>(page, 'history.list', { projectId: projet.id })).length).toBe(avantProjet);

  // Sortie d'étape : même bouton, sous le jalon.
  await expect(page.getByRole('button', { name: /^Préparer la demande de décision du jalon « / })).toBeVisible();

  // Clôture (relance 1, B1) : les étapes n'ont pas passé leur jalon ; le message le dit, avec la phrase de l'écran.
  await ongletProjet(page, 'Fiche projet', { exact: true });
  const cloture = page.locator('.closure-panel');
  await expect(cloture).toContainText('Toutes les étapes doivent d’abord avoir passé leur jalon');
  await cloture.getByRole('button', { name: 'Préparer la demande de décision de la clôture…' }).click();
  const apercuCloture = dialog.locator('[data-decision-request="preview"]');
  await expect(apercuCloture).toContainText('Objet : Mise en production — Décision attendue : clôture du projet');
  await expect(apercuCloture).toContainText('- Jalon : clôture du projet');
  await expect(apercuCloture).toContainText('- Toutes les étapes doivent d’abord avoir passé leur jalon (onglet « Étapes et jalons »).');
  await expect(apercuCloture).not.toContainText('Aucun prérequis non rempli');
  // Format choisi gardé malgré un avis du projet (une écriture ailleurs relit les vues) : la fenêtre n'est pas remontée.
  await dialog.getByRole('radio', { name: 'Texte brut' }).check();
  await expect(apercuCloture).not.toContainText('Objet :');
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'pv', title: 'Note annexe' });
  await expect(dialog.getByRole('radio', { name: 'Texte brut' })).toBeChecked();
  await expect(apercuCloture).not.toContainText('Objet :');
  expect((await api<unknown[]>(page, 'history.list', { projectId: projet.id })).length).toBe(avantProjet + 1); // la seule ligne : l'élément créé par l'essai
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Étapes et jalons');

  // 5. Rôle non nommé : la consigne remplace le bouton.
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: null });
  await ouvrir(page);
  await expect(point.locator('[data-decision-request="name-decider"]')).toHaveText('Nommez le décideur dans « Rôles du projet » (rôle « Sponsor ») pour préparer la demande de décision.');
  await expect(point.getByRole('button', { name: /Préparer la demande de décision/ })).toHaveCount(0);
  expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
  expect(erreurs).toEqual([]);
  await app.close();
});

test('accès limité (espace d’équipe simulé) : la version non lisible avec les droits du compte n’est pas nommée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await preparer(page, join(s.workspaces, 'Equipe'));
  await api(page, 'access.enableTeam', { confirm: true, accountName: 'Claire' });
  await sansCodeSurCePoste(page);
  const WS = { kind: 'workspace' };
  const group = (g: string) => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
  const olga = await api(page, 'access.createAccount', { name: 'Olga' });
  const role = await api(page, 'access.createRole', { name: 'Éléments sans documents', permissions: ['projects', 'milestones', 'items', 'communications'].map(group) });
  await api(page, 'access.assign', { accountId: olga.id, roleId: role.id, scope: WS });
  await api(page, 'access.selectAccount', { accountId: olga.id });
  await expect(page.getByTestId('current-account')).toContainText('Olga');
  await ouvrir(page);
  await page.getByRole('button', { name: 'Préparer la demande de décision du point « Go MEP »…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Demande de décision' });
  const apercu = dialog.locator('[data-decision-request="preview"]');
  await expect(apercu).toContainText('Bonjour Marie Martin,');
  await expect(apercu).toContainText('1 document contrôlé à ce jalon n’est pas lisible avec vos droits : ni sa référence ni sa version ne sont citées.');
  await expect(apercu).not.toContainText('PV-1');
  await expect(apercu).not.toContainText('version 2');
  await expect(apercu).not.toContainText('version validée');
  await expect(dialog.locator('[data-decision-request="attach"]')).toHaveCount(0);
  // Ce qui manque : le texte du noyau pour ce compte (« pièce non vérifiable »), jamais le verdict ni la version.
  await expect(apercu).toContainText('pièce non vérifiable avec vos droits ou sur ce poste');
  await dialog.getByRole('button', { name: 'Copier', exact: true }).click();
  const copie = await readClipboard(app);
  expect(copie).toContain('Bonjour Marie Martin,');
  expect(copie).not.toContain('PV-1');
  expect(erreurs).toEqual([]);
  await app.close();
});
