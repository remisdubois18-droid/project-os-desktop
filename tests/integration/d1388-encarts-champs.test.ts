/** D-1388 — un encart qui range et compte par un champ, sur la partie locale réelle : rapport, tableau de bord, lignes d'origine, impression, page Word, méthode qui change. */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProjectChart, ReportField, ReportWidget } from '../../src/core/contracts/api/portfolio-reports';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { emptyReport } from '../../src/core/portfolio/report-templates';
import { projectDashboardScope } from '../../src/core/ui/layout';
import { assistanceMethod, plainMethod, relationsMethod } from '../fixtures/encarts-champs';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2031-03-10';
let env: TestEnv;
afterEach(() => env?.cleanup());

const service: ReportField = { key: 'service', type: 'enum', label: 'Service' };
const lot: ReportField = { key: 'lot', type: 'reference', label: 'Lot' };
const prevu: ReportField = { key: 'montant_prevu', type: 'number', label: 'Montant prévu', unit: '€' };
const chart = (id: string, over: Partial<ProjectChart> = {}): ProjectChart => ({ id, title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'field:enum:service', split: null, filters: [], fields: [service], ...over });
const TICKETS = chart('tickets');
const TIME = chart('temps', { measures: ['spent'] });
const BUDGET = chart('budget', { measures: ['sum:montant_prevu'], group: 'field:reference:lot', fields: [prevu, lot] });
const wide = (c: ProjectChart): ReportWidget => ({ ...c, wide: false });

async function world() {
  env = testEnv();
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  for (const definition of [assistanceMethod(), relationsMethod(), plainMethod()]) await app.call('methods.importDefinition', { definition });
  const project = async (name: string, methodKey: string) => (await app.call('projects.create', { name, methodKey })).id;
  const create = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never);
  const help = await project('Assistance', 'exemple.assistance');
  const one = await create(help, 'action', 'Mot de passe', { service: 'accueil' });
  const two = await create(help, 'action', 'Imprimante', { service: 'technique' });
  await create(help, 'action', 'Badge', { service: 'accueil' });
  const site = await create(help, 'lot', 'Gros œuvre', { surface: 40 });
  await create(help, 'ligne_budgetaire', 'Béton', { montant_prevu: 1200.1, lot: site.id });
  await create(help, 'ligne_budgetaire', 'Acier', { montant_prevu: 300.2, lot: site.id });
  await create(help, 'ligne_budgetaire', 'Divers', { montant_prevu: 50 });
  const who = (await app.call('people.add', { name: 'Alex Martin' })).people[0]!.id;
  await app.call('timesheets.setFor', { projectId: help, personId: who, entries: [{ itemId: one.id, day: '2031-03-03', quantity: 0.5 }, { itemId: one.id, day: '2031-03-04', quantity: 1 }, { itemId: two.id, day: '2031-03-04', quantity: 0.25 }] });
  const relations = await project('Relations', 'exemple.relations');
  await create(relations, 'action', 'Accueil de groupe', { service: 'acc' });
  const plain = await project('Sobre', 'exemple.sobre');
  await create(plain, 'action', 'Rien');
  return { app, printer, create, help, relations, plain, two, who };
}
type App = Awaited<ReturnType<typeof world>>['app'];
const charts = (app: App, projectId: string, list: ProjectChart[]) => app.call('portfolio.projectCharts', { projectId, today: TODAY, charts: list });
const report = (app: App, widgets: ProjectChart[], reading: { dim: 'project'; keys: string[] }[] = []) => app.call('portfolio.runReport', { today: TODAY, definition: emptyReport('€', widgets.map(wide)), reading });
const table = (w: { groups: { label: string; values: (number | null)[] }[] }) => w.groups.map((g) => [g.label, ...g.values]);

describe('un projet', () => {
  it('tickets par service, temps passé par service, budget par lot : les vraies valeurs, et ce que l’on peut choisir', async () => {
    const { app, help } = await world();
    const run = await charts(app, help, [TICKETS, TIME, BUDGET]);
    expect(run.widgets.map((w) => [w.title, table(w)])).toEqual([
      ['Éléments par service', [['Accueil', 2], ['Technique', 1]]],
      ['Temps passé par service', [['Accueil', 1.5], ['Technique', 0.25]]],
      ['Montant prévu par lot', [['LOT-1 — Gros œuvre', 1500.3], ['Non renseigné', 50]]],
    ]);
    expect(run.widgets[1]!.series[0]!.own).toEqual({ unit: 'days', text: 'j' });
    expect(run.fields.find((f) => f.key === 'service')).toEqual({ source: 'items', key: 'service', type: 'enum', label: 'Service', types: ['Action'], values: ['Accueil', 'Technique', 'Juridique'] });
    expect(run.time).toBe(true);
  });

  it('chaque barre remonte à ses lignes ; relu après une écriture et après une saisie de temps', async () => {
    const { app, create, help, two, who } = await world();
    const rows = await app.call('portfolio.projectChartRows', { projectId: help, today: TODAY, chart: TIME, group: 'Accueil' });
    expect(rows.rows.map((r) => [r.title, r.values])).toEqual([['Mot de passe', [1.5]], ['Badge', [0]]]);
    await create(help, 'action', 'Écran', { service: 'technique' });
    await app.call('timesheets.setFor', { projectId: help, personId: who, entries: [{ itemId: two.id, day: '2031-03-05', quantity: 1 }] });
    expect((await charts(app, help, [TICKETS, TIME])).widgets.map((w) => table(w))).toEqual([[['Accueil', 2], ['Technique', 2]], [['Accueil', 1.5], ['Technique', 1.25]]]);
    // Le même total que l'onglet « Temps », avant comme après la mise à la corbeille d'un élément.
    const both = async () => [(await charts(app, help, [TIME])).widgets[0]!.totals[0], (await app.call('timesheets.summary', { projectId: help })).totals.actual];
    expect(await both()).toEqual([2.75, 2.75]);
    const { rev } = (await app.call('items.list', { projectId: help })).find((i) => i.id === two.id)!;
    await app.call('items.delete', { id: two.id, rev });
    expect(await both()).toEqual([1.5, 1.5]);
  });

  it('le tableau de bord imprimé et la page Word montrent les mêmes nombres', async () => {
    const { app, printer, help } = await world();
    const { version, definition } = (await app.call('projects.get', { id: help })).method;
    await app.call('ui.setPreferences', { scope: projectDashboardScope(help), data: { format: 'project-os/ui-dashboard', version: 1, methodKey: 'exemple.assistance', seenMethodVersion: version, order: ['mine:budget'], hidden: [], known: [], charts: [BUDGET] } } as never);
    await app.call('documents.exportDashboard', { projectId: help, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, 'bord.pdf') } as never);
    const html = printer.calls.at(-1)!.html;
    expect(html).toContain('Montant prévu par lot');
    expect(html).toContain('LOT-1 — Gros œuvre');
    expect(html.replace(/\s/g, ' ')).toContain('1 500,30 €');

    const typeKey = typesWithTrait(definition, 'document')[0]!.key;
    const page = await app.call('documents.createPage', { projectId: help, typeKey, title: 'Point', blocks: [{ kind: 'live', source: { kind: 'chart', chart: { ...TIME, id: 'page' } } }] });
    const live = (await app.call('documents.readNative', { documentId: page.item.id })).blocks.find((b): b is Extract<NativeBlock, { kind: 'live' }> => b.kind === 'live')!;
    expect([live.source, live.data.title]).toEqual([{ kind: 'chart', chart: { ...TIME, id: 'page' } }, 'Temps passé par service']);
    expect(live.data.body).toMatchObject({ kind: 'chart', chart: { header: 'Service', unit: 'days', names: ['Accueil', 'Technique'], series: [{ values: [1.5, 0.25] }] } });
    // La page relue et les données du moment se disent égales : rien à mettre à jour.
    const [now] = await app.call('documents.liveData', { projectId: help, sources: [live.source!] });
    expect(now).toMatchObject({ data: { title: live.data.title, body: live.data.body } });
  });
});

describe('tous les projets', () => {
  it('deux méthodes qui ont le même champ se rejoignent, la troisième est comptée à part ; enregistré, relu, imprimé', async () => {
    const { app, printer, help } = await world();
    const run = await report(app, [TICKETS, TIME]);
    expect(run.widgets.map(table)).toEqual([[['Accueil', 3], ['Technique', 1]], [['Accueil', 1.5], ['Technique', 0.25]]]);
    expect(run.widgets[0]!.notes).toEqual(['1 projet n’a pas le champ « Service » : rien n’y est compté.', 'Type compté : Action.']);
    expect((await report(app, [TICKETS], [{ dim: 'project', keys: [help] }])).widgets[0]!.notes).toEqual(['Type compté : Action.']);
    const definition = emptyReport('€', [wide({ ...TICKETS, filters: [{ dim: 'field:enum:service', keys: ['Accueil', 'Juridique'] }] }), wide(BUDGET)]);
    const saved = await app.call('portfolio.saveReport', { name: 'Services', definition });
    expect((await app.call('portfolio.reports', undefined))[0]!.definition).toEqual(definition);
    // « Juridique » est prévu par la méthode : aucun élément ne le porte, le filtre n'est pas pour autant à revoir.
    expect((await app.call('portfolio.runReport', { today: TODAY, definition: saved.definition, reading: [] })).widgets[0]!.notes).toEqual(['Seulement : Accueil, Juridique.', '1 projet n’a pas le champ « Service » : rien n’y est compté.', 'Type compté : Action.']);
    mkdirSync(join(env.root, 'dehors'));
    for (const format of ['pdf', 'xlsx'] as const) {
      const targetPath = join(env.root, 'dehors', `r.${format}`);
      await app.call('documents.exportSheet', { sheet: { kind: 'report', id: saved.id, reading: [] }, today: TODAY, format, targetPath });
      expect(existsSync(targetPath)).toBe(true);
    }
    const html = printer.calls.at(-1)!.html.replace(/\s/g, ' ');
    for (const text of ['Montant prévu par lot', '1 500,30 €', 'Seulement : Accueil, Juridique.', '1 projet n’a pas le champ']) expect(html).toContain(text);
  });

  it('un clic sur une barre filtre les autres encarts des mêmes éléments ; les projets n’en tiennent pas compte et le disent', async () => {
    const { app } = await world();
    const projects = chart('projets', { source: 'projects', measures: ['count'], kind: 'number', group: null });
    delete projects.fields;
    const definition = emptyReport('€', [wide(TICKETS), wide(TIME), wide(projects)]);
    const run = await app.call('portfolio.runReport', { today: TODAY, definition, reading: [{ dim: 'field:enum:service', keys: ['Accueil'], source: 'items' }] });
    expect(run.widgets.map((w) => w.totals)).toEqual([[3], [1.5], [3]]);
    expect(run.widgets[2]).toMatchObject({ ignored: ['field:enum:service'], fields: [{ key: 'service', type: 'enum', label: 'Service' }] });
  });

  it('modèle de rapport : les champs suivent, un modèle rangé se relit', async () => {
    const { app } = await world();
    const definition = emptyReport('€', [wide(TICKETS), wide(TIME)]);
    const kept = await app.call('worktemplate.create', { title: 'Services', content: { kind: 'report', definition } });
    expect(await app.call('worktemplate.read', { id: kept.id })).toMatchObject({ content: { kind: 'report', definition } });
  });

  it('un champ que seuls des projets clôturés ont encore n’est pas dit disparu', async () => {
    const { app, help, relations } = await world();
    for (const id of [help, relations]) {
      const { project } = await app.call('projects.get', { id });
      await app.call('projects.close', { id, rev: project.rev, kind: 'approved', comment: 'Fini' });
    }
    const notes = async (includeClosed: boolean) => (await app.call('portfolio.runReport', { today: TODAY, definition: { ...emptyReport('€', [wide(TICKETS)]), includeClosed }, reading: [] })).widgets[0]!.notes;
    expect(await notes(false)).toEqual(['1 projet n’a pas le champ « Service » : rien n’y est compté.']);
    expect(await notes(true)).toEqual(['1 projet n’a pas le champ « Service » : rien n’y est compté.', 'Type compté : Action.']);
  });

  it('un champ que plus aucune méthode n’a : l’encart reste, vide, et le dit', async () => {
    const { app, help, relations } = await world();
    for (const id of [help, relations]) {
      const { project } = await app.call('projects.get', { id });
      await app.call('projects.delete', { id, rev: project.rev });
    }
    const [w] = (await report(app, [TICKETS])).widgets;
    expect([w!.title, w!.groups, w!.notes]).toEqual(['Éléments par service', [], ['Le champ « Service » n’existe plus dans la méthode : choisissez-en un autre dans « Régler… ».']]);
    expect((await app.call('portfolio.reportRows', { today: TODAY, definition: emptyReport('€', [wide(TICKETS)]), reading: [], widgetId: 'tickets' })).rows).toEqual([]);
  });
});
