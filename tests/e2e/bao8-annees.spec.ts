/**
 * BAO-8 étape 4, sous-étape 4c-2 (D-269 à D-271, réponses 22 à 24 ; UC-18) — plusieurs années dans l'application assemblée :
 * une ligne sur deux ans, sa « Fin de la ligne » et sa « Répartition prévue » saisies sur la ligne (dialogue ordinaire) ;
 * l'onglet Budget montre les rangées « Par année » (2026, 2027, « Non réparti », « Année non connue »), les années de la ligne
 * et le signal d'une répartition illisible ; l'export du budget (classeur) est relu. Valeurs écrites à la main :
 *
 *   B-1 « Serveurs » : 2026-02-01 → 2027-06-30 ; prévu 10 000, commandé 6 000, payé 3 000 ; « 2026 : 8 000 € ; 2027 : 1 000 »
 *       → 2026 : 8 000 ; 2027 : 1 000 ; Non réparti : 1 000 ; Année non connue : commandé 6 000, payé 3 000
 *   B-2 « Licences » : 2026-05-01, une seule année ; prévu 500 ; « 2026 : 8.000 » → illisible, prévu dans 2026
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

const eur = (s: string) => new RegExp(s.replace(' ', '\\s') + (s.includes(',') ? '' : ',00') + '\\s€');

const api = async <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;

test('plusieurs années : fin et répartition saisies sur la ligne, rangées par année à l’écran et à l’export', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Années');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Années'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // Méthode : l'exemple du budget, qui désigne « Fin de la ligne » et « Répartition prévue » ; publiée.
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.annees', name: 'Méthode années' });
  const definition = withRecommendedFinance(draft.definition);
  const type = (definition.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!;
  expect([type.endDateField, type.plannedSplitField]).toEqual(['fin_ligne', 'repartition_prevue']);
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode années/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet années');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Budget', { exact: true });

  const dialog = page.getByRole('dialog');
  const createLine = async (title: string, l: { planned: string; committed?: string; actual?: string; date: string; end?: string; split: string }) => {
    await page.getByRole('button', { name: '+ Ligne budgétaire' }).click();
    await dialog.getByLabel('Objet de la dépense').fill(title);
    await dialog.getByLabel('Montant prévu').fill(l.planned);
    if (l.committed) await dialog.getByLabel('Montant commandé').fill(l.committed);
    if (l.actual) await dialog.getByLabel('Montant payé').fill(l.actual);
    await dialog.getByLabel('Date de commande').fill(l.date);
    if (l.end) await dialog.getByLabel('Fin de la ligne').fill(l.end);
    await dialog.getByLabel('Répartition prévue').fill(l.split);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createLine('Serveurs', { planned: '10000', committed: '6000', actual: '3000', date: '2026-02-01', end: '2027-06-30', split: '2026 : 8 000 € ; 2027 : 1 000' });
  await createLine('Licences', { planned: '500', date: '2026-05-01', split: '2026 : 8.000' });

  // Par année : 2026 (8 000 + 500 de B-2), 2027 (1 000), Non réparti (1 000), Année non connue (B-1 entière : 6 000 / 3 000).
  const years = page.locator('[data-finance="par-annee"] tbody tr');
  await expect(years).toHaveCount(4);
  await expect(years.nth(0)).toContainText('2026');
  await expect(years.nth(0)).toContainText(eur('8 500'));
  await expect(years.nth(1)).toContainText('2027');
  await expect(years.nth(1)).toContainText(eur('1 000'));
  await expect(years.nth(2)).toContainText('Non réparti');
  await expect(years.nth(2)).toContainText(eur('1 000'));
  await expect(years.nth(3)).toContainText('Année non connue');
  await expect(years.nth(3)).toContainText(eur('6 000'));
  await expect(years.nth(3)).toContainText(eur('3 000'));
  await expect(page.locator('[data-finance="par-annee"]')).toContainText('les pièces d’achat liées et datées vont à leur année : une commande à l’année de sa date, une facture au payé de l’année de sa date de paiement, une facture sans date de paiement dans aucune année');
  await expect(page.locator('[data-finance="par-annee"]')).not.toContainText('deux lignes');

  const line1 = page.locator('[data-finance="lignes"] tr[data-item-ref="B-1"]');
  const line2 = page.locator('[data-finance="lignes"] tr[data-item-ref="B-2"]');
  await expect(line1).toContainText('2026–2027');
  await expect(line1.locator('[data-finance="repartition"]')).toHaveCount(0);
  await expect(line2.locator('[data-finance="repartition"]')).toHaveText('Répartition illisible');
  await page.locator('[data-finance="par-annee"]').scrollIntoViewIfNeeded();
  await shot(page, 'bao8-annees', { hideNotifications: true });

  // Export (classeur) relu : mêmes rangées, fin de la ligne et signal de la répartition.
  const projectId = await api<{ id: string; name: string }[]>(page, 'projects.list', {}).then((ps) => ps.find((p) => p.name === 'Projet années')!.id);
  const target = join(s.root, 'budget-annees.xlsx');
  await api(page, 'finance.exportBudget', { projectId, format: 'xlsx', targetPath: target });
  const sheet = zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const rows = readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
  const yearHead = rows.findIndex((r) => r[0] === 'Année' && r[1] === 'Lignes');
  expect(rows.slice(yearHead + 1, yearHead + 5).map((r) => [r[0], r[1], r[2], r[3], r[4]])).toEqual([
    ['2026', '1', '8500', '0', '0'],
    ['2027', '0', '1000', '0', '0'],
    ['Non réparti', '0', '1000', '0', '0'],
    ['Année non connue', '1', '0', '6000', '3000'],
  ]);
  const head = rows.findIndex((r) => r[0] === 'Réf.' && r.includes('Fin de la ligne'));
  expect(head).toBeGreaterThan(yearHead);
  const cell = (ref: string, col: string) => rows.find((r) => r[0] === ref)![rows[head]!.indexOf(col)];
  expect(cell('B-2', 'Alerte')).toBe('Répartition illisible');
  expect(cell('B-1', 'Alerte')).toBe('—');
  await app.close();
});
