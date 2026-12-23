/** FSE-05, RCI-04 : relectures d'une donnée affichée (`ReadLoop`) : rafale d'écritures, dernière écriture jamais perdue, lecture lente refaite. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasSlowReads, ReadLoop, retrySlowReads, SLOW_READ_MS } from '../../src/renderer/api/read-loop';

/** Le « backend » : une valeur, et des lectures qui répondent quand l'essai le décide. */
function setup(everyMs = 0, long = false) {
  const s = { value: 0, reads: [] as (() => void)[], fails: [] as (() => void)[], shown: undefined as number | undefined, error: null as unknown, loading: false };
  const loop = new ReadLoop<number>({
    read: () => {
      const seen = s.value;
      return new Promise((ok, no) => {
        s.reads.push(() => ok(seen));
        s.fails.push(() => no(new Error('panne')));
      });
    },
    everyMs: () => everyMs,
    long: () => long,
    started: () => (s.loading = true),
    data: (d) => {
      s.shown = d;
      s.error = null;
    },
    failed: (e) => (s.error = e),
    idle: () => (s.loading = false),
  });
  loops.push(loop);
  const write = () => {
    s.value++;
    loop.changed();
  };
  const answer = async (i: number) => {
    s.reads[i]!();
    await vi.advanceTimersByTimeAsync(0);
  };
  return { s, loop, write, answer };
}
const loops: { stop(): void }[] = [];
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  for (const l of loops.splice(0)) l.stop();
  vi.useRealTimers();
});

describe('écritures en rafale', () => {
  it('vingt écritures pendant une lecture : une seule relecture ensuite, avec la dernière valeur', async () => {
    const { s, loop, write, answer } = setup();
    loop.reload();
    for (let i = 0; i < 20; i++) write();
    expect(s.reads).toHaveLength(1);
    await answer(0);
    expect(s.reads).toHaveLength(2);
    expect(s.loading, 'encore à jour de rien').toBe(true);
    await answer(1);
    expect(s).toMatchObject({ shown: 20, loading: false });
    expect(s.reads).toHaveLength(2);
  });

  it('une lecture en échec pendant une écriture est refaite aussi', async () => {
    const { s, loop, write, answer } = setup();
    loop.reload();
    write();
    s.fails[0]!();
    await vi.advanceTimersByTimeAsync(0);
    await answer(1);
    expect(s).toMatchObject({ shown: 1, error: null, loading: false });
  });

  it('écran coûteux : au plus une relecture par intervalle, et toujours une après la dernière écriture', async () => {
    const { s, loop, write, answer } = setup(500);
    loop.reload();
    await answer(0);
    for (let i = 0; i < 10; i++) {
      write();
      await vi.advanceTimersByTimeAsync(20);
    }
    expect(s.reads).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(s.reads).toHaveLength(2);
    await answer(1);
    expect(s.shown).toBe(10);
    // Longtemps après, une écriture est relue sans attendre.
    await vi.advanceTimersByTimeAsync(2000);
    write();
    expect(s.reads).toHaveLength(3);
  });

  it('écran quitté : ni réponse prise, ni relecture prévue', async () => {
    const { s, loop, write, answer } = setup(500);
    loop.reload();
    await answer(0);
    write();
    loop.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.reads).toHaveLength(1);
  });
});

describe('lecture sans réponse', () => {
  it('proposée à refaire après dix secondes ; la première à répondre s’affiche, jamais une ancienne après une plus récente', async () => {
    const { s, loop, answer } = setup();
    loop.reload();
    await vi.advanceTimersByTimeAsync(SLOW_READ_MS - 1);
    expect(hasSlowReads()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(hasSlowReads()).toBe(true);
    s.value = 7;
    retrySlowReads();
    expect(hasSlowReads()).toBe(false);
    expect(s.reads).toHaveLength(2);
    await answer(0);
    expect(s, 'la première a fini par répondre').toMatchObject({ shown: 0, loading: true });
    await answer(1);
    expect(s).toMatchObject({ shown: 7, loading: false });

    loop.reload();
    await vi.advanceTimersByTimeAsync(SLOW_READ_MS);
    s.value = 8;
    retrySlowReads();
    await answer(3);
    await answer(2);
    expect(s).toMatchObject({ shown: 8, loading: false });
  });

  it('une écriture pendant une lecture perdue : relue seule au bout de dix secondes, même sans bouton', async () => {
    const { s, loop, write, answer } = setup();
    loop.reload();
    await answer(0);
    write();
    write();
    expect(s.reads).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(SLOW_READ_MS);
    expect(s.reads).toHaveLength(3);
    await answer(2);
    expect(s).toMatchObject({ shown: 2, loading: false });
    await vi.advanceTimersByTimeAsync(SLOW_READ_MS * 2);
    expect(s.reads).toHaveLength(3);
  });

  it('travail long par nature : ni proposé à refaire, ni refait avant sa réponse', async () => {
    const { s, loop, write, answer } = setup(0, true);
    loop.reload();
    write();
    await vi.advanceTimersByTimeAsync(SLOW_READ_MS * 6);
    write();
    expect(hasSlowReads()).toBe(false);
    expect(s.reads).toHaveLength(1);
    await answer(0);
    expect(s.shown).toBe(0);
    await answer(1);
    expect(s).toMatchObject({ shown: 2, loading: false });
  });

  it('autre donnée demandée : la réponse de la précédente n’est jamais prise', async () => {
    const { s, loop, answer } = setup();
    loop.reload();
    s.value = 5;
    loop.reload();
    await answer(0);
    expect(s.shown).toBeUndefined();
    await answer(1);
    expect(s.shown).toBe(5);
  });

  it('une écriture après dix secondes sans réponse relit sans attendre la lecture perdue', async () => {
    const { s, loop, write } = setup();
    loop.reload();
    await vi.advanceTimersByTimeAsync(SLOW_READ_MS);
    write();
    expect(s.reads).toHaveLength(2);
  });

  it('lecture en échec : signalée jusqu’à une lecture réussie, pour que toute écriture la refasse', async () => {
    const { s, loop, answer } = setup();
    loop.reload();
    s.fails[0]!();
    await vi.advanceTimersByTimeAsync(0);
    expect(loop.broken).toBe(true);
    loop.changed();
    await answer(1);
    expect(loop.broken).toBe(false);
  });
});
