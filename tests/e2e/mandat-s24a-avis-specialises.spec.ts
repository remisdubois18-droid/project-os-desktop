/**
 * Mandat D-288, tranche s24a (situation 24 : avis SSI, visa métier) — dans l'application assemblée (Electron réel ; poste seul,
 * D-289). La méthode déclare un rôle par nature d'avis (« RSSI », « Référent métier ») et exige leurs visas sur le « Dossier de
 * sécurité ». Claire nomme Paul Durand et Sophie Bernard dans « Rôles du projet », puis, depuis la fiche du dossier, inscrit l'avis
 * SSI reçu par courriel et le visa métier, dans deux circuits successifs sur la version 2. L'encart « Visas » dit le rôle de chacun
 * à côté de son visa ; « Étapes et jalons » dit le document fourni (version 2).
 *
 * Panne : l'avis SSI est d'abord inscrit sur la version 1 ; le jalon dit « manquant sur la version 2, visé en version 1 seulement »
 * et le rôle reste dit sur la ligne de la V1. Réouverture : l'application relancée sur le même bac à sable dit encore les rôles, le
 * document fourni et le passage possible.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';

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
// Mandat D-288, j4b (D-298, remplace le choix 7 de s24a) : un visa inscrit à l'écran garde le rôle tenu au moment du visa.
// Avant : « rôle « RSSI » » (rôle d'aujourd'hui) ; après : « rôle « RSSI » au moment du visa ».
const ROLE_RSSI = 'rôle « RSSI » au moment du visa';
const ROLE_METIER = 'rôle « Référent métier » au moment du visa';

/** Ouvre un circuit sur la version demandée pour un relecteur sans compte et inscrit son visa reçu. */
async function circuitInscrit(page: Page, version: number, nom: string, source: string, clore: boolean): Promise<void> {
  const visas = page.getByRole('dialog').getByTestId('visa-panel');
  await visas.getByTestId('visa-open').click();
  const ouvrir = visas.getByTestId('visa-open-form');
  await ouvrir.getByLabel('Version à viser').selectOption({ label: `Version ${version}` });
  await ouvrir.getByLabel('Relecteur', { exact: true }).fill(nom);
  await ouvrir.getByTestId('visa-open-add').click();
  await ouvrir.getByTestId('visa-open-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
  await visas.getByRole('button', { name: `Inscrire le visa reçu de ${nom}` }).click();
  const form = visas.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable').check();
  await form.getByLabel('Source du visa reçu').fill(source);
  await form.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
  if (clore) {
    await visas.getByTestId('visa-close').click();
    await visas.getByTestId('visa-end-submit').click();
    await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa clos. Le document n’a pas changé d’état.');
  }
}

/** Ligne d'un relecteur dans l'encart (circuit ouvert ou circuits précédents), par son nom et la version du circuit. */
const ligneRelecteur = (page: Page, version: number, nom: string) =>
  page.getByRole('dialog').locator('[data-testid^="visa-circuit-"]', { hasText: `version ${version}` }).locator('.doc-visas-reviewer', { hasText: nom });

test('avis SSI puis visa métier : rôle dit dans l’encart, document fourni ; panne sur la version 1 ; réouverture', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    const erreurs: string[] = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    await page.getByLabel('Nom de l’espace').fill('Avis');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Avis'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Avis');

    // Méthode (par le pont) : un rôle par nature d'avis ; le « Dossier de sécurité » exige les visas des deux rôles.
    const key = 'user.avis_specialises';
    const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
    Object.assign(source, { key, version: '1.0.0', name: 'Méthode à avis', formatVersion: 2 });
    source.projectRoles = [{ key: 'rssi', label: 'RSSI' }, { key: 'metier', label: 'Référent métier' }];
    source.workflows.push({ key: 'dossier', label: 'Cycle des dossiers', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'valide', label: 'Validé', category: 'done' }] });
    source.objectTypes.push({ key: 'dossier', label: 'Dossier', pluralLabel: 'Dossiers', refPrefix: 'DOS', traits: ['document'], workflow: 'dossier', fields: [] });
    source.deliverables = [{ id: 'doc_ssi', label: 'Dossier de sécurité', phase: 'cadrage', typeKey: 'dossier', obligation: 'required', evidence: { level: 'visa', visaRoles: ['rssi', 'metier'] } }];
    source.phases[0].exit.checks = [];
    await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
    await api(page, 'methods.publish', { key, version: '1.0.0' });

    // Projet « Portail des démarches » ; dossier produit par un modèle (V1), version 2 importée, validé.
    const projet = await api(page, 'projects.create', { name: 'Portail des démarches', methodKey: key });
    const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.workspaces, 'Modele-DOS.docx'), p('Dossier de sécurité'), 'DOS'), name: 'Dossier', methodKey: key, typeKey: 'dossier' });
    await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
    const dossier = await api(page, 'items.create', { projectId: projet.id, typeKey: 'dossier', title: 'Dossier de sécurité', methodElement: 'doc_ssi' });
    await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: dossier.id });
    await api(page, 'documents.importVersion', { documentId: dossier.id, sourcePath: writeDocx(join(s.workspaces, 'DOS-v2.docx'), p('Dossier de sécurité corrigé'), 'DOS') });
    await api(page, 'items.transition', { id: dossier.id, rev: (await api(page, 'items.get', { id: dossier.id })).rev, to: 'valide' });

    await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Portail des démarches' }).click();
    await ongletProjet(page, 'Étapes et jalons');

    // À l'écran : nommer les deux personnes dans « Rôles du projet ».
    const roles = page.locator('[data-phases="roles"]');
    await pickPerson(page.getByLabel('Personne du rôle « RSSI »'), 'Paul Durand');
    await roles.locator('tr[data-role="rssi"]').getByRole('button', { name: 'Enregistrer' }).click();
    await pickPerson(page.getByLabel('Personne du rôle « Référent métier »'), 'Sophie Bernard');
    await roles.locator('tr[data-role="metier"]').getByRole('button', { name: 'Enregistrer' }).click();
    const ligne = page.locator('[data-expected-documents] [data-evidence-level="visa"]');
    await expect(ligne.locator('[data-evidence-gaps]')).toContainText('visa de Paul Durand (« RSSI ») manquant sur la version 2');
    await expect(ligne.locator('[data-evidence-gaps]')).toContainText('visa de Sophie Bernard (« Référent métier ») manquant sur la version 2');

    // Panne : l'avis SSI est d'abord inscrit sur la version 1. Le rôle est dit sur la ligne de la V1 ; le jalon attend la V2.
    await ligne.getByRole('button', { name: /DOS-1 Dossier de sécurité/ }).click();
    const fiche = page.getByRole('dialog');
    await circuitInscrit(page, 1, 'Paul Durand', 'courriel du 10/12', true);
    await fiche.getByTestId('visa-past').locator('summary').click();
    await expect(ligneRelecteur(page, 1, 'Paul Durand').getByTestId('visa-reviewer-role')).toHaveText(ROLE_RSSI);
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
    await expect(ligne.locator('[data-evidence-gaps]')).toContainText('visa de Paul Durand (« RSSI ») manquant sur la version 2, visé en version 1 seulement');

    // Correction : avis SSI sur la V2 (courriel du 12/12), circuit clos ; second circuit pour le visa métier.
    await ligne.getByRole('button', { name: /DOS-1 Dossier de sécurité/ }).click();
    await circuitInscrit(page, 2, 'Paul Durand', 'courriel du 12/12', true);
    await circuitInscrit(page, 2, 'Sophie Bernard', 'réunion du 14/12', false);
    await fiche.getByTestId('visa-past').locator('summary').click();
    await expect(ligneRelecteur(page, 2, 'Sophie Bernard').getByTestId('visa-reviewer-role')).toHaveText(ROLE_METIER);
    await expect(ligneRelecteur(page, 2, 'Paul Durand').getByTestId('visa-reviewer-role')).toHaveText(ROLE_RSSI);
    await expect(ligneRelecteur(page, 1, 'Paul Durand').getByTestId('visa-reviewer-role')).toHaveText(ROLE_RSSI);
    // Le texte du visa ne change pas : le rôle est à part.
    await expect(ligneRelecteur(page, 2, 'Paul Durand')).toContainText('source : courriel du 12/12');
    await expect(fiche.getByTestId('visa-panel')).not.toContainText('(s)');
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    await expect(ligne).toHaveAttribute('data-expected-document', 'provided');
    await expect(ligne).toContainText('Fourni (version 2)');
    await expect.poll(async () => (await api(page, 'phases.overview', { projectId: projet.id })).canApprove).toBe(true);
    expect(erreurs).toEqual([]);
    await app.close();

    // Réouverture sur le même bac à sable : rôles dits, document fourni, passage possible.
    ({ app, page } = await launch(s));
    await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Portail des démarches' }).click();
    await ongletProjet(page, 'Étapes et jalons');
    const ligne2 = page.locator('[data-expected-documents] [data-evidence-level="visa"]');
    await expect(ligne2).toHaveAttribute('data-expected-document', 'provided');
    await expect(ligne2).toContainText('Fourni (version 2)');
    await expect.poll(async () => (await api(page, 'phases.overview', { projectId: projet.id })).canApprove).toBe(true);
    // Passage possible, à l'écran : « Validé » est proposé dans la décision du jalon (rien n'est décidé ici).
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await expect(page.getByRole('dialog').getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(1);
    await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await ligne2.getByRole('button', { name: /DOS-1 Dossier de sécurité/ }).click();
    await page.getByRole('dialog').getByTestId('visa-past').locator('summary').click();
    await expect(ligneRelecteur(page, 2, 'Sophie Bernard').getByTestId('visa-reviewer-role')).toHaveText(ROLE_METIER);
    await expect(ligneRelecteur(page, 2, 'Paul Durand').getByTestId('visa-reviewer-role')).toHaveText(ROLE_RSSI);
  } finally {
    await app.close();
  }
});
