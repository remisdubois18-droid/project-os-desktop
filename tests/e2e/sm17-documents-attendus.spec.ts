/**
 * SM-17 — documents attendus dans l'application assemblée (Electron réel ; UC-09, UC-20, UC-42 ; critères (1), (2), (6)).
 * Parcours : méthode copiée par le pont d'API (format 1) ; à l'écran, au clavier, un document « Obligatoire » ajouté et nommé à l'étape
 * « Cadrage », une catégorie ; enregistrement (la méthode passe au format 2 en silence) ; publication ; projet créé sur la version
 * (aucun document créé d'office) ; « Documents à fournir » : « À fournir », « Créer ce document » ; le passage de l'étape reste refusé
 * tant que le document n'est pas fourni (réussi) ; document « Abandonné » : pas fourni ; « Validé » : fourni, passage permis ; après
 * relance, état gardé. 1024×640 et 1366×768 : aucun défilement horizontal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

type Json = Record<string, any>;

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
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

test('documents attendus : saisie au clavier, « À fournir », « Créer ce document », fourni seulement s’il est réussi, état gardé après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Documents');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Documents'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Documents');

  const key = 'user.methode_documents';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode à documents' });
  const cree = await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  expect(cree.definition.formatVersion).toBe(1);

  await rubrique(page, 'Méthodes');
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à documents v1\.0\.0/ })).toBeVisible();

  // Panneau de l'étape « Cadrage » : un document obligatoire, nommé, classé ; tout au clavier.
  await frise(page).getByRole('button', { name: /^1\. Cadrage/ }).click();
  const panneau = page.getByRole('region', { name: 'Étape Cadrage' });
  const ajouter = panneau.getByRole('button', { name: 'Ajouter un document' });
  await ajouter.focus();
  await page.keyboard.press('Enter');
  await panneau.getByLabel('Nom du document « Document 1 »').fill('Procès-verbal de recette');
  await panneau.getByLabel('Obligation du document « Procès-verbal de recette »').selectOption({ label: 'Obligatoire' });
  await panneau.getByText('Catégories de documents').click();
  await panneau.getByLabel('Nom de la nouvelle catégorie').fill('Pilotage');
  await panneau.getByRole('button', { name: 'Ajouter une catégorie' }).click();
  await panneau.getByLabel('Catégorie du document « Procès-verbal de recette »').selectOption({ label: 'Pilotage' });
  expect(await panneau.innerText()).not.toMatch(/\bdoc_[a-z0-9]{6}|\bcat_[a-z0-9]{6}/);
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1024, height: 640 });
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1366, height: 768 });

  // Enregistrement : la méthode passe au format 2 en silence.
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre.formatVersion).toBe(2);
  expect(enregistre.deliverables).toHaveLength(1);
  expect(enregistre.deliverables[0]).toMatchObject({ label: 'Procès-verbal de recette', phase: 'cadrage', obligation: 'required' });
  expect(enregistre.deliverables[0].id).toMatch(/^doc_/);
  expect(enregistre.deliverableCategories.map((c: Json) => c.label)).toEqual(['Pilotage']);

  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();

  // Projet créé sur la version : aucun document créé d'office (ARB-R-05).
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode à documents/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à documents');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const projet = ((await api<Json[]>(page, 'projects.list')) as Json[]).find((p) => p.name === 'Projet à documents')!;
  expect(await api<Json[]>(page, 'items.list', { projectId: projet.id })).toHaveLength(0);

  const documents = page.locator('[data-expected-documents]');
  await expect(documents).toContainText('Procès-verbal de recette');
  await expect(documents).toContainText('Obligatoire');
  await expect(documents).toContainText('Pilotage');
  await expect(documents.locator('[data-expected-document="missing"]')).toHaveCount(1);
  await expect(page.locator('.check-list').getByText('Documents obligatoires fournis')).toBeVisible(); // C7 (PIL-05) : la condition est aussi citée en tête, sous « il reste »

  // Le passage ne se valide pas tant que le document n’est pas fourni (l’exception justifiée reste offerte : la sortie de cette méthode la permet).
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // « Créer ce document » crée l'élément ; « À fournir » tant qu'il n'est pas réussi.
  await documents.getByRole('button', { name: 'Créer ce document' }).click();
  await expect.poll(async () => (await api<Json[]>(page, 'items.list', { projectId: projet.id })).length).toBe(1);
  const item = (await api<Json[]>(page, 'items.list', { projectId: projet.id }))[0]!;
  expect(item.methodElement).toBe(enregistre.deliverables[0].id);
  expect(item.title).toBe('Procès-verbal de recette');
  // La fiche de l'élément créé s'ouvre après l'écriture : Échap pressé avant son ouverture la laissait ouverte (passage GitHub).
  const fiche = page.getByRole('dialog').filter({ hasText: 'Procès-verbal de recette' });
  await expect(fiche).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fiche).toHaveCount(0);
  await api(page, 'items.transition', { id: item.id, rev: item.rev, to: 'abandonne' });
  await expect(documents.locator('[data-expected-document="missing"]')).toHaveCount(1);
  const abandonne = (await api<Json[]>(page, 'items.list', { projectId: projet.id }))[0]!;
  await api(page, 'items.transition', { id: abandonne.id, rev: abandonne.rev, to: 'valide' });
  await expect(documents.locator('[data-expected-document="provided"]')).toHaveCount(1);

  // Fourni : le passage est permis.
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Réalisation');
  await sansDefilementHorizontal(page);
  await app.close();

  // Après relance : le document reste fourni, l'étape reste passée.
  ({ app, page } = await launch(s));
  const apres = await api(page, 'phases.overview', { projectId: projet.id });
  expect(apres.current).toBe('realisation');
  const gardes = await api<Json[]>(page, 'items.list', { projectId: projet.id });
  expect(gardes.map((i) => [i.methodElement, i.state])).toEqual([[enregistre.deliverables[0].id, 'valide']]);
  expect(erreurs).toEqual([]);
  await app.close();
});
