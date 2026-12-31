/** D-1535 à D-1537 dans le vrai espace : mêmes montants dans le budget du projet, la vue de tous les projets, le rapport et les fichiers. */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { withRecommendedIncome } from '../../src/core/income';
import { simpleMethod } from '../../src/core/methods/builtin';
import { emptyReport } from '../../src/core/portfolio/report-templates';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2026-12-31';
let env: TestEnv;
afterEach(() => env?.cleanup());

it('le budget d’un projet, la vue de tous les projets, le rapport et l’export donnent les mêmes montants', async () => {
  env = testEnv();
  const app = env.makeApp({ printer: fakePrinter() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Budget' });
  await app.call('methods.importDefinition', { definition: withRecommendedIncome({ ...simpleMethod, key: 'test.annees', name: 'Méthode de test', version: '1.0.0' }) });
  const make = async (projectId: string, typeKey: string, fields: Record<string, unknown>) => (await app.call('items.create', { projectId, typeKey, title: 'Fiche', fields } as never)) as { id: string; rev: number };
  const project = async (name: string, methodKey: string) => (await app.call('projects.create', { name, methodKey })).id;
  const alpha = await project('Alpha', 'test.annees');
  const beta = await project('Beta', 'builtin.simple');
  await project('Vide', 'builtin.simple');
  await make(alpha, 'ligne_budgetaire', { montant_prevu: 6000, date_prevue: '2026-03-01' });
  await make(alpha, 'ligne_budgetaire', { montant_prevu: 4000, date_prevue: '2027-03-01' });
  await make(beta, 'ligne_budgetaire', { montant_prevu: 500, date_prevue: '2027-09-01' });
  const f = await make(alpha, 'financement', { montant: 3000 });
  await app.call('items.transition', { id: f.id, rev: f.rev, to: 'accorde' });
  await make(alpha, 'somme_a_recevoir', { financement: f.id, montant: 3000, attendue_le: '2027-05-01' });

  const { projects } = await app.call('portfolio.budgetYears', { today: TODAY, includeClosed: false });
  expect(projects.map((p) => [p.name, p.income, p.rows.map((r) => [r.key, r.amounts.planned, r.amounts.expected, r.amounts.toFund])]).sort()).toEqual([
    ['Alpha', true, [['2026', 6000, 0, 6000], ['2027', 4000, 3000, 1000]]],
    ['Beta', false, [['2027', 500, null, 500]]],
    ['Vide', false, []],
  ]);
  const summary = await app.call('finance.budget', { projectId: alpha });
  expect(summary.outlook!.byYear.map((g) => [g.key, g.totals.planned])).toEqual([['2026', 6000], ['2027', 4000]]);

  const widget = { id: 'a', title: '', kind: 'table' as const, source: 'projects' as const, measures: ['planned' as const], group: 'budget_year' as const, split: 'project' as const, filters: [], wide: false };
  const definition = emptyReport(projects[0]!.currency, [widget]);
  const r = (await app.call('portfolio.runReport', { today: TODAY, definition, reading: [] })).widgets[0]!;
  expect([r.groups.map((g) => [g.label, g.total]), r.seriesTotals, r.totals]).toEqual([[['2026', 6000], ['2027', 4500]], [10000, 500], [10500]]);
  const saved = await app.call('portfolio.saveReport', { name: 'Par année', definition: { ...definition, widgets: [{ ...widget, split: null }] } });
  expect((await app.call('portfolio.reports', undefined)).find((x) => x.id === saved.id)!.definition.widgets[0]!.group).toBe('budget_year');

  const export_ = (programId?: string) => app.call('documents.exportSheet', { sheet: { kind: 'budget-years', includeClosed: false, ...(programId ? { programId } : {}) }, today: TODAY, format: 'xlsx', targetPath: join(env.root, `annees${programId ?? ''}.xlsx`) });
  const xml = zipEntries((await export_()).path).filter((e) => /worksheets|sharedStrings/.test(e.name)).map((e) => e.data.toString('utf8')).join('');
  for (const word of ['Alpha', 'Beta', 'Reste à financer', '<v>10500</v>', '<v>7500</v>']) expect(xml).toContain(word);
  // Une fiche illisible ajoute une mention en tête du fichier : chaque montant reste dans sa colonne et son année.
  const db = app.requireSession().db;
  const broken = await make(beta, 'action', {});
  db.run(`UPDATE items SET fields = '{"description":{"a":1}}' WHERE id = ?`, broken.id);
  await app.call('portfolio.saveProgram', { name: 'Autre' });
  expect((await app.call('portfolio.budgetYears', { today: TODAY, includeClosed: false })).unreadable).toHaveLength(1);
  const cells = (xml: string) => [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map((r) => [...r[1]!.matchAll(/<v>([^<]*)<\/v>/g)].map((v) => Number(v[1])).filter((v) => v >= 500));
  const again = zipEntries((await app.call('documents.exportSheet', { sheet: { kind: 'budget-years', includeClosed: false }, today: TODAY, format: 'xlsx', targetPath: join(env.root, 'mention.xlsx') })).path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  expect(again).toContain('fiche');
  // 2026 puis 2027 : l'année, le prévu, l'attendu, le reste à financer.
  expect(cells(again).filter((r) => r.length > 0).slice(0, 3)).toEqual([[2026, 6000, 6000], [2027, 4500, 3000, 1500], [10500, 3000, 7500]]);
  // Un programme sans aucun projet n'a rien à exporter.
  await expect(export_('00000000-0000-4000-8000-000000000000')).rejects.toThrow('Aucun montant');
});
