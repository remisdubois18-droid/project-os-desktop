/** D-698, D-699 — tableau de bord d'un projet sur la partie locale réelle : graphiques d'un seul projet, lignes d'origine, export, effacement. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProjectChart } from '../../src/core/contracts/api/portfolio-reports';
import { emptyReport } from '../../src/core/portfolio/report-templates';
import { projectDashboardScope, type DashboardOverlay } from '../../src/core/ui/layout';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2031-03-10';
let env: TestEnv;
afterEach(() => env?.cleanup());

const chart = (patch: Partial<ProjectChart> = {}): ProjectChart => ({ id: 'g1', title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'state', split: null, filters: [], ...patch });
const number = (id: string, source: ProjectChart['source'], measure: ProjectChart['measures'][number]) => chart({ id, kind: 'number', source, measures: [measure], group: null });

async function world() {
  env = testEnv();
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = async (name: string, late: number, budget: number) => {
    const { id } = await app.call('projects.create', { name, methodKey: 'builtin.simple' });
    for (let i = 0; i < 3; i += 1) await app.call('items.create', { projectId: id, typeKey: 'action', title: `${name} ${i}`, fields: { echeance: i < late ? '2031-02-01' : '2031-05-01' } } as never);
    await app.call('items.create', { projectId: id, typeKey: 'ligne_budgetaire', title: 'Ligne', fields: { montant_prevu: budget } } as never);
    return id;
  };
  return { app, printer, a: await project('Portail', 2, 6000), b: await project('Voisin', 1, 100) };
}
const overlay = (patch: Partial<DashboardOverlay> = {}): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: 'builtin.simple', seenMethodVersion: '1.17.0', order: [], hidden: [], known: [], ...patch });

describe('graphiques d’un projet', () => {
  it('ne comptent que ce projet, et comme un rapport filtré sur lui', async () => {
    const { app, a } = await world();
    const charts = [chart({ group: 'type' }), number('g2', 'items', 'late'), number('g3', 'projects', 'planned')];
    const run = await app.call('portfolio.projectCharts', { projectId: a, today: TODAY, charts });
    expect([run.widgets[1]!.totals, run.widgets[2]!.totals, run.currency]).toEqual([[2], [6000], '€']);
    const report = await app.call('portfolio.runReport', { today: TODAY, definition: emptyReport('€', charts.map((c) => ({ ...c, wide: false }))), reading: [{ dim: 'project', keys: [a] }] });
    expect(run.widgets).toEqual(report.widgets);
    expect(JSON.stringify(run)).not.toContain('Voisin');
  });

  it('chaque valeur remonte à ses lignes ; relu après une écriture', async () => {
    const { app, a } = await world();
    const c = chart({ group: 'situation' });
    const rows = await app.call('portfolio.projectChartRows', { projectId: a, today: TODAY, chart: c, group: 'late' });
    expect(rows.rows.map((r) => [r.projectId, r.late])).toEqual([[a, true], [a, true]]);
    await app.call('items.create', { projectId: a, typeKey: 'action', title: 'Encore', fields: { echeance: '2031-01-01' } } as never);
    expect((await app.call('portfolio.projectCharts', { projectId: a, today: TODAY, charts: [number('g', 'items', 'late')] })).widgets[0]!.totals).toEqual([3]);
  });

  it('projet clôturé : encore calculé ; à la corbeille ou inconnu : refusé ; demandes refusées', async () => {
    const { app, a } = await world();
    const { project } = await app.call('projects.get', { id: a });
    const closed = await app.call('projects.close', { id: a, rev: project.rev, kind: 'approved', comment: 'Fin.' });
    const ask = (projectId: string, c = chart()) => app.call('portfolio.projectCharts', { projectId, today: TODAY, charts: [c] });
    expect((await ask(a)).widgets[0]!.count).toBeGreaterThan(0);
    await expect(ask(a, chart({ source: 'requests' }))).rejects.toMatchObject({ code: 'VALIDATION' });
    const { rev } = await app.call('projects.reopen', { id: a, rev: closed.rev, reason: 'Essai.' });
    await app.call('projects.delete', { id: a, rev });
    await expect(ask(a)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(ask('018f0000-0000-7000-8000-00000000dead')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('un filtre sur un statut disparu le dit', async () => {
    const { app, a } = await world();
    const run = await app.call('portfolio.projectCharts', { projectId: a, today: TODAY, charts: [chart({ title: 'Mes statuts', filters: [{ dim: 'state', keys: ['Ancien'] }] })] });
    expect(run.widgets[0]!.notes).toEqual(['Filtre à revoir : Ancien (n’existe plus).']);
  });
});

describe('arrangement d’un projet', () => {
  it('l’export suit le projet : ses encarts, son ordre, son graphique ; le voisin garde la méthode', async () => {
    const { app, printer, a, b } = await world();
    await app.call('ui.setPreferences', { scope: projectDashboardScope(a), data: overlay({ order: ['mine:g1', 'builtin:retards'], hidden: ['builtin:avancement'], charts: [chart({ title: 'Mes statuts' })], sizes: { 'mine:g1': { w: 8, h: 9 } } }) });
    const html = async (projectId: string) => {
      const targetPath = join(env.root, `${projectId}.pdf`);
      await app.call('documents.exportDashboard', { projectId, today: TODAY, sections: [], format: 'pdf', targetPath } as never);
      expect(existsSync(targetPath) && readFileSync(targetPath).length > 0).toBe(true);
      return printer.calls.at(-1)!.html;
    };
    const mine = await html(a);
    expect(mine).toContain('Mes statuts');
    expect(mine.indexOf('Mes statuts')).toBeLessThan(mine.indexOf('En retard'));
    expect(mine).not.toContain('>Avancement<');
    expect(await html(b)).not.toContain('Mes statuts');
  });

  it('effacer un projet efface son arrangement, pas celui des autres', async () => {
    const { app, a, b } = await world();
    for (const id of [a, b]) await app.call('ui.setPreferences', { scope: projectDashboardScope(id), data: overlay() });
    const { project } = await app.call('projects.get', { id: a });
    await app.call('projects.delete', { id: a, rev: project.rev });
    await app.call('trash.purgeProject', { projectId: a, confirmName: 'Portail' });
    expect((await app.call('ui.getPreferences', undefined)).entries.map((e) => e.scope)).toEqual([projectDashboardScope(b)]);
  });
});
