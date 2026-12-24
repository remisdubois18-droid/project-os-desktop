/** D-600 : critères de la recherche sur l'API réelle (statut, responsable, échéance, type, mot à écarter) et recherches enregistrées. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const run = (app: BackendApp, criteria: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query: '', criteria, ...more } as never);
const titles = (r: SearchResult) => r.hits.map((h) => h.title).sort();

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
  const s = app.requireSession();
  const today = s.today();
  const add = (title: string, fields: Record<string, unknown>) => app.call('items.create', { projectId: p.id, typeKey: 'action', title, fields: fields as never });
  const late = await add('Relire le devis', { responsable: 'Camille Martin', echeance: '2020-01-02' });
  const now = await add('Envoyer le devis', { responsable: 'Alex Petit', echeance: today });
  const free = await add('Trouver une salle', {});
  await app.call('meetings.schedule', { projectId: p.id, title: 'Point devis', date: today });
  return { app, p, late, now, free, today };
}

describe('D-600 — critères', () => {
  it('sans aucun mot, un critère suffit ; sans critère ni mot, refus', async () => {
    const { app } = await monde();
    expect(titles(await run(app, { status: 'late' }))).toEqual(['Relire le devis']);
    await expect(run(app, {})).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(run(app, { without: '  ' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('responsable : une de ses écritures, ou personne', async () => {
    const { app } = await monde();
    expect(titles(await run(app, { people: ['C. Martin', 'Camille Martin'] }))).toEqual(['Relire le devis']);
    expect(titles(await run(app, { people: [], type: 'action' }))).toEqual(['Trouver une salle']);
  });
  it('échéance et type : la réunion du jour compte aussi, le type se choisit parmi ceux trouvés', async () => {
    const { app } = await monde();
    const day = await run(app, { due: 'today' });
    expect(titles(day)).toEqual(['Envoyer le devis', 'Point devis']);
    expect(day.types).toHaveLength(2);
    const only = await run(app, { due: 'today', type: 'ACTION' });
    expect(titles(only)).toEqual(['Envoyer le devis']);
    expect(only.types).toEqual(day.types);
    expect(titles(await run(app, { due: 'none', type: 'Action' }))).toEqual(['Trouver une salle']);
  });
  it('mots et critères se combinent ; un mot à écarter retire la ligne', async () => {
    const { app } = await monde();
    expect(titles(await app.call('search.run', { query: 'devis', criteria: { type: 'Action' } }))).toEqual(['Envoyer le devis', 'Relire le devis']);
    expect(titles(await app.call('search.run', { query: 'devis', criteria: { type: 'Action', without: 'relire' } }))).toEqual(['Envoyer le devis']);
    expect((await app.call('search.run', { query: 'x', criteria: { type: 'Action' } }).catch((e: { code: string }) => e.code))).toBe('VALIDATION');
  });
  it('ordre par échéance : la plus ancienne d’abord, sans date en dernier ; chaque ligne dit son statut, sa date et sa personne', async () => {
    const { app, today } = await monde();
    const r = await run(app, { type: 'Action' }, { sort: 'due' });
    expect(r.hits.map((h) => h.title)).toEqual(['Relire le devis', 'Envoyer le devis', 'Trouver une salle']);
    expect(r.hits[0]!.facts).toMatchObject({ late: true, open: true, done: false, blocked: false, due: '2020-01-02', assignee: 'Camille Martin' });
    expect(r.hits[1]!.facts).toMatchObject({ late: false, due: today });
  });
  it('la corbeille reste à part', async () => {
    const { app, late } = await monde();
    await app.call('items.delete', { id: late.id, rev: late.rev });
    expect(titles(await run(app, { status: 'late' }))).toEqual([]);
    expect(titles(await run(app, { status: 'late' }, { includeTrash: true }))).toEqual(['Relire le devis']);
  });
});

describe('D-600 — recherches enregistrées', () => {
  const search = { id: '0190a0a0-0000-7000-8000-000000000001', name: 'Mes retards', query: '', status: 'late', person: { kind: 'me' }, sort: 'due' } as const;
  const doc = (searches: unknown[]) => ({ scope: 'searches', data: { format: 'project-os/ui-searches', version: 1, searches } }) as never;
  it('gardées et relues ; deux mêmes noms, un critère inconnu et une autre portée sont refusés', async () => {
    const { app } = await monde();
    await app.call('ui.setPreferences', doc([search]));
    const entry = (await app.call('ui.getPreferences')).entries.find((e) => e.scope === 'searches');
    expect(entry?.data).toMatchObject({ searches: [search] });
    await expect(app.call('ui.setPreferences', doc([search, { ...search, id: '0190a0a0-0000-7000-8000-000000000002', name: 'MES RETARDS' }]))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', doc([{ ...search, colour: 'red' }]))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', { ...(doc([search]) as object), scope: 'menu' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
