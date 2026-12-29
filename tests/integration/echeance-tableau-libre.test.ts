/** Tableau libre sur l'API réelle : l'échéance, la case « Terminé » et l'archive d'une carte comptent pour ce qui reste à faire (plan du jour, rappels, automatismes, recherche). */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { jourTravaille } from '../helpers/automatismes';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const today = toIsoDate(new Date());

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const projectId = (await app.call('projects.create', { name: 'Idées', methodKey: 'builtin.board' })).id;
  const carte = (title: string, echeance: string | null, parentId?: string) => app.call('items.create', { projectId, typeKey: 'carte', title, fields: echeance ? { echeance } : {}, ...(parentId ? { parentId } : {}) });
  const cocher = (itemId: string, done = true) => app.call('board.setDone', { itemId, done });
  const archiver = (id: string) => app.call('board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [id] });
  return { app, projectId, carte, cocher, archiver };
}

describe('plan du jour', () => {
  it('dit l’échéance ; une carte cochée est faite, une carte archivée quitte le plan et y revient restaurée', async () => {
    const { app, projectId, carte, cocher, archiver } = await monde();
    const [a, b, c] = [await carte('Une', today), await carte('Deux', null), await carte('Trois', null)];
    await app.call('myday.plan', { day: today, targets: [a, b, c].map((i) => ({ kind: 'item' as const, id: i.id })) });
    await cocher(a.id);
    await archiver(b.id);
    const lines = async () => (await app.call('myday.get')).entries.map((e) => [e.item!.title, e.item!.dueOn, e.item!.closed]);
    expect(await lines()).toEqual([['Une', today, true], ['Trois', null, false]]);
    await app.call('board.restoreCards', { projectId, viewKey: 'kanban', cards: [{ itemId: b.id, columnId: null }] });
    expect((await lines()).map((l) => l[0])).toEqual(['Une', 'Deux', 'Trois']);
  });
});

describe('rappels posés par la personne', () => {
  it('le rappel de la veille attend une carte cochée ou archivée, comme une action terminée ou annulée', async () => {
    const { app, carte, cocher, archiver } = await monde();
    const eve = { kind: 'due', daysBefore: 1, time: '09:00' } as const;
    const [a, b] = [await carte('Une', '2099-05-10'), await carte('Deux', '2099-05-11')];
    await app.call('reminder.create', { itemId: a.id, when: eve });
    await app.call('reminder.create', { itemId: b.id, when: eve });
    const waiting = async () => Object.fromEntries((await app.call('reminder.list')).map((r) => [r.title, r.waiting ?? null]));
    expect(await waiting()).toEqual({ Une: null, Deux: null });
    await cocher(a.id);
    await archiver(b.id);
    expect(await waiting()).toEqual({ Une: 'done', Deux: 'archived' });
    await expect(app.call('reminder.create', { itemId: a.id, when: eve })).rejects.toThrow(/est terminé/);
    await cocher(a.id, false);
    expect((await waiting()).Une).toBeNull();
    // Même règle pour un élément à statuts : annulé, il n'attend plus rien.
    const p = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
    const action = await app.call('items.create', { projectId: p, typeKey: 'action', title: 'Action', fields: { echeance: '2099-05-12' } });
    await app.call('reminder.create', { itemId: action.id, when: eve });
    await app.call('items.transition', { id: action.id, rev: action.rev, to: 'annulee', comment: 'Plus utile' });
    expect((await waiting()).Action).toBe('cancelled');
  });
});

describe('automatismes', () => {
  it('une échéance n’agit pas sur une carte cochée ou archivée', async () => {
    const { app, projectId, carte, cocher, archiver } = await monde();
    const soon = addDays(today, 2);
    const [, b, c] = [await carte('Ouverte', soon), await carte('Finie', soon), await carte('Rangée', soon)];
    await cocher(b.id);
    await archiver(c.id);
    await app.call('flow.save', { projectId, name: 'Prévenir', spec: { typeKey: 'carte', only: [], when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: '{titre}' }] } });
    expect(await app.call('flow.runDue')).toEqual({ done: 1, failed: 0, waiting: false });
    expect((await app.call('flow.list', { projectId })).runs.map((r) => r.itemTitle)).toEqual(['Ouverte']);
  });
  it('« créer un élément » pose l’échéance de la carte créée', async () => {
    const { app, projectId, carte } = await monde();
    await app.call('flow.save', { projectId, name: 'Suite', spec: { typeKey: 'carte', only: [], when: { kind: 'created' }, then: [{ kind: 'create', typeKey: 'carte', title: 'Suite', days: 3, samePerson: false, child: false }] } });
    await carte('Départ', null);
    expect((await app.call('items.list', { projectId })).find((i) => i.title === 'Suite')!.fields.echeance).toBe(jourTravaille(app, addDays(today, 3)));
  });
  it('« créer un élément » : une décision reçoit la date avant laquelle décider, jamais celle où elle est prise', async () => {
    const { app } = await monde();
    const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.phases' })).id;
    await app.call('flow.save', { projectId, name: 'Suite', spec: { typeKey: 'action', only: [], when: { kind: 'created' }, then: [{ kind: 'create', typeKey: 'decision', title: 'Suite', days: 7, samePerson: false, child: false }] } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Départ', fields: {} });
    expect((await app.call('items.list', { projectId, typeKeys: ['decision'] })).map((i) => [i.title, i.fields.date_decision ?? null, i.fields.date_limite])).toEqual([['Suite', null, expect.stringMatching(/^\d{4}-\d\d-\d\d$/)]]);
  });
});

describe('recherche', () => {
  it('« En retard », « À faire » et « Terminé » suivent l’échéance et la case de la carte', async () => {
    const { app, carte, cocher } = await monde();
    await carte('Tard', '2020-01-02');
    const fini = await carte('Fini', '2020-01-03');
    await cocher(fini.id);
    const found = async (status: string) => (await app.call('search.run', { query: '', criteria: { status } } as never)).hits.map((h) => h.title);
    expect(await found('late')).toEqual(['Tard']);
    expect(await found('open')).toEqual(['Tard']);
    expect(await found('done')).toEqual(['Fini']);
  });
});
