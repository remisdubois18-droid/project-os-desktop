/**
 * BAO-16, étape 1, résultat 3 (UC-15) — application construite : « Exporter… » du tableau de bord, à la souris réelle.
 * PDF réel A4 portrait produit par le port d'impression et relu par `pdfjs-dist` ; classeur `.xlsx` réel relu par le
 * lecteur du produit ; aucun refus (`access.denied`) inscrit pendant le parcours, compte sans droit sur le budget compris
 * (le budget n'est alors ni demandé ni écrit, et l'encart « Budget » de l'écran s'abstient). Dates fixes lointaines : aucun essai ne dépend du jour. Postes simulés,
 * jamais Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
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
async function pdfText(file: string): Promise<{ text: string; width: number; height: number }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) text += `${(await (await doc.getPage(n)).getTextContent()).items.map((i: any) => i.str).join(' ')}\n`;
  const [, , width, height] = (await doc.getPage(1)).view as number[];
  return { text: text.replace(/[ \t]+/g, ' '), width: width!, height: height! };
}
const xlsxRows = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
};
const lastSeq = async (page: Page) => (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
const deniedSince = async (page: Page, seq: number) =>
  (await api<{ seq: number; action: string; entityId: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.seq > seq && e.action === 'access.denied').map((e) => e.entityId);

test('tableau de bord : « Exporter… » en PDF réel et en Excel ; compte sans droit sur le budget : aucun refus inscrit par l’export', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Exports');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Exports'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao16', name: 'Méthode BAO-16' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedFinance(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode BAO-16/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Refonte intranet' })).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = (typeKey: string, title: string, fields: Record<string, unknown>) => api(page, 'items.create', { projectId, typeKey, title, fields });
  await mk('action', 'Recenser les besoins', { echeance: '2001-01-10' });
  await mk('decision', 'Choisir l’hébergeur', { date_decision: '2041-02-15' });
  await mk('reunion', 'Comité de pilotage', { date_reunion: '2041-02-10' });
  await mk('ligne_budgetaire', 'Licences', { montant_prevu: 1500 });

  await ongletProjet(page, 'Tableau de bord');
  const open = page.locator('[data-export="dashboard"]');
  await expect(open).toHaveText('Exporter…');
  const out = join(s.root, 'sorties');
  mkdirSync(out);

  // PDF réel, A4 portrait.
  const pdf = join(out, 'tableau-de-bord.pdf');
  await stubSave(app, pdf);
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Exporter le tableau de bord' });
  await expect(dialog.getByRole('radio', { name: /^PDF/ })).toBeChecked();
  await shot(page, 'bao16-01-exporter-tableau-de-bord');
  await dialog.locator('[data-export-submit="dashboard"]').click();
  await expect(dialog.locator('[data-export-done="dashboard"]')).toContainText(`Fichier PDF écrit : ${pdf}`);
  expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const text = await pdfText(pdf);
  expect(Math.round(text.width)).toBe(595);
  expect(Math.round(text.height)).toBe(842);
  for (const w of ['Tableau de bord', 'Refonte intranet', 'En retard', 'Recenser les besoins', '10/01/2001', 'Comité de pilotage', 'Décisions attendues', 'Budget', 'Montant prévu', 'Produit par Project OS']) expect(text.text, w).toContain(w);
  await dialog.locator('[data-export-close="dashboard"]').click();
  await expect(dialog).toBeHidden();

  // Classeur réel, relu.
  const xlsx = join(out, 'tableau-de-bord.xlsx');
  await stubSave(app, xlsx);
  await open.click();
  await dialog.getByRole('radio', { name: /^Excel/ }).check();
  await dialog.locator('[data-export-submit="dashboard"]').click();
  await expect(dialog.locator('[data-export-done="dashboard"]')).toContainText(`Fichier Excel (.xlsx) écrit : ${xlsx}`);
  const rows = xlsxRows(xlsx);
  expect(rows[0]![0]).toBe('Tableau de bord — Refonte intranet');
  expect(rows.some((r) => r.includes('Recenser les besoins'))).toBe(true);
  expect(rows.some((r) => r[0] === 'Montant prévu' && /^1\s500 €$/.test(r[1]!))).toBe(true);
  await dialog.locator('[data-export-close="dashboard"]').click();

  // Compte en équipe sans droit sur le budget : l'export ne demande pas le budget et n'inscrit aucun refus.
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture sans budget',
    permissions: ['projects', 'items', 'documents'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } })),
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
  // Point de départ relevé par le propriétaire (Lou ne lit pas l'historique) : tout le parcours de Lou est compté.
  const seq = await lastSeq(page);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  // Écran rechargé : le tableau de bord (et son encart « Budget ») est monté sous le compte de Lou, pas gardé de l'accès précédent.
  await page.reload();
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await ongletProjet(page, 'Tableau de bord');
  await expect(open).toBeVisible();
  // L'encart « Budget » s'abstient (`callIfAllowed`) : il le dit, sans appeler `finance.budget`.
  await expect(page.locator('[data-cockpit="budget"]')).toContainText('Votre compte ne lit pas le budget de ce projet.');
  const limited = join(out, 'sans-budget.xlsx');
  await stubSave(app, limited);
  await open.click();
  await dialog.getByRole('radio', { name: /^Excel/ }).check();
  await dialog.locator('[data-export-submit="dashboard"]').click();
  await expect(dialog.locator('[data-export-done="dashboard"]')).toBeVisible();
  await dialog.locator('[data-export-close="dashboard"]').click();
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  // Aucun refus pendant tout le parcours de Lou, encart « Budget » de l'écran compris (D5 acceptée, D-262).
  expect(await deniedSince(page, seq)).toEqual([]);
  expect(existsSync(limited)).toBe(true);
  const limitedText = JSON.stringify(xlsxRows(limited));
  expect(limitedText).toContain('Recenser les besoins');
  expect(limitedText).not.toContain('Montant prévu');
  await app.close();
});
