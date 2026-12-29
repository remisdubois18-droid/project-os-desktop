/**
 * BAO-8, étape 3 (UC-18 ; D-268) — application construite : coût des ressources dans l'onglet Budget et dans l'export, en
 * totaux seulement. Sans taux : « non calculé (aucun taux) », jamais 0. Avec les taux (mode individuel) : coût prévu
 * (terminés compris), coût restant, budget complet. Le cas du compte d'équipe sans les taux a été retiré (D-313). La boîte d'export dit les
 * cellules typées du classeur (m5 / D3), plus « valeurs en texte ». Postes simulés, jamais Windows.
 *
 *   Serveurs : à faire, 8 j, Marie (450 €/j) → 3 600 €     Recette : terminée, 4 j, Paul (300 €/j) → 1 200 €
 *   coût prévu 4 800 € ; coût restant 3 600 € ; ligne « Licences » prévue 2 000 € → budget complet 6 800 €
 *
 * Sous-étape 4b (D-269, D-270, D-271) : enveloppe du projet 6 000 € → alerte « Budget complet au-delà de l’enveloppe »
 * (6 800 € dépasse de 800 €), lue dans la section et dans le classeur.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}
const rowsOf = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
};

test('budget : coût des ressources en totaux (sans taux, avec taux, compte sans le droit des taux) et export', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Budget et ressources');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Budget et ressources'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao8r', name: 'Méthode budget et ressources' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedFinance(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode budget et ressources/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Refonte intranet' })).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const person = async (name: string) => (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name })).people.find((p) => p.name === name)!.id;
  const marie = await person('Marie Durand');
  const paul = await person('Paul Petit');
  const mk = (typeKey: string, title: string, fields: Record<string, unknown>) => api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey, title, fields });
  await mk('action', 'Serveurs', { responsable: 'Marie Durand', charge: 8 });
  const recette = await mk('action', 'Recette', { responsable: 'Paul Petit', charge: 4 });
  await api(page, 'items.transition', { id: recette.id, rev: recette.rev, to: 'terminee' });
  await mk('ligne_budgetaire', 'Licences', { montant_prevu: 2000 });
  // 4b : enveloppe du projet 6 000 € (au-dessus des lignes seules, en dessous du budget complet).
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.update', { id: projectId, rev: detail.project.rev, fields: { enveloppe_budgetaire: 6000 } });
  const ALERT = /Budget complet au-delà de l’enveloppe : le budget complet \(6\s800,00\s€\) dépasse « Enveloppe budgétaire » \(6\s000,00\s€\) de 800,00\s€\./;
  const alerts = page.locator('[data-finance="cout-ressources-alertes"]');

  // Sans taux : non calculé, jamais 0.
  await ongletProjet(page, 'Budget');
  const section = page.locator('[data-finance="cout-ressources"]');
  await expect(section).toHaveAttribute('data-finance-resources', 'no_rate');
  await expect(section).toContainText('Coût des ressources non calculé (aucun taux).');
  await expect(section).not.toContainText('€');
  await expect(section.locator('[data-finance="realise-valorise"]')).toHaveText('Les temps passés ne sont pas comptés ici. Leur coût se lit dans « Valeur acquise », si la méthode la suit.');
  await expect(alerts).toHaveCount(0);

  // Avec les taux : totaux seulement.
  await api(page, 'resources.setRate', { personId: marie, amount: 450, currency: '€', unit: 'j' });
  await api(page, 'resources.setRate', { personId: paul, amount: 300, currency: '€', unit: 'j' });
  await page.reload();
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Budget');
  await expect(section).toHaveAttribute('data-finance-resources', 'shown');
  await expect(section.locator('[data-finance="cout-ressources-resources_cost"] .finance-kpi-value')).toHaveText(/^4\s800,00\s€$/);
  await expect(section.locator('[data-finance="cout-ressources-resources_remaining"] .finance-kpi-value')).toHaveText(/^3\s600,00\s€$/);
  await expect(section.locator('[data-finance="cout-ressources-budget_complete"] .finance-kpi-value')).toHaveText(/^6\s800,00\s€$/);
  await expect(section).not.toContainText(/Marie|Paul|450|reste à faire/i);
  // 4b : l'alerte du budget complet, dans la section seulement ; l'explication nouvelle (coûts finaux estimés).
  await expect(alerts.locator('li')).toHaveCount(1);
  await expect(alerts).toContainText(ALERT);
  await expect(section.locator('[data-finance="cout-ressources-budget_complete"]')).toContainText(/Somme des coûts finaux estimés des lignes \+ coût prévu des ressources\s: 2\s000,00\s€ \+ 4\s800,00\s€ = 6\s800,00\s€\./);
  await expect(page.locator('[data-finance="alertes"]')).not.toContainText('Budget complet');
  await expect(page.locator('[data-finance="prevision-alertes"]')).not.toContainText('Budget complet');
  // Les chiffres des lignes et la prévision ne changent pas : coût final estimé = prévu des lignes (rien de commandé).
  await expect(page.locator('[data-finance="prevision-forecast"] .finance-kpi-value')).toHaveText(/^2\s000,00\s€$/);
  await section.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-03-cout-ressources');

  // Boîte d'export : détail du format Excel (cellules typées) ; classeur avec le bloc « Coût des ressources ».
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const open = page.locator('[data-export="budget"]');
  const dialog = page.getByRole('dialog', { name: 'Exporter le budget' });
  const full = join(out, 'budget.xlsx');
  await stubSave(app, full);
  await open.click();
  const formats = dialog.locator('[data-export-formats="budget"]');
  await expect(formats).toContainText('cellules typées : montants en nombres au format de la devise, dates en dates');
  await expect(formats).not.toContainText('valeurs en texte');
  await shot(page, 'bao8-04-exporter-detail-format');
  await dialog.getByRole('radio', { name: /^Excel/ }).check();
  await dialog.locator('[data-export-submit="budget"]').click();
  await expect(dialog.locator('[data-export-done="budget"]')).toContainText('budget.xlsx');
  await dialog.locator('[data-export-close="budget"]').click();
  const rows = rowsOf(full);
  const at = rows.findIndex((r) => r[0] === 'Coût des ressources');
  expect(rows.slice(at + 2, at + 5).map((r) => [r[0], Number(r[1])])).toEqual([
    ['Coût prévu des ressources', 4800],
    ['Coût restant des ressources', 3600],
    ['Budget complet (lignes + ressources)', 6800],
  ]);
  expect(JSON.stringify(rows)).not.toMatch(/Marie|Paul/);
  expect(String(rows.find((r) => r[0] === 'Alerte du budget complet')?.at(-1))).toMatch(ALERT);

  await app.close();
});
