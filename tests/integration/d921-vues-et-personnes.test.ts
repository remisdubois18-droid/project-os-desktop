/** D-920, D-921, D-923 — un filtre gardé sous un nom suit les personnes et les projets : renommage, fiche effacée, projet effacé, export anonymisé. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { StoredFilter } from '../../src/core/contracts/filter-rules';
import { normalizeDisplay } from '../../src/core/domain/board-display';
import type { ListDisplay, ListsLayout } from '../../src/core/ui/layout';
import { peopleFiches } from '../../src/backend/modules/people/fiches';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  for (const name of ['Zoé Lambda', 'Noa Persan']) await app.call('people.add', { name });
});
afterEach(() => env.cleanup());

const filter = (over: Partial<StoredFilter>): StoredFilter => ({ text: '', labelIds: [], noLabel: false, people: [], noPerson: false, due: [], done: 'all', mine: false, ...over });
const cites = (...people: string[]) => filter({ rules: { match: 'any', groups: [{ match: 'all', rules: [{ field: 'responsable', op: 'any', values: [], people }] }] } });
const display = (over: Partial<ListDisplay>): ListDisplay => ({ columns: null, groupBy: 'none', sort: { key: 'ref', dir: 1 }, hideClosed: false, ...over });
const save = (owner: string, saved: [string, Partial<ListDisplay>][]) =>
  app.call('ui.setPreferences', { scope: `lists:${owner}`, data: { format: 'project-os/ui-lists', version: 1, projectId: owner, lists: { v: { current: null, saved: saved.map(([name, d]) => ({ name, display: display(d) })) } } } as ListsLayout });
const saved = async (owner: string) => ((await app.call('ui.getPreferences')).entries.find((e) => e.scope === `lists:${owner}`)!.data as ListsLayout).lists.v!.saved;
const idOf = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;

describe('personne renommée', () => {
  it('les vues de liste et du Kanban portent son nouveau nom ; une vue sans filtre reste telle quelle', async () => {
    await save(projectId, [['Zoé', { filter: cites('Zoé Lambda', 'Noa Persan') }], ['Avant', {}], ['Tout', { filter: null }]]);
    await save('all-tasks', [['Zoé', { filter: filter({ people: ['Zoé Lambda'] }) }]]);
    const view = (await app.call('projects.get', { id: projectId })).method.definition.views.find((v) => v.kind === 'kanban')!;
    await app.call('board.saveView', { projectId, viewKey: view.key, name: 'Zoé', config: { display: normalizeDisplay({} as never), filter: cites('Zoé Lambda') } } as never);
    await app.call('people.rename', { id: await idOf('Zoé Lambda'), name: 'Zoé Omega' });
    const mine = await saved(projectId);
    expect(mine[0]!.display.filter!.rules!.groups[0]!.rules[0]!.people).toEqual(['Zoé Omega', 'Noa Persan']);
    expect(mine.slice(1).map((v) => v.display.filter)).toEqual([undefined, null]);
    expect((await saved('all-tasks'))[0]!.display.filter!.people).toEqual(['Zoé Omega']);
    const look = await app.call('board.getLook', { projectId, viewKey: view.key });
    expect(JSON.stringify(look.views)).toContain('Zoé Omega');
    expect(JSON.stringify(look.views)).not.toContain('Zoé Lambda');
  });
});

describe('couleurs selon une condition (D-1092)', () => {
  const rules = (...people: string[]) => cites(...people).rules!;
  const colors = async () => ((await app.call('ui.getPreferences')).entries.find((e) => e.scope === `lists:${projectId}`)!.data as ListsLayout).colors;
  it('suivent un renommage ; une couleur au nom d’une fiche effacée part avec elle', async () => {
    const data: ListsLayout = { format: 'project-os/ui-lists', version: 1, projectId, lists: {}, colors: [{ color: 'rouge', rules: rules('Zoé Lambda') }, { color: 'vert', rules: rules('Noa Persan') }] };
    await app.call('ui.setPreferences', { scope: `lists:${projectId}`, data });
    await app.call('people.rename', { id: await idOf('Zoé Lambda'), name: 'Zoé Omega' });
    expect(await colors()).toEqual([{ color: 'rouge', rules: rules('Zoé Omega') }, { color: 'vert', rules: rules('Noa Persan') }]);
    const s = app.requireSession();
    const id = await idOf('Noa Persan');
    s.tx(() => peopleFiches(s).erase(new Set([id]), 'essai'));
    expect(await colors()).toEqual([{ color: 'rouge', rules: rules('Zoé Omega') }]);
  });
});

describe('projet effacé pour de bon', () => {
  it('ses vues dans « Toutes les tâches » partent, et son identifiant quitte les autres', async () => {
    const other = (await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
    const both = filter({ rules: { match: 'all', groups: [{ match: 'all', rules: [{ field: 'project', op: 'any', values: [projectId, other] }] }] } });
    await save(projectId, [['À lui', {}]]);
    await save('all-tasks', [['Alpha seul', { filter: null, project: projectId }], ['Les deux', { filter: both }], ['Tout', { filter: null }]]);
    const { project } = await app.call('projects.get', { id: projectId });
    await app.call('projects.delete', { id: projectId, rev: project.rev });
    await app.call('trash.purgeProject', { projectId, confirmName: 'Alpha' });
    const left = await saved('all-tasks');
    expect(left.map((v) => v.name)).toEqual(['Les deux', 'Tout']);
    expect(left[0]!.display.filter!.rules!.groups[0]!.rules[0]!.values).toEqual([other]);
  });
});
