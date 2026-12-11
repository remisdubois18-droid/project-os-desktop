/**
 * Mandat D-288, tranche j2b (vague 4) — dans l'application assemblée (Electron réel ; poste seul, D-289).
 *
 * Parcours (D-291, Q14 et Q23) :
 * 1. L'auteur de la méthode coche au Studio « Un visa « Favorable avec réserves » ne suffit pas » pour le « PV de recette », publie
 *    la version 1.1.0 ; le projet de Claire passe à cette version.
 * 2. Claire ouvre le circuit de visa sur la version 1 : l'encart dit « 13 sections à rédiger dans la version 1 — le visa reste
 *    possible ». Elle inscrit le visa reçu de Marie Martin (Sponsor), « avec réserves ». La ligne « Documents à fournir » dit le manque
 *    et où agir ; « Validé » n'est pas proposé au jalon.
 * 3. Elle change le visa en « Favorable » dans l'encart : la preuve est faite (version 1).
 * 4. Deux sections rédigées (version 2), visée et validée : « 11 sections à rédiger dans la version 2 » ; le jalon est validé.
 * Panne : la version 2 est altérée sur le disque ; le nombre n'est plus dit, l'encart et la ligne restent comme avant.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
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
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const CASE = 'Un visa « Favorable avec réserves » ne suffit pas';
const SECTIONS = Array.from({ length: 13 }, (_, i) => `section_${i + 1}`);

test('visa avec réserves exclu par la méthode, sections « à rédiger » montrées au visa et à la preuve, jalon validé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Recettes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Recettes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recettes');

  // Méthode 1.0.0 (par le pont) : PV de recette, visas du Sponsor sur la version courante, sans l'option (un visa avec réserves suffit).
  const key = 'user.methode_recette';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode de recette', formatVersion: 2 });
  source.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  source.workflows.push({ key: 'pv', label: 'Cycle des procès-verbaux', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'valide', label: 'Validé', category: 'done' }] });
  source.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] });
  source.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: 'cadrage', typeKey: 'pv', obligation: 'required', evidence: { level: 'visa', visaRoles: ['sponsor'] } }];
  source.phases[0].exit.checks = [];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  await api(page, 'methods.publish', { key, version: '1.0.0' });

  // Projet de Claire sur la 1.0.0 ; Sponsor : Marie Martin (sans compte, poste seul). PV produit par un modèle à 13 sections « à rédiger ».
  const projet = await api(page, 'projects.create', { name: 'Portail usagers fictif', methodKey: key });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: 'Marie Martin' });
  const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.workspaces, 'Modele-PV.docx'), [p('Procès-verbal de recette'), ...SECTIONS.map((x) => p(`{{${x}}}`))].join(''), 'PV'), name: 'PV', methodKey: key, typeKey: 'pv' });
  await api(page, 'documents.setBindings', { versionId: modele.versions[0].id, bindings: SECTIONS.map((slot) => ({ slot, kind: 'scalar', source: 'redaction.texte', label: `À rédiger — ${slot}` })) });
  await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
  const pv = await api(page, 'items.create', { projectId: projet.id, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' });
  await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: pv.id });
  await api(page, 'items.transition', { id: pv.id, rev: (await api(page, 'items.get', { id: pv.id })).rev, to: 'valide' });

  // 1. Studio, à l'écran : l'auteur coche la case dans une version 1.1.0, puis la publie.
  const brouillon = await api(page, 'methods.createDraft', { from: { key, version: '1.0.0' } });
  expect(brouillon.version).toBe('1.1.0');
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.locator(`tr[data-method="${key}@1.1.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await frise(page).getByRole('button', { name: /^1\. Cadrage/ }).click();
  const panneau = page.getByRole('region', { name: 'Étape Cadrage' });
  const caseReserves = panneau.getByLabel(`${CASE} pour le document « PV de recette »`);
  await expect(caseReserves).not.toBeChecked();
  await caseReserves.check();
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/0 bloquant/);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  expect(((await api(page, 'methods.get', { key, version: '1.1.0' })).definition as Json).deliverables[0].evidence).toEqual({ level: 'visa', visaRoles: ['sponsor'], reserves: 'excluded' });
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.1\.0/ }).click();
  await expect(dialog).toBeHidden();
  const rev = (await api(page, 'projects.get', { id: projet.id })).project.rev;
  await api(page, 'projects.migrate', { id: projet.id, rev, toVersion: '1.1.0' });

  // 2. Claire : la ligne dit l'option ; circuit de visa sur la version 1 (13 sections à rédiger, le visa reste possible).
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Portail usagers fictif' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const ligne = page.locator('[data-expected-documents] [data-evidence-level="visa"]');
  await expect(ligne).toContainText(`preuve exigée : Visas nominatifs (Sponsor) sur la version courante — ${CASE}`);
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('visa de Marie Martin (« Sponsor ») manquant sur la version 1');
  await expect(ligne.locator('[data-sections-to-write]')).toContainText('13 sections à rédiger dans la version 1');
  await ligne.getByRole('button', { name: /PV-1 PV de recette/ }).click();
  const fiche = page.getByRole('dialog');
  const visas = fiche.getByTestId('visa-panel');
  await visas.getByTestId('visa-open').click();
  const ouvrir = visas.getByTestId('visa-open-form');
  await expect(ouvrir.getByTestId('visa-sections')).toHaveText('13 sections à rédiger dans la version 1 — le visa reste possible');
  await ouvrir.getByLabel('Relecteur', { exact: true }).fill('Marie Martin');
  await ouvrir.getByTestId('visa-open-add').click();
  await ouvrir.getByTestId('visa-open-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
  await expect(visas.getByTestId('visa-sections')).toHaveText('13 sections à rédiger dans la version 1 — le visa reste possible');
  await visas.getByRole('button', { name: 'Inscrire le visa reçu de Marie Martin' }).click();
  let form = visas.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable_with_reserves').check();
  await form.getByLabel('Motif').fill('Deux anomalies mineures à corriger');
  await form.getByLabel('Source du visa reçu').fill('courriel du 7 décembre');
  await form.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();

  // Le manque et l'endroit où agir ; « Validé » n'est pas proposé (seule l'exception justifiée reste possible).
  await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('visa de Marie Martin (« Sponsor ») avec réserves sur la version 1 : la méthode demande un visa favorable sans réserve');
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('faites changer le visa en « Favorable » dans l’encart « Visas » de la fiche du document');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // 3. Elle fait changer le visa en « Favorable », dans l'encart : la preuve est faite sur la version 1.
  await ligne.getByRole('button', { name: /PV-1 PV de recette/ }).click();
  await visas.getByRole('button', { name: 'Changer le visa reçu de Marie Martin' }).click();
  form = visas.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable').check();
  await form.getByLabel('Cause du changement').fill('Anomalies corrigées, confirmé par Marie Martin');
  await form.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toContainText('Le visa est changé');
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();
  await expect(ligne).toHaveAttribute('data-expected-document', 'provided');
  await expect(ligne).toContainText('Fourni (version 1)');
  await expect.poll(async () => (await api(page, 'phases.overview', { projectId: projet.id })).canApprove).toBe(true);

  // 4. Deux sections rédigées (version 2, éditeur natif par le pont), visée « Favorable » et validée : 11 sections à rédiger.
  const doc = await api(page, 'documents.readNative', { documentId: pv.id });
  const blocs = doc.blocks.map((_: unknown, i: number) => ({ kind: 'keep', from: i }));
  const marques = doc.blocks.map((b: Json, i: number) => [b, i] as const).filter(([b]: [Json]) => b.kind === 'text' && b.links?.[0]?.missing).map(([, i]: [Json, number]) => i);
  blocs[marques[0]] = { kind: 'text', text: 'Recette menée du 1er au 5 décembre.', from: marques[0] };
  blocs[marques[1]] = { kind: 'text', text: 'Deux anomalies mineures, corrigées.', from: marques[1] };
  await api(page, 'documents.saveNativeVersion', { documentId: pv.id, baseVersion: 1, blocks: blocs });
  const circuits = await api(page, 'docReview.list', { documentId: pv.id });
  await api(page, 'docReview.close', { circuitId: circuits.circuits[0].id });
  const v2 = (await api(page, 'documents.get', { documentId: pv.id })).versions.find((v: Json) => v.version === 2);
  const c2 = await api(page, 'docReview.open', { documentId: pv.id, versionId: v2.id, version: 2, reviewers: [{ accountId: null, name: 'Marie Martin' }] });
  await api(page, 'docReview.inscribeVisa', { reviewerId: c2.circuits[0].reviewers[0].id, verdict: 'favorable', source: 'courriel du 9 décembre' });
  for (const to of ['brouillon', 'valide']) await api(page, 'items.transition', { id: pv.id, rev: (await api(page, 'items.get', { id: pv.id })).rev, to });
  await expect(ligne).toContainText('Fourni (version 2)');
  await expect(ligne.locator('[data-sections-to-write]')).toContainText('11 sections à rédiger dans la version 2');
  await ligne.getByRole('button', { name: /PV-1 PV de recette/ }).click();
  await expect(visas.getByTestId('visa-sections').first()).toHaveText('11 sections à rédiger dans la version 2 — le visa reste possible');
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();

  // Le jalon est validé ; la version 2 est gardée avec la décision.
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).not.toContainText('Cadrage');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Preuve gardée avec la décision : « PV de recette » version 2');

  // Panne : la version 2 est altérée sur le disque. L'encart ne dit plus de nombre (jamais 0) ; le circuit et ses visas restent.
  writeFileSync(v2.absolutePath, 'fichier altéré');
  await ongletProjet(page, 'Documents');
  await page.getByRole('button', { name: /PV-1 PV de recette/ }).first().click();
  await page.getByRole('button', { name: 'Fiche et statut' }).click();
  await expect(visas.getByTestId(`visa-circuit-${c2.circuits[0].id}`)).toBeVisible();
  await expect(visas.getByTestId(`visa-reviewer-${c2.circuits[0].reviewers[0].id}`)).toHaveAttribute('data-visa-verdict', 'favorable');
  // Seule la version altérée perd son nombre (jamais « 0 ») ; la version 1, intacte, garde le sien sur son circuit précédent.
  await expect(visas.getByTestId(`visa-circuit-${c2.circuits[0].id}`)).not.toContainText('à rédiger');
  await expect(visas.locator('[data-sections-version="2"]')).toHaveCount(0);
  await expect(visas).not.toContainText('0 section');
  await expect(visas.locator('[data-sections-version="1"]')).toHaveText('13 sections à rédiger dans la version 1 — le visa reste possible');
  expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
  expect(erreurs).toEqual([]);
  await app.close();
});

test('accès limité (espace d’équipe simulé, D-291 Q25) : un compte qui ne lit pas le module Documents ne voit ni nombre ni version', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Equipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Equipe');

  const key = 'user.methode_recette';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode de recette', formatVersion: 2 });
  source.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  source.workflows.push({ key: 'pv', label: 'Cycle des procès-verbaux', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'valide', label: 'Validé', category: 'done' }] });
  source.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] });
  source.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: 'cadrage', typeKey: 'pv', obligation: 'required', evidence: { level: 'visa', visaRoles: ['sponsor'], reserves: 'excluded' } }];
  source.phases[0].exit.checks = [];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  await api(page, 'methods.publish', { key, version: '1.0.0' });
  const projet = await api(page, 'projects.create', { name: 'Portail usagers fictif', methodKey: key });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: 'Marie Martin' });
  const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.workspaces, 'Modele-PV.docx'), [p('Procès-verbal de recette'), ...SECTIONS.map((x) => p(`{{${x}}}`))].join(''), 'PV'), name: 'PV', methodKey: key, typeKey: 'pv' });
  await api(page, 'documents.setBindings', { versionId: modele.versions[0].id, bindings: SECTIONS.map((slot) => ({ slot, kind: 'scalar', source: 'redaction.texte', label: `À rédiger — ${slot}` })) });
  await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
  const pv = await api(page, 'items.create', { projectId: projet.id, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' });
  await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: pv.id });
  await api(page, 'items.transition', { id: pv.id, rev: (await api(page, 'items.get', { id: pv.id })).rev, to: 'valide' });
  const v1 = (await api(page, 'documents.get', { documentId: pv.id })).versions[0];
  const c1 = await api(page, 'docReview.open', { documentId: pv.id, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Marie Martin' }] });
  await api(page, 'docReview.inscribeVisa', { reviewerId: c1.circuits[0].reviewers[0].id, verdict: 'favorable_with_reserves', reason: 'Motif réservé', source: 'courriel du 7 décembre' });

  // Espace d'équipe simulé : Olga lit le projet, ses jalons et ses éléments, pas le module Documents.
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const olga = await api<{ id: string }>(page, 'access.createAccount', { name: 'Olga' });
  const WS = { kind: 'workspace' };
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Éléments sans documents', permissions: ['projects', 'milestones', 'items'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS })) });
  await api(page, 'access.assign', { accountId: olga.id, roleId: role.id, scope: WS });
  await api(page, 'access.selectAccount', { accountId: olga.id });

  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Portail usagers fictif' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const ligne = page.locator('[data-expected-documents] [data-evidence-level="visa"]');
  await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('pièce non vérifiable avec vos droits ou sur ce poste');
  await expect(ligne.locator('[data-sections-to-write]')).toHaveCount(0);
  for (const secret of ['à rédiger', 'version 1', 'réserves sur', 'Marie Martin']) await expect(ligne).not.toContainText(secret);
  await ligne.getByRole('button', { name: /PV-1 PV de recette/ }).click();
  const visas = page.getByRole('dialog').getByTestId('visa-panel');
  await expect(visas.getByTestId('visa-unread')).toBeVisible();
  await expect(visas).not.toContainText('à rédiger');
  await expect(visas).not.toContainText('version');
  expect(erreurs).toEqual([]);
  await app.close();
});
