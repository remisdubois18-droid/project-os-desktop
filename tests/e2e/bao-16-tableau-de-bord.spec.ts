/**
 * BAO-16, étape 1, résultat 3 (UC-15) — application construite : « Exporter… » du tableau de bord, à la souris réelle.
 * PDF réel A4 portrait produit par le port d'impression et relu par `pdfjs-dist` ; classeur `.xlsx` réel relu par le
 * lecteur du produit ; aucun refus (`access.denied`) inscrit pendant le parcours, compte sans droit sur le budget compris
 * (le budget n'est alors ni demandé ni écrit, et l'encart « Budget » de l'écran s'abstient). Dates fixes lointaines : aucun essai ne dépend du jour. Postes simulés,
 * jamais Windows.
 *
 * Relance D-264, étape E1 : le fichier suit **la disposition choisie** — « Personnaliser le tableau de bord » à la souris
 * (un encart masqué, un encart déplacé), puis « Exporter… » en Excel : le classeur suit l'ordre de l'écran et n'a pas
 * l'encart masqué ; méthode composée avec une liste de vue (`pret.hybride` 1.0.0, « Itération en cours ») : tableau présent,
 * liste entière.
 *
 * Étapes E3 et E4 : méthode avec le bloc `modules.procurement` et un point d'avancement publié : « Météo du projet » (texte
 * de l'encart) et « Marchés et achats » (chiffres de l'encart) dans le PDF et le classeur ; Lou, qui lit les points mais pas
 * les marchés, reçoit la météo et la phrase de l'écran pour les marchés, sans refus inscrit.
 *
 * Étape E5 : la méthode montre **tous** les encarts (budget, risques, documents, météo, marchés) ; le PDF réel porte la
 * figure du graphique du budget (texte du dessin et couleur de la palette relus dans le PDF) puis son tableau ; le classeur
 * porte ses valeurs en tableau ; `omitted` est vide ; Lou, qui ne lit pas le budget, n'a ni graphique ni tableau.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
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
  // Étape E5 : tous les encarts (budget, risques, documents, météo, marchés).
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedDocuments(withRecommendedRisks(withRecommendedProcurement(withRecommendedFinance(draft.definition)))) });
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
  // Étapes E3 et E4 : un point d'avancement publié, un marché ouvert avec une commande.
  await api(page, 'report.create', { projectId, reportDate: '2041-01-28', weather: 'watch', weatherNote: 'Recette décalée.' });
  const mc = await mk('marche', 'Marché de maintenance', { numero: 'M-1', montant_initial: 1000, plafond: 1000, date_fin: '2049-12-31' });
  await mk('commande', 'Commande 1', { marche: (mc as { id: string }).id, montant: 250 });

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
  for (const w of ['Tableau de bord', 'Refonte intranet', 'En retard', 'Recenser les besoins', '10/01/2001', 'Comité de pilotage', 'Décisions attendues', 'Budget', 'Montant prévu', 'Météo du projet', 'À surveiller', 'Recette décalée.', 'Marchés et achats', 'Marchés ouverts', 'Produit par Project OS']) expect(text.text, w).toContain(w);
  expect(text.text).not.toContain('Encarts non repris');
  // Étape E5 : tous les encarts, puis la figure du graphique du budget et son tableau de valeurs.
  for (const w of ['Risques principaux', 'Documents à examiner', 'Graphique du budget']) expect(text.text, w).toContain(w);
  expect(text.text.indexOf('Graphique du budget')).toBeGreaterThan(text.text.indexOf('Marchés et achats'));
  // « 1 500 € » : tableau « Budget », valeur dessinée au-dessus de la barre, tableau équivalent du graphique.
  const after = text.text.slice(text.text.indexOf('Graphique du budget'));
  expect(after.match(/1\s500 €/g)?.length ?? 0).toBe(2);
  expect(after.match(/Montant prévu/g)?.length ?? 0).toBe(2);
  // La barre « Montant prévu » est dessinée dans la couleur de la palette du noyau (`--chart-planned`, #2b5797).
  expect(await pdfFillColors(pdf)).toContain('#2b5797');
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
  expect(rows).toContainEqual(['⛅ À surveiller']);
  expect(rows).toContainEqual(['Recette décalée.']);
  expect(rows).toContainEqual(['Marchés ouverts', '1']);
  expect(rows.some((r) => r[0] === 'Consommé (marchés ouverts)' && /^250\s/.test(r[1]!))).toBe(true);
  expect(rows.map((r) => r[0])).not.toContain('Encarts non repris');
  // Étape E5 : tous les encarts présents ; les valeurs du graphique en tableau, sans formule.
  const firsts = rows.map((r) => r[0] ?? '');
  for (const h of ['Météo du projet', 'Risques principaux', 'Budget', 'Marchés et achats', 'Documents à examiner', 'Graphique du budget']) expect(firsts.some((f) => f.startsWith(h)), h).toBe(true);
  const chartAt = firsts.indexOf('Graphique du budget');
  expect(rows[chartAt + 1]).toEqual(['Mesure', 'Montant']);
  expect(rows[chartAt + 2]![0]).toBe('Montant prévu');
  expect(rows[chartAt + 2]![1]).toMatch(/^1\s500 €$/);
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

  // Compte en équipe sans droit sur le budget : l'export ne demande pas le budget et n'inscrit aucun refus.
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture sans budget',
    // Étape E5 : la méthode a désormais l'encart « Risques principaux », que l'écran lit par `call` (`RisksCockpitCard.tsx`
    // l. 17, Demande BAO-16-D9) : Lou lit les risques, pour que le comptage des refus ne porte que sur l'export et le budget.
    permissions: ['projects', 'items', 'documents', 'risks'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } })),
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
  // Relance 3 (m3) : la boîte ne promet pas le graphique du budget à Lou (sections envoyées sans `budgetChart` ; relevé
  // après l'envoi, qui attend la même décision que la note).
  await expect(dialog).toContainText('Un encart que votre compte ne lit pas le dit dans le fichier.');
  await expect(dialog).not.toContainText('graphique du budget');
  await dialog.locator('[data-export-close="dashboard"]').click();
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  // Aucun refus pendant tout le parcours de Lou, encart « Budget » de l'écran compris (D5 acceptée, D-262).
  expect(await deniedSince(page, seq)).toEqual([]);
  expect(existsSync(limited)).toBe(true);
  const limitedText = JSON.stringify(xlsxRows(limited));
  expect(limitedText).toContain('Recenser les besoins');
  expect(limitedText).not.toContain('Montant prévu');
  // Étape E5 : sans lecture du budget, ni graphique ni tableau de ses valeurs.
  expect(limitedText).not.toContain('Graphique du budget');
  // Lou lit les points (groupe « projets ») mais pas les marchés (groupe « finance ») : météo écrite, marchés par la phrase de l'écran.
  expect(limitedText).toContain('Recette décalée.');
  expect(limitedText).toContain('Lecture des marchés et achats non accordée à votre rôle.');
  expect(limitedText).not.toContain('Marchés ouverts');
  await app.close();
});

test('tableau de bord : le fichier suit la disposition choisie (encart masqué, encart déplacé, liste de vue)', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Disposition');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Disposition'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('button', { name: 'Nouveau projet' })).toBeVisible();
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
  await page.getByRole('button', { name: 'Projet simple' }).first().click();
  await ongletProjet(page, 'Tableau de bord');
  await expect(open).toBeVisible();

  // Personnaliser à la souris : « Prochaine action » masquée, « Décisions attendues » montée au-dessus de « Blocages ».
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  const customize = page.getByTestId('dashboard-customize');
  await customize.getByRole('checkbox', { name: 'Prochaine action' }).uncheck();
  await customize.getByRole('button', { name: 'Monter « Décisions attendues »' }).click();
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.locator('[data-personal="true"]')).toBeVisible();
  await expect(page.locator('[data-cockpit="prochaine-action"]')).toHaveCount(0);
  const screenOrder = await page.locator('.cockpit-grid > [data-card-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-card-id')));
  expect(screenOrder.indexOf('builtin:decisions')).toBeLessThan(screenOrder.indexOf('builtin:blocages'));

  // La boîte nomme les encarts repris, dans l'ordre de l'écran, sans l'encart masqué.
  await open.click();
  const intro = (await dialog.locator('p.muted').first().textContent()) ?? '';
  expect(intro).not.toContain('Prochaine action');
  expect(intro.indexOf('Décisions attendues')).toBeLessThan(intro.indexOf('Blocages'));
  await shot(page, 'bao16-e1-01-exporter-disposition');
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  const rows = await exportXlsx('disposition.xlsx');
  expect(rows).not.toContain('Prochaine action');
  const at = (heading: string) => rows.findIndex((r) => r.startsWith(heading));
  expect(at('Décisions attendues (1)')).toBeGreaterThan(0);
  expect(at('Décisions attendues')).toBeLessThan(at('Blocages'));
  expect(at('En retard (1)')).toBeGreaterThan(0);
  expect(at('Avancement')).toBeLessThan(at('En retard'));
  // Ordre des tableaux du classeur = ordre des encarts de l'écran (encarts repris).
  const titles: Record<string, string> = { 'builtin:avancement': 'Avancement', 'builtin:prochaine-reunion': 'Prochaine réunion', 'builtin:prochain-jalon': 'Prochain jalon', 'builtin:retards': 'En retard', 'builtin:blocages': 'Blocages', 'builtin:decisions': 'Décisions attendues', 'builtin:alertes': 'À vérifier', 'builtin:propositions': 'Propositions à valider', 'builtin:activite': 'Dernières modifications' };
  const expected = screenOrder.filter((id) => id && titles[id]).map((id) => titles[id!]!);
  const found = rows.filter((r) => Object.values(titles).some((t) => r === t || r.startsWith(`${t} (`))).map((r) => r.replace(/ \(\d+\)$/, ''));
  expect(found).toEqual(expected);

  // Méthode composée avec une liste de vue : « Itération en cours » (écran : 3 au plus ; fichier : liste entière).
  await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
  const hy = await api<{ id: string }>(page, 'projects.create', { name: 'Projet hybride', methodKey: 'pret.hybride' });
  for (let n = 1; n <= 4; n++) {
    const it = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: hy.id, typeKey: 'iteration', title: `Itération ${n}`, fields: { objectif: `Objectif ${n}` } });
    await api(page, 'items.transition', { id: it.id, rev: it.rev, to: 'en_cours' });
  }
  await api(page, 'items.create', { projectId: hy.id, typeKey: 'iteration', title: 'Itération planifiée', fields: {} });
  await page.reload();
  await page.getByRole('button', { name: 'Projet hybride' }).first().click();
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
