/**
 * D-767 à D-769 — création d'office dans l'application assemblée : réglage au Studio pour un document et une réunion, publication, projet créé par
 * l'assistant de création avec ses éléments, date proposée « à vérifier », puis reprise d'un projet qui n'a pas encore les siens.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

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

test('une méthode crée d’office ses documents et ses réunions dans le projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Creation');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Creation'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Creation');

  const key = 'user.methode_office';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode qui crée' });
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  await rubrique(page, 'Méthodes');
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await page.getByRole('region', { name: 'Frise des étapes' }).getByRole('button', { name: /^1\. Cadrage/ }).click();
  const panneau = page.getByRole('region', { name: 'Étape Cadrage' });
  await panneau.getByRole('button', { name: 'Ajouter un document' }).click();
  await panneau.getByLabel('Nom du document « Document 1 »').fill('Note de cadrage');
  const creation = panneau.getByLabel('Création du document « Note de cadrage » dans le projet');
  await expect(creation).toHaveValue('');
  await creation.selectOption({ label: 'D’office, au début de l’étape' });
  await panneau.getByRole('button', { name: 'Ajouter une réunion' }).click();
  await panneau.getByLabel('Nom de la réunion « Réunion 1 »').fill('Réunion de lancement');
  await panneau.getByLabel('Création de la réunion « Réunion de lancement » dans le projet').selectOption({ label: 'D’office, au début de l’étape' });
  const delai = panneau.getByLabel(/^Date proposée de la réunion «\sRéunion de lancement\s»/);
  await expect(delai).toHaveValue('5');
  await delai.fill('');
  await delai.fill('3');
  for (const [width, height] of [[1024, 640], [1366, 768]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
  }
  await delai.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('studio.png') });
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const d = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(d.deliverables[0].autoCreate).toEqual({ when: 'start' });
  expect(d.expectedMeetings[0].autoCreate).toEqual({ when: 'start', after: 3 });
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();

  // Projet neuf : les deux éléments sont là, et l'écran le dit.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode qui crée/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet prêt');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('La méthode a créé d’office 2 éléments dans « Projet prêt ».')).toBeVisible();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('[data-expected-documents]')).toContainText('Note de cadrage');
  await expect(page.locator('[data-expected-documents]').getByRole('button', { name: 'Créer ce document' })).toHaveCount(0);
  const reunions = page.locator('[data-expected-meetings]');
  await expect(reunions.locator('[data-proposed-date]')).toHaveText(/date proposée par la méthode\s: \d{2}\/\d{2}\/\d{4}, à vérifier/);
  await expect(page.locator('[data-expected-missing]')).toHaveCount(0);
  await reunions.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('projet.png') });

  // La personne choisit sa date : le rappel disparaît.
  const pret = (await api<Json[]>(page, 'projects.list')).find((p) => p.name === 'Projet prêt')!;
  const reunion = (await api<Json[]>(page, 'items.list', { projectId: pret.id })).find((i) => i.typeKey === 'reunion')!;
  await api(page, 'items.update', { id: reunion.id, rev: reunion.rev, fields: { date_reunion: '2031-03-04' } });
  await expect(reunions.locator('[data-proposed-date]')).toHaveCount(0);

  // Projet qui n'a pas encore les siens (méthode changée, création refusée) : repris d'un geste.
  await api(page, 'projects.create', { name: 'Projet ancien', methodKey: key });
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: /Projet ancien/ }).first().click();
  await ongletProjet(page, 'Étapes et jalons');
  const manque = page.locator('[data-expected-missing]');
  await expect(manque).toContainText('Document « Note de cadrage »');
  await expect(manque).toContainText('Réunion « Réunion de lancement »');
  await page.screenshot({ path: test.info().outputPath('manque.png') });
  await manque.getByRole('button', { name: 'Les créer' }).click();
  await expect(manque).toHaveCount(0);
  await expect(reunions.locator('[data-proposed-date]')).toHaveCount(1);
  expect(erreurs).toEqual([]);
  await app.close();
});
