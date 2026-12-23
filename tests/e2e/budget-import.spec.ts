/**
 * UC-06 + UC-18 (P4a) — parcours budget de bout en bout dans l'application assemblée : méthode d'essai créée comme dans
 * `finance.spec.ts` (`withRecommendedFinance`), export fabriqué (CSV `;` Windows-1252, montants « 1 234,56 € », cellule
 * vide) → correspondance par nom de colonne enregistrée → écran Budget (totaux, alerte préventive) → second export
 * modifié (colonnes réordonnées, colonne nouvelle), correspondance réappliquée → mises à jour rapprochées par libellé →
 * annulation du lot → totaux d'avant. Limites : pas de somme de plusieurs lignes, rapprochement par titre.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { EXPORT_1, EXPORT_2, writeBudgetCsv } from '../fixtures/budget/exports';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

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

async function publishTestMethod(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'test.finance',
    name: 'Méthode de test finance',
  });
  const definition = withRecommendedFinance(draft.definition);
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

/** Montant tel qu'affiché (séparateur de milliers : espace insécable). */
const eur = (s: string) => new RegExp(s.replace(' ', '\\s') + (s.includes(',') ? '' : ',00') + '\\s€');

test('budget par fichier : correspondance enregistrée, second export, mises à jour, annulation du lot', async () => {
  const s = sandbox();
  const export1 = join(s.root, 'suivi-budget-1.csv');
  const export2 = join(s.root, 'suivi-budget-2.csv');
  writeBudgetCsv(export1, EXPORT_1);
  writeBudgetCsv(export2, EXPORT_2);

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Budget par fichier');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Budget par fichier'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Budget par fichier');
  await publishTestMethod(page);
  await api(page, 'projects.create', { name: 'Projet chiffré', methodKey: 'test.finance' });
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  // 1. Premier export : destinations choisies à la main (seul le libellé est proposé), puis enregistrées sous un nom.
  await rubrique(nav, 'Import');
  await stubOpenDialog(app, export1);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByLabel('Type d’élément à importer').selectOption('ligne_budgetaire');
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await expect(page.getByText('Détecté : Windows-1252')).toBeVisible();
  await expect(page.getByLabel('Destination de la colonne « Libellé »')).toHaveValue('title');
  await expect(page.getByLabel('Destination de la colonne « Budget voté »')).toHaveValue('');
  await expect(page.locator('tr[data-column="Engagé"]')).toContainText('(vide)'.slice(0, 0) + '12 000,00');
  await page.getByLabel('Destination de la colonne « Budget voté »').selectOption('field:montant_prevu');
  await page.getByLabel('Destination de la colonne « Engagé »').selectOption('field:montant_engage');
  await page.getByLabel('Destination de la colonne « Mandaté »').selectOption('field:montant_realise');
  await expect(page.getByLabel('Destination de la colonne « Mandaté »')).toHaveValue('field:montant_realise');
  await expect(page.getByLabel('Correspondance enregistrée')).toContainText('Aucune correspondance enregistrée');
  await page.getByLabel('Nom de la correspondance').fill('Export mensuel');
  await page.getByRole('button', { name: 'Enregistrer sous…' }).click();
  await expect(page.getByText('Correspondance « Export mensuel » enregistrée.')).toBeVisible();
  await expect(page.getByLabel('Correspondance enregistrée')).toContainText('Export mensuel');
  await shot(page, 'p4a-01-correspondances-enregistrees');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.getByRole('list', { name: 'Synthèse de l’aperçu' }).locator('[data-count="create"]')).toHaveText('3 à créer');
  await page.getByRole('button', { name: 'Importer 3 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 3 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 0 en erreur.');

  // 2. Écran Budget : totaux, écart, alerte préventive ; la cellule vide est comptée pour 0 et le dit.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="total-planned"]')).toContainText(eur('14 234,56'));
  await expect(page.locator('[data-finance="total-committed"]')).toContainText(eur('13 100'));
  await expect(page.locator('[data-finance="total-committed"]')).toContainText('1 ligne sans montant, comptée pour 0');
  await expect(page.locator('[data-finance="total-actual"]')).toContainText(eur('5 100'));
  await expect(page.locator('[data-finance="alertes"]')).toContainText('Seuil d’alerte atteint');
  await shot(page, 'p4a-02-budget-premier-export');

  // 3. Second export modifié : correspondance réappliquée par nom (colonnes réordonnées), colonne nouvelle signalée.
  await rubrique(nav, 'Import');
  await stubOpenDialog(app, export2);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByLabel('Type d’élément à importer').selectOption('ligne_budgetaire');
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await expect(page.getByLabel('Destination de la colonne « Engagé »')).toHaveValue('');
  await page.getByLabel('Correspondance enregistrée').selectOption({ label: 'Export mensuel' });
  await page.getByRole('button', { name: 'Appliquer…' }).click();
  await expect(page.getByText('Correspondance « Export mensuel » appliquée.')).toBeVisible();
  await expect(page.getByLabel('Destination de la colonne « Engagé »')).toHaveValue('field:montant_engage');
  await expect(page.getByLabel('Destination de la colonne « Mandaté »')).toHaveValue('field:montant_realise');
  await expect(page.getByLabel('Destination de la colonne « Budget voté »')).toHaveValue('field:montant_prevu');
  await expect(page.getByLabel('Destination de la colonne « Observations »')).toHaveValue('');
  await expect(page.locator('.imports-saved-warnings')).toContainText('Colonnes nouvelles, non importées tant que vous ne choisissez pas leur destination : « Observations »');
  await shot(page, 'p4a-03-correspondance-reappliquee');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  const counts = page.getByRole('list', { name: 'Synthèse de l’aperçu' });
  await expect(counts.locator('[data-count="update"]')).toHaveText('2 à mettre à jour');
  await expect(counts.locator('[data-count="create"]')).toHaveText('1 à créer');
  await expect(counts.locator('[data-count="unchanged"]')).toHaveText('1 inchangée');
  await expect(page.locator('.imports-preview tr[data-line="2"]')).toHaveAttribute('data-status', 'update');
  await expect(page.locator('.imports-preview tr[data-line="2"]')).toContainText('B-1 Serveurs');
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toHaveText('Import terminé : 1 créé, 2 mis à jour, 1 inchangé, 0 ignoré, 0 en erreur.');

  // 4. Budget mis à jour : nouveau total, dépassement de la ligne « Serveurs » signalé.
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="total-planned"]')).toContainText(eur('15 734,56'));
  await expect(page.locator('[data-finance="total-committed"]')).toContainText(eur('14 900'));
  await expect(page.locator('[data-finance="total-actual"]')).toContainText(eur('8 100'));
  await expect(page.locator('[data-finance="alertes"]')).toContainText('B-1 « Serveurs » : commandé');
  await expect(page.locator('[data-finance="lignes"] tr')).toHaveCount(5); // en-tête + 4 lignes : aucune ligne dupliquée
  await shot(page, 'p4a-04-budget-second-export');

  // 5. Annulation du lot du second export : les totaux d'avant reviennent.
  await ongletProjet(page, 'Imports');
  await page.locator('.imports-batch[data-batch="suivi-budget-2.csv"]').getByRole('button', { name: 'Annuler ce lot…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif de l’annulation').fill('Export du mauvais mois');
  await dialog.getByRole('button', { name: 'Annuler le lot' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="total-planned"]')).toContainText(eur('14 234,56'));
  await expect(page.locator('[data-finance="total-committed"]')).toContainText(eur('13 100'));
  await expect(page.locator('[data-finance="lignes"] tr')).toHaveCount(4);
  await shot(page, 'p4a-05-budget-apres-annulation');

  // 6. Fermer, relancer : la correspondance enregistrée est conservée.
  await app.close();
  const again = await launch(s);
  await again.page.getByRole('button', { name: 'Projet chiffré' }).first().click();
  const saved = await api<{ name: string }[]>(again.page, 'imports.mappings.list', { projectId: (await api<{ id: string }[]>(again.page, 'projects.list', undefined))[0]!.id });
  expect(saved.map((m) => m.name)).toEqual(['Export mensuel']);
  await again.app.close();
});
