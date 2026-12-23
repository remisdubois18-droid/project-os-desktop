/**
 * Registre unique des décisions (audit du 2026-12-11, FUN-07, US-032 ; D-317) sur l'application assemblée : décision créée depuis
 * l'onglet du registre, jalon prononcé et visa reçu réunis au même endroit, filtres, ouverture de la fiche ; la vue « Décisions » en
 * double a quitté la barre du projet ; rubrique d'espace avec les décisions de deux projets ; persistance après relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet, ongletsProjet, rubriqueProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api(page: Page, steps: [string, unknown][]): Promise<unknown[]> {
  return page.evaluate(async (steps) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const out: unknown[] = [];
    for (const [method, params] of steps) {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      out.push(r.data);
    }
    return out;
  }, steps);
}


test('registre des décisions : une seule liste pour les décisions, les jalons et les visas, par projet et pour l’espace', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Registre');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Registre'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Registre');

  const [alpha, beta] = (await api(page, [
    ['projects.create', { name: 'Refonte intranet', methodKey: 'builtin.phases' }],
    ['projects.create', { name: 'Migration messagerie', methodKey: 'builtin.phases' }],
  ])) as { id: string; rev: number }[];
  const docx = writeDocx(join(s.root, 'Cahier.docx'));
  const [doc] = (await api(page, [['documents.importFile', { projectId: alpha!.id, typeKey: 'document', sourcePath: docx, title: 'Cahier des charges' }]])) as { item: { id: string }; versions: { id: string }[] }[];
  const [circuit] = (await api(page, [['docReview.open', { documentId: doc!.item.id, versionId: doc!.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Lucie Bernard' }] }]])) as { circuits: { reviewers: { id: string }[] }[] }[];
  const [project] = (await api(page, [
    ['docReview.inscribeVisa', { reviewerId: circuit!.circuits[0]!.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Dater l’annexe', source: 'courriel' }],
    ['projects.get', { id: alpha!.id }],
  ]).then((r) => [r[1]])) as { project: { rev: number } }[];
  await api(page, [
    ['phases.decide', { projectId: alpha!.id, rev: project!.project.rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Urgence réglementaire' }],
    ['items.create', { projectId: beta!.id, typeKey: 'decision', title: 'Garder l’ancien serveur six mois' }],
  ]);

  // Rubrique du projet : la vue « Décisions » de la méthode n'est plus au menu du projet, le registre est dans « Risques et décisions » (S6, D-443).
  await ouvrirProjet(page, 'Refonte intranet');
  // La barre des onglets paraît une fois l'écran du projet lu (chargé à la demande, US-018) : attendre avant de la lire.
  await expect.poll(async () => (await ongletsProjet(page)).length).toBeGreaterThan(0);
  const familles = await ongletsProjet(page);
  expect(familles.flatMap((f) => f.onglets)).not.toContain('Décisions');
  expect(familles.find((f) => f.famille === 'Risques et décisions')!.onglets).toContain('Registre des décisions');
  await ongletProjet(page, 'Registre des décisions', { exact: true });
  const table = page.locator('.decision-register-table');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table.locator('tr[data-decision-source="visa"]')).toContainText('Favorable avec réserves');
  await expect(table.locator('tr[data-decision-source="visa"]')).toContainText('Réserves : Dater l’annexe');
  await expect(table.locator('tr[data-decision-source="milestone"]')).toContainText('Urgence réglementaire');

  // Créer une décision depuis le registre ; elle y apparaît, non datée, en tête.
  await page.getByRole('button', { name: 'Nouvelle décision' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Héberger l’intranet en interne');
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Données sensibles : pas de sous-traitance.');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(table.locator('tbody tr').first()).toContainText('Héberger l’intranet en interne');
  await expect(table.locator('tbody tr').first()).toContainText('Non datée');
  await expect(table.locator('tbody tr').first()).toContainText('Données sensibles : pas de sous-traitance.');
  await shot(page, 'registre-decisions-01-projet');

  // Filtres : origine, issue, texte ; « Retirer les filtres ».
  // Audit de simplicité (S4, D-450) : les filtres sont repliés sous « Filtrer ».
  await page.locator('.decision-register-more > summary').first().click();
  await page.getByLabel('Origine').selectOption({ label: 'Visa de document' });
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Origine').selectOption({ label: 'Toutes' });
  await page.getByLabel('Issue').selectOption({ label: 'Passage par exception' });
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('[data-decisions="compte"]')).toContainText('1 sur 3 décisions');
  await page.getByRole('button', { name: 'Retirer les filtres' }).click();
  await page.getByLabel('Rechercher').fill('sous-traitance');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Rechercher').fill('');

  // Ouvrir la fiche depuis le registre, prendre la décision : l'issue suit.
  await table.locator('tr[data-item-ref="D-1"]').getByRole('button', { name: /Héberger l’intranet en interne/ }).click();
  await pickPerson(dialog.getByLabel('Décideur'), 'Camille Test');
  await dialog.getByLabel('Date de décision').fill('2026-12-01');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('status').filter({ hasText: /» : Prise \(D-1\)/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(table.locator('tr[data-item-ref="D-1"]')).toContainText('Prise');
  await expect(table.locator('tr[data-item-ref="D-1"]')).toContainText('Camille Test');

  // Le jalon s'ouvre sur l'onglet « Étapes et jalons ».
  await table.locator('tr[data-decision-source="milestone"]').getByRole('button').click();
  await expect(rubriqueProjet(page, 'Étapes et jalons').and(page.locator('[aria-current="page"]'))).toBeVisible();

  // Rubrique de l'espace : les décisions des deux projets, filtrables par projet ; relance comprise.
  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Registre des décisions');
  await expect(page.getByRole('heading', { level: 1, name: 'Registre des décisions' })).toBeVisible();
  const all = page.locator('.decision-register-table');
  await expect(all.locator('tbody tr')).toHaveCount(4);
  await expect(all).toContainText('Garder l’ancien serveur six mois');
  // Filtres repliés sous « Filtrer » (S4, D-450).
  await page.locator('.decision-register-more > summary').first().click();
  await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Migration messagerie' });
  await expect(all.locator('tbody tr')).toHaveCount(1);
  await shot(page, 'registre-decisions-02-espace');
  await all.locator('tbody tr').first().getByRole('button', { name: /Garder l’ancien serveur six mois/ }).click();
  await expect(page.getByRole('dialog').getByLabel('Titre')).toHaveValue('Garder l’ancien serveur six mois');
  await app.close();
});
