/** « Mon travail » et la Liste d'un tableau libre : l'échéance, la case « Terminé » et l'archive des cartes, sur le vrai chargement (API simulée). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { boardMethod_1_2_0 as board } from '../../src/core/methods/builtin/board-1.2.0';

type Handler = (params: never) => unknown;
let handlers: Record<string, Handler> = {};
let calls: [string, unknown][] = [];
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<typeof import('../../src/renderer/api/client')>()),
  call: async (method: string, params: unknown) => {
    calls.push([method, params]);
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params as never);
  },
}));

const { currentPerson, loadMyWork, listUnreadProjects, scopeWork, tickable, workRows } = await import('../../src/renderer/features/my-work/data');
const { MyProjects } = await import('../../src/renderer/features/my-work/MyWorkProjects');
const { quickFields } = await import('../../src/renderer/features/my-work/add-phrase');
const { tickCard } = await import('../../src/renderer/features/my-work/ItemGestures');
const { ListRow } = await import('../../src/renderer/features/projects/tasks/ListRow');

const today = toIsoDate(new Date());
const inDays = (n: number) => addDays(today, n);
const carte = (id: string, echeance: string | null, responsable = 'Nadia Exemple'): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: id, title: `Carte ${id}`, state: null, fields: { responsable, ...(echeance ? { echeance } : {}), debut: today }, phase: null, parentId: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as unknown as Item;
const items = [carte('C-1', inDays(-3)), carte('C-2', today), carte('C-3', inDays(4), 'Paul Exemple'), carte('C-4', inDays(12)), carte('C-5', null), carte('C-6', inDays(-9)), carte('C-7', inDays(-8)), carte('C-8', inDays(-7))];

beforeEach(() => {
  calls = [];
  handlers = {
    'people.list': () => ({ people: [] }),
    'profile.get': () => ({ name: 'Nadia Exemple' }),
    'projects.list': () => [{ id: 'p', name: 'Idées', status: 'active', counts: { total: 8, todo: 0, active: 0, done: 0, cancelled: 0, none: 8 } }],
    'projects.get': () => ({ project: { id: 'p' }, method: { definition: board } }),
    'items.list': () => items,
    'meetings.list': () => [],
    'proposals.list': () => [],
    'board.getDone': () => ({ projectId: 'p', done: [{ itemId: 'C-6', doneAt: '2026-12-01T10:00:00.000Z' }] }),
    'board.getArchive': () => ({ cards: [{ itemId: 'C-7' }], columns: [{ columnId: 'k', cardIds: ['C-8'] }] }),
  };
});
const refs = (w: Awaited<ReturnType<typeof loadMyWork>>, kind: Parameters<typeof workRows>[1]) => workRows(w, kind).map((r) => r.e.ref);

describe('« Mon travail »', () => {
  it('retards, semaine, « À venir » et liste complète : ni carte cochée, ni carte archivée ; un début n’est pas une échéance', async () => {
    const w = await loadMyWork(currentPerson);
    expect(refs(w, 'overdue')).toEqual(['C-1']);
    expect(refs(w, 'week')).toEqual(['C-2', 'C-3']);
    expect(refs(w, 'upcoming')).toEqual(['C-4']);
    expect(refs(w, 'open')).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
    expect(workRows(w, 'open').at(-1)!.e.date).toBeNull();
    expect(refs(scopeWork(w, 'mine'), 'week')).toEqual(['C-2']);
    expect(w.projects[0]!.checkable!.has('C-1')).toBe(true);
    expect(tickable(board, { typeKey: 'carte' })).toBe(true);
  });
  it('« Mes projets » ne met pas un tableau libre en retard (D-69)', async () => {
    const w = await loadMyWork(currentPerson);
    expect(renderToStaticMarkup(createElement(MyProjects, { work: w, onOpen: () => undefined, onAll: () => undefined }))).not.toContain('en retard');
  });
  it('cases non lues : aucune carte n’est montrée, et la liste se dit incomplète ; archive non lue : les cartes restent', async () => {
    handlers['board.getDone'] = () => { throw new Error('panne'); };
    const w = await loadMyWork(currentPerson);
    expect(refs(w, 'overdue')).toEqual([]);
    expect(listUnreadProjects(w, 'overdue')).toBe(1);
    handlers['board.getDone'] = () => ({ projectId: 'p', done: [] });
    handlers['board.getArchive'] = () => { throw new Error('panne'); };
    expect(refs(await loadMyWork(currentPerson), 'overdue')).toEqual(['C-6', 'C-7', 'C-8', 'C-1']);
  });
});

describe('gestes', () => {
  it('ajout en une phrase : l’échéance tapée est gardée', () => {
    const type = board.objectTypes[0]!;
    expect(quickFields(board, type, { date: '2026-12-25', person: null, high: false }, 'Nadia Exemple')).toEqual({ fields: { echeance: '2026-12-25', responsable: 'Nadia Exemple' }, missed: [] });
    expect(quickFields(board, type, { date: null, person: 'Paul', high: true }, undefined)).toEqual({ fields: { responsable: 'Paul' }, missed: ['la priorité'] });
  });
  it('cocher une carte pose le repère « Terminé » du tableau, et « Annuler » le retire', async () => {
    handlers['board.setDone'] = () => ({ projectId: 'p', done: [] });
    handlers['automation.list'] = () => ({ dueRepeats: [] });
    const said: { text: unknown; undo: (() => void) | undefined }[] = [];
    const toast = { success: (text: unknown, o?: { actions?: { run: () => void }[] }) => void said.push({ text, undo: o?.actions?.[0]?.run }), info: () => undefined, error: () => undefined };
    await tickCard('p', board, items[0]!, true, toast as never);
    expect(said[0]!.text).toBe('C-1 : marquée terminée.');
    said[0]!.undo!();
    await vi.waitFor(() => expect(said.at(-1)!.text).toBe('C’est annulé.'));
    expect(calls.filter(([m]) => m === 'board.setDone').map(([, p]) => p)).toEqual([{ itemId: 'C-1', done: true }, { itemId: 'C-1', done: false }]);
  });
});

describe('Liste', () => {
  it('une carte en retard dit son nombre de jours', () => {
    const none = () => undefined;
    const row = createElement(ListRow, { item: items[0]!, rowKey: 'r', def: board, columns: ['ref', 'title'], cells: {}, links: {}, lateColumn: 'title', labels: null, writable: false, selected: false, editing: null, onOpen: none, onSelect: none, onCheck: none, onEdit: none, onSave: async () => true, references: () => [], onDone: none });
    expect(renderToStaticMarkup(createElement('table', null, createElement('tbody', null, row)))).toContain('3 jours de retard');
  });
});
