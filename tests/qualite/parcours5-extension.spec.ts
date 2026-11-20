/**
 * Chantier Q — parcours transversal 5 de `docs/USE_CASES.md` (« Extension ») tel que l'assemblage permet de le jouer
 * avec un connecteur de fichiers (UC-39) : installer une connexion → l'activer sur un type d'objet → échanger les
 * données selon un maître **explicite** par champ → retirer la connexion → aucune donnée de base perdue, et plus aucun
 * échange ; relance. Données fictives, aucun réseau.
 */
import { expect, test } from '@playwright/test';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CSV_BOM, csvLines, readCsvCell } from '../../src/core/domain/csv';
import { decodeBytes, readTable } from '../../src/core/imports';
import { api, apiRaw, createWorkspace, espaceRouvert, launch, nav, sandbox, stubSaveDialog } from './aides';
import { ongletProjet } from '../e2e/helpers/onglets-projet';

function readSheet(path: string): string[][] {
  const t = readTable(decodeBytes(new Uint8Array(readFileSync(path))).text, ';');
  return [t.headers, ...t.rows.map((r) => r.cells.map(readCsvCell))];
}

test('parcours 5 : connexion installée, maître explicite par champ respecté, retrait sans perte, relance', async () => {
  const s = sandbox();
  const sheet = join(s.root, 'echange.csv');
  let { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace parcours 5');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Parcours cinq', methodKey: 'builtin.simple' });
  type It = { id: string; ref: string; rev: number; title: string; fields: Record<string, unknown> };
  const a1 = await api<It>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-01' } });

  // 1. Installer : connexion au tableur, « Échéance » maître fichier, « Titre » maître Project OS.
  await nav(page).getByRole('button', { name: 'Connecteurs', exact: true }).click();
  await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
  await page.getByLabel('Nom de la connexion').fill('Échange');
  await stubSaveDialog(app, sheet);
  await page.getByRole('button', { name: 'Nouveau fichier…' }).click();
  for (const label of ['Description', 'Début', 'Priorité', 'Responsable', 'Statut']) await page.getByLabel(`Synchroniser « ${label} »`).uncheck();
  await page.getByLabel('Maître de « Échéance »').selectOption('file');
  await expect(page.getByLabel('Maître de « Titre »')).toHaveValue('project');
  await page.getByRole('button', { name: 'Créer la connexion' }).click();
  await expect(page.getByRole('heading', { name: 'Connexion « Échange »' })).toBeVisible();

  // 2. Première synchronisation : le fichier est créé.
  await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
  expect(readSheet(sheet)[1]).toEqual([a1.ref, 'Recenser les besoins', '01/10/2026']);

  // 3. Échange selon le maître : le fichier change l'échéance (maître fichier) ET le titre (maître Project OS).
  writeFileSync(sheet, CSV_BOM + csvLines([['Référence', 'Titre', 'Échéance'], [a1.ref, 'Titre changé dans le fichier', '15/10/2026']]));
  await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
  await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
  let item = await api<It>(page, 'items.get', { id: a1.id });
  expect(item.fields.echeance).toBe('2026-10-15');
  // Maître Project OS : le titre du projet ne change pas ; le fichier reprend la valeur du projet.
  expect(item.title).toBe('Recenser les besoins');
  expect(readSheet(sheet)[1]).toEqual([a1.ref, 'Recenser les besoins', '15/10/2026']);

  // 4. Retirer la connexion (motif obligatoire) : objets, fichier et historique conservés.
  const before = statSync(sheet).mtimeMs;
  await page.getByRole('button', { name: 'Retirer…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Retirer la connexion « Échange »' });
  await expect(dialog.getByRole('button', { name: 'Retirer la connexion' })).toBeDisabled();
  await dialog.getByLabel('Motif').fill('Fin de l’échange avec le prestataire');
  await dialog.getByRole('button', { name: 'Retirer la connexion' }).click();
  await expect(dialog).toBeHidden();
  const connections = await api<{ id: string; label: string; archivedAt: string | null }[]>(page, 'connectors.list', { includeArchived: true });
  const conn = connections.find((c) => c.label === 'Échange')!;
  expect(conn.archivedAt).toBeTruthy();
  expect((await api<unknown[]>(page, 'connectors.list', {})).length).toBe(0);

  // 5. Plus aucun échange : une nouvelle modification du fichier n'est ni analysée ni appliquée.
  writeFileSync(sheet, CSV_BOM + csvLines([['Référence', 'Titre', 'Échéance'], [a1.ref, 'Recenser les besoins', '30/12/2026']]));
  const analyse = await apiRaw(page, 'connectors.analyse', { id: conn.id });
  expect(analyse.ok).toBe(false);
  item = await api<It>(page, 'items.get', { id: a1.id });
  expect(item.fields.echeance).toBe('2026-10-15');
  expect(statSync(sheet).mtimeMs).toBeGreaterThanOrEqual(before);

  // 6. Relance : données de base conservées ; connexion retirée visible dans l'onglet du projet avec son historique.
  await app.close();
  ({ app, page } = await launch(s));
  await espaceRouvert(page);
  item = await api<It>(page, 'items.get', { id: a1.id });
  expect(item.title).toBe('Recenser les besoins');
  expect(item.fields.echeance).toBe('2026-10-15');
  await page.getByRole('button', { name: 'Parcours cinq' }).first().click();
  await ongletProjet(page, 'Connecteurs');
  const tab = page.getByRole('list', { name: 'Connexions du projet' });
  await expect(tab.locator('li[data-connection="Échange"]')).toContainText('retirée');
  await app.close();
});
