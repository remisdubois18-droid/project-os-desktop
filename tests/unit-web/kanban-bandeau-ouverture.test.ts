/**
 * Bandeau des cartes créées à l'ouverture d'un tableau (T11c, D-606), quand la personne le quitte pendant l'écriture : il ne paraît pas sur un
 * autre tableau, et l'attend au retour. Le vrai crochet `useOpenRepeats`, React tenu à la main.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFakeHooks } from '../fixtures/tableau-blanc/crochets';

const S = vi.hoisted(() => ({ hooks: null as unknown as ReturnType<typeof import('../fixtures/tableau-blanc/crochets')['makeFakeHooks']>, finish: null as null | (() => void), runs: 0 }));
vi.mock('react', async (orig) => ({
  ...(await orig<object>()),
  useState: (v: unknown) => S.hooks.useState(v),
  useRef: (v: unknown) => S.hooks.useRef(v),
  useCallback: (fn: unknown, deps?: readonly unknown[]) => S.hooks.useMemo(() => fn, deps),
  useEffect: (fn: () => unknown, deps?: readonly unknown[]) => S.hooks.useEffect(fn, deps),
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async (m: string) => (m === 'projectfile.relays' ? [] : { paused: false, cardRepeats: [] }) }));
vi.mock('../../src/renderer/features/projects/views/use-current-person', () => ({ readScreenScope: async () => ({ me: 'Claire' }) }));
vi.mock('../../src/renderer/features/projects/views/automation-run', async (orig) => ({ ...(await orig<object>()), readButtonContext: async () => ({}) }));
vi.mock('../../src/renderer/features/projects/views/automation-open', async (orig) => ({
  ...(await orig<object>()),
  planOpenings: () => [{ notApplicable: null, rule: { dueOffset: null } }],
  runOpening: async () => {
    S.runs += 1;
    await new Promise<void>((done) => (S.finish = done));
    return { created: [{ repeatId: 'r', date: '2026-03-02', item: { id: 'c1', title: 'Point hebdomadaire' }, run: null, due: null, incomplete: null }], missed: [], notApplicable: [], over: 0, failures: [], stopped: false };
  },
}));
const { resetOpenedForTests, useOpenRepeats } = await import('../../src/renderer/features/projects/views/use-open-repeats');

const settle = () => new Promise((r) => setTimeout(r, 0));
let cleanups: (() => void)[] = [];
/** Un rendu du tableau `viewKey`, puis ses effets. */
async function show(viewKey: string) {
  const render = () => {
    S.hooks.i = 0;
    return useOpenRepeats({ projectId: 'p', viewKey, def: {}, skip: viewKey !== 'semaine', writable: true } as never);
  };
  render();
  const effects = S.hooks.effects.splice(0);
  if (effects.length > 0) for (const end of cleanups.splice(0)) end();
  for (const fn of effects) {
    const end = fn();
    if (typeof end === 'function') cleanups.push(end as () => void);
  }
  await settle();
  return render().note?.lines ?? null;
}

beforeEach(() => {
  S.hooks = makeFakeHooks();
  S.finish = null;
  S.runs = 0;
  cleanups = [];
  resetOpenedForTests();
});

describe('tableau quitté pendant l’ouverture', () => {
  it('le bandeau attend son tableau, puis se montre une seule fois', async () => {
    expect(await show('semaine')).toBeNull();
    expect(await show('kanban')).toBeNull();
    S.finish!();
    await settle();
    expect(await show('kanban')).toBeNull();
    expect((await show('semaine'))?.join(' ')).toContain('Point hebdomadaire');
    await show('kanban');
    expect(await show('semaine')).toBeNull();
    expect(S.runs).toBe(1);
  });
});
