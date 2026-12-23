/**
 * SM-15 — la criticité du projet dans l'application assemblée (Electron réel), au clavier seul pour la case et l'enregistrement,
 * en 1024×640. Une méthode sans criticité n'affiche aucun écran de criticité ; cocher la case sur une question en liste la
 * désigne (le brouillon passe en format 2 sans que la personne le voie), décocher le retire (toujours au format 2, STU-05) ; renommer trois
 * niveaux ne casse rien ; la question se retrouve, avec ses niveaux renommés, dans la fiche d'un projet créé sur la version
 * publiée. Aucun nom court ni clé de membre dans le bloc.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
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
async function createWorkspace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

test('criticité du projet : choisie, renommée, publiée, retirée — au clavier, sans nom court à l’écran', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1024, height: 640 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await createWorkspace(page, join(s.workspaces, 'Criticite'), 'Criticite');

  // Brouillon v1 : une question en liste à trois niveaux, aucune criticité désignée.
  const key = 'user.methode_criticite';
  const d = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(d, { key, version: '1.0.0', name: 'Méthode à criticité' });
  d.projectFields.push({ key: 'importance_projet', label: 'Niveau d’importance', type: 'enum', options: [{ key: 'n_1', label: 'Standard' }, { key: 'n_2', label: 'Élevée' }, { key: 'n_3', label: 'Critique' }] });
  const cree = await api(page, 'methods.createDraft', { key, version: '1.0.0', name: d.name, definition: d });
  expect(cree.definition.formatVersion).toBe(2); // STU-05 : tout brouillon est au format 2

  await rubrique(page, 'Méthodes');
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à criticité v1\.0\.0/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Champs du projet' }).click();

  // Les réglages d'un champ ne sont rendus que dépliés : la question en liste est dépliée.
  await page.getByRole('button', { name: 'Modifier le champ Niveau d’importance' }).click();

  // (1) Sans criticité : la seule trace est la case de la question en liste ; aucun bloc.
  const caseCriticite = page.getByRole('checkbox', { name: 'Criticité du projet' });
  await expect(caseCriticite).toHaveCount(1);
  await expect(caseCriticite).not.toBeChecked();
  await expect(page.getByRole('region', { name: 'Criticité du projet' })).toHaveCount(0);
  expect(await page.locator('body').innerText()).not.toMatch(/du plus bas au plus haut/);

  // Cocher, au clavier seul : le bloc apparaît.
  await caseCriticite.focus();
  await page.keyboard.press('Space');
  await expect(caseCriticite).toBeChecked();
  const bloc = page.getByRole('region', { name: 'Criticité du projet' });
  await expect(bloc).toBeVisible();
  await expect(bloc).toContainText('du plus bas au plus haut');
  const niveaux = bloc.getByRole('listitem');
  await expect(niveaux).toHaveText(['Standard', 'Élevée', 'Critique']);
  // (3) « au moins » en clair ; aucun nom court ni clé de membre dans le bloc.
  await bloc.getByLabel('Voir ce que veut dire « au moins »').selectOption({ label: 'Élevée' });
  await expect(bloc).toContainText('au moins Élevée : Élevée, Critique');
  const texteBloc = await bloc.innerText();
  for (const mot of ['n_1', 'n_2', 'n_3', 'projectCriticality', 'importance_projet']) expect(texteBloc, mot).not.toContain(mot);

  // Enregistrer au clavier : le format 2 vient en silence, la criticité est dans la définition.
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const avec = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(avec.formatVersion).toBe(2);
  expect(avec.projectCriticality).toEqual({ field: 'importance_projet' });

  // (2) Renommer trois niveaux : libellés seulement, les clés restent.
  const libelles = ['Courant', 'Sensible', 'Vital'];
  for (const [i, l] of libelles.entries()) await page.getByLabel(`Libellé de l’option ${i + 1}`).fill(l);
  await expect(niveaux).toHaveText(libelles);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const renomme = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(renomme.projectFields.find((f: Json) => f.key === 'importance_projet').options).toEqual([{ key: 'n_1', label: 'Courant' }, { key: 'n_2', label: 'Sensible' }, { key: 'n_3', label: 'Vital' }]);
  expect(renomme.projectCriticality).toEqual({ field: 'importance_projet' });

  // Publication, puis projet créé sur la version : la question et ses niveaux renommés sont dans la fiche.
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();
  expect((await api(page, 'methods.get', { key, version: '1.0.0' })).status).toBe('published');
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode à criticité/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à criticité');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Fiche projet');
  const question = page.getByLabel('Niveau d’importance');
  await expect(question.locator('option')).toContainText(['Courant', 'Sensible', 'Vital']);
  await question.selectOption({ label: 'Vital' });
  await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const projet = ((await api<Json[]>(page, 'projects.list')) as Json[]).find((p) => p.name === 'Projet à criticité')!;
  expect((await api(page, 'projects.get', { id: projet.id })).project.fields.importance_projet).toBe('n_3');

  // (6) Une nouvelle version : la criticité décochée, au clavier ; le brouillon reste au format 2 (STU-05).
  const suite = await api(page, 'methods.createDraft', { from: { key, version: '1.0.0' } });
  expect(suite.definition.formatVersion).toBe(2);
  await rubrique(page, 'Méthodes');
  await page.locator(`tr[data-method="${key}@${suite.version}"]`).getByRole('button', { name: /Modifier/ }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Champs du projet' }).click();
  await page.getByRole('button', { name: 'Modifier le champ Niveau d’importance' }).click();
  const decoche = page.getByRole('checkbox', { name: 'Criticité du projet' });
  await expect(decoche).toBeChecked();
  await decoche.focus();
  await page.keyboard.press('Space');
  await expect(decoche).not.toBeChecked();
  await expect(page.getByRole('region', { name: 'Criticité du projet' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const retire = (await api(page, 'methods.get', { key, version: suite.version })).definition as Json;
  expect(retire.formatVersion).toBe(2);
  expect('projectCriticality' in retire).toBe(false);
  expect(retire.projectFields.find((f: Json) => f.key === 'importance_projet')).toBeDefined();
  expect(erreurs).toEqual([]);
  await app.close();
});
