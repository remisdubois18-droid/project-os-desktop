/**
 * SM-20 — réunions attendues dans l'application assemblée (Electron réel ; UC-09, UC-20, UC-30 ; critères (1), (3) du plan).
 * Parcours : méthode copiée par le pont d'API (format 1) ; à l'écran, au clavier, une réunion « Obligatoire » ajoutée et nommée à l'étape
 * « Cadrage », la case « Contrôler les présences » décochée ; enregistrement (format 2 en silence) ; publication ; projet créé sur la
 * version (aucune réunion créée d'office) ; « Réunions à tenir » : « À tenir », « Planifier cette réunion » ; le passage de l'étape reste
 * refusé tant que la réunion n'est pas tenue ; réunion « Annulée » : pas tenue ; « Tenue » : tenue, passage permis ; la réunion se
 * termine sans qualifier les présences ; après relance, état gardé. 1024×640 et 1366×768 : aucun défilement horizontal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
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
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

test('réunions attendues : saisie au clavier, « À tenir », « Planifier cette réunion », tenue seulement si tenue, présences non contrôlées, état gardé après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Reunions');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Reunions'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Reunions');

  const key = 'user.methode_reunions';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode à réunions' });
  const cree = await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  expect(cree.definition.formatVersion).toBe(1);

  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à réunions v1\.0\.0/ })).toBeVisible();

  // Panneau de l'étape « Cadrage » : une réunion obligatoire, nommée ; la case des présences décochée ; tout au clavier.
  await frise(page).getByRole('button', { name: /^1\. Cadrage/ }).click();
  const panneau = page.getByRole('region', { name: 'Étape Cadrage' });
  const ajouter = panneau.getByRole('button', { name: 'Ajouter une réunion' });
  await ajouter.focus();
  await page.keyboard.press('Enter');
  await panneau.getByLabel('Nom de la réunion « Réunion 1 »').fill('Réunion de lancement');
  await panneau.getByLabel('Obligation de la réunion « Réunion de lancement »').selectOption({ label: 'Obligatoire' });
  const presences = panneau.getByLabel('Contrôler les présences à la fin d’une réunion');
  await expect(presences).toBeChecked();
  await presences.uncheck();
  expect(await panneau.innerText()).not.toMatch(/\breu_[a-z0-9]{6}|\battendanceCheck|\bmeetingType/);
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1024, height: 640 });
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1366, height: 768 });

  // Enregistrement : la méthode passe au format 2 en silence.
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre.formatVersion).toBe(2);
  expect(enregistre.expectedMeetings).toHaveLength(1);
  expect(enregistre.expectedMeetings[0]).toMatchObject({ label: 'Réunion de lancement', phase: 'cadrage', obligation: 'required' });
  expect(enregistre.expectedMeetings[0].id).toMatch(/^reu_/);
  expect(enregistre.modules.meetings.attendanceCheck).toBe(false);

  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();

  // Projet créé sur la version : aucune réunion créée d'office (ARB-R-05).
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode à réunions/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à réunions');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const projet = ((await api<Json[]>(page, 'projects.list')) as Json[]).find((p) => p.name === 'Projet à réunions')!;
  expect(await api<Json[]>(page, 'items.list', { projectId: projet.id })).toHaveLength(0);

  const reunions = page.locator('[data-expected-meetings]');
  await expect(reunions).toContainText('Réunion de lancement');
  await expect(reunions).toContainText('Obligatoire');
  await expect(reunions.locator('[data-expected-meeting="missing"]')).toHaveCount(1);
  await expect(page.getByText('Réunions obligatoires tenues')).toBeVisible();

  // Le passage ne se valide pas tant que la réunion n’est pas tenue.
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // « Planifier cette réunion » crée l'élément ; « À tenir » tant qu'il n'est pas tenu.
  await reunions.getByLabel('Date de la réunion « Réunion de lancement »').fill('2026-11-20');
  await reunions.getByRole('button', { name: 'Planifier cette réunion' }).click();
  await expect.poll(async () => (await api<Json[]>(page, 'items.list', { projectId: projet.id })).length).toBe(1);
  const item = (await api<Json[]>(page, 'items.list', { projectId: projet.id }))[0]!;
  expect(item.methodElement).toBe(enregistre.expectedMeetings[0].id);
  expect(item.title).toBe('Réunion de lancement');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await api(page, 'items.transition', { id: item.id, rev: item.rev, to: 'annulee' });
  await expect(reunions.locator('[data-expected-meeting="missing"]')).toHaveCount(1);
  // Une réunion annulée ne sera jamais tenue : elle peut être planifiée de nouveau depuis l'écran.
  await reunions.getByLabel('Date de la réunion « Réunion de lancement »').fill('2026-11-27');
  await reunions.getByRole('button', { name: 'Planifier cette réunion' }).click();
  await expect.poll(async () => (await api<Json[]>(page, 'items.list', { projectId: projet.id })).length).toBe(2);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  const nouvelle = (await api<Json[]>(page, 'items.list', { projectId: projet.id })).find((i) => i.state === 'planifiee')!;
  // Présences : option désactivée, la réunion se termine sans les qualifier.
  await api(page, 'meetings.addParticipant', { meetingId: nouvelle.id, name: 'Zoé' });
  await api(page, 'items.transition', { id: nouvelle.id, rev: nouvelle.rev, to: 'tenue' });
  await expect(reunions.locator('[data-expected-meeting="held"]')).toHaveCount(1);

  // Tenue : le passage est permis.
  // Les prérequis propres à la méthode d'avant restent : « Au moins un livrable du cadrage est validé ».
  const livrable = await api(page, 'items.create', { projectId: projet.id, typeKey: 'livrable', title: 'Note de cadrage' });
  await api(page, 'items.transition', { id: livrable.id, rev: livrable.rev, to: 'valide' });
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Réalisation');
  await sansDefilementHorizontal(page);
  await app.close();

  // Après relance : la réunion reste tenue, l'étape reste passée.
  ({ app, page } = await launch(s));
  const apres = await api(page, 'phases.overview', { projectId: projet.id });
  expect(apres.current).toBe('realisation');
  const gardees = await api<Json[]>(page, 'items.list', { projectId: projet.id });
  expect(gardees.filter((i) => i.methodElement).map((i) => [i.methodElement, i.state]).sort()).toEqual([[enregistre.expectedMeetings[0].id, 'annulee'], [enregistre.expectedMeetings[0].id, 'tenue']]);
  expect(erreurs).toEqual([]);
  await app.close();
});
