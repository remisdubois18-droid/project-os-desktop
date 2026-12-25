/**
 * Portefeuille : la personne choisie pour un programme, un objectif ou une demande suit son renommage et sa fusion, et ne se retire pas tant
 * qu'elle y est. Le demandeur et le commanditaire d'une demande s'écrivent librement : ils suivent le nom, sans empêcher le retrait.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  for (const name of ['Zoé Lambda', 'Noa Persan']) await app.call('people.add', { name });
});
afterEach(() => env.cleanup());

const idOf = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;
const rename = async (from: string, to: string) => app.call('people.rename', { id: await idOf(from), name: to });
const program = (over: Record<string, unknown> = {}) => app.call('portfolio.saveProgram', { name: 'Relation clients', ...over } as never);
const goal = (programId: string, owner: string) =>
  app.call('portfolio.saveGoal', { programId, title: 'Dossiers en ligne', owner, kind: 'number', unit: '%', start: 20, target: 80, startsOn: '2031-01-01', dueOn: '2031-12-31', projectIds: [] });
const events = () => app.requireSession().db.all<{ entity_kind: string; action: string; changes: string; correlation_id: string | null }>("SELECT entity_kind, action, changes, correlation_id FROM events WHERE changes LIKE '%Zoé%' ORDER BY seq");

describe('portefeuille : une personne suit sa fiche', () => {
  it('renommée : programme, objectif et demande portent le nouveau nom, avec une trace au Journal', async () => {
    const p = await program({ sponsor: 'Zoé Lambda', owner: 'Zoé Lambda' });
    const g = await goal(p.id, 'Zoé Lambda');
    const r = await app.call('portfolio.createRequest', { title: 'Portail', requester: 'Zoé Lambda', sponsor: 'Zoé Lambda', owner: 'Zoé Lambda' });
    const other = await app.call('portfolio.createRequest', { title: 'Autre', owner: 'Noa Persan' });
    await rename('Zoé Lambda', 'Zoé Omega');
    expect((await app.call('portfolio.programs')).programs.find((x) => x.id === p.id)).toMatchObject({ sponsor: 'Zoé Omega', owner: 'Zoé Omega', rev: p.rev + 1 });
    expect((await app.call('portfolio.goals', undefined)).find((x) => x.id === g.id)).toMatchObject({ owner: 'Zoé Omega', rev: g.rev + 1 });
    const requests = (await app.call('portfolio.requests')).requests;
    expect(requests.find((x) => x.id === r.id)).toMatchObject({ requester: 'Zoé Omega', sponsor: 'Zoé Omega', owner: 'Zoé Omega', rev: r.rev + 1 });
    expect(requests.find((x) => x.id === other.id)).toMatchObject({ owner: 'Noa Persan', rev: other.rev });
    const trace = events();
    expect(trace.map((e) => [e.entity_kind, e.action])).toEqual([['portfolio_request', 'portfolio.request_updated'], ['portfolio_program', 'portfolio.program_saved'], ['portfolio_goal', 'portfolio.goal_updated']]);
    expect(new Set(trace.map((e) => e.correlation_id)).size).toBe(1);
  });

  it('fusionnée : le nom gardé la remplace ; défaire la fusion ne réécrit rien', async () => {
    const p = await program({ owner: 'Zoé Lambda' });
    await app.call('people.merge', { keep: 'Noa Persan', absorb: 'Zoé Lambda', confirmed: true });
    const owner = async () => (await app.call('portfolio.programs')).programs.find((x) => x.id === p.id)!.owner;
    expect(await owner()).toBe('Noa Persan');
    await app.call('people.unmerge', { id: await idOf('Noa Persan'), alias: 'Zoé Lambda' });
    expect(await owner()).toBe('Noa Persan');
  });

  it('retrait refusé tant qu’elle est choisie, permis ensuite', async () => {
    const p = await program({ sponsor: 'Zoé Lambda' });
    const g = await goal(p.id, 'Zoé Lambda');
    const r = await app.call('portfolio.createRequest', { title: 'Portail', requester: 'Zoé Lambda', owner: 'Zoé Lambda' });
    const id = await idOf('Zoé Lambda');
    const remove = () => app.call('people.remove', { id });
    await expect(remove()).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('citée dans 1 demande du portefeuille, 1 programme et 1 objectif') });
    await app.call('portfolio.saveProgram', { id: p.id, name: 'Relation clients', sponsor: '' });
    await app.call('portfolio.saveGoal', { id: g.id, rev: g.rev, programId: p.id, title: g.title, owner: 'Noa Persan', kind: 'number', unit: '%', start: 20, target: 80, startsOn: '2031-01-01', dueOn: '2031-12-31', projectIds: [] });
    await expect(remove()).rejects.toMatchObject({ message: expect.stringContaining('citée dans 1 demande du portefeuille :') });
    // Le demandeur, écrit librement, n'empêche rien.
    await app.call('portfolio.updateRequest', { id: r.id, rev: r.rev, owner: '' });
    await remove();
    expect((await app.call('people.list')).people.map((x) => x.name)).not.toContain('Zoé Lambda');
  });
});
