/**
 * SM-13 — une méthode au format 2 dans l'application assemblée (Electron réel). Critère (8) et ARBITRAGE (5) « sans que la personne
 * le voie » : le format 2 n'est atteint que par le pont d'API (aucun écran n'offre encore un membre neuf) ; l'éditeur d'aujourd'hui
 * l'ouvre, l'enregistre sans rien perdre, et ne montre jamais le numéro de format.
 * Premier parcours : brouillon v2 créé par le pont, description changée à l'écran et enregistrée, publication à l'écran, projet créé
 * sur la version, première sortie décidée, export (enveloppe 2), état gardé après relance.
 * Second parcours : brouillon v2 dont le seul membre neuf est porté par une étape ; l'étape est retirée à l'écran, « Enregistrer » :
 * « Toutes les modifications sont enregistrées », aucune confirmation à la sortie, et le pont rend `formatVersion` 1.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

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
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
async function openMethods(page: Page) {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}
/** Texte visible de la page : aucun identifiant d'élément, aucune clé de membre neuf, aucun numéro de format. */
async function rienDeTechnique(page: Page, ids: string[]) {
  const texte = await page.locator('body').innerText();
  for (const mot of [...ids, 'formatVersion', 'durationUnit', 'deliverables', 'conditionalRules', 'expectedMeetings', 'projectCriticality', 'project-os/method']) expect(texte, mot).not.toContain(mot);
  expect(texte).not.toMatch(/format\s+\S*\s*v\d/i);
}

/** v2 bâtie sur la méthode fournie « Projet par phases » : chaque membre neuf. */
async function definitionV2(page: Page, key: string, name: string): Promise<Json> {
  const d = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(d, { key, version: '1.0.0', name, formatVersion: 2, durationUnit: 'work' });
  d.projectFields.push({ key: 'criticite', label: 'Criticité', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }] });
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.projectCriticality = { field: 'criticite' };
  d.deliverableCategories = [{ id: 'cat_etudes', label: 'Études' }];
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', point: 'pt_revue', category: 'cat_etudes', typeKey: 'document', obligation: 'required' }];
  d.expectedMeetings = [{ id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', roles: ['sponsor'], obligation: 'optional' }];
  d.conditionalRules = [{ id: 'regle_critique', label: 'Analyse si critique', when: { op: 'at_least', field: 'criticite', value: 'elevee' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_note' } }] }];
  d.phases[0].color = 'blue';
  d.phases[0].points = [{ id: 'pt_revue', label: 'Revue de cadrage', level: 'required', checks: [], deciderRole: 'sponsor' }];
  return d;
}
const IDS = ['cat_etudes', 'doc_note', 'reu_lancement', 'regle_critique', 'pt_revue'];
const MEMBRES = ['projectCriticality', 'durationUnit', 'deliverableCategories', 'deliverables', 'expectedMeetings', 'conditionalRules'];

test('méthode v2 : ouverte et enregistrée par l’éditeur sans rien perdre, publiée, projet créé, sortie décidée, export en enveloppe 2, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await createWorkspace(page, join(s.workspaces, 'Format2'), 'Format2');
  const key = 'user.methode_v2';
  const def = await definitionV2(page, key, 'Méthode à points');
  const cree = await api(page, 'methods.createDraft', { key, version: '1.0.0', name: def.name, definition: def });
  expect(cree.definition.formatVersion).toBe(2);

  // Ouvert dans l'éditeur sans erreur ; la description est changée à l'écran, puis enregistrée.
  await openMethods(page);
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à points v1\.0\.0/ })).toBeVisible();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await expect(page.getByText('Le nom court et la version sont fixés à la création du brouillon.')).toBeVisible();
  await rienDeTechnique(page, IDS);
  await page.getByLabel('Description', { exact: true }).fill('Décrite à l’écran');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre).toEqual({ ...def, description: 'Décrite à l’écran' });
  expect(enregistre.formatVersion).toBe(2);
  for (const m of MEMBRES) expect(m in enregistre, m).toBe(true);

  // Publication à l'écran.
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode à points v1\.0\.0/ })).toBeVisible();
  const publiee = await api(page, 'methods.get', { key, version: '1.0.0' });
  expect(publiee.status).toBe('published');
  expect(publiee.definition).toEqual(enregistre);
  await rienDeTechnique(page, IDS);

  // Export : le fichier porte l'enveloppe 2.
  const fichier = join(s.workspaces, 'methode-v2.json');
  await page.getByRole('button', { name: 'Exporter…' }).click();
  await dialog.getByLabel('Fichier de destination').fill(fichier);
  await dialog.getByRole('button', { name: 'Exporter' }).click();
  await expect(dialog).toBeHidden();
  const pack = JSON.parse(readFileSync(fichier, 'utf8')) as Json;
  expect(pack.formatVersion).toBe(2);
  expect(pack.methodChecksum).toBe(publiee.checksum);
  expect(pack.method).toEqual(enregistre);

  // Projet créé sur la version ; première sortie décidée.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode à points/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet sur le format 2');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode à points · v1.0.0')).toBeVisible();
  const projet = ((await api<Json[]>(page, 'projects.list')) as Json[]).find((p) => p.name === 'Projet sur le format 2')!;
  expect(projet.methodKey).toBe(key);
  expect(projet.currentPhase).toBe('cadrage');
  // SM-14 : le point « obligatoire » de l'étape se décide avant le passage (assertion relevée au journal de la fiche de SM-14, retouchée ici).
  // SM-17 : le document obligatoire que demande ce point est fourni (« Terminé » de son cycle : catégorie « fait ») avant la décision du point
  // (assertion rendue fausse, relevée au journal de la fiche de SM-17 avant cette retouche).
  const note = await api(page, 'items.create', { projectId: projet.id, typeKey: 'document', title: 'Note signée', methodElement: 'doc_note' });
  await api(page, 'items.transition', { id: note.id, rev: note.rev, to: 'termine' });
  await api(page, 'phases.decide', { projectId: projet.id, rev: (await api(page, 'projects.get', { id: projet.id })).project.rev, phaseKey: 'cadrage', pointKey: 'pt_revue', kind: 'approved' });
  const apresPoint = (await api(page, 'projects.get', { id: projet.id })).project;
  await api(page, 'phases.decide', { projectId: projet.id, rev: apresPoint.rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Sortie décidée pour l’essai' });
  expect((await api(page, 'projects.get', { id: projet.id })).project.currentPhase).toBe('realisation');
  await rienDeTechnique(page, IDS);
  await app.close();

  // Après relance : état gardé.
  ({ app, page } = await launch(s));
  await openMethods(page);
  await expect(page.locator(`tr[data-method="${key}@1.0.0"]`)).toContainText('Publiée');
  const relue = await api(page, 'methods.get', { key, version: '1.0.0' });
  expect(relue.checksum).toBe(publiee.checksum);
  expect(relue.definition).toEqual(enregistre);
  expect((await api(page, 'projects.get', { id: projet.id })).project.currentPhase).toBe('realisation');
  expect(erreurs).toEqual([]);
  await app.close();
});

test('méthode v2 dont le seul membre neuf est porté par une étape : l’étape retirée, l’enregistrement rend le format 1 sans que la personne le voie', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const dialogues: string[] = [];
  page.on('dialog', (d) => {
    dialogues.push(d.message());
    void d.dismiss();
  });
  await createWorkspace(page, join(s.workspaces, 'Retour'), 'Retour');
  const key = 'user.methode_retour';
  const d = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(d, { key, version: '1.0.0', name: 'Méthode à étape colorée', formatVersion: 2 });
  d.phases.push({ key: 'bilan', label: 'Bilan', color: 'blue' });
  const cree = await api(page, 'methods.createDraft', { key, version: '1.0.0', name: d.name, definition: d });
  expect(cree.definition.formatVersion).toBe(2);

  await openMethods(page);
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à étape colorée v1\.0\.0/ })).toBeVisible();
  // Frise : l'étape « Bilan » est choisie, puis retirée.
  const frise = page.locator('section.studio-frise');
  await frise.getByRole('button', { name: /Bilan/ }).first().click();
  await frise.getByRole('button', { name: 'Retirer l’étape…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retirer l’étape', exact: true }).click();
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  // Le service a enregistré la plus ancienne forme qui suffit (format 1) ; l'écran le suit sans rien montrer.
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = await api(page, 'methods.get', { key, version: '1.0.0' });
  expect(enregistre.definition.formatVersion).toBe(1);
  expect(enregistre.definition.phases.map((p: Json) => p.key)).toEqual(['cadrage', 'realisation', 'cloture']);
  await ouvrirReglagesDetailles(page);
  await rienDeTechnique(page, []);
  // La sortie ne demande aucune confirmation.
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  expect(dialogues).toEqual([]);
  await app.close();
});
