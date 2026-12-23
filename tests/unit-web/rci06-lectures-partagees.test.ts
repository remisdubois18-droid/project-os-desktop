/** RCI-06 : lectures identiques demandées en même temps, un seul appel ; jamais une réponse d'avant une écriture. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JOINED_FOR_MS, SHARED_FOR_MS } from '../../src/renderer/api/shared-reads';

type Client = typeof import('../../src/renderer/api/client');
let sent: { method: string; answer: (data: unknown) => void; refuse: () => void }[];
let listeners: Record<string, ((p: unknown) => void)[]>;
let client: Client;

beforeEach(async () => {
  sent = [];
  listeners = {};
  vi.resetModules();
  (globalThis as unknown as { window: unknown }).window = {
    projectOs: {
      invoke: (method: string) => new Promise((ok) => sent.push({ method, answer: (data) => ok({ ok: true, data }), refuse: () => ok({ ok: false, error: { code: 'INTERNAL', message: 'Panne', reasons: [] } }) })),
      on: (event: string, l: (p: unknown) => void) => {
        (listeners[event] ??= []).push(l);
        return () => undefined;
      },
    },
  };
  client = await import('../../src/renderer/api/client');
});
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('lectures partagées', () => {
  it('même méthode, mêmes paramètres, en même temps : un appel, deux réponses', async () => {
    const [a, b] = [client.call('projects.get', { id: 'p1' }), client.call('projects.get', { id: 'p1' })];
    const other = client.call('projects.get', { id: 'p2' });
    expect(sent).toHaveLength(2);
    sent[0]!.answer('un');
    sent[1]!.answer('deux');
    expect(await Promise.all([a, b, other])).toEqual(['un', 'un', 'deux']);
  });

  it('une réponse sert un instant aux lectures qui s’enchaînent, puis la lecture est refaite', async () => {
    vi.useFakeTimers();
    try {
      const a = client.call('workcal.get');
      sent[0]!.answer(1);
      await a;
      expect(await client.call('workcal.get')).toBe(1);
      expect(sent).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(SHARED_FOR_MS);
      void client.call('workcal.get');
      expect(sent).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('une écriture, ici ou ailleurs : une réponse déjà reçue ne sert plus', async () => {
    const read = async (data: unknown) => {
      const r = client.call('people.list');
      sent.at(-1)!.answer(data);
      return r;
    };
    client.onAppEvent('data.changed', () => undefined);
    expect(await read('avant')).toBe('avant');
    const write = client.call('people.add', { name: 'Zoé' });
    sent.at(-1)!.answer({});
    await write;
    expect(await read('après')).toBe('après');
    for (const l of listeners['data.changed']!) l([]);
    expect(await read('ailleurs')).toBe('ailleurs');
  });

  it('une lecture restée sans réponse n’est plus rejointe après un moment', async () => {
    vi.useFakeTimers();
    try {
      void client.call('people.list');
      await vi.advanceTimersByTimeAsync(JOINED_FOR_MS);
      void client.call('people.list');
      expect(sent).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('une lecture refusée n’est pas resservie', async () => {
    const r = client.call('people.list');
    sent[0]!.refuse();
    await expect(r).rejects.toBeTruthy();
    void client.call('people.list');
    expect(sent).toHaveLength(2);
  });

  it('une écriture aboutie : la lecture partie avant elle n’est plus rejointe', async () => {
    void client.call('projects.list', {});
    const write = client.call('items.create', { projectId: 'p', typeKey: 'action', title: 'x' } as never);
    sent[1]!.answer({});
    await write;
    void client.call('projects.list', {});
    expect(sent.map((s) => s.method)).toEqual(['projects.list', 'items.create', 'projects.list']);
  });

  it('un changement venu d’ailleurs : prévenu avant les écrans, la relecture est un nouvel appel, partagé entre eux', async () => {
    void client.call('projects.list', {});
    for (let i = 0; i < 2; i++) client.onAppEvent('data.changed', () => void client.call('projects.list', {}));
    for (const l of listeners['data.changed']!) l([]);
    expect(sent).toHaveLength(2);
  });

  it('une méthode qui n’est pas dans la liste n’est jamais partagée', async () => {
    void client.call('risks.register', { projectId: 'p', scope: 'open' } as never);
    void client.call('risks.register', { projectId: 'p', scope: 'open' } as never);
    await tick();
    expect(sent).toHaveLength(2);
  });
});
