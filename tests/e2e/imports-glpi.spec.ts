/**
 * UC-06 (CF-FINALISATION T6, D-284, UC06.profil-glpi) — profil d'import de l'export CSV d'une recherche de tickets de GLPI,
 * dans l'application assemblée, sur des fichiers **fabriqués** d'après le code de GLPI lu le 2026-12-05 (aucun export réel :
 * recette sur un vrai export à faire par le propriétaire). Premier import (français, « ; », BOM, séparateur final, ticket
 * « 1 234 ») : ID → clé externe, statuts GLPI → états ; colonnes de personnes et description non importées. Second export
 * (statut changé, titre changé, ticket ajouté) : retrouvés par le numéro, aucun doublon.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const FIXTURES = join(__dirname, '..', 'fixtures', 'imports', 'glpi');
const GLPI = 'GLPI (export CSV d’une recherche de tickets, français ou anglais ; versions 9.5, 10 et 11)';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

async function openWithGlpi(app: ElectronApplication, page: Page, projectId: string, file: string): Promise<void> {
  await rubrique(page, 'Import');
  await page.getByLabel('Projet', { exact: true }).selectOption(projectId);
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByLabel('Type d’élément à importer').selectOption('action');
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await expect(page.getByLabel('Profil d’outil', { exact: true })).toHaveValue('');
  await page.getByLabel('Profil d’outil', { exact: true }).selectOption({ label: GLPI });
  await page.getByRole('button', { name: 'Appliquer le profil' }).click();
  await expect(page.getByText(/Profil «\s.*\s» appliqué/)).toBeVisible();
}

const counts = (page: Page) => page.getByRole('list', { name: 'Synthèse de l’aperçu' });

test('profil GLPI (D-284) : ID en clé externe, statuts, personnes non importées, second export sans doublon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Tickets GLPI');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Tickets GLPI'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Tickets GLPI');
  const project = (await api<{ id: string }>(page, 'projects.create', { name: 'Support GLPI', methodKey: 'builtin.simple' })).id;
  type Row = { ref: string; title: string; state: string; fields: Record<string, unknown>; origin: { kind: string; externalKey?: string; externalSource?: string } };
  const list = () => api<Row[]>(page, 'items.list', { projectId: project, typeKeys: ['action'] });

  // 1. Premier export : correspondances proposées ; personnes, groupes et description laissés « Ne pas importer ».
  await openWithGlpi(app, page, project, join(FIXTURES, 'export-fr.csv'));
  await expect(page.getByLabel('Destination de la colonne « ID »')).toHaveValue('externalKey');
  await expect(page.getByLabel('Destination de la colonne « Titre »')).toHaveValue('title');
  await expect(page.getByLabel('Destination de la colonne « Statut »')).toHaveValue('state');
  for (const h of ['Demandeur - Demandeur', 'Attribué à - Technicien', 'Attribué à - Groupe de techniciens', 'Description']) {
    await expect(page.getByLabel(`Destination de la colonne « ${h} »`)).toHaveValue('');
  }
  const bar = page.locator('[data-imports="profil-outil"]');
  await expect(bar.locator('[role="alert"]')).toContainText('« Demandeur - Demandeur »');
  await expect(bar.locator('[role="alert"]')).toContainText('« Description »');
  await expect(bar).toContainText('Vérifiez les noms de colonnes avant d’importer.');
  await shot(page, 'cf-fin-t6-01-profil-glpi');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('6 à créer');
  await page.getByRole('button', { name: 'Importer 6 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 6 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 0 en erreur.');
  const first = await list();
  expect(first.map((i) => [i.origin.externalKey, i.origin.externalSource, i.state])).toEqual([
    ['57', 'glpi', 'a_faire'],
    ['58', 'glpi', 'en_cours'],
    ['59', 'glpi', 'en_cours'],
    ['60', 'glpi', 'bloquee'],
    ['61', 'glpi', 'terminee'],
    ['1 234', 'glpi', 'terminee'],
  ]);
  // Aucune personne ni description reprise.
  for (const i of first) {
    expect(i.fields.responsable ?? null).toBeNull();
    expect(i.fields.description ?? null).toBeNull();
  }

  // 2. Second export : statut du 57 changé, titre du « 1 234 » changé, ticket « 1 235 » ajouté → aucun doublon.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await openWithGlpi(app, page, project, join(FIXTURES, 'export-fr-2.csv'));
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(counts(page).locator('[data-count="update"]')).toHaveText('2 à mettre à jour');
  await expect(counts(page).locator('[data-count="unchanged"]')).toHaveText('4 inchangée');
  await expect(counts(page).locator('[data-count="create"]')).toHaveText('1 à créer');
  await expect(page.locator('.imports-preview')).toContainText('par numéro de ticket de l’outil');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 1 créé, 2 mis à jour, 4 inchangés, 0 ignoré, 0 en erreur.');
  const second = await list();
  expect(second).toHaveLength(7); // aucun doublon
  expect(second.find((i) => i.origin.externalKey === '57')!.state).toBe('en_cours');
  expect(second.find((i) => i.origin.externalKey === '1 234')!.title).toBe('Câblage de la salle du conseil d’administration');
  expect(second.find((i) => i.origin.externalKey === '1 235')!.state).toBe('a_faire');
  await shot(page, 'cf-fin-t6-02-glpi-second-export');
  await app.close();
});
