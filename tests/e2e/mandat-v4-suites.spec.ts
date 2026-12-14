/**
 * Mandat D-288, tranche v4-suites — parcours du chef de projet sur l'application construite.
 *
 * 1. C (doc-b3, j2b P3) : Claire crée et génère la note de cadrage (méthode « Services et changements » 2.2.0), clique « Modifier
 *    dans Project OS » : la section « Contexte » se présente « Paragraphe N (à rédiger) », sans le badge « reliée à la donnée » ;
 *    le responsable du projet reste une valeur reliée, avec son badge. Rédigée et enregistrée (version 2) : la section ne se dit
 *    plus « à rédiger ».
 * 2. D (j3b, CH-12) : Go MEP avec deux porteurs du « PV de recette » (preuve exigée : visas du Sponsor) — PV-1 « Validé » en
 *    version 1 sans visa, PV-2 « Validé » en version 2 avec le visa de Marie Martin. « Préparer la demande de décision… » cite le
 *    même porteur que « Documents à fournir ». Panne (version concurrente) : une version 3 arrive sur PV-2 ; l'écran et le message
 *    changent ensemble. Aucune ligne de plus au Journal.
 *
 * Le parcours D suppose les rôles du projet passés à la fenêtre par l'écran du jalon (passage demandé à la coordination,
 * `PhasesTab.tsx` et `ClosurePanel.tsx`, posé par la coordination) : sans lui, la fenêtre juge les visas sans les rôles
 * (`roles ?? []`) et cite le premier porteur en cours, PV-1.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

async function espace(page: Page, dossier: string, nom: string) {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(dossier);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('C — éditeur de Project OS sur une note de cadrage générée : « Paragraphe N (à rédiger) », sans badge de valeur reliée', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await espace(page, join(s.workspaces, 'Livrables'), 'Espace livrables');
  await api(page, 'methods.importDefinition', { definition: services_2_2_0 });
  await api(page, 'projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Camille Exemple' } });
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Messagerie fictive' }).click();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  await page.getByRole('dialog', { name: 'Créer un livrable' }).getByRole('button', { name: 'Créer ce livrable : Note de cadrage' }).click();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  const editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-version', '1');
  await editor.getByTestId('native-start').click();
  await expect(editor).toHaveAttribute('data-native-mode', 'edit');

  // La section « Contexte » : son champ porte le marqueur en indication et se nomme « Paragraphe N (à rédiger) ».
  const contexte = editor.locator('textarea[placeholder="[Valeur absente : À rédiger — contexte]"]');
  await expect(contexte).toHaveCount(1);
  const id = (await contexte.getAttribute('id'))!;
  const label = editor.locator(`label[for="${id}"]`);
  await expect(label).toHaveText(/^Paragraphe \d+ \(à rédiger\)$/);
  // Le badge « reliée à la donnée » n'accompagne pas une section à rédiger.
  const bloc = editor.locator('.native-block', { has: contexte });
  await expect(bloc.getByText('reliée à la donnée')).toHaveCount(0);
  // Les sections à rédiger de la note sont toutes dites ainsi ; aucune ne se dit « valeur reliée ».
  const aRediger = editor.locator('label', { hasText: /^Paragraphe \d+ \(à rédiger\)$/ });
  expect(await aRediger.count()).toBeGreaterThan(1);
  for (const t of await editor.locator('textarea[placeholder^="[Valeur absente : À rédiger"]').all()) {
    await expect(editor.locator(`label[for="${(await t.getAttribute('id'))!}"]`)).toHaveText(/\(à rédiger\)$/);
  }
  // Une valeur reliée ordinaire (responsable du projet) garde son badge.
  await expect(editor.getByText('reliée à la donnée').first()).toBeVisible();
  await shot(page, 'v4-suites-editeur-a-rediger');

  // Rédigée puis enregistrée : version 2, le texte est gardé ; rouverte, la section n'est plus « à rédiger ».
  await contexte.fill('Remplacer le relais de messagerie fictif avant la fin du contrat.');
  await editor.getByLabel('Note de version').fill('Contexte rédigé');
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await editor.getByTestId('native-start').click();
  const redige = editor.locator('textarea', { hasText: 'Remplacer le relais de messagerie fictif' });
  await expect(redige).toHaveCount(1);
  await expect(editor.locator(`label[for="${(await redige.getAttribute('id'))!}"]`)).not.toContainText('à rédiger');
  expect(erreurs).toEqual([]);
  await app.close();
});

/** Go MEP strict, preuve exigée « visas du Sponsor » : PV-1 validé en V1 sans visa, PV-2 validé en V2 avec le visa de Marie Martin. */
async function goMep(page: Page, dossier: string) {
  await espace(page, dossier, 'Go MEP');
  const key = 'user.go_mep_deux';
  const definition = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(definition, { key, version: '1.0.0', name: 'Go MEP strict (deux porteurs)', formatVersion: 2 });
  definition.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  definition.workflows.push({ key: 'pv', label: 'Cycle des procès-verbaux', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'valide', label: 'Validé', category: 'done' }] });
  definition.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] });
  const phase = definition.phases[0];
  definition.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: phase.key, typeKey: 'pv', obligation: 'required', point: 'pt_go', evidence: { level: 'visa', visaRoles: ['sponsor'] } }];
  phase.points = [{ id: 'pt_go', label: 'Go MEP', level: 'required', deciderRole: 'sponsor', checks: [] }];
  phase.exit = { ...phase.exit, deciderRole: 'sponsor', checks: [] };
  await api(page, 'methods.importDefinition', { definition });
  const projet = await api(page, 'projects.create', { name: 'Mise en production', methodKey: key, methodVersion: '1.0.0' });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: 'Marie Martin' });
  const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(dossier, '..', 'Modele-PV.docx'), p('Procès-verbal de recette'), 'PV'), name: 'PV', methodKey: key, typeKey: 'pv' });
  await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
  const valider = async (id: string) => api(page, 'items.transition', { id, rev: (await api(page, 'items.get', { id })).rev, to: 'valide' });
  // PV-1 : version 1, validé, aucun visa.
  const pv1 = await api(page, 'items.create', { projectId: projet.id, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' });
  await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: pv1.id });
  await valider(pv1.id);
  // PV-2 : version 2, validé, visa favorable de Marie Martin sur la version 2.
  const pv2 = await api(page, 'items.create', { projectId: projet.id, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' });
  await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: pv2.id });
  await api(page, 'documents.importVersion', { documentId: pv2.id, sourcePath: writeDocx(join(dossier, '..', 'PV-v2.docx'), p('Procès-verbal corrigé'), 'PV') });
  await valider(pv2.id);
  const v2 = (await api(page, 'documents.get', { documentId: pv2.id })).versions.find((v: Json) => v.version === 2);
  const c = await api(page, 'docReview.open', { documentId: pv2.id, versionId: v2.id, version: 2, reviewers: [{ accountId: null, name: 'Marie Martin' }] });
  await api(page, 'docReview.inscribeVisa', { reviewerId: c.circuits[0].reviewers[0].id, verdict: 'favorable', source: 'courriel du 7 décembre' });
  return { projet, pv1, pv2 };
}

test('D — demande de décision du Go MEP avec deux porteurs : le message cite le porteur de « Documents à fournir » ; version concurrente', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const dossier = join(s.workspaces, 'GoMEP');
  const { projet, pv2 } = await goMep(page, dossier);
  const avant = (await api<unknown[]>(page, 'history.list', { projectId: projet.id })).length;

  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Mise en production' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  // « Documents à fournir » : fourni par PV-2 (version 2, visée).
  const ligne = page.locator('[data-expected-documents] li', { hasText: 'PV de recette' });
  await expect(ligne).toHaveAttribute('data-expected-document', 'provided');
  await expect(ligne).toContainText('Fourni (version 2) : PV-2 PV de recette');

  const point = page.locator('li[data-point="pt_go"]');
  await point.getByRole('button', { name: 'Préparer la demande de décision du point « Go MEP »…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Demande de décision' });
  const apercu = dialog.locator('[data-decision-request="preview"]');
  await expect(apercu).toContainText('- PV-2 « PV de recette » : version 2 à transmettre ; preuve exigée : Visas nominatifs (Sponsor) sur la version courante');
  await expect(apercu).not.toContainText('PV-1');
  await expect(apercu).not.toContainText('plusieurs documents le portent');
  await expect(dialog.locator('[data-decision-request="attach"]')).toContainText('PV-2 « PV de recette » — version 2');
  await shot(page, 'v4-suites-demande-deux-porteurs');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Panne (version concurrente) : une version 3 arrive sur PV-2 ; son visa porte sur la version 2. Plus aucun porteur ne fait
  // preuve : l'écran et le message citent le même porteur en cours (règle de l'écran : le premier).
  await api(page, 'documents.importVersion', { documentId: pv2.id, sourcePath: writeDocx(join(dossier, '..', 'PV-v3.docx'), p('Procès-verbal, troisième version'), 'PV') });
  await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
  const cite = (await ligne.locator('[data-evidence-gaps] button').innerText()).trim();
  expect(cite).toMatch(/^PV-[12] PV de recette$/);
  await point.getByRole('button', { name: 'Préparer la demande de décision du point « Go MEP »…' }).click();
  await expect(apercu).toContainText(`- ${cite.replace(' PV de recette', '')} « PV de recette » :`);
  await expect(apercu).not.toContainText('plusieurs documents le portent');
  await page.keyboard.press('Escape');

  // Aucune ligne de plus au Journal du projet que la version importée par l'essai.
  const apres = (await api<Json[]>(page, 'history.list', { projectId: projet.id })).length;
  expect(apres - avant).toBeLessThanOrEqual(1);
  expect(erreurs).toEqual([]);
  await app.close();
});
