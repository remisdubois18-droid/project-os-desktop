/**
 * Mandat D-288, tranche suites-libelles — parcours sur le produit construit (données fictives, poste seul, D-289) :
 * (a) point 4 : Claire valide « Go MEP » avec réserves et suit deux réserves ; la fiche de l'action (ouverte depuis le tableau)
 *     montre « Éléments reliés » : la réserve RS-1 (lien vers sa fiche) et la décision d'origine ; le lien ouvre la fiche de RS-1,
 *     qui montre l'action en retour ; la décision est un lien vers « Étapes et jalons » (relance 1, R4) ;
 * (b) points 3 et 7 : « Créer ce livrable » du PV de mise en production sur Services 2.3.0 : la liste des réserves suivies est
 *     remplie à la génération (RS-1 « Bloquante », RS-2 « Ouverte ») ; le Journal dit les sections à rédiger à part ;
 * (c) point 1, panne par version concurrente : pendant que Claire prépare un circuit de visa, un autre circuit est ouvert ; son envoi
 *     est refusé avec les mots des boutons de l'écran, rien n'est écrit.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { services_2_3_0 } from '../../src/core/methods/library/services-2.3.0';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { methodeSuivi } from '../fixtures/mandat-ch-rd/methode';
import { launch, sandbox, shot, type Sandbox } from './app';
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
type ItemLite = { id: string; ref: string; rev: number; typeKey: string; title: string };

async function espace(page: Page, s: Sandbox, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Claire Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('(a) fiche de l’action : la réserve reliée et la décision d’origine, avec un lien ; la fiche de la réserve montre l’action', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Elements relies');
  await api(page, 'methods.importDefinition', { definition: methodeSuivi('test.suites.a') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie fictive', methodKey: 'test.suites.a' })).id;
  await page.getByRole('button', { name: 'Paie fictive' }).first().click();
  await ongletProjet(page, 'Étapes et jalons');

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Décider le point « Go MEP »…' }).click();
  await dialog.getByRole('radio', { name: 'Validé avec réserves' }).check();
  await dialog.getByRole('textbox', { name: 'Réserves' }).fill('- Former les agents\n- Corriger le libellé du bulletin');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  const follow = page.getByRole('dialog', { name: 'Suivre ces réserves ?' });
  await follow.getByRole('button', { name: 'Suivre les 2 réserves' }).click();
  await expect(follow.getByRole('status')).toContainText('2 réserves suivies');
  await follow.getByRole('button', { name: 'Terminer' }).click();
  await expect(follow).toBeHidden();
  const items = await api<ItemLite[]>(page, 'items.list', { projectId });
  const action = items.find((i) => i.typeKey === 'action' && i.title === 'Lever la réserve : Former les agents')!;

  await ongletProjet(page, 'Kanban', { exact: true });
  await page.locator(`.kanban-card[data-item-ref="${action.ref}"] .kanban-card-open`).click();
  const sheet = page.getByRole('dialog');
  const related = sheet.getByTestId('related-items');
  await expect(related.getByRole('heading', { name: 'Éléments reliés' })).toBeVisible();
  await expect(related).toContainText('Réserve : RS-1 « Former les agents » (Ouverte)');
  await expect(related).not.toContainText('RS-2');
  await expect(related).toContainText(/Décision : « Validé avec réserves » du \d\d\/\d\d\/\d{4} \(Claire Martin\), point « Go MEP » de l’étape « Exigences »/);
  await related.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-suites-libelles-elements-relies');
  await related.getByRole('button', { name: 'RS-1 « Former les agents »' }).click();
  await expect(sheet.getByLabel('Titre')).toHaveValue('Former les agents');
  const back = sheet.getByTestId('related-items');
  await expect(back).toContainText(`Action : ${action.ref} « Lever la réserve : Former les agents »`);
  await expect(back).toContainText('Décision : « Validé avec réserves »');
  // Relance 1 (R4) : la décision est un lien vers l'historique des décisions (« Étapes et jalons »).
  await back.getByRole('button', { name: /^« Validé avec réserves » du / }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('.decision-history')).toBeVisible();
  await expect(page.locator('.decision-history')).toContainText('Réserves suivies : RS-1');
  await shot(page, 'mandat-suites-libelles-vers-decisions');
  await app.close();
});

test('(b) PV de mise en production : réserves suivies remplies à la génération ; Journal : sections à rédiger dites à part', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Espace livrables');
  await api(page, 'methods.importDefinition', { definition: services_2_3_0 });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_3_0.key })).id;
  const rs1 = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'reserve', title: 'Délai de bascule trop court' });
  await api(page, 'items.create', { projectId, typeKey: 'reserve', title: 'Sauvegarde non vérifiée' });
  await api(page, 'items.transition', { id: rs1.id, rev: rs1.rev, to: 'bloquante' });

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Messagerie fictive' }).click();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  const choix = page.getByRole('dialog', { name: 'Créer un livrable' });
  await choix.getByRole('button', { name: 'Créer ce livrable : Procès-verbal de mise en production' }).click();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  const read = page.getByTestId('native-editor').getByTestId('native-read');
  const table = read.locator('table').nth(1);
  await expect(table).toContainText('RS-1');
  await expect(table).toContainText('Délai de bascule trop court');
  await expect(table).toContainText('Bloquante');
  await expect(table).toContainText('Sauvegarde non vérifiée');
  await expect(table).toContainText('Ouverte');
  await shot(page, 'mandat-suites-libelles-pv-mep');
  const docs = await api<ItemLite[]>(page, 'items.list', { projectId });
  const doc = docs.find((i) => i.typeKey === 'document')!;
  const hist = await api<{ action: string; data: { summary?: string } }[]>(page, 'history.list', { entityId: doc.id });
  const summary = hist.find((h) => h.action === 'documents.generated')!.data.summary!;
  expect(summary).toMatch(/\d+ sections à rédiger/);
  await app.close();
});

test('(c) panne : un autre circuit de visa ouvert pendant la saisie ; refus avec les mots des boutons, rien n’est écrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Espace visas');
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Projet visas', methodKey: 'builtin.simple', fields: {} });
  const doc = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: writeDocx(join(s.workspaces, 'Cahier.docx')), title: 'Cahier des charges' });
  const choice = page.getByTestId('menu-model-choice');
  if (await choice.isVisible()) await choice.getByRole('button', { name: 'Décider plus tard' }).click();

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet visas' }).click();
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="DOC-1"]').click();
  await page.locator('.documents-document[data-document-ref="DOC-1"]').getByRole('button', { name: 'Fiche et statut' }).click();
  const panel = page.getByRole('dialog').getByTestId('visa-panel');
  await panel.getByTestId('visa-open').click();
  const openForm = panel.getByTestId('visa-open-form');
  await openForm.getByLabel('Relecteur', { exact: true }).fill('Marie Martin');
  await openForm.getByTestId('visa-open-add').click();

  // Un autre circuit est ouvert entre-temps (autre fenêtre, même poste).
  const version = (await api<{ versions: { id: string; version: number }[] }>(page, 'documents.get', { documentId: doc.item.id })).versions[0]!;
  await api(page, 'docReview.open', { documentId: doc.item.id, versionId: version.id, version: version.version, reviewers: [{ accountId: null, name: 'Claire Martin' }] });
  const before = await api<{ circuits: unknown[] }>(page, 'docReview.list', { documentId: doc.item.id });
  await openForm.getByTestId('visa-open-submit').click();
  await expect(panel).toContainText('Un circuit de visa est déjà ouvert sur ce document : utilisez « Clore le circuit » ou « Retirer le circuit » avant d’en ouvrir un autre.');
  await expect(panel).not.toContainText('closez');
  await shot(page, 'mandat-suites-libelles-visa-refus');
  expect(await api<{ circuits: unknown[] }>(page, 'docReview.list', { documentId: doc.item.id })).toEqual(before);
  await app.close();
});
