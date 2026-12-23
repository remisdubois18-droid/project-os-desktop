/**
 * BAO-16, étape 2, résultat 5 (UC-21) — application construite : « Exporter… » dans la barre du portefeuille, à la souris
 * réelle. PDF réel A4 paysage relu par `pdfjs-dist` ; classeur `.xlsx` réel relu ; seuls les projets **affichés**
 * (recherche appliquée) sont exportés ; deux devises jamais additionnées ; indicateur sans objet écrit « Sans objet » ;
 * bouton absent hors de l'onglet « Indicateurs » ; aucun refus inscrit. Postes simulés, jamais Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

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

async function publish(page: Page, key: string, name: string, currency: string) {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key, name });
  const def = withRecommendedFinance(draft.definition);
  (def.modules!.finance as { budget: { currency: string } }).budget.currency = currency;
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

test('portefeuille : « Exporter… » des projets affichés en PDF réel et en Excel ; devises séparées ; « Sans objet »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Portefeuille');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Portefeuille'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publish(page, 'test.eur', 'Méthode en euros', '€');
  await publish(page, 'test.usd', 'Méthode en dollars', 'USD');
  const mk = async (name: string, code: string, methodKey: string, methodVersion?: string) => (await api<{ id: string }>(page, 'projects.create', { name, code, methodKey, ...(methodVersion ? { methodVersion } : {}) })).id; // 1.11.0 : sans budget (C7)
  const eur = await mk('Refonte intranet', 'EUR1', 'test.eur');
  const usd = await mk('Filiale américaine', 'USD1', 'test.usd');
  await mk('Sans budget', 'NB', 'builtin.simple', '1.11.0');
  await mk('Pilote CRM', 'PIL', 'test.eur');
  await api(page, 'items.create', { projectId: eur, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1500 } });
  await api(page, 'items.create', { projectId: usd, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 200 } });
  const seq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  await rubrique(page, 'Vue d’ensemble');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  const open = page.locator('[data-export="portfolio"]');
  await expect(open).toHaveText('Exporter…');
  // Recherche : trois projets affichés sur quatre (« Pilote CRM » masqué).
  await page.getByLabel('Rechercher un projet par nom ou code').fill('n');
  await expect(page.locator('[data-portfolio="compteur"]')).toHaveText('3 projets affichés sur 4');
  const out = join(s.root, 'sorties');
  mkdirSync(out);

  const pdf = join(out, 'portefeuille.pdf');
  await stubSave(app, pdf);
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Exporter les indicateurs du portefeuille' });
  await expect(dialog).toContainText('3 projets affichés');
  await shot(page, 'bao16-02-exporter-portefeuille');
  await dialog.locator('[data-export-submit="portfolio"]').click();
  await expect(dialog.locator('[data-export-done="portfolio"]')).toContainText(`Fichier PDF écrit : ${pdf}`);
  const text = await pdfText(pdf);
  expect(Math.round(text.width)).toBe(842);
  expect(Math.round(text.height)).toBe(595);
  for (const w of ['Indicateurs du portefeuille', 'Refonte intranet', 'Filiale américaine', 'Sans budget', 'Sans objet', 'USD', 'Produit par Project OS']) expect(text.text, w).toContain(w);
  expect(text.text).not.toContain('Pilote CRM');
  expect(text.text).not.toMatch(/1\s?700/);
  await dialog.locator('[data-export-close="portfolio"]').click();

  const xlsx = join(out, 'portefeuille.xlsx');
  await stubSave(app, xlsx);
  await open.click();
  await dialog.getByRole('radio', { name: /^Excel/ }).check();
  await dialog.locator('[data-export-submit="portfolio"]').click();
  await expect(dialog.locator('[data-export-done="portfolio"]')).toContainText(`Fichier Excel (.xlsx) écrit : ${xlsx}`);
  const rows = xlsxRows(xlsx);
  expect(rows[0]).toEqual(['Indicateurs du portefeuille']);
  expect(rows.some((r) => r[0] === 'USD1 — Filiale américaine' && r.includes('200,00 USD'))).toBe(true);
  expect(rows.some((r) => r[0] === 'NB — Sans budget' && r.some((c) => c.startsWith('Sans objet')))).toBe(true);
  expect(JSON.stringify(rows)).not.toContain('Pilote CRM');
  await dialog.locator('[data-export-close="portfolio"]').click();

  // Hors de l'onglet « Indicateurs » : pas de bouton d'export du portefeuille.
  await vuePortefeuille(page, 'Charge partagée');
  await expect(open).toHaveCount(0);
  const denied = (await api<{ seq: number; action: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.seq > seq && e.action === 'access.denied');
  expect(denied).toEqual([]);
  expect(existsSync(xlsx)).toBe(true);
  await app.close();
});
