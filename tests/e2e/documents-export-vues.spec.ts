/**
 * Chantier L, mission 3, point 4 — export d'une vue de la méthode depuis l'application assemblée : action « Exporter… »
 * de la barre de la vue Liste (point d'extension des actions d'une vue, P3-4), avec la recherche et le masquage en cours (TL3B : la phrase nomme ce qui est actif, le « filtre » étant le filtre commun) ;
 * fichier `.csv` puis `.xlsx` écrits à l'emplacement choisi (boîte de dialogue simulée), valeurs de l'écran, formule
 * neutralisée. UC-16.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

test('vue Liste : « Exporter… » en .csv puis .xlsx, avec la recherche et le filtre de l’écran (formats:csv:export)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace export');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace export'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const definition = noteMethod();
  // Vue avec la description (texte long) : troncature à 32 767 caractères affichée (R1-L-8).
  definition.views.push({ key: 'actions_detail', label: 'Actions détaillées', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'description'] });
  await api(page, 'methods.importDefinition', { definition });

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test documentaire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const [project] = await api<{ id: string }[]>(page, 'projects.list', {});
  await api(page, 'items.create', { projectId: project!.id, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15' } });
  await api(page, 'items.create', { projectId: project!.id, typeKey: 'action', title: '=SOMME(A1;A2) à vérifier', fields: {} });
  const done = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project!.id, typeKey: 'action', title: 'Rédiger le cahier', fields: {} });
  const started = await api<{ id: string; rev: number }>(page, 'items.transition', { id: done.id, rev: done.rev, to: 'en_cours' });
  await api(page, 'items.transition', { id: started.id, rev: started.rev, to: 'terminee' });

  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('tbody tr')).toHaveCount(3);
  // Options de l'écran : éléments terminés masqués.
  await page.getByLabel('Masquer les éléments terminés ou annulés').check();
  await expect(page.locator('tbody tr')).toHaveCount(2);

  // 1. Export CSV.
  const csv = join(s.root, 'actions.csv');
  await stubSaveDialog(app, csv);
  await page.locator('[data-view-export="actions"]').click();
  const dialog = page.getByRole('dialog', { name: 'Exporter la vue « Actions »' });
  await expect(dialog).toContainText('avec le masquage en cours');
  await dialog.getByLabel('Format').selectOption('csv');
  await shot(page, 'l03-export-vue');
  await dialog.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Vue exportée\s: 2 lignes, 6 colonnes/)).toBeVisible();
  const text = readFileSync(csv, 'utf8');
  expect(text.startsWith('﻿')).toBe(true);
  expect(text).toContain('Réf.;Titre;Statut;Responsable;Priorité;Échéance');
  expect(text).toContain('"\'=SOMME(A1;A2) à vérifier"');
  expect(text).toContain('Recenser les besoins');
  expect(text).not.toContain('Rédiger le cahier');

  // 2. Export XLSX de la même vue (fichier distinct) : aucune formule dans la feuille.
  const xlsx = join(s.root, 'actions.xlsx');
  await stubSaveDialog(app, xlsx);
  await page.locator('[data-view-export="actions"]').click();
  await page.getByRole('dialog').getByLabel('Format').selectOption('xlsx');
  await page.getByRole('dialog').getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(existsSync(xlsx)).toBe(true);
  const sheet = zipEntries(xlsx).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  expect(sheet).toContain('=SOMME(A1;A2) à vérifier');
  expect(sheet).not.toMatch(/<f[\s>]/);

  // 3. Cellule de plus de 32 767 caractères : raccourcie, et le nombre de cellules raccourcies est affiché (R1-L-8).
  await api(page, 'items.create', { projectId: project!.id, typeKey: 'action', title: 'Longue', fields: { description: 'd'.repeat(40_000) } });
  await ongletProjet(page, 'Actions détaillées', { exact: true });
  const long = join(s.root, 'longue.xlsx');
  await stubSaveDialog(app, long);
  await page.locator('[data-view-export="actions_detail"]').click();
  await page.getByRole('dialog').getByLabel('Format').selectOption('xlsx');
  await page.getByRole('dialog').getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(page.getByText(/1 cellule raccourcie à 32 767 caractères/)).toBeVisible();
  expect(existsSync(long)).toBe(true);
  await ongletProjet(page, 'Actions', { exact: true });

  // 4. Fichier existant choisi dans la fenêtre d'enregistrement : remplacement confirmé par la fenêtre commune
  // (`shell.chooseSaveTarget`, décision R-41, MC17-L-2) : remplacé et signalé.
  writeFileSync(csv, 'ancien contenu');
  await stubSaveDialog(app, csv);
  await page.locator('[data-view-export="actions"]').click();
  await page.getByRole('dialog').getByLabel('Format').selectOption('csv');
  await page.getByRole('dialog').getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(page.getByText(/Vue exportée\s: 3 lignes, 6 colonnes\s; fichier existant remplacé/)).toBeVisible();
  expect(readFileSync(csv, 'utf8')).toContain('Recenser les besoins');
  await app.close();
});
