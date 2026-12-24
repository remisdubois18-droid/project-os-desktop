/** Passage refusé à l'enregistrement (relevé kanban-16) : la fenêtre garde le commentaire tapé et relit la carte. Le vrai crochet `useStatusDrop`, React tenu à la main. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFakeHooks } from '../fixtures/tableau-blanc/crochets';

const S = vi.hoisted(() => ({ hooks: null as unknown as ReturnType<typeof import('../fixtures/tableau-blanc/crochets')['makeFakeHooks']>, calls: [] as { m: string; p: Record<string, unknown> }[], refuse: null as { code: string; message: string } | null }));
vi.mock('react', async (orig) => ({
  ...(await orig<object>()),
  useState: (v: unknown) => S.hooks.useState(v),
  useEffect: (fn: () => unknown, deps?: readonly unknown[]) => S.hooks.useEffect(fn, deps),
}));
vi.mock('../../src/renderer/api/client', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/api/client')>();
  const call = async (m: string, p: Record<string, unknown>) => {
    S.calls.push({ m, p });
    if (m === 'items.availableTransitions') return [{ to: 'abandonne', label: 'Abandonner', allowed: true, reasons: [], commentRequired: true }];
    if (m === 'items.get') return { ...card, rev: 2 };
    if (m === 'items.transition') {
      if (S.refuse) throw new real.ApiError(S.refuse.code as never, S.refuse.message);
      return { ...card, rev: 3, state: 'abandonne' };
    }
    return {};
  };
  return { ...real, call, withBatch: async (fn: (c: typeof call) => unknown) => fn(call) };
});
const { useStatusDrop } = await import('../../src/renderer/features/projects/views/use-status-follow');

const card = { id: 'h1', ref: 'H-1', typeKey: 'histoire', rev: 1, state: 'a_affiner', fields: {} };
const request = { item: card, to: 'abandonne', stateLabels: { a_affiner: 'À affiner', abandonne: 'Abandonné' }, column: { key: 'c2', label: 'Abandonné' }, fromColumnLabel: 'À affiner', rawColumn: null, rank: null, position: 1, total: 1, limitAsk: null, note: null };
const said: string[] = [];
const opts = { projectId: 'p', viewKey: 'kanban', def: { objectTypes: [], workflows: [] }, items: [], say: (t: string) => said.push(t), leavesView: () => null, toastError: () => undefined, askLimit: async () => true, onDone: () => undefined };
const render = () => {
  S.hooks.i = 0;
  return useStatusDrop(opts as never);
};
const settle = () => new Promise((r) => setTimeout(r, 0));
async function confirm(text: string) {
  render().dialog!.onSubmit(text, false, undefined);
  await settle();
  return render().dialog;
}

beforeEach(async () => {
  S.hooks = makeFakeHooks();
  S.calls = [];
  S.refuse = null;
  said.length = 0;
  await render().start(request as never);
});

describe('commentaire demandé par un passage', () => {
  it('carte modifiée ailleurs : la même fenêtre reste, dit quoi faire, et le second essai part de la carte relue', async () => {
    expect(render().dialog).toMatchObject({ kind: 'comment', error: null });
    S.refuse = { code: 'CONFLICT', message: 'Cet élément a été modifié entre-temps. Rechargez-le puis recommencez.' };
    expect(await confirm('Plus utile')).toMatchObject({ kind: 'comment', error: 'La carte a changé pendant votre saisie. Vérifiez-la, puis confirmez de nouveau.' });
    expect(said.at(-1)).toContain('confirmez de nouveau');
    S.refuse = null;
    expect(await confirm('Plus utile')).toBeNull();
    expect(S.calls.filter((c) => c.m === 'items.transition').map((c) => [c.p.rev, c.p.comment])).toEqual([[1, 'Plus utile'], [2, 'Plus utile']]);
  });
  it('autre refus : la fenêtre reste avec sa raison', async () => {
    S.refuse = { code: 'TRANSITION_BLOCKED', message: 'Il manque une estimation.' };
    expect(await confirm('Plus utile')).toMatchObject({ kind: 'comment', error: 'Il manque une estimation.' });
  });
});
