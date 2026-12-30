/** D-1071 : notes enregistrées seules. Crochet réel joué sans navigateur ; l'autre personne est jouée par la partie locale simulée. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const S = vi.hoisted(() => ({ copies: new Map<string, string>() }));
vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact(await orig<typeof import('react')>()));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, p: { key: string; value?: string | null }) => {
    if (method === 'meetings.saveRecovery') {
      if (p.value === null) S.copies.delete(p.key);
      else S.copies.set(p.key, p.value!);
    }
    return null;
  },
}));
const { SELF_SAVE_DELAY_MS, useSelfSavingText } = await import('../../src/renderer/features/meetings/self-saving');
const { runBeforeClose } = await import('../../src/renderer/components/before-close');
const { playScreen } = await import('../helpers/ecran-joue');
const { ApiError } = await import('../../src/renderer/api/client');
const { CHANGED_ELSEWHERE } = await import('../../src/core/contracts/api/meetings');
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined };

function open(first = '') {
  const server = { text: first, writes: [] as string[], fail: null as Error | null, during: null as (() => void) | null };
  const props = { saved: first, editable: true };
  let api!: ReturnType<typeof useSelfSavingText>;
  const send = async (value: string, before: string) => {
    await Promise.resolve();
    if (server.fail) throw server.fail;
    if (server.text !== before) throw new ApiError('CONFLICT', 'changé', { reason: CHANGED_ELSEWHERE, current: server.text });
    server.text = value;
    server.writes.push(value);
    server.during?.();
  };
  function Field(p: typeof props) {
    api = useSelfSavingText('notes:p', p.saved, { editable: p.editable, send });
    return null;
  }
  const s = playScreen(Field, props, []);
  s.render();
  return { server, type: (v: string) => (s.render(), api.setValue(v), s.render()), read: (v: string) => ((props.saved = v), s.render()), now: () => (s.render(), api), props };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  S.copies.clear();
});
afterEach(() => vi.useRealTimers());

describe('enregistrement seul', () => {
  it('écrit une seule fois après la pause, et retire la copie de secours', async () => {
    const f = open();
    f.type('A');
    await vi.advanceTimersByTimeAsync(SELF_SAVE_DELAY_MS - 1000);
    expect(S.copies.get('notes:p')).toBe('A');
    f.type('AB');
    await vi.advanceTimersByTimeAsync(SELF_SAVE_DELAY_MS - 1);
    expect(f.server.writes).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(f.server.writes).toEqual(['AB']);
    expect(f.now()).toMatchObject({ dirty: false, state: 'saved' });
    await settle();
    expect(S.copies.size).toBe(0);
  });

  it('ce qui est tapé pendant l’envoi reste à l’écran, part ensuite, et une lecture en retard ne le remplace pas', async () => {
    const f = open();
    f.type('A');
    f.server.during = () => {
      f.server.during = null;
      f.now().setValue('AB');
    };
    await f.now().save();
    expect(f.now()).toMatchObject({ value: 'AB', dirty: true });
    await f.now().save();
    f.read('A');
    expect(f.now()).toMatchObject({ value: 'AB', dirty: false, joined: false });
    f.read('AB');
    expect(f.now().value).toBe('AB');
    expect(f.server.writes).toEqual(['A', 'AB']);
  });

  it('un texte changé ailleurs est montré tel quel si rien n’est tapé, réuni sinon ; jamais écrasé', async () => {
    const f = open('Un\nDeux');
    f.server.text = 'Un, revu\nDeux';
    f.read('Un, revu\nDeux');
    expect(f.now()).toMatchObject({ value: 'Un, revu\nDeux', dirty: false, joined: false });
    // Changé de nouveau, sans que l'écran l'ait relu : le refus porte le texte actuel.
    f.type('Un, revu\nDeux\nTrois');
    f.server.text = 'Un, revu deux fois\nDeux';
    expect(await f.now().save()).toBe(true);
    expect(f.server.text).toBe('Un, revu deux fois\nDeux\nTrois');
    expect(f.now()).toMatchObject({ value: 'Un, revu deux fois\nDeux\nTrois', dirty: false, joined: true });
  });

  it('ce qu’un collègue retire quitte l’écran, même si le texte redevient un de nos envois', async () => {
    const f = open();
    f.type('Un');
    await f.now().save();
    f.read('Un');
    f.type('Un\nDeux');
    await f.now().save();
    f.read('Un\nDeux');
    f.server.text = 'Un';
    f.read('Un');
    expect(f.now()).toMatchObject({ value: 'Un', dirty: false });
  });

  it('un refus se dit et garde la copie ; la fermeture de l’application enregistre', async () => {
    const f = open();
    f.server.fail = new ApiError('INTERNAL', 'Disque plein.');
    f.type('A');
    expect(await f.now().save()).toBe(false);
    expect(f.now()).toMatchObject({ value: 'A', dirty: true, error: { message: 'Disque plein.' } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(S.copies.get('notes:p')).toBe('A');
    f.server.fail = null;
    await runBeforeClose();
    expect(f.server.text).toBe('A');
    expect(f.now().error).toBeNull();
  });

  it('rien ne part d’un champ en lecture', async () => {
    const f = open();
    f.type('A');
    f.props.editable = false;
    f.now();
    await vi.advanceTimersByTimeAsync(SELF_SAVE_DELAY_MS);
    expect(f.server.writes).toEqual([]);
  });
});
