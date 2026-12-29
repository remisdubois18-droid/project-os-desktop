/**
 * D-722 à D-725 — schémas sur le produit construit : formes ajoutées, données d'une tâche sous sa forme, organigramme depuis la liste des
 * personnes puis depuis un tableau collé, page Visio reprise. Enregistrer, rouvrir ; aucune erreur dans la fenêtre.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { CIRCUIT, writeVisio } from '../fixtures/schemas/visio';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const api = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;

test('formes, données des tâches, organigramme et fichier Visio', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.getByLabel('Nom de l’Espace de travail').fill('Schémas');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Schemas'));
  await page.getByLabel('Votre nom').fill('Camille Roy');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  for (const name of ['Alix Morel', 'Sacha Petit', 'Noa Girard', 'Lou Fabre']) await api(page, 'people.add', { name });
  const { people: fiches } = await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Développeur' });
  await api(page, 'people.setProfile', { id: fiches.find((f) => f.name === 'Développeur')!.id, profile: true });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Guichet unique');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Guichet unique')!.id;
  const task = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Vérifier les pièces', fields: { echeance: '2026-01-12', responsable: 'Sacha Petit' } });

  await ongletProjet(page, 'Schémas', { exact: true });
  const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
  const create = async (title: string, kind: RegExp) => {
    await page.getByTestId('diagram-new').click();
    await dialog.getByLabel('Titre du schéma').fill(title);
    await dialog.getByRole('radio', { name: kind }).check();
  };
  const plan = page.getByTestId('diagram-plan');
  const canvas = page.getByTestId('diagram-canvas');
  // Le dessin glisse vers sa place : la photo attend qu'il ne bouge plus.
  const atRest = async () => {
    const place = () => canvas.locator('.react-flow__viewport').getAttribute('style');
    let before: string | null = '';
    await expect.poll(async () => { const now = await place(); const same = now === before; before = now; return same; }, { intervals: [150] }).toBe(true);
  };
  const saveAndClose = async () => {
    await page.getByTestId('diagram-save').click();
    await expect(page.getByTestId('diagram-version')).not.toContainText('non enregistré');
    await page.getByTestId('diagram-close').click();
  };

  // D-722 : les formes ajoutées, une par étape.
  await create('Traitement d’une demande', /Procédure/);
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  for (const [label, shape] of [['Demande écrite', 'document'], ['Vérifier les pièces', 'step'], ['Registre', 'database'], ['Pièces jointes', 'data'], ['Instruction', 'subprocess'], ['Attendre la réponse', 'delay'], ['Classer', 'manual'], ['A', 'reference'], ['Délai de deux mois', 'note']] as const) {
    await page.getByTestId('diagram-add').click();
    await page.locator('#diagrams-node-label').fill(label);
    await page.keyboard.press('Enter');
    await page.locator('#diagrams-node-shape').selectOption(shape);
  }
  await expect(plan.getByRole('option').nth(3)).toContainText('Base de données : Registre');
  await expect(canvas.locator('.diagram-node--drawn svg path').first()).toBeVisible();

  // D-723 : une tâche reliée, puis ses données sous la forme.
  await expect(page.getByTestId('diagram-shown-data')).toHaveCount(0);
  await plan.getByRole('option').nth(2).click();
  await page.locator('#diagrams-node-task').selectOption(task.id);
  const shown = page.getByTestId('diagram-shown-data');
  for (const name of ['Statut', 'Responsable', 'Échéance']) await shown.getByLabel(name).check();
  const facts = canvas.locator('[data-diagram-facts="n3"]');
  await expect(facts).toContainText('Sacha Petit');
  await expect(facts).toContainText('12/01/2026, en retard');
  await page.getByTestId('diagram-layout').click();
  await atRest();
  await shot(page, 'd722-procedure-formes');
  for (let i = 0; i < 4; i += 1) await canvas.locator('.react-flow__controls-zoomin').click();
  await atRest();
  await canvas.screenshot({ path: 'test-results/screens/d722-dessin-formes.png' });
  await saveAndClose();
  const documentId = (await api<{ item: { id: string } }[]>(page, 'documents.listDiagrams', { projectId }))[0]!.item.id;
  const stored = JSON.stringify((await api<{ content: unknown }>(page, 'documents.readDiagram', { documentId })).content);
  expect(stored).toContain('"show":["state","assignee","due"]');
  expect(stored).not.toContain('Sacha Petit');

  // D-724 : depuis la liste des personnes.
  await create('Équipe projet', /Organigramme/);
  const people = dialog.getByTestId('diagram-orgchart-start');
  // Un profil à pourvoir (D-728) se dit comme tel : un poste vacant a sa place ici, sans passer pour une personne.
  await expect(people.getByRole('checkbox', { name: 'Développeur (profil à pourvoir)' })).toBeVisible();
  for (const name of ['Alix Morel', 'Sacha Petit', 'Noa Girard']) await people.getByRole('checkbox', { name }).check();
  await people.getByLabel('Fonction de Alix Morel').fill('Cheffe de projet');
  await people.getByLabel('Fonction de Sacha Petit').fill('Études');
  await people.getByLabel('Responsable de Sacha Petit').selectOption('Alix Morel');
  await people.getByLabel('Responsable de Noa Girard').selectOption('Alix Morel');
  await shot(page, 'd724-organigramme-creation');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(plan.getByRole('option')).toHaveText([/Alix Morel, Cheffe de projet/, /Niveau 2\s: Sacha Petit, Études/, /Niveau 2\s: Noa Girard/]);
  await plan.getByRole('option').nth(1).click();
  await page.locator('#diagrams-people-add').selectOption('Lou Fabre');
  await page.getByTestId('diagram-people-add').click();
  await page.locator('#diagrams-node-detail').fill('Développement');
  // La fonction en cours de saisie part avec l'enregistrement au clavier.
  await page.keyboard.press('Control+S');
  await expect(plan.getByRole('option').nth(2)).toContainText('Niveau 3 : Lou Fabre, Développement');
  await expect(page.getByTestId('diagram-version')).toContainText('version 2');
  await page.getByTestId('diagram-layout').click();
  await atRest();
  await shot(page, 'd724-organigramme');
  await page.locator('#diagrams-node-parent').selectOption('');
  await saveAndClose();

  // D-724 : depuis un tableau collé.
  await create('Direction', /Organigramme/);
  await people.getByText('Coller un tableau').click();
  await people.getByLabel('Tableau copié d’Excel').fill('Nom\tFonction\tResponsable\nMaé Lopez\tDirection\t\nEden Simon\tAchats\tMaé Lopez');
  await people.getByRole('button', { name: 'Reprendre ce tableau' }).click();
  await expect(people.getByRole('status')).toContainText('2 personnes reprises.');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(plan.getByRole('option')).toHaveCount(2);
  await page.getByTestId('diagram-close').click();

  // D-725 : une page Visio.
  const file = writeVisio(join(s.root, 'Circuit de validation.vsdx'), CIRCUIT);
  await app.evaluate(({ dialog: d }, path) => {
    d.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as never;
  }, file);
  await page.getByTestId('diagram-new').click();
  await dialog.getByTestId('diagram-from-visio').click();
  await expect(dialog.getByTestId('diagram-visio')).toContainText('Procédure de 6 formes et 6 liens');
  await expect(dialog.getByTestId('diagram-visio')).toContainText('Non repris : 1 image ; 1 forme sans texte ni lien ; 1 titre de cadre ou de groupe.');
  await expect(dialog.getByLabel('Titre du schéma')).toHaveValue('Circuit de validation');
  await shot(page, 'd725-visio-choix');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(plan.getByRole('option')).toHaveCount(6);
  await expect(plan.getByRole('option').nth(3)).toContainText('Document : Réponse (couloir : Service)');
  await atRest();
  await shot(page, 'd725-visio-repris');
  expect(errors).toEqual([]);
  await app.close();
});
