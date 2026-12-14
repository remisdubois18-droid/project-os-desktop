/**
 * Mandat D-288, tranche x-e — parcours du chef de projet sur l'application construite (poste seul, D-289 ; données fictives) :
 * (a) x-e-run (EXT-E3) : sur « Services et changements » 2.3.0, Claire crée le dossier d'exploitation depuis l'onglet Documents
 *     (« Créer ce livrable ») : la réserve suivie et l'action qui la lève (responsable, échéance) sont reprises ; elle rédige les
 *     contacts, enregistre la version 2, la remet au support et inscrit l'accusé comme visa reçu daté (D-301) sur cette version.
 *     Panne : une date d'accusé dans le futur est refusée, formulaire ouvert, rien n'est inscrit.
 * (b) x-e-rex (EXT-E4) : « Nouveau projet » montre les bilans et REX des projets clos de la méthode choisie ; « Ouvrir » mène au
 *     document du projet clos (onglet Documents) ; une méthode sans projet clos le dit ; rien n'est recopié.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { services_2_3_0 } from '../../src/core/methods/library/services-2.3.0';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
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
const MARK = (slot: string) => `[Valeur absente : À rédiger — ${slot}]`;
/** Jour local décalé, au format AAAA-MM-JJ. */
const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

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
const projets = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();

test('(a) dossier d’exploitation : créé, complété, V2 remise ; accusé du support inscrit comme visa reçu daté ; date future refusée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await espace(page, s, 'Espace exploitation');
  await api(page, 'methods.importDefinition', { definition: services_2_3_0 });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_3_0.key, fields: { service: 'Messagerie des agents' } })).id;
  const rs = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'reserve', title: 'Sauvegarde non vérifiée' });
  const a = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Lever la réserve : Sauvegarde non vérifiée', fields: { responsable: 'Marie Martin', echeance: '2026-12-18' } });
  await api(page, 'links.create', { projectId, fromId: a.id, toId: rs.id, kind: 'relates' });

  await projets(page);
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Messagerie fictive' }).click();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  const choix = page.getByRole('dialog', { name: 'Créer un livrable' });
  await choix.getByRole('button', { name: 'Créer ce livrable : Dossier d’exploitation' }).click();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(gen.getByLabel('Titre du document')).toHaveValue('Dossier d’exploitation');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  await expect(page.locator('[data-handover-hint]')).toContainText('inscrivez son accusé comme visa reçu daté');
  const editor = page.getByTestId('native-editor');
  const read = editor.getByTestId('native-read');
  await expect(read).toContainText('Dossier d’exploitation — Messagerie fictive');
  await expect(read).toContainText('Messagerie des agents');
  await expect(read).toContainText(MARK('contacts'));
  // Relance 1 : la ligne de la réserve porte l'action qui la lève, son responsable et son échéance ; plus de tableau séparé des actions.
  const ligne = read.locator('table').first().locator('tr', { hasText: 'RS-1' });
  for (const t of ['RS-1', 'Sauvegarde non vérifiée', 'Ouverte', 'Lever la réserve : Sauvegarde non vérifiée', 'Marie Martin', '18/12/2026']) await expect(ligne).toContainText(t);
  await expect(read).not.toContainText('Actions en cours');
  await shot(page, 'mandat-x-e-dossier-genere');

  // Claire complète les contacts et enregistre la version remise (V2).
  await editor.getByTestId('native-start').click();
  await editor.locator(`textarea[placeholder="${MARK('contacts')}"]`).fill('Support applicatif : Luc Petit, poste 1234.');
  await editor.getByLabel('Note de version').fill('Version remise au support');
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await expect(editor.getByTestId('native-read')).toContainText('Support applicatif : Luc Petit, poste 1234.');

  // Remise au support : circuit sur la V2, puis l'accusé reçu, daté.
  const ref = (await api<{ item: { id: string; ref: string } }[]>(page, 'documents.list', { projectId }))[0]!.item;
  await page.locator(`.documents-document[data-document-ref="${ref.ref}"]`).getByRole('button', { name: 'Fiche et statut' }).click();
  const panel = page.getByRole('dialog').getByTestId('visa-panel');
  await panel.getByTestId('visa-open').click();
  const ouvrir = panel.getByTestId('visa-open-form');
  await expect(ouvrir.getByLabel('Version à viser')).toHaveValue((await api<{ versions: { id: string; version: number }[] }>(page, 'documents.get', { documentId: ref.id })).versions.find((v) => v.version === 2)!.id);
  await ouvrir.getByLabel('Relecteur', { exact: true }).fill('Support applicatif');
  await ouvrir.getByTestId('visa-open-add').click();
  await ouvrir.getByTestId('visa-open-submit').click();
  await expect(panel.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
  await panel.getByRole('button', { name: 'Inscrire le visa reçu de Support applicatif' }).click();
  const form = panel.getByTestId('visa-form');
  await form.getByTestId('visa-verdict-favorable').check();
  await form.getByLabel('Source du visa reçu').fill('courriel du support');
  // Panne : date future refusée, formulaire ouvert, rien n'est inscrit.
  await form.getByLabel('Date du visa reçu').fill(day(1));
  await form.getByTestId('visa-submit').click();
  await expect(form).toContainText(`La date du visa reçu (${fr(day(1))}) est dans le futur`);
  const avant = await api<{ circuits: { reviewers: { verdict: string | null }[] }[] }>(page, 'docReview.list', { documentId: ref.id });
  expect(avant.circuits[0]!.reviewers[0]!.verdict).toBeNull();
  await form.getByLabel('Date du visa reçu').fill(day(0));
  await form.getByTestId('visa-submit').click();
  await expect(panel.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
  await shot(page, 'mandat-x-e-accuse');
  const apres = await api<{ circuits: { version: number; reviewers: { name: string; verdict: string; inscribed: boolean; source: string; receivedOn: string | null }[] }[] }>(page, 'docReview.list', { documentId: ref.id });
  expect(apres.circuits[0]!.version).toBe(2);
  expect(apres.circuits[0]!.reviewers[0]).toMatchObject({ name: 'Support applicatif', verdict: 'favorable', inscribed: true, source: 'courriel du support' });
  expect(erreurs).toEqual([]);
  await app.close();
});

test('(b) nouveau projet : enseignements des projets clos de la méthode, ouverts d’un clic ; autre méthode : aucun', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Espace enseignements');
  await api(page, 'methods.importDefinition', { definition: services_2_3_0 });
  const clos = async (name: string, docs: string[]) => {
    const pr = await api<{ id: string; rev: number }>(page, 'projects.create', { name, methodKey: 'builtin.simple' });
    for (const title of docs) await api(page, 'documents.importFile', { projectId: pr.id, typeKey: 'document', sourcePath: writeDocx(join(s.workspaces, `${pr.id}-${docs.indexOf(title)}.docx`), p(title)), title });
    const rev = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: pr.id })).project.rev;
    await api(page, 'projects.close', { id: pr.id, rev, kind: 'approved', comment: 'Fin du projet' });
    return pr.id;
  };
  await clos('Paie fictive', ['Cahier des charges', 'Bilan de projet']);
  await api(page, 'projects.create', { name: 'Projet en cours', methodKey: 'builtin.simple' });
  const choice = page.getByTestId('menu-model-choice');
  if (await choice.isVisible()) await choice.getByRole('button', { name: 'Décider plus tard' }).click();

  await projets(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  const encart = page.getByTestId('closed-lessons');
  await expect(encart).toContainText('Enseignements des projets clos de cette méthode');
  await expect(encart.locator('[data-lesson]')).toHaveCount(1);
  await expect(encart).toContainText('Paie fictive — DOC-2 Bilan de projet (version 1)');
  await expect(encart).not.toContainText('Cahier des charges');
  await expect(encart).not.toContainText('Projet en cours');
  await encart.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-x-e-enseignements');

  // Autre méthode, sans projet clos : la phrase le dit.
  await page.getByRole('radio', { name: /Services et changements/ }).first().check();
  await expect(encart).toContainText('Aucun bilan ni retour d’expérience dans les projets clos de cette méthode que vous pouvez lire.');
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  // Relance 2 : garde de sortie prouvée. Saisie commencée (étape 2) : « Ouvrir » demande d'abord ; « Continuer la saisie » garde tout.
  const assistant = page.getByRole('dialog', { name: /Nouveau projet/ });
  await assistant.getByRole('button', { name: 'Continuer', exact: true }).click();
  await assistant.getByLabel('Nom du projet').fill('Nouvelle paie fictive');
  const ouvrir = page.getByTestId('closed-lessons').getByRole('button', { name: 'Ouvrir « Bilan de projet » du projet Paie fictive' });
  await ouvrir.click();
  const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await expect(garde).toBeVisible();
  await garde.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(garde).toBeHidden();
  await expect(assistant.getByLabel('Nom du projet')).toHaveValue('Nouvelle paie fictive');
  await ouvrir.click();
  await page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(page.getByRole('dialog', { name: /Nouveau projet/ })).toBeHidden();
  await expect(page.locator('.documents-row[aria-current="true"]')).toHaveAttribute('data-item-ref', 'DOC-2');
  await expect(page.locator('.documents-document[data-document-ref="DOC-2"]')).toBeVisible();
  // Rien n'est recopié : aucun projet créé.
  expect((await api<{ name: string }[]>(page, 'projects.list', { status: ['active', 'closed', 'archived'] })).map((x) => x.name).sort()).toEqual(['Paie fictive', 'Projet en cours']);
  await app.close();
});
