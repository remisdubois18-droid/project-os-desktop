/**
 * BAO-16, étape 1, résultat 3 (UC-15) — application construite : « Exporter… » du tableau de bord, à la souris réelle.
 * PDF réel A4 portrait produit par le port d'impression et relu par `pdfjs-dist` ; classeur `.xlsx` réel relu par le
 * lecteur du produit ; aucun refus (`access.denied`) inscrit pendant le parcours. Dates fixes lointaines : aucun essai ne dépend du jour. Postes simulés,
 * jamais Windows.
 *
 * Relance D-264, étape E1 : le fichier suit **la disposition choisie** — « Personnaliser le tableau de bord » à la souris
 * (un encart masqué, un encart déplacé), puis « Exporter… » en Excel : le classeur suit l'ordre de l'écran et n'a pas
 * l'encart masqué ; méthode composée avec une liste de vue (`pret.hybride` 1.0.0, « Itération en cours ») : tableau présent,
 * liste entière.
 *
 * Étapes E3 et E4 : méthode avec le bloc `modules.procurement` et un point d'avancement publié : « Météo du projet » (texte
 * de l'encart) et « Marchés et achats » (chiffres de l'encart) dans le PDF et le classeur.
 *
 * Étape E5 : la méthode montre **tous** les encarts (budget, risques, documents, météo, marchés) ; le PDF réel porte la
 * figure du graphique du budget (texte du dessin et couleur de la palette relus dans le PDF) puis son tableau ; le classeur
 * porte ses valeurs en tableau ; `omitted` est vide.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { withRecommendedProcurement } from '../../src/core/procurement/recommended';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, shot } from './app';
import { gesteEncart, glisserEncart } from './helpers/encarts';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { passerCommande } from '../helpers/achats';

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
/** Couleurs de remplissage employées dans le PDF (opérateurs de couleur relus par `pdfjs-dist`). */
async function pdfFillColors(file: string): Promise<Set<string>> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  const out = new Set<string>();
  for (let n = 1; n <= doc.numPages; n++) {
    const ops = await (await doc.getPage(n)).getOperatorList();
    ops.fnArray.forEach((fn: number, i: number) => {
      if (fn === pdfjs.OPS.setFillRGBColor) out.add(String(ops.argsArray[i][0]).toLowerCase());
    });
  }
  return out;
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

test('tableau de bord : « Exporter… » en PDF réel et en Excel ; aucun refus inscrit par l’export', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Exports');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Exports'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao16', name: 'Méthode BAO-16' });
  // Étape E5 : tous les encarts (budget, risques, documents, météo, marchés).
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedDocuments(withRecommendedRisks(withRecommendedProcurement(withRecommendedFinance(draft.definition)))) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await nouveauProjet(page);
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
  // Étapes E3 et E4 : un point d'avancement publié, un marché ouvert avec une commande.
  await api(page, 'report.create', { projectId, reportDate: '2041-01-28', weather: 'watch', weatherNote: 'Recette décalée.' });
  const mc = await mk('marche', 'Marché de maintenance', { numero: 'M-1', montant_initial: 1000, plafond: 1000, date_fin: '2049-12-31' });
  const commande = (await mk('commande', 'Commande 1', { marche: (mc as { id: string }).id, montant: 250 })) as { id: string };
  await passerCommande((m, q) => api(page, m, q), commande.id);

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
  await expect(dialog).toContainText('Le graphique du budget est dans le PDF, suivi de son tableau de valeurs');
  await expect(dialog).not.toContainText('Les graphiques ne sont pas dans le fichier');
  await expect(dialog).not.toContainText('Non repris');
  await shot(page, 'bao16-01-exporter-tableau-de-bord');
  await dialog.locator('[data-export-submit="dashboard"]').click();
  await expect(dialog.locator('[data-export-done="dashboard"]')).toContainText(`Fichier PDF écrit : ${pdf}`);
  expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const text = await pdfText(pdf);
  expect(Math.round(text.width)).toBe(595);
  expect(Math.round(text.height)).toBe(842);
  for (const w of ['Tableau de bord', 'Refonte intranet', 'En retard', 'Recenser les besoins', '10/01/2001', 'Comité de pilotage', 'Décisions à prendre', 'Budget', 'Montant prévu', 'Météo du projet', 'À surveiller', 'Recette décalée.', 'Marchés et achats', 'Marchés ouverts', 'Produit par Project OS']) expect(text.text, w).toContain(w);
  expect(text.text).not.toContain('Encarts non repris');
  // Étape E5 : tous les encarts, puis la figure du graphique du budget et son tableau de valeurs.
  for (const w of ['Risques principaux', 'Documents à examiner', 'Graphique du budget']) expect(text.text, w).toContain(w);
  expect(text.text.indexOf('Graphique du budget')).toBeGreaterThan(text.text.indexOf('Marchés et achats'));
  // « 1 500 € » : tableau « Budget », valeur dessinée au-dessus de la barre, tableau équivalent du graphique.
  const after = text.text.slice(text.text.indexOf('Graphique du budget'));
  expect(after.match(/1\s500,00\s€/g)?.length ?? 0).toBe(2);
  expect(after.match(/Montant prévu/g)?.length ?? 0).toBe(2);
  // La barre « Montant prévu » est dessinée dans la couleur de la palette du noyau (`--chart-planned`, #3a4bd8).
  expect(await pdfFillColors(pdf)).toContain('#3a4bd8');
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
  expect(rows.some((r) => r[0] === 'Montant prévu' && /^1\s500,00\s€$/.test(r[1]!))).toBe(true);
  expect(rows).toContainEqual(['⛅ À surveiller']);
  expect(rows).toContainEqual(['Recette décalée.']);
  expect(rows).toContainEqual(['Marchés ouverts', '1']);
  expect(rows.some((r) => r[0] === 'Consommé (marchés ouverts)' && /^250,00\s/.test(r[1]!))).toBe(true);
  expect(rows.map((r) => r[0])).not.toContain('Encarts non repris');
  // Étape E5 : tous les encarts présents ; les valeurs du graphique en tableau, sans formule.
  const firsts = rows.map((r) => r[0] ?? '');
  for (const h of ['Météo du projet', 'Risques principaux', 'Budget', 'Marchés et achats', 'Documents à examiner', 'Graphique du budget']) expect(firsts.some((f) => f.startsWith(h)), h).toBe(true);
  const chartAt = firsts.indexOf('Graphique du budget');
  expect(rows[chartAt + 1]).toEqual(['Mesure', 'Montant']);
  expect(rows[chartAt + 2]![0]).toBe('Montant prévu');
  expect(rows[chartAt + 2]![1]).toMatch(/^1\s500,00\s€$/);
  expect(zipEntries(xlsx).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8')).not.toContain('<f>');
  await dialog.locator('[data-export-close="dashboard"]').click();
  // `omitted` vide : tout encart affiché est repris (appel direct, mêmes lectures que la boîte pour ce compte).
  const direct = await api<{ omitted: unknown[]; format: string }>(page, 'documents.exportDashboard', {
    projectId,
    today: '2041-02-01',
    sections: ['milestone', 'budget', 'risks', 'proposals', 'activity', 'documents', 'weather', 'procurement', 'budgetChart'],
    format: 'pdf',
    targetPath: join(out, 'direct.pdf'),
  });
  expect(direct.omitted).toEqual([]);
  expect(readFileSync(join(out, 'direct.pdf')).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  await app.close();
});

test('tableau de bord : le fichier suit la disposition choisie (encart masqué, encart déplacé, liste de vue)', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Disposition');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Disposition'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toBeVisible();
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const open = page.locator('[data-export="dashboard"]');
  const dialog = page.getByRole('dialog', { name: 'Exporter le tableau de bord' });
  const exportXlsx = async (name: string) => {
    const file = join(out, name);
    await stubSave(app, file);
    await open.click();
    await dialog.getByRole('radio', { name: /^Excel/ }).check();
    await dialog.locator('[data-export-submit="dashboard"]').click();
    await expect(dialog.locator('[data-export-done="dashboard"]')).toContainText(`Fichier Excel (.xlsx) écrit : ${file}`);
    await dialog.locator('[data-export-close="dashboard"]').click();
    return xlsxRows(file).map((r) => r[0] ?? '');
  };

  // Méthode simple : un projet, un retard, une décision.
  const simple = await api<{ id: string }>(page, 'projects.create', { name: 'Projet simple', methodKey: 'builtin.simple' });
  await api(page, 'items.create', { projectId: simple.id, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2001-01-10' } });
  await api(page, 'items.create', { projectId: simple.id, typeKey: 'decision', title: 'Choisir l’hébergeur', fields: {} });
  await page.reload();
  await ouvrirProjet(page, 'Projet simple');
  await ongletProjet(page, 'Tableau de bord');
  await expect(open).toBeVisible();

  // Personnaliser à la souris : « Prochaine action » masquée, « Décisions à prendre » glissée au-dessus de « Blocages ».
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  const customize = page.getByTestId('dashboard-customize');
  await expect(customize).toBeVisible();
  await gesteEncart(page, 'Prochaine action', 'Retirer');
  // Disposition par défaut (D-513) : Blocages, En retard, À venir, Décisions à prendre.
  await glisserEncart(page, 'Décisions à prendre', 'Blocages', 'avant');
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.locator('[data-personal="true"]')).toBeVisible();
  await expect(page.locator('[data-cockpit="prochaine-action"]')).toHaveCount(0);
  const screenOrder = await page.locator('.blocks > [data-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block')));
  expect(screenOrder.indexOf('builtin:decisions')).toBeLessThan(screenOrder.indexOf('builtin:blocages'));

  // La boîte nomme les encarts repris, dans l'ordre de l'écran, sans l'encart masqué.
  await open.click();
  const intro = (await dialog.locator('p.muted').first().textContent()) ?? '';
  expect(intro).not.toContain('Prochaine action');
  expect(intro.indexOf('Décisions à prendre')).toBeLessThan(intro.indexOf('Blocages'));
  await shot(page, 'bao16-e1-01-exporter-disposition');
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  const rows = await exportXlsx('disposition.xlsx');
  expect(rows).not.toContain('Prochaine action');
  const at = (heading: string) => rows.findIndex((r) => r.startsWith(heading));
  expect(at('Décisions à prendre (1)')).toBeGreaterThan(0);
  expect(at('Décisions à prendre')).toBeLessThan(at('Blocages'));
  expect(at('En retard (1)')).toBeGreaterThan(0);
  expect(at('En retard')).toBeLessThan(at('Avancement'));
  // Ordre des tableaux du classeur = ordre des encarts de l'écran (encarts repris).
  const titles: Record<string, string> = { 'builtin:avancement': 'Avancement', 'builtin:prochaine-reunion': 'Prochaine réunion', 'builtin:prochain-jalon': 'Prochain jalon', 'builtin:retards': 'En retard', 'builtin:a-venir': 'À venir', 'builtin:blocages': 'Blocages', 'builtin:decisions': 'Décisions à prendre', 'builtin:alertes': 'À vérifier', 'builtin:propositions': 'Propositions à valider', 'builtin:activite': 'Dernières modifications' };
  const expected = screenOrder.filter((id) => id && titles[id]).map((id) => titles[id!]!);
  // Une ligne d'un autre tableau peut porter le même mot (« En retard », dans les suites du projet) : le titre est le premier.
  const found = rows.filter((r) => Object.values(titles).some((t) => r === t || r.startsWith(`${t} (`))).map((r) => r.replace(/ \(\d+\)$/, ''));
  expect([...new Set(found)]).toEqual(expected);

  // Méthode composée avec une liste de vue : « Itération en cours » (écran : 3 au plus ; fichier : liste entière).
  await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
  const hy = await api<{ id: string }>(page, 'projects.create', { name: 'Projet hybride', methodKey: 'pret.hybride' });
  for (let n = 1; n <= 4; n++) {
    const it = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: hy.id, typeKey: 'iteration', title: `Itération ${n}`, fields: { objectif: `Objectif ${n}` } });
    await api(page, 'items.transition', { id: it.id, rev: it.rev, to: 'en_cours' });
  }
  await api(page, 'items.create', { projectId: hy.id, typeKey: 'iteration', title: 'Itération planifiée', fields: {} });
  await page.reload();
  await ouvrirProjet(page, 'Projet hybride');
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-dashboard="composed"]')).toBeVisible();
  await expect(open).toBeVisible();
  const hyRows = await exportXlsx('hybride.xlsx');
  expect(hyRows).toContain('Itération en cours (4)');
  const all = JSON.stringify(xlsxRows(join(out, 'hybride.xlsx')));
  for (let n = 1; n <= 4; n++) expect(all).toContain(`Itération ${n}`);
  expect(all).not.toContain('Itération planifiée');
  await app.close();
});
