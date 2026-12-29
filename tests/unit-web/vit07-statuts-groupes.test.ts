/** VIT-07 : les statuts possibles des lignes d'un tableau se demandent en une fois. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Params = { id?: string; ids?: string[] };
let sent: { method: string; params: Params }[];
let answer: (method: string, params: Params) => unknown;
let transitionsOf: (id: string) => Promise<{ to: string }[]>;
const option = (id: string) => [{ to: `vers-${id}` }];

beforeEach(async () => {
  sent = [];
  answer = (method, p) => (method === 'items.listTransitions' ? p.ids!.filter((id) => id !== 'perdue').map((id) => ({ id, options: option(id) })) : option(p.id!));
  vi.resetModules();
  vi.stubGlobal('window', {
    projectOs: {
      invoke: (method: string, params: Params) => {
        sent.push({ method, params });
        const data = answer(method, params);
        return Promise.resolve(data instanceof Error ? { ok: false, error: { code: 'INTERNAL', message: data.message } } : { ok: true, data });
      },
      on: () => () => undefined,
    },
  });
  ({ transitionsOf } = await import('../../src/renderer/api/transitions'));
});
afterEach(() => vi.unstubAllGlobals());

it('les lignes affichées ensemble : une lecture par lot de 200, à chacune sa réponse', async () => {
  const ids = Array.from({ length: 250 }, (_, i) => `e${i}`);
  expect(await Promise.all(ids.map(transitionsOf))).toEqual(ids.map(option));
  expect(sent.map((s) => [s.method, s.params.ids!.length])).toEqual([['items.listTransitions', 200], ['items.listTransitions', 50]]);
});

it('une seule ligne : la lecture simple ; une ligne absente de la réponse se redemande seule', async () => {
  expect(await transitionsOf('a')).toEqual(option('a'));
  await Promise.all([transitionsOf('b'), transitionsOf('perdue')]);
  expect(sent.map((s) => [s.method, s.params])).toEqual([
    ['items.availableTransitions', { id: 'a' }],
    ['items.listTransitions', { ids: ['b', 'perdue'] }],
    ['items.availableTransitions', { id: 'perdue' }],
  ]);
});

it('lecture refusée : chaque ligne le sait, et la demande suivante repart', async () => {
  answer = () => new Error('panne');
  const both = await Promise.allSettled([transitionsOf('a'), transitionsOf('b')]);
  expect(both.map((r) => r.status)).toEqual(['rejected', 'rejected']);
  answer = (_m, p) => option(p.id!);
  expect(await transitionsOf('a')).toEqual(option('a'));
});
