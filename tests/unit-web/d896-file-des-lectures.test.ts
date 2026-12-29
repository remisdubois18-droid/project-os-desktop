/** D-896 : quelques lectures à la fois ; une écriture et l'écran affiché n'attendent pas celles qui restent. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANE_HOLD_MS, LANE_WIDTH } from '../../src/renderer/api/read-lane';

type Sent = { method: string; id: unknown; answer: () => void; refuse: () => void };
let sent: Sent[];
let client: typeof import('../../src/renderer/api/client');
let lane: typeof import('../../src/renderer/api/read-lane');

beforeEach(async () => {
  vi.useFakeTimers();
  sent = [];
  vi.resetModules();
  vi.stubGlobal('window', {
    projectOs: {
      invoke: (method: string, params?: { id?: unknown }) =>
        new Promise((ok, no) => sent.push({ method, id: params?.id, answer: () => ok({ ok: true, data: params?.id ?? null }), refuse: () => no(new Error('pont fermé')) })),
      on: () => () => undefined,
    },
  });
  client = await import('../../src/renderer/api/client');
  lane = await import('../../src/renderer/api/read-lane');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const read = (id: string) => client.call('projects.get', { id });
const ids = () => sent.map((s) => s.id);
const settle = () => vi.advanceTimersByTimeAsync(0);
const many = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe('file des lectures', () => {
  it('au plus quelques lectures parties ; chaque réponse, bonne ou non, fait partir la suivante, dans l’ordre', async () => {
    const wanted = many('p', LANE_WIDTH + 3);
    const replies = wanted.map((id) => read(id).catch(() => 'refus'));
    expect(ids()).toEqual(wanted.slice(0, LANE_WIDTH));
    sent[0]!.refuse();
    await settle();
    expect(ids()).toEqual(wanted.slice(0, LANE_WIDTH + 1));
    for (let i = 1; i < wanted.length; i++) {
      sent[i]!.answer();
      await settle();
    }
    expect(await Promise.all(replies)).toEqual(['refus', ...wanted.slice(1)]);
  });

  it('une écriture, un lot et un suivi d’avancement partent tout de suite', () => {
    for (const id of many('p', LANE_WIDTH + 2)) void read(id);
    void client.call('items.update', { id: 'écrit', rev: 1 });
    void client.call('backup.progress');
    void client.withBatch(async () => undefined);
    expect(sent.slice(LANE_WIDTH).map((s) => s.method)).toEqual(['items.update', 'backup.progress', 'batch.begin']);
  });

  it('écran quitté : les lectures de l’écran suivant passent devant, celles d’avant partent ensuite', async () => {
    const before = many('avant', LANE_WIDTH + 2);
    const after = many('après', 2);
    for (const id of before) void read(id);
    lane.screenLeft();
    for (const id of after) void read(id);
    for (let i = 0; i < before.length + after.length; i++) {
      sent[i]!.answer();
      await settle();
    }
    expect(ids()).toEqual([...before.slice(0, LANE_WIDTH), ...after, ...before.slice(LANE_WIDTH)]);
  });

  it('une lecture déjà en attente, redemandée par l’écran affiché, passe avec les siennes', async () => {
    for (const id of many('avant', LANE_WIDTH + 3)) void read(id);
    lane.screenLeft();
    void read('après');
    const last = `avant${LANE_WIDTH + 2}`;
    const joined = read(last);
    for (let i = 0; i < LANE_WIDTH + 2; i++) {
      sent[i]!.answer();
      await settle();
    }
    expect(ids().slice(LANE_WIDTH, LANE_WIDTH + 2)).toEqual(['après', last]);
    expect(await joined).toBe(last);
  });

  it('une lecture sans réponse rend sa place, une seule fois', async () => {
    const wanted = many('p', LANE_WIDTH * 3);
    for (const id of wanted) void read(id);
    await vi.advanceTimersByTimeAsync(LANE_HOLD_MS);
    expect(ids()).toEqual(wanted.slice(0, LANE_WIDTH * 2));
    sent[0]!.answer();
    await settle();
    expect(ids()).toHaveLength(LANE_WIDTH * 2);
  });
});
