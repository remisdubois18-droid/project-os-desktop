/**
 * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) — application construite : « Exporter… » de l'onglet Budget, à la souris.
 * Classeur `.xlsx` réel relu par le lecteur du produit (montants en nombres au format de la devise, date en date, somme de
 * la colonne faite par l'essai = total, risques repris quand la case est cochée) ; PDF réel A4 paysage produit par le port
 * d'impression (module `finance`, BAO-8-D1) et relu par `pdfjs-dist`. Compte en équipe qui ne lit pas les risques : la case
 * « Inclure les risques » n'est pas montrée, l'export part sans eux, sans refus inscrit par l'export (le seul refus du
 * parcours vient de l'encart « Risques » du tableau de bord, BAO-16-D9). Postes simulés, jamais Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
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
const workbook = (file: string) => {
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = entries.find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return { sheet, styles, rows: readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells) };
};
const lastSeq = async (page: Page) => (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
const deniedSince = async (page: Page, seq: number) =>
  (await api<{ seq: number; action: string; entityId: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.seq > seq && e.action === 'access.denied').map((e) => e.entityId);

test('budget : « Exporter… » en Excel (cellules typées, risques) et en PDF réel ; compte sans les risques : ni case ni refus', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Budget exporté');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Budget exporté'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao8e', name: 'Méthode export du budget' });
  const definition = withRecommendedRisks(withRecommendedFinance(draft.definition));
  (definition.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode export du budget/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Refonte intranet' })).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = (typeKey: string, title: string, fields: Record<string, unknown>) => api(page, 'items.create', { projectId, typeKey, title, fields });
  await mk('ligne_budgetaire', 'Licences', { montant_prevu: 1500.5, montant_engage: 1200, date_commande: '2041-03-12', nature: 'investissement' });
  await mk('ligne_budgetaire', '=1+1', { montant_prevu: 2000 });
  await mk('risque', 'Retard du prestataire', { probabilite: 'probable', impact: 'fort' });

  await ongletProjet(page, 'Budget');
  const open = page.locator('[data-export="budget"]');
  await expect(open).toHaveText('Exporter…');
  const risks = page.locator('[data-finance-export-risks]');
  await expect(risks).toBeVisible();
  await risks.check();
  const out = join(s.root, 'sorties');
  mkdirSync(out);

  // Classeur réel, risques compris.
  const xlsx = join(out, 'budget.xlsx');
  await stubSave(app, xlsx);
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Exporter le budget' });
  await expect(dialog).toContainText('avec le registre des risques');
  await expect(dialog).toContainText('un montant est un nombre au format de la devise du budget');
  await dialog.getByRole('radio', { name: /^Excel/ }).check();
  await shot(page, 'bao8-01-exporter-budget');
  await dialog.locator('[data-export-submit="budget"]').click();
  await expect(dialog.locator('[data-export-done="budget"]')).toContainText('budget.xlsx');
  await dialog.locator('[data-export-close="budget"]').click();
  const wb = workbook(xlsx);
  expect(wb.sheet).not.toMatch(/<f[\s>/]/);
  const summary = await api<{ totals: { planned: number }; measures: { key: string; label: string }[] }>(page, 'finance.budget', { projectId });
  const planned = summary.measures.find((m) => m.key === 'planned')!.label;
  const head = wb.rows.findIndex((r) => r[0] === 'Réf.' && r.includes(planned));
  const col = wb.rows[head]!.indexOf(planned);
  const lines = wb.rows.slice(head + 1, head + 3);
  expect(lines.map((r) => r[1]).sort()).toEqual(['=1+1', 'Licences']);
  // Somme de la colonne (faite par l'essai, jamais une formule dans le fichier) = total prévu.
  expect(lines.reduce((n, r) => n + Number(r[col]), 0)).toBe(summary.totals.planned);
  expect(lines.find((r) => r[1] === 'Licences')![wb.rows[head]!.indexOf('Date')]).toBe('2041-03-12');
  expect(wb.styles).toContain('&quot;€&quot;');
  expect(wb.sheet).toContain('<t xml:space="preserve">=1+1</t>');
  expect(JSON.stringify(wb.rows)).toContain('Retard du prestataire');

  // PDF réel, A4 paysage.
  const pdf = join(out, 'budget.pdf');
  await stubSave(app, pdf);
  await open.click();
  await expect(dialog.getByRole('radio', { name: /^PDF/ })).toBeChecked();
  await dialog.locator('[data-export-submit="budget"]').click();
  await expect(dialog.locator('[data-export-done="budget"]')).toContainText('budget.pdf');
  await dialog.locator('[data-export-close="budget"]').click();
  expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const read = await pdfText(pdf);
  expect(read.width).toBeGreaterThan(read.height);
  // Texte relu par `pdfjs-dist` : espaces normalisés ; le titre et la date de situation y sont.
  const flat = read.text.replace(/\s+/g, ' ');
  expect(flat).toContain('Refonte intranet');
  expect(flat).toContain('Situation au');
  expect(flat).toMatch(/1\s?500,5\s?€/);
  expect(flat).toContain('Retard du prestataire');

  // Compte en équipe qui lit le budget mais pas les risques : ni case, ni refus inscrit, export sans les risques.
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const noe = await api<{ id: string }>(page, 'access.createAccount', { name: 'Noé' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Budget sans risques',
    // Comme Lou dans `bao-16-tableau-de-bord.spec.ts` : projets et éléments (page du projet), plus le budget ; pas les risques.
    permissions: ['projects', 'items', 'finance'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } })),
  });
  await api(page, 'access.assign', { accountId: noe.id, roleId: role.id, scope: { kind: 'workspace' } });
  const seq = await lastSeq(page);
  await api(page, 'access.selectAccount', { accountId: noe.id });
  await page.reload();
  await expect(page.getByTestId('current-account')).toContainText('Noé');
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await ongletProjet(page, 'Budget');
  await expect(open).toBeVisible();
  await expect(risks).toHaveCount(0);
  const limited = join(out, 'sans-risques.xlsx');
  await stubSave(app, limited);
  await open.click();
  await expect(dialog).not.toContainText('avec le registre des risques');
  await dialog.getByRole('radio', { name: /^Excel/ }).check();
  await dialog.locator('[data-export-submit="budget"]').click();
  await expect(dialog.locator('[data-export-done="budget"]')).toBeVisible();
  await dialog.locator('[data-export-close="budget"]').click();
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  // Un seul refus, et il ne vient pas de l'export : l'encart « Risques » du tableau de bord, monté à l'ouverture du projet,
  // appelle `risks.register` sans lire le droit (`RisksCockpitCard.tsx` l. 17, Demande BAO-16-D9, hors de ce chantier).
  // L'export, lui, n'a demandé ni les risques ni rien de refusé (sinon il aurait échoué : le serveur refuse `risks: true`).
  expect(await deniedSince(page, seq)).toEqual(['risks.register']);
  expect(existsSync(limited)).toBe(true);
  const limitedText = JSON.stringify(workbook(limited).rows);
  expect(limitedText).toContain('Licences');
  expect(limitedText).not.toContain('Retard du prestataire');
  await app.close();
});
