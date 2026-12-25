/** documents-2 : règle de la copie gardée pendant l'écriture (`components/draft-copy.tsx`), sans écran : quand elle s'écrit, quand elle part. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { calls, world } = vi.hoisted(() => ({ calls: [] as [string, Record<string, unknown>][], world: { refuse: false, flush: [] as (() => unknown)[] } }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, p: Record<string, unknown>) => {
    calls.push([method, p]);
    if (world.refuse) throw Object.assign(new Error('refus'), { code: 'STORAGE' });
    return method === 'ui.keepDraft' ? { id: p.id ?? `copie-${calls.length}`, at: '' } : null;
  },
}));
vi.mock('../../src/renderer/components/before-close', () => ({ registerBeforeClose: (f: () => unknown) => (world.flush.push(f), () => undefined) }));
const { DraftKeeper, DRAFT_PACE } = await import('../../src/renderer/components/draft-copy');

const make = () => {
  const state = { text: '', dirty: false, failed: false };
  const keeper = new DraftKeeper({ kind: 'document', subjectId: 'doc', baseVersion: 3, dirty: false, read: () => state.text }, (f) => void (state.failed = f));
  const type = (text: string, dirty = true) => {
    Object.assign(state, { text, dirty });
    keeper.see({ kind: 'document', subjectId: 'doc', baseVersion: 3, dirty, read: () => state.text });
    keeper.touched();
  };
  keeper.open();
  return { keeper, state, type };
};
const kept = () => calls.filter(([m]) => m === 'ui.keepDraft').map(([, p]) => p);
const dropped = () => calls.filter(([m]) => m === 'ui.discardDraft').map(([, p]) => p.id);

describe('DraftKeeper', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    world.refuse = false;
    world.flush = [];
  });
  afterEach(() => vi.useRealTimers());

  it('une frappe continue est copiée toutes les cinq secondes, dans la même copie', async () => {
    const { type } = make();
    for (let i = 0; i < 12; i++) {
      type(`texte ${i}`);
      await vi.advanceTimersByTimeAsync(1_000);
    }
    expect(kept().length).toBeGreaterThanOrEqual(2);
    expect(kept()[1]!.id).toBe('copie-1');
    expect(kept()[0]).toMatchObject({ baseVersion: 3, open: true });
  });

  it('tout enregistré : la copie part ; elle part aussi si l’écriture de la copie n’était pas finie', async () => {
    const { type } = make();
    type('a');
    await vi.advanceTimersByTimeAsync(DRAFT_PACE.ms);
    type('a', false);
    await vi.advanceTimersByTimeAsync(0);
    expect(dropped()).toEqual(['copie-1']);
    calls.length = 0;
    type('b');
    vi.advanceTimersByTime(DRAFT_PACE.ms);
    type('b', false);
    await vi.advanceTimersByTimeAsync(0);
    expect(dropped()).toHaveLength(1);
  });

  it('écran retiré avec un texte non enregistré : dernière copie gardée ; après un abandon : rien', async () => {
    const a = make();
    a.type('perdu ?');
    a.keeper.leave();
    await vi.advanceTimersByTimeAsync(0);
    expect(kept()).toEqual([expect.objectContaining({ content: 'perdu ?', open: false })]);
    expect(dropped()).toEqual([]);
    calls.length = 0;
    const b = make();
    b.type('abandonné');
    b.keeper.drop();
    b.keeper.leave();
    await vi.advanceTimersByTimeAsync(DRAFT_PACE.ms);
    expect(calls).toEqual([]);
  });

  it('fermeture de la fenêtre : la copie en attente est écrite tout de suite', async () => {
    const { type } = make();
    type('avant de fermer');
    await world.flush.at(-1)!();
    expect(kept()).toEqual([expect.objectContaining({ content: 'avant de fermer' })]);
  });

  it('copie refusée : dite à l’écran, puis reprise à la frappe suivante', async () => {
    const { type, state } = make();
    world.refuse = true;
    type('a');
    await vi.advanceTimersByTimeAsync(DRAFT_PACE.ms);
    expect(state.failed).toBe(true);
    world.refuse = false;
    type('ab');
    await vi.advanceTimersByTimeAsync(DRAFT_PACE.ms);
    expect(state.failed).toBe(false);
  });

  it('copie reprise : la même continue, et part à l’enregistrement', async () => {
    const { type, keeper } = make();
    keeper.adopt('ancienne');
    type('suite');
    await vi.advanceTimersByTimeAsync(DRAFT_PACE.ms);
    expect(kept()[0]!.id).toBe('ancienne');
    type('suite', false);
    await vi.advanceTimersByTimeAsync(0);
    expect(dropped()).toEqual(['ancienne']);
  });
});
