/**
 * BAO-21, étape 3 (UC-27, UC-36), application assemblée, deux comptes sur un poste d'équipe : circuit de visa d'un document.
 * Camille ouvre un circuit sur la version 1 d'un document (Lucie, compte de l'équipe ; Maître Durand, sans compte) ; un relecteur
 * « sans compte » du nom d'un compte est refusé ; elle inscrit le visa reçu de Maître Durand avec sa source ; elle ne peut pas poser
 * le visa de Lucie. Lucie reçoit la demande dans « Pour vous », pose son visa elle-même, puis le change en disant la cause.
 * L'historique garde l'ancien visa, le nouveau et la cause. **L'état et la révision du document n'ont pas changé**, même après la
 * clôture du circuit : le logiciel ne valide rien.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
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

interface ItemState { state: string | null; rev: number }
interface Event { action: string; actorName: string; data: Record<string, unknown> }

async function openDocumentSheet(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet visas' }).click();
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="DOC-1"]').click();
  await page.locator('.documents-document[data-document-ref="DOC-1"]').getByRole('button', { name: 'Fiche et statut' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titre')).toHaveValue('Cahier des charges');
  return dialog;
}

test('visas : ouvrir un circuit, inscrire un visa reçu, viser, changer avec cause ; état du document inchangé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lucie = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lucie' });
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Projet visas', methodKey: 'builtin.simple', fields: {} });
  await api(page, 'access.shareProject', { projectId: p.id, accountId: lucie.id, level: 'write' });
  const doc = await api<{ item: { id: string; ref: string } }>(page, 'documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: writeDocx(join(s.workspaces, 'Cahier.docx')), title: 'Cahier des charges' });
  expect(doc.item.ref).toBe('DOC-1');
  const before = await api<ItemState>(page, 'items.get', { id: doc.item.id });
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await expect(page.getByTestId('menu-model-choice')).toBeHidden();

  // Camille ouvre la fiche du document : l'encart « Visas » y est, sans circuit.
  let dialog = await openDocumentSheet(page);
  let panel = dialog.getByTestId('visa-panel');
  await expect(panel.getByRole('heading', { name: 'Visas' })).toBeVisible();
  await expect(panel).toContainText('Aucun circuit de visa sur ce document.');
  await expect(panel).toContainText('Le logiciel ne pose aucun visa et ne change jamais l’état du document');

  // Ouvrir un circuit : version 1 proposée, Lucie (compte), Maître Durand (sans compte) ; homonyme d'un compte refusé.
  await panel.getByTestId('visa-open').click();
  const openForm = panel.getByTestId('visa-open-form');
  await expect(openForm.getByLabel('Version à viser')).toHaveValue(/.+/);
  await openForm.getByTestId('visa-open-submit').click();
  await expect(openForm.getByRole('alert')).toContainText('Nommez au moins un relecteur.');
  await openForm.getByTestId('visa-open-account-Lucie').check();
  await openForm.getByLabel('Relecteur sans compte (prestataire, personne extérieure)').fill('Lucie');
  await openForm.getByTestId('visa-open-add').click();
  await expect(openForm.getByRole('alert')).toContainText('choisissez ce compte comme relecteur');
  await openForm.getByLabel('Relecteur sans compte (prestataire, personne extérieure)').fill('Maître Durand');
  await openForm.getByTestId('visa-open-add').click();
  await expect(openForm.getByTestId('visa-open-named')).toContainText('Maître Durand');
  await openForm.getByLabel('Date souhaitée pour les visas').fill('2027-03-12');
  await openForm.getByTestId('visa-open-submit').click();
  await expect(panel.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
  const state = panel.locator('[data-testid^="visa-state-"]').first();
  await expect(state).toHaveText('Circuit ouvert — Aucun visa sur 2');
  await expect(panel).toContainText('version 1');
  await expect(panel).toContainText('12/03/2027');
  await expect(panel).toContainText('Lucie : visa attendu');

  // Camille ne peut pas poser le visa de Lucie : aucun geste n'est proposé sur sa ligne ; elle inscrit le visa reçu de Maître Durand.
  await expect(panel.locator('[data-testid^="visa-give-"]')).toHaveCount(0);
  await expect(panel.locator('[data-testid^="visa-inscribe-"]')).toHaveCount(1);
  await panel.getByRole('button', { name: 'Inscrire le visa reçu de Maître Durand' }).click();
  let form = panel.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-unfavorable').check();
  await form.getByTestId('visa-submit').click();
  await expect(form.getByRole('alert')).toContainText('demande un motif');
  await form.getByLabel('Motif').fill('Clause 4 refusée');
  await form.getByTestId('visa-submit').click();
  await expect(form.getByRole('alert')).toContainText('s’inscrit avec sa source');
  await form.getByLabel('Source du visa reçu').fill('courriel du 3 mars');
  await form.getByTestId('visa-submit').click();
  await expect(panel.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
  await expect(state).toHaveText('Circuit ouvert — 1 visa sur 2, 1 défavorable');
  await expect(panel).toContainText(/Visa de Maître Durand : Défavorable, inscrit par Camille Test le .*, source : courriel du 3 mars/);
  await expect(panel).not.toContainText('posé par Maître Durand');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Lucie : la demande est dans « Pour vous » ; la ligne ouvre la fiche du document.
  await api(page, 'access.selectAccount', { accountId: lucie.id });
  await expect(page.getByTestId('current-account')).toContainText('Lucie');
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByTestId('activity-count')).toHaveText('Pour vous 1');
  await page.getByTestId('reminders-button').click();
  const request = page.getByTestId('activity-section').locator('[data-activity-kind="visa_request"]');
  await expect(request).toContainText('Camille Test vous demande votre visa sur la version 1 · Projet visas');
  await request.click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titre')).toHaveValue('Cahier des charges');
  panel = dialog.getByTestId('visa-panel');

  // Elle pose son visa elle-même (réserve : motif exigé), sans geste possible sur le visa reçu de Maître Durand.
  await expect(panel.locator('[data-testid^="visa-inscribe-"]')).toHaveCount(0);
  await expect(panel.locator('[data-testid^="visa-change-"]')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Poser mon visa' }).click();
  form = panel.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable_with_reserves').check();
  await form.getByLabel('Motif').fill('Chapitre 3 à préciser');
  await form.getByTestId('visa-submit').click();
  await expect(panel.getByTestId('visa-notice')).toHaveText('Votre visa est posé.');
  await expect(panel).toContainText(/Visa de Lucie : Favorable avec réserves, posé par Lucie le /);
  await expect(panel).toContainText('Motif : Chapitre 3 à préciser');
  const lucieState = panel.locator('[data-testid^="visa-state-"]').first();
  await expect(lucieState).toHaveText('Circuit ouvert — 2 visas sur 2, 1 réserve, 1 défavorable');

  // Elle change son visa : sans cause, refusé ; avec la cause, l'encart la montre.
  await panel.getByRole('button', { name: 'Changer mon visa' }).click();
  form = panel.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable').check();
  await form.getByLabel('Motif').fill('');
  await form.getByTestId('visa-submit').click();
  await expect(form.getByRole('alert')).toContainText('écrivez la cause du changement');
  await form.getByLabel('Cause du changement').fill('Précision reçue par courriel');
  await form.getByTestId('visa-submit').click();
  await expect(panel.getByTestId('visa-notice')).toContainText('Le visa est changé');
  await expect(panel).toContainText(/Visa de Lucie : Favorable, posé par Lucie le /);
  await expect(panel).toContainText(/Changé le .* — cause : Précision reçue par courriel/);
  await expect(lucieState).toHaveText('Circuit ouvert — 2 visas sur 2, 1 défavorable');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Sa demande est servie : plus de nouveauté pour elle.
  await expect(page.getByTestId('activity-count')).toHaveCount(0);

  // L'historique garde chaque geste, l'ancien visa et la cause ; le document n'a changé ni d'état ni de révision.
  const events = await api<Event[]>(page, 'history.list', { entityId: doc.item.id, kinds: ['document_review'] });
  expect(events.map((e) => [e.action, e.actorName]).reverse()).toEqual([
    ['docReview.opened', 'Camille Test'],
    ['docReview.visaInscribed', 'Camille Test'],
    ['docReview.visaGiven', 'Lucie'],
    ['docReview.visaChanged', 'Lucie'],
  ]);
  expect(events[0]!.data).toMatchObject({ verdict: 'favorable', before: { verdict: 'favorable_with_reserves', reason: 'Chapitre 3 à préciser' }, cause: 'Précision reçue par courriel' });
  expect(await api<ItemState>(page, 'items.get', { id: doc.item.id })).toMatchObject({ state: before.state, rev: before.rev });

  // Camille : « Pour vous » dit le visa de Lucie ; elle clôt le circuit ; le document ne change toujours pas.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille Test');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByTestId('activity-count')).toHaveText('Pour vous 1');
  await page.getByTestId('reminders-button').click();
  await expect(page.getByTestId('activity-section').locator('[data-activity-kind="visa_changed"]')).toContainText('Lucie a changé son visa sur la version 1 : Favorable · Projet visas');
  await page.keyboard.press('Escape');
  dialog = await openDocumentSheet(page);
  panel = dialog.getByTestId('visa-panel');
  // L'historique de la fiche montre chaque geste en clair, avec l'ancien visa, le nouveau et la cause (aucune clé technique).
  const history = dialog.locator('.history-list');
  await expect(history).toContainText('Visa changé (version 1) : Favorable avec réserves → Favorable — cause : Précision reçue par courriel');
  await expect(history).toContainText('Visa reçu de Maître Durand inscrit (version 1) : Défavorable — motif : Clause 4 refusée — source : courriel du 3 mars');
  await expect(history).not.toContainText('docReview.');
  await panel.getByTestId('visa-close').click();
  await expect(panel.getByTestId('visa-end-confirm')).toContainText('Le document ne change pas d’état');
  await panel.getByTestId('visa-end-submit').click();
  await expect(panel.getByTestId('visa-notice')).toHaveText('Circuit de visa clos. Le document n’a pas changé d’état.');
  await expect(panel.getByTestId('visa-past').locator('summary')).toHaveText('Circuits précédents (1)');
  await expect(panel.getByTestId('visa-open')).toBeVisible();
  await expect(panel.locator('[data-testid^="visa-change-"], [data-testid^="visa-give-"], [data-testid^="visa-inscribe-"]')).toHaveCount(0);
  expect(await api<ItemState>(page, 'items.get', { id: doc.item.id })).toMatchObject({ state: before.state, rev: before.rev });
  await page.keyboard.press('Escape');
  await app.close();
});
