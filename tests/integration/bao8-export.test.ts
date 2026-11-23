/**
 * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) — `finance.exportBudget` sur l'API réelle. Port d'impression `fakePrinter`
 * (PDF factice, l'essai lit le HTML reçu ; le PDF réel est prouvé par l'e2e).
 * - Classeur relu par le lecteur du produit : montants en nombres au format de la devise, dates en dates, libellés en
 *   texte (« =1+1 » jamais une formule) ; somme d'une colonne (faite par l'essai) = total.
 * - PDF : `%PDF-` contrôlé ; le module `finance` imprime (BAO-8-D1, CH-159) ; sans imprimeur : `UNSUPPORTED`.
 * - Droits : lecture du groupe `finance` au périmètre du projet ; ne contient que les lignes et risques lus (compte qui ne
 *   lit qu'un type) ; compte sans le budget : rien n'est lu ni exporté ; risques lus seulement s'ils sont demandés.
 * - Destination : jamais dans l'espace ; remplacement seulement confirmé ; dossier absent : refus ; extension imposée.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { RECOMMENDED_BUDGET_TYPE, withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const WS = { kind: 'workspace' } as const;
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.bao8', name: 'Méthode BAO-8' });
  const def: MethodDefinition = withRecommendedRisks(withRecommendedFinance(draft.definition));
  // Second type budgétaire « Frais » (même forme), pour un compte qui ne lit qu'un type ; date de la ligne : date de commande.
  def.objectTypes.push({ ...structuredClone(RECOMMENDED_BUDGET_TYPE), key: 'frais', label: 'Frais', pluralLabel: 'Frais', refPrefix: 'F' });
  const budget = (def.modules!.finance as FinanceConfig).budget!;
  budget.types[0]!.dateField = 'date_commande';
  budget.types.push({ ...budget.types[0]!, typeKey: 'frais' });
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key })).id;
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1500.5, montant_engage: 1200, date_commande: '2027-03-12', nature: 'investissement' } } as never);
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: '=1+1', fields: { montant_prevu: 2000 } } as never);
  await app.call('items.create', { projectId, typeKey: 'frais', title: 'Frais SECRET-FRAIS', fields: { montant_prevu: 700 } } as never);
  await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard du prestataire', fields: { probabilite: 'probable', impact: 'fort' } } as never);
});
afterEach(() => env.cleanup());

type Extra = Partial<{ format: 'pdf' | 'xlsx'; overwrite: boolean; risks: boolean; projectId: string }>;
const exportTo = (name: string, extra: Extra = {}) => app.call('finance.exportBudget', { projectId, format: 'xlsx', targetPath: join(env.root, name), ...extra } as never);
const sheetOf = (file: string) => {
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = entries.find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return { sheet, styles, rows: readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells) };
};
const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;

async function member(name: string, permissions: AccessPermission[]) {
  await app.call('access.enableTeam', { confirm: true });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
}
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });

describe('catalogue', () => {
  it('`finance.exportBudget` : lecture du groupe `finance`, au périmètre du projet', () => {
    const entry = CAPABILITY_PRECISIONS['finance.exportBudget'];
    expect(entry).toBeDefined();
    expect(entry!.nature).toBe('read');
    expect(entry!.group).toBe('finance');
    expect(entry!.target).toEqual({ kind: 'project', param: 'projectId' });
    expect(entry!.target).toEqual(CAPABILITY_PRECISIONS['finance.budget']!.target);
  });
});

describe('classeur du budget : cellules typées', () => {
  it('montants en nombres au format « € », date en date, libellé en texte ; somme des prévus = total', async () => {
    const r = await exportTo('budget.xlsx');
    expect(r).toMatchObject({ format: 'xlsx', replaced: false, truncated: 0 });
    expect(r.path.endsWith('.xlsx')).toBe(true);
    const { sheet, styles, rows } = sheetOf(r.path);
    expect(sheet).not.toMatch(/<f[\s>/]/);
    const summary = await app.call('finance.budget', { projectId });
    const planned = summary.measures.find((m) => m.key === 'planned')!.label;
    const head = rows.findIndex((x) => x[0] === 'Réf.' && x.includes(planned));
    const col = rows[head]!.indexOf(planned);
    const lines = rows.slice(head + 1).filter((x) => /^[BF]-?\d/.test(x[0] ?? ''));
    expect(lines.map((x) => x[1])).toEqual(expect.arrayContaining(['Licences', '=1+1', 'Frais SECRET-FRAIS']));
    expect(lines.reduce((n, x) => n + Number(x[col]), 0)).toBe(summary.totals.planned);
    expect(lines.find((x) => x[1] === 'Licences')![rows[head]!.indexOf('Date')]).toBe('2027-03-12');
    // La cellule du prévu de « Licences » est un nombre (sans `t`) au style d'un format en euros.
    const at = rows.findIndex((x) => x[1] === 'Licences');
    const line = sheet.match(new RegExp(`<row r="(\\d+)"[^>]*>(?:(?!</row>).)*Licences(?:(?!</row>).)*</row>`, 's'))![0];
    const letter = String.fromCharCode(65 + col);
    const cell = new RegExp(`<c r="${letter}\\d+" s="(\\d+)"><v>1500\\.5</v></c>`).exec(line);
    expect(cell, `cellule ${letter} de la ligne ${at}`).not.toBeNull();
    const xf = [.../<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)![1]!.matchAll(/<xf [^>]*?\/?>/g)][Number(cell![1])]![0];
    const id = /numFmtId="(\d+)"/.exec(xf)![1];
    expect(new RegExp(`<numFmt numFmtId="${id}" formatCode="[^"]*&quot;€&quot;"`).test(styles)).toBe(true);
    expect(line).toContain('<t xml:space="preserve">Licences</t>');
    expect(sheet).toContain('<t xml:space="preserve">=1+1</t>');
  });

  it('chaque cellule garde son type (m2, D-267) : nombre de lignes, année, criticité en nombres ; échéance du traitement en date', async () => {
    await app.call('items.create', { projectId, typeKey: 'risque', title: 'Panne', fields: { probabilite: 'probable', impact: 'fort', echeance_traitement: '2026-11-05' } } as never);
    const r = await exportTo('types.xlsx', { risks: true });
    const { sheet, styles, rows } = sheetOf(r.path);
    const cells = new Map([...sheet.matchAll(/<c r="([A-Z]+\d+)"( s="(\d+)")?( t="([a-zA-Z]+)")?>(.*?)<\/c>/g)].map((m) => [m[1]!, { s: Number(m[3] ?? 0), t: m[5] ?? null, body: m[6]! }]));
    const ref = (row: number, col: number) => `${String.fromCharCode(65 + col)}${row + 1}`;
    const rowOf = (pred: (x: string[]) => boolean) => readSheet(sheet, [], dateStyles(styles), false).records.find((x) => pred(x.cells))!.line - 1;
    const numeric = (at: string) => {
      const c = cells.get(at)!;
      expect(c.t, at).toBeNull();
      expect(c.s, at).toBe(0);
      return Number(/<v>([^<]*)<\/v>/.exec(c.body)![1]);
    };
    // Par année : « 2027 » est un entier, son nombre de lignes un nombre ; « Sans année » reste du texte.
    const y = rowOf((x) => x[0] === '2027');
    expect(numeric(ref(y, 0))).toBe(2027);
    expect(numeric(ref(y, 1))).toBe(1);
    expect(cells.get(ref(rowOf((x) => x[0] === 'Sans année'), 0))!.t).toBe('inlineStr');
    // Lignes : l'année de « Licences » est un entier.
    const head = rows.findIndex((x) => x[0] === 'Réf.' && x.includes('Année'));
    expect(numeric(ref(rowOf((x) => x[1] === 'Licences'), rows[head]!.indexOf('Année')))).toBe(2027);
    // Risques : criticité (probable × fort = 9) en nombre ; échéance en date (style de date), relue « 2026-11-05 ».
    const rh = rows.findIndex((x) => x[0] === 'Réf.' && x.includes('Échéance du traitement'));
    const panne = rowOf((x) => x[1] === 'Panne');
    expect(numeric(ref(panne, rows[rh]!.indexOf('Criticité')))).toBe(9);
    const due = cells.get(ref(panne, rows[rh]!.indexOf('Échéance du traitement')))!;
    expect(due.t).toBeNull();
    expect(dateStyles(styles).has(due.s)).toBe(true);
    expect(rows.find((x) => x[1] === 'Panne')![rows[rh]!.indexOf('Échéance du traitement')]).toBe('2026-11-05');
    expect(sheet).not.toMatch(/<f[\s>/]/);
  });

  it('injection (m6) : libellés HTML hostiles échappés dans le PDF ; formules saisies restées du texte dans le classeur', async () => {
    const hostile = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>'];
    const formulas = ['+33', '-5', '@SUM(A1)', "=cmd|' /C calc'!A0"];
    for (const title of [...hostile, ...formulas]) {
      await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title, fields: { montant_prevu: 10 } } as never);
      await app.call('items.create', { projectId, typeKey: 'risque', title, fields: { probabilite: 'probable', impact: 'fort' } } as never);
    }
    await exportTo('hostile.pdf', { format: 'pdf', risks: true });
    const html = printer.calls[0]!.html;
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    const r = await exportTo('hostile.xlsx', { risks: true });
    const { sheet, styles, rows } = sheetOf(r.path);
    expect(sheet).not.toMatch(/<f[\s>/]/);
    const records = readSheet(sheet, [], dateStyles(styles), false).records;
    for (const f of formulas) {
      // Une ligne du budget et un risque, chacun avec ce titre en colonne B, écrit en texte (`inlineStr`), jamais en formule.
      expect(rows.filter((x) => x[1] === f), f).toHaveLength(2);
      for (const rec of records.filter((x) => x.cells[1] === f)) {
        expect(sheet, f).toContain(`<c r="B${rec.line}" t="inlineStr"><is><t xml:space="preserve">${f}</t></is></c>`);
      }
    }
  });

  it('PDF : `%PDF-`, A4 paysage, montants mis en forme ; sans imprimeur : UNSUPPORTED, rien d’écrit', async () => {
    const r = await exportTo('budget.pdf', { format: 'pdf' });
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(printer.calls[0]!.options).toEqual({ orientation: 'landscape', pageSize: 'A4' });
    expect(printer.calls[0]!.html).toContain(`${formatAmount(1500.5)} €`);
    expect(printer.calls[0]!.html).toContain('Budget — PRJ — Refonte intranet');
    // Espace distinct, ouvert par une application sans imprimeur (modèle de `bao-16-tableau-de-bord.test.ts`).
    const env2 = testEnv();
    try {
      const bare = env2.makeApp();
      await bare.call('workspace.create', { directory: join(env2.workspacesDir, 'ws'), name: 'WS' });
      const p2 = (await bare.call('projects.create', { name: 'Sans imprimeur', code: 'SI', methodKey: 'builtin.simple' })).id;
      const target = join(env2.root, 'sans.pdf');
      await expect(bare.call('finance.exportBudget', { projectId: p2, format: 'pdf', targetPath: target } as never)).rejects.toMatchObject({ code: 'UNSUPPORTED' });
      expect(existsSync(target)).toBe(false);
    } finally {
      env2.cleanup();
    }
  });
});

describe('droits', () => {
  it('compte qui ne lit qu’un type : le fichier ne contient que ses lignes', async () => {
    await member('Lou', [group('projects'), group('finance'), readType('ligne_budgetaire')]);
    const r = await exportTo('lou.xlsx');
    const text = JSON.stringify(sheetOf(r.path).rows);
    expect(text).toContain('Licences');
    expect(text).not.toContain('SECRET-FRAIS');
    const pdf = await exportTo('lou.pdf', { format: 'pdf' });
    expect(readFileSync(pdf.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(printer.calls[printer.calls.length - 1]!.html).not.toContain('SECRET-FRAIS');
  });

  it('compte sans le budget : refusé, rien n’est lu ni écrit', async () => {
    await member('Max', [group('projects'), readType('ligne_budgetaire')]);
    const target = join(env.root, 'max.xlsx');
    await expect(exportTo('max.xlsx')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(target)).toBe(false);
  });

  it('risques : seulement s’ils sont demandés ; non demandés, aucun appel au registre (aucun refus inscrit)', async () => {
    await member('Zoé', [group('projects'), group('finance'), readType('ligne_budgetaire')]);
    const before = denials();
    const r = await exportTo('zoe.xlsx');
    expect(JSON.stringify(sheetOf(r.path).rows)).not.toContain('Risques');
    expect(denials()).toBe(before);
    // Demandés sans le droit : refusés (l'écran ne les propose pas, `permissionFor`).
    await expect(exportTo('zoe2.xlsx', { risks: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'zoe2.xlsx'))).toBe(false);
  });

  it('risques demandés et lus : le registre (tous les risques lus) est repris', async () => {
    const r = await exportTo('risques.xlsx', { risks: true });
    const rows = sheetOf(r.path).rows;
    expect(rows.some((x) => /^Risques — /.test(x[0] ?? ''))).toBe(true);
    expect(JSON.stringify(rows)).toContain('Retard du prestataire');
  });
});

describe('destination', () => {
  it('jamais dans l’espace ; existant non remplacé sans confirmation ; remplacé si confirmé ; dossier absent ; extension imposée', async () => {
    await expect(app.call('finance.exportBudget', { projectId, format: 'xlsx', targetPath: join(env.workspacesDir, 'ws', 'b.xlsx') } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    const existing = join(env.root, 'deja.xlsx');
    writeFileSync(existing, 'ancien');
    await expect(exportTo('deja.xlsx')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(existing, 'utf8')).toBe('ancien');
    const replaced = await exportTo('deja.xlsx', { overwrite: true });
    expect(replaced.replaced).toBe(true);
    await expect(app.call('finance.exportBudget', { projectId, format: 'xlsx', targetPath: join(env.root, 'absent', 'b.xlsx') } as never)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const completed = await exportTo('sans-extension', { format: 'pdf' });
    expect(completed.path.endsWith('sans-extension.pdf')).toBe(true);
  });
});
