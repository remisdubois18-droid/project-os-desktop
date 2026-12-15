/**
 * BAO-12, relance 1 — écriture d'une case de la matrice RACI (`applyRaciChange`), client d'API simulé.
 * - la relecture part épinglée au compte de la décision de droit (`callFor`), jamais par `call` ; créations et retraits partent
 *   dans **un seul lot** (`withBatch`, DATA-01, D-351 : compte « lot » dans les relevés ci-dessous) ;
 * - l'activité ou la partie prenante disparue entre le choix et l'écriture : rien n'est écrit, et c'est **dit** ;
 * - un plan qui demande un retrait n'est pas lancé sans le droit de retirer ;
 * - un échec en chemin annule le lot : rien n'est écrit, et c'est dit.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RACI_KINDS, resolveStakeholdersConfig } from '../../src/core/stakeholders';
import { element, methodeEssai, partie } from '../fixtures/bao12/methode';

type Fn = (method: string, params?: Record<string, unknown>) => unknown;
let impl: Fn = () => null;
const pinned: { account: unknown; method: string; params?: Record<string, unknown> }[] = [];
const unpinned: string[] = [];
vi.mock('../../src/renderer/api/client', () => ({
  call: vi.fn(async (method: string) => {
    unpinned.push(method);
    throw new Error(`appel non épinglé : ${method}`);
  }),
  callFor: vi.fn(async (account: unknown, method: string, params?: Record<string, unknown>) => {
    pinned.push({ account, method, params });
    return impl(method, params);
  }),
  accountOfStatus: () => undefined,
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
  withBatch: vi.fn(async (fn: (c: (m: string, p?: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>) => {
    batches.push(1);
    return fn(async (method, params) => {
      pinned.push({ account: 'lot', method, params });
      return impl(method, params);
    });
  }),
}));
const batches: number[] = [];

beforeEach(() => {
  batches.length = 0;
  pinned.length = 0;
  unpinned.length = 0;
});

const def = methodeEssai();
const config = resolveStakeholdersConfig(def).config!;
const claire = partie('Claire');
const action = element('action', 'Valider le budget', {}, { state: 'a_faire' });
const lien = (id: string, kind: string) => ({ id, projectId: 'p', fromId: claire.id, toId: action.id, kind });
const base = { projectId: 'p', def, config, items: [claire, action], cell: { stakeholderId: claire.id, activityId: action.id }, account: 'compte-1' as const };
const load = async () => (await import('../../src/renderer/features/stakeholders/raci-write')).applyRaciChange;

describe('écriture d’une case de la matrice RACI', () => {
  it('relecture épinglée au compte de la décision ; création puis retrait dans un seul lot', async () => {
    const applyRaciChange = await load();
    impl = (method) => (method === 'links.list' ? [lien('l-c', RACI_KINDS.C), lien('l-autre', 'depends_on')] : null);
    const r = await applyRaciChange({ ...base, target: 'A', mayRemove: true });
    expect(r).toEqual({ done: 2, total: 2, failure: null });
    expect(pinned).toEqual([
      { account: 'compte-1', method: 'links.list', params: { projectId: 'p' } },
      { account: 'lot', method: 'links.create', params: { projectId: 'p', fromId: claire.id, toId: action.id, kind: RACI_KINDS.A } },
      { account: 'lot', method: 'links.delete', params: { id: 'l-c' } },
    ]);
    expect(batches).toHaveLength(1);
    expect(unpinned).toEqual([]);
  });

  it('espace sans équipe (aucun compte à épingler) : mêmes appels, compte `undefined`', async () => {
    const applyRaciChange = await load();
    impl = (method) => (method === 'links.list' ? [] : null);
    expect(await applyRaciChange({ ...base, account: undefined, target: 'R', mayRemove: false })).toEqual({ done: 1, total: 1, failure: null });
    expect(pinned.map((c) => [c.account, c.method])).toEqual([
      [undefined, 'links.list'],
      ['lot', 'links.create'],
    ]);
  });

  it('activité disparue entre le choix et l’écriture : rien n’est écrit, aucun appel, et c’est dit', async () => {
    const applyRaciChange = await load();
    impl = () => [];
    const r = await applyRaciChange({ ...base, items: [claire, { ...action, deletedAt: '2026-11-19T10:00:00Z' }], target: 'A', mayRemove: true });
    expect(r.done).toBe(0);
    expect(r.failure).toBe('Le changement n’a pas été fait : l’activité de cette case n’est plus dans le projet (supprimée, d’un type sorti de la matrice, ou plus lue avec vos droits).');
    expect(pinned).toEqual([]);
  });

  it('partie prenante disparue : rien n’est écrit, et c’est dit', async () => {
    const applyRaciChange = await load();
    impl = () => [];
    const r = await applyRaciChange({ ...base, items: [action], target: null, mayRemove: true });
    expect(r.failure).toBe('Le changement n’a pas été fait : la partie prenante de cette case n’est plus dans le projet (supprimée, ou plus lue avec vos droits).');
    expect(pinned).toEqual([]);
  });

  it('plan qui demande un retrait, sans le droit de retirer : rien n’est créé', async () => {
    const applyRaciChange = await load();
    impl = (method) => (method === 'links.list' ? [lien('l-c', RACI_KINDS.C)] : null);
    const r = await applyRaciChange({ ...base, target: 'A', mayRemove: false });
    expect(r).toEqual({ done: 0, total: 2, failure: 'Le changement n’a pas été fait : il demande de retirer une lettre, et il vous manque le droit de supprimer un lien.' });
    expect(pinned.map((c) => c.method)).toEqual(['links.list']);
  });

  it('retrait refusé après la création : le lot est annulé, rien n’est écrit, l’erreur du noyau citée', async () => {
    const applyRaciChange = await load();
    impl = (method) => {
      if (method === 'links.list') return [lien('l-c', RACI_KINDS.C)];
      if (method === 'links.delete') throw new Error('Lien introuvable.');
      return null;
    };
    const r = await applyRaciChange({ ...base, target: 'A', mayRemove: true });
    expect(r.done).toBe(0);
    expect(r.total).toBe(2);
    expect(r.failure).toBe('Le changement n’a pas été fait : Lien introuvable.');
    expect(batches).toHaveLength(1);
  });

  it('doublon : garder la lettre retire le lien en trop, sans rien créer', async () => {
    const applyRaciChange = await load();
    impl = (method) => (method === 'links.list' ? [lien('l-1', RACI_KINDS.R), lien('l-2', RACI_KINDS.R)] : null);
    expect(await applyRaciChange({ ...base, target: 'R', mayRemove: true })).toEqual({ done: 1, total: 1, failure: null });
    expect(pinned.map((c) => [c.method, c.params])).toEqual([
      ['links.list', { projectId: 'p' }],
      ['links.delete', { id: 'l-2' }],
    ]);
  });

  it('rien à faire (lettre déjà là) : aucune écriture, aucun message', async () => {
    const applyRaciChange = await load();
    impl = (method) => (method === 'links.list' ? [lien('l-c', RACI_KINDS.C)] : null);
    expect(await applyRaciChange({ ...base, target: 'C', mayRemove: false })).toEqual({ done: 0, total: 0, failure: null });
    expect(pinned.map((c) => c.method)).toEqual(['links.list']);
    expect(batches).toEqual([]);
  });
});
