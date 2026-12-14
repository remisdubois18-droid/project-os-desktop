/**
 * Mandat D-288, lot 2 point 4 — preuve exigée au jalon, dans l'application assemblée (Electron réel ; poste seul, D-289 Q4).
 *
 * Parcours : l'auteur de la méthode règle au Studio, à l'écran, « Preuve exigée au jalon » = « Visas nominatifs » (rôle Sponsor, version
 * courante) pour le « PV de recette » ; publication. Le chef de projet voit dans « Étapes et jalons » ce qui manque et où le fournir ;
 * le passage n'offre pas « Validé ». Il ouvre la fiche du PV depuis la ligne, ouvre le circuit de visa et inscrit le visa reçu du
 * Sponsor : « Fourni (version 1) ». Panne : une version 2 arrive ; la ligne dit « manquant sur la version 2, visé en version 1
 * seulement », le visa de V1 reste sur V1 et le passage est de nouveau refusé. V2 visée puis validée (version identifiée + visas) :
 * passage validé, preuve gardée à l'historique.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox } from './app';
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

test('preuve exigée au jalon : visas nominatifs réglés au Studio, manque expliqué, visa reçu inscrit, V2 arrivée, passage', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Preuves');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Preuves'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Preuves');

  // Méthode de départ (par le pont) : un rôle « Sponsor », une sorte « Procès-verbal » de trait document, le « PV de recette »
  // obligatoire à la sortie du cadrage, sans réglage de preuve (déclaration simple).
  const key = 'user.methode_preuve';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode à preuve', formatVersion: 2 });
  source.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  source.workflows.push({
    key: 'pv',
    label: 'Cycle des procès-verbaux',
    initial: 'brouillon',
    states: [
      { key: 'brouillon', label: 'Brouillon', category: 'todo' },
      { key: 'valide', label: 'Validé', category: 'done' },
    ],
  });
  source.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] });
  source.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: 'cadrage', typeKey: 'pv', obligation: 'required' }];
  // Seul le document attendu décide du passage du cadrage (les prérequis « livrables » de la méthode fournie sont retirés).
  source.phases[0].exit.checks = [];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });

  // Studio, à l'écran : « Preuve exigée au jalon ».
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await frise(page).getByRole('button', { name: /^1\. Cadrage/ }).click();
  const panneau = page.getByRole('region', { name: 'Étape Cadrage' });
  await panneau.getByLabel('Preuve exigée au jalon pour le document « PV de recette »').selectOption({ label: 'Visas nominatifs' });
  // Panne de saisie : visas exigés sans rôle → bloquant signalé, corrigé à l'écran.
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/[1-9]\d* bloquant/);
  await panneau.getByLabel('Visa du rôle « Sponsor » pour le document « PV de recette »').check();
  await expect(panneau.getByLabel('Version visée pour le document « PV de recette »')).toHaveValue('current');
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/0 bloquant/);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre.deliverables[0].evidence).toEqual({ level: 'visa', visaRoles: ['sponsor'] });
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();

  // Projet, rôle attribué par son nom (poste seul), PV produit par un modèle sur l'élément qui porte le document, « Validé ».
  const projet = await api(page, 'projects.create', { name: 'Recette réseau école', methodKey: key });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: 'Dominique Durand' });
  const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.workspaces, 'Modele-PV.docx'), p('Procès-verbal de recette'), 'PV'), name: 'PV', methodKey: key, typeKey: 'pv' });
  await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
  const pv = await api(page, 'items.create', { projectId: projet.id, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' });
  await api(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, documentId: pv.id });
  const brouillon = await api(page, 'items.get', { id: pv.id });
  await api(page, 'items.transition', { id: pv.id, rev: brouillon.rev, to: 'valide' });

  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Recette réseau école' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const ligne = page.locator('[data-expected-documents] [data-evidence-level="visa"]');
  await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
  await expect(ligne).toContainText('preuve exigée : Visas nominatifs (Sponsor) sur la version courante');
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('visa de Dominique Durand (« Sponsor ») manquant sur la version 1');
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('ouvrez un circuit de visa sur cette version dans la fiche du document');
  await expect(page.getByText(/Manquant : « PV de recette » \(visa de Dominique Durand/)).toBeVisible();
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Où le fournir : la ligne ouvre la fiche du PV ; circuit sur la version 1, visa reçu inscrit avec sa source.
  await ligne.getByRole('button', { name: /PV-1 PV de recette/ }).click();
  const fiche = page.getByRole('dialog');
  const visas = fiche.getByTestId('visa-panel');
  await visas.getByTestId('visa-open').click();
  const ouvrir = visas.getByTestId('visa-open-form');
  await ouvrir.getByLabel('Relecteur', { exact: true }).fill('Dominique Durand'); // poste seul : tout relecteur est sans compte
  await ouvrir.getByTestId('visa-open-add').click();
  await ouvrir.getByTestId('visa-open-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
  await visas.getByRole('button', { name: 'Inscrire le visa reçu de Dominique Durand' }).click();
  const form = visas.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable').check();
  await form.getByLabel('Source du visa reçu').fill('courriel du 7 décembre');
  await form.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();
  await expect(ligne).toHaveAttribute('data-expected-document', 'provided');
  await expect(ligne).toContainText('Fourni (version 1)');
  // Le noyau dit la même chose que la ligne (une seule règle).
  await expect.poll(async () => (await api(page, 'phases.overview', { projectId: projet.id })).canApprove).toBe(true);

  // Panne : une version 2 arrive (fichier importé). Le visa de V1 reste sur V1 ; le jalon attend le visa de V2.
  await api(page, 'documents.importVersion', { documentId: pv.id, sourcePath: writeDocx(join(s.workspaces, 'PV-v2.docx'), p('Procès-verbal corrigé'), 'PV') });
  await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('manquant sur la version 2, visé en version 1 seulement');
  const circuits = await api(page, 'docReview.list', { documentId: pv.id });
  expect(circuits.circuits.map((c: Json) => [c.version, c.reviewers.map((r: Json) => r.verdict)])).toEqual([[1, ['favorable']]]);
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // V2 visée (visa reçu inscrit) : passage validé ; la version qui fait preuve est gardée avec la décision.
  await api(page, 'docReview.close', { circuitId: circuits.circuits[0].id });
  const detail = await api(page, 'documents.get', { documentId: pv.id });
  const v2 = detail.versions.find((v: Json) => v.version === 2);
  const c2 = await api(page, 'docReview.open', { documentId: pv.id, versionId: v2.id, version: 2, reviewers: [{ accountId: null, name: 'Dominique Durand' }] });
  await api(page, 'docReview.inscribeVisa', { reviewerId: c2.circuits[0].reviewers[0].id, verdict: 'favorable', source: 'courriel du 8 décembre' });
  // Visas = version identifiée + visas (L2.4-e) : la V2 visée reste à examiner tant qu'elle n'est pas validée ; le chef de projet la valide.
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('version 2 à examiner, la version validée est la 1');
  await expect(ligne.locator('[data-evidence-gaps]')).toContainText('examinez la dernière version puis validez-la depuis la fiche du document');
  for (const to of ['brouillon', 'valide']) await api(page, 'items.transition', { id: pv.id, rev: (await api(page, 'items.get', { id: pv.id })).rev, to });
  await expect(ligne).toContainText('Fourni (version 2)');
  await expect.poll(async () => (await api(page, 'phases.overview', { projectId: projet.id })).canApprove).toBe(true);
  await expect(page.getByText('1 sur 1 fourni.')).toBeVisible();
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Réalisation');
  await ongletProjet(page, 'Historique');
  // La décision cite le document qui a fait preuve ; la version, fait du module Documents, est sur sa ligne « Preuve » (relecture de j2, D-267).
  await expect(page.locator('.project-history')).toContainText('validé — preuve : « PV de recette »');
  await expect(page.locator('.project-history')).toContainText('Preuve gardée avec la décision : « PV de recette » version 2');
  expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
  expect(erreurs).toEqual([]);
  await app.close();
});
