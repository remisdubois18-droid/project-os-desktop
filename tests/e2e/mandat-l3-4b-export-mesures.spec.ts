/**
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; suites de l3-3 et l3-4, complète L3.7-b) — application construite : « Exporter… » du
 * tableau de bord, à la souris, en PDF réel (relu par `pdfjs-dist`) et en classeur `.xlsx` (relu par le lecteur du produit) : sous
 * « Avancement », les quatre mesures de la recette du mandat (actions à 1 j terminée et 9 j, 2 j saisis → 50 %, 10 %, 2 j, 7 j), avec
 * unité, date d'arrêté (jour de l'export), règle, exclusions et sources, puis les remarques ; aucune formule dans le classeur ; titres
 * des tableaux inchangés ; aucun refus inscrit.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { MEASURE_DISTINCT_TEXT } from '../../src/core/domain/cockpit';
import { formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { readSheet } from '../../src/core/imports/xlsx';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}
async function pdfText(file: string): Promise<string> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) text += `${(await (await doc.getPage(n)).getTextContent()).items.map((i: any) => i.str).join(' ')}\n`;
  return text.replace(/\s+/g, ' ');
}
const sheetXml = (file: string) => zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
const xlsxRows = (file: string) => readSheet(sheetXml(file), [], new Set(), false).records.map((r) => r.cells);

test('tableau de bord exporté (PDF réel et .xlsx) : quatre mesures de l’avancement, avec unité, date d’arrêté, règle, exclusions et sources', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Mesures');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mesures'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: { ...pilotageSimpleMethod(), key: 'essai.l34b_mesures', name: 'Méthode avec charge' } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.l34b_mesures', fields: {} });
  const action = (title: string, charge: number) => api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: { charge } });
  const a1 = await action('Cadrer', 1);
  const a2 = await action('Réaliser', 9);
  await api(page, 'items.transition', { id: a1.id, rev: a1.rev, to: 'terminee' });
  const claire = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
  await api(page, 'timesheets.setFor', { projectId: project.id, personId: claire, entries: [{ itemId: a2.id, day: '2027-01-11', quantity: 2 }] });
  const seq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Tableau de bord');
  // L'écran montre les mêmes mesures (encart « Avancement », tranche l3-3).
  await expect(page.locator('[data-cockpit="avancement"] [data-measure="part-charge"]')).toHaveText('10 % (1 j sur 10 j prévus)');
  const open = page.locator('[data-export="dashboard"]');
  const dialog = page.getByRole('dialog', { name: 'Exporter le tableau de bord' });
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const day = formatDateFr(toIsoDate(new Date()));

  // PDF réel.
  const pdf = join(out, 'tableau-de-bord.pdf');
  await stubSave(app, pdf);
  await open.click();
  await dialog.locator('[data-export-submit="dashboard"]').click();
  await expect(dialog.locator('[data-export-done="dashboard"]')).toContainText(`Fichier PDF écrit : ${pdf}`);
  // Texte relu du PDF : coupures de ligne des cellules étroites ignorées (seuls les lettres et les chiffres sont comparés).
  const flat = (t: string) => t.normalize('NFKC').replace(/[^\p{Ll}\p{Lu}\p{Lo}\p{N}]/gu, '');
  const text = flat(await pdfText(pdf));
  for (const w of ['Avancement', 'Indicateur', 'Arrêté au', 'Part de la charge prévue portée par les actions terminées', '10 % (1 j sur 10 j prévus)', 'Charge réalisée (temps saisis)', '2 j j', 'Reste à faire 7 j', '50 % (1 sur 2)', day, 'Remarques']) {
    expect(text, w).toContain(flat(w));
  }
  expect(text).toContain(flat(MEASURE_DISTINCT_TEXT));
  // ERG-11 (audit du 21/12) : l'export suit l'écran — « Prochaine action » avant « Avancement » et ses remarques.
  expect(text.indexOf(flat('Prochaine action'))).toBeLessThan(text.indexOf(flat('Remarques')));
  await dialog.locator('[data-export-close="dashboard"]').click();
  await expect(dialog).toBeHidden();

  // Classeur relu : lignes des indicateurs, aucune formule.
  const xlsx = join(out, 'tableau-de-bord.xlsx');
  await stubSave(app, xlsx);
  await open.click();
  await dialog.getByRole('radio', { name: /^Excel/ }).check();
  await dialog.locator('[data-export-submit="dashboard"]').click();
  await expect(dialog.locator('[data-export-done="dashboard"]')).toContainText(`Fichier Excel (.xlsx) écrit : ${xlsx}`);
  await shot(page, 'mandat-l3-4b-05-export-mesures', { hideNotifications: true });
  const rows = xlsxRows(xlsx);
  const row = (label: string) => rows.find((r) => r[0] === label);
  expect(row('Indicateur')).toEqual(['Indicateur', 'Valeur', 'Unité', 'Arrêté au', 'Règle et exclusions', 'Sources']);
  expect(row('Actions : éléments terminés')!.slice(1, 4)).toEqual(['50 % (1 sur 2)', '% des éléments (en nombre)', day]);
  expect(row('Part de la charge prévue portée par les actions terminées')!.slice(1, 4)).toEqual(['10 % (1 j sur 10 j prévus)', '% de la charge prévue (j)', day]);
  expect(row('Charge réalisée (temps saisis)')!.slice(1, 3)).toEqual(['2 j', 'j']);
  expect(row('Reste à faire')!.slice(1, 3)).toEqual(['7 j', 'j']);
  expect(rows).toContainEqual([MEASURE_DISTINCT_TEXT]);
  expect(sheetXml(xlsx)).not.toContain('<f>');
  // Titres : même ordre qu'à l'écran (ERG-11, audit du 21/12) ; les indicateurs n'ont pas de titre propre.
  const titles = rows.map((r) => r[0] ?? '').filter((t) => ['Avancement', 'Prochaine action', 'Prochaine réunion'].includes(t));
  expect(titles).toEqual(['Prochaine action', 'Prochaine réunion', 'Avancement']);
  expect(rows.map((r) => r[0])).not.toContain('Indicateurs du comité');
  await dialog.locator('[data-export-close="dashboard"]').click();
  const denied = (await api<{ seq: number; action: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.seq > seq && e.action === 'access.denied');
  expect(denied).toEqual([]);
  expect(erreurs).toEqual([]);
  await app.close();
});
