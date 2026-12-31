/**
 * BAO-8 étape 4, sous-étape 4c-3 (D-274 ; UC-18, UC-08) — pièces d'achat datées dans l'onglet Budget de l'application assemblée :
 * une facture payée est saisie dans « Marchés et achats » (dialogue ordinaire), liée à une ligne budgétaire ; l'onglet Budget
 * la relit : rangée 2027 du tableau « Par année », explication des pièces sous la ligne, écart dit sur la ligne seulement (aucune
 * alerte) ; l'export du budget (classeur) est relu. Valeurs écrites à la main (exemple R3 de la fiche) :
 *
 *   B-1 « Licences » : 2026-03-01 → 2027-12-31 ; prévu 10 000, commandé 6 000, payé 3 000 saisis
 *   Commande 6 000 € du 2026-03-10 ; facture 1 000 € non payée (créées par l'API) ; facture 2 000 € payée le 2027-01-10 (saisie à l'écran)
 *   → 2026 : commandé 6 000 ; 2027 : payé 2 000 ; payé compté 2 000 d'après les factures (D-335), 3 000 saisis gardés et dits sur la ligne
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { withRecommendedProcurement } from '../../src/core/procurement/recommended';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet, plusDeChamps } from './helpers/espaces';
import { passerCommande } from '../helpers/achats';

const eur = (s: string) => new RegExp(s.replace(' ', '\\s') + (s.includes(',') ? '' : ',00') + '\\s€');
const plain = (s: string) => s.replace(/[  ]/g, ' ');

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

test('facture payée saisie dans « Marchés et achats », relue dans l’onglet Budget : rangée 2027, explication et écart sous la ligne, export', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Pièces');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Pièces'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.pieces', name: 'Méthode pièces' });
  const definition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
  (definition.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!.dateField = 'date_commande';
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode pièces/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet pièces');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Projet pièces' })).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet pièces')!.id;

  const line = await api<{ id: string; ref: string }>(page, 'items.create', {
    projectId,
    typeKey: 'ligne_budgetaire',
    title: 'Licences',
    fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, date_commande: '2026-03-01', fin_ligne: '2027-12-31' },
  });
  const mc = await api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'marche', title: 'Marché des licences', fields: { montant_initial: 9000 } });
  const commande = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'commande', title: 'Commande des licences', fields: { marche: mc.id, ligne_budgetaire: line.id, montant: 6000, date_piece: '2026-03-10' } });
  await passerCommande((m, q) => api(page, m, q), commande.id);
  await api(page, 'items.create', { projectId, typeKey: 'facture', title: 'Facture ouverte', fields: { marche: mc.id, ligne_budgetaire: line.id, montant: 1000, date_piece: '2026-12-01' } });

  // Avant la facture payée (D-335) : une facture liée, de type qui désigne la date de paiement, non payée : le payé compté est
  // celui des factures liées (0), le payé saisi (3 000) n'est plus compté ; aucune rangée 2027 de payé.
  await ongletProjet(page, 'Budget', { exact: true });
  const years = page.locator('[data-finance="par-annee"] tbody tr');
  await expect(years.filter({ has: page.locator('th[scope="row"]', { hasText: 'Année non connue' }) })).not.toContainText(eur('3 000'));
  await expect(page.locator('[data-finance="total-actual"]')).toContainText(eur('0'));
  await expect(years.filter({ hasText: /^2027/ })).toHaveCount(0);

  // La facture payée, saisie dans « Marchés et achats ».
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  const card = page.locator(`[data-procurement="marche"][data-item-ref="${mc.ref}"]`);
  await card.getByRole('button', { name: '+ Facture' }).click();
  await expect(dialog.getByLabel('Marché ou contrat')).toHaveValue(mc.id);
  await dialog.getByLabel('Titre').fill('Facture payée');
  await dialog.getByLabel('Montant').fill('2000');
  await dialog.getByLabel('Date', { exact: true }).fill('2026-11-05');
  await plusDeChamps(dialog);
  await dialog.getByLabel('Date de paiement').fill('2027-01-10');
  await dialog.getByLabel('Ligne budgétaire').selectOption(line.id);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(card.locator('[data-procurement="pieces-marche"] tr', { hasText: 'Facture payée' })).toContainText('Payée le 10/01/2027');

  // Relue dans l'onglet Budget : 2026 commandé 6 000 ; 2027 payé 2 000 ; Non réparti 10 000 ; Année non connue sans payé (D-335 : les
  // factures liées font foi, le payé saisi de 3 000 n'est plus réparti).
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(years).toHaveCount(4);
  await expect(years.nth(0)).toContainText('2026');
  await expect(years.nth(0)).toContainText(eur('6 000'));
  await expect(years.nth(1)).toContainText('2027');
  await expect(years.nth(1)).toContainText(eur('2 000'));
  await expect(years.nth(2)).toContainText('Non réparti');
  await expect(years.nth(3)).toContainText('Année non connue');
  await expect(years.nth(3)).not.toContainText(eur('1 000'));
  await expect(page.locator('[data-finance="par-annee"]')).not.toContainText('viendra');
  // Le payé de 2027 dépasse le coût final de sa rangée : elle dit d'où il vient (D-1412).
  await expect(years.nth(1)).toContainText('pour des lignes d’année non connue');
  await page.getByText('Détail des calculs : indicateurs, prévision, graphiques et ventilations').click();
  await page.locator('[data-finance="par-annee"]').scrollIntoViewIfNeeded();
  await shot(page, 'd1412-01-annees');

  // Rangée des pièces, juste sous la ligne.
  const row = page.locator(`[data-finance="lignes"] tr[data-item-ref="${line.ref}"] + tr[data-pieces-of="${line.ref}"]`);
  expect(plain(await row.locator('[data-finance="pieces"]').innerText())).toBe(
    'Commandé selon les pièces : 1 commande non annulée liée ; facturé selon les pièces : 3 000,00 € (2 factures non annulées liées), dont payé : 2 000,00 € ; d’après « Montant » des pièces. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.',
  );
  expect(plain(await row.locator('[data-finance="ecart-pieces"]').innerText())).toBe('Écart avec les pièces : payé compté d’après les factures liées 2 000,00 € (saisi sur la ligne 3 000,00 €, non compté)');
  // D-335 (réponse du propriétaire du 2026-12-15) : le réel des pièces compte, l'écart avec la saisie est une alerte du projet.
  await expect(page.locator('[data-finance="alertes"]')).toContainText('Alertes (1)');
  await expect(page.locator('[data-finance="alertes"]')).toContainText('payé d’après les pièces');
  await expect(page.locator('[data-finance="total-committed"]')).toContainText(eur('6 000'));
  await expect(page.locator('[data-finance="total-actual"]')).toContainText(eur('2 000'));
  await row.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-pieces', { hideNotifications: true });

  // Export (classeur) relu : mêmes rangées par année, mêmes phrases sur la ligne.
  const target = join(s.root, 'budget-pieces.xlsx');
  await api(page, 'finance.exportBudget', { projectId, format: 'xlsx', targetPath: target });
  const sheet = zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const rows = readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
  const yearHead = rows.findIndex((r) => r[0] === 'Année' && r[1] === 'Lignes');
  expect(rows.slice(yearHead + 1, yearHead + 5).map((r) => [r[0], r[1], r[2], r[3], r[4]])).toEqual([
    ['2026', '0', '0', '6000', '0'],
    ['2027', '0', '0', '0', '2000'],
    ['Non réparti', '0', '10000', '0', '0'],
    ['Année non connue', '1', '0', '0', '0'],
  ]);
  const head = rows.findIndex((r) => r[0] === 'Réf.' && r.includes('Pièces d’achat'));
  expect(head).toBeGreaterThan(yearHead);
  const cell = (col: string) => plain(String(rows.find((r, i) => i > head && r[0] === line.ref)![rows[head]!.indexOf(col)]));
  expect(cell('Pièces d’achat')).toContain('dont payé : 2 000,00 €');
  expect(cell('Écart avec les pièces')).toBe('Écart avec les pièces : payé compté d’après les factures liées 2 000,00 € (saisi sur la ligne 3 000,00 €, non compté)');
  expect(cell('Alerte')).toBe('—'); // colonne des dépassements du prévu ; l'écart avec les pièces est dans le tableau « Alertes » du classeur

  // Geste « Reprendre le montant des pièces » : la saisie prend le payé des factures (2 000), l'écart et l'alerte disparaissent.
  await row.getByRole('button', { name: 'Reprendre le montant des pièces' }).click();
  await expect(page.locator('[data-finance="alertes"]')).toContainText('Alertes (0)');
  await expect(page.locator(`[data-finance="lignes"] tr[data-pieces-of="${line.ref}"] [data-finance="ecart-pieces"]`)).toHaveCount(0);
  await expect(page.locator('[data-finance="total-actual"]')).toContainText(eur('2 000'));
  const after = await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: line.id });
  expect(after.fields.montant_realise).toBe(2000);
  await app.close();
});
