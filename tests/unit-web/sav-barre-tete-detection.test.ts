/**
 * Fiche SAV § 4.A 6 (décision du propriétaire du 2026-11-18) — détection économe d'un passage de la sauvegarde programmée
 * pour la barre de tête : `backup.progress` (seule méthode lue, aucune nouvelle) toutes les 5 s quand rien ne tourne ; dès
 * qu'un passage programmé est vu, au rythme rapide de l'avancement (250 ms) jusqu'à sa fin, puis de nouveau toutes les 5 s ;
 * une opération lancée à la main n'est pas rendue ; plus aucune lecture après l'arrêt (démontage). Minuteurs simulés, faux
 * client.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackupProgress } from '../../src/core/contracts/api/backup';

const S = vi.hoisted(() => ({
  calls: [] as string[],
  answer: null as unknown,
  /** Réponse retenue : la lecture ne se termine que quand l'essai la libère. */
  held: null as null | ((v: unknown) => void),
  hold: false,
}));

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return {
    ...real,
    call: (method: string) => {
      S.calls.push(method);
      if (S.hold) return new Promise((resolve) => (S.held = resolve));
      return S.answer instanceof Error ? Promise.reject(S.answer) : Promise.resolve(S.answer);
    },
  };
});

const { PROGRESS_FAST_MS, PROGRESS_IDLE_MS, watchScheduledProgress } = await import('../../src/renderer/features/backup/common');

const progress = (scheduled: boolean, doneBytes = 10): BackupProgress => ({
  operation: 'create',
  phase: 'Copie et compression',
  doneBytes,
  totalBytes: 100,
  currentEntry: null,
  startedAt: '2026-11-18T01:00:00.000Z',
  cancelling: false,
  scheduled,
  workspaceId: scheduled ? 'ws-courant' : null,
});

const reads = () => S.calls.length;
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  S.calls = [];
  S.answer = null;
  S.held = null;
  S.hold = false;
});
afterEach(() => vi.useRealTimers());

describe('détection d’un passage programmé', () => {
  it('rythmes : lent quand rien ne tourne, rapide pendant le passage, de nouveau lent à sa fin', async () => {
    expect(PROGRESS_IDLE_MS).toBe(5000);
    expect(PROGRESS_FAST_MS).toBe(250);
    const seen: (BackupProgress | null)[] = [];
    const stop = watchScheduledProgress((p) => seen.push(p));

    // Première lecture peu après le montage.
    await advance(149);
    expect(reads()).toBe(0);
    await advance(1);
    expect(reads()).toBe(1);
    expect(seen).toEqual([null]);

    // Rien ne tourne : une lecture toutes les 5 s, pas plus.
    await advance(4999);
    expect(reads()).toBe(1);
    await advance(1);
    expect(reads()).toBe(2);
    await advance(10_000);
    expect(reads()).toBe(4);

    // Opération lancée à la main : rien n'est rendu, le rythme reste lent.
    S.answer = progress(false);
    await advance(5000);
    expect(reads()).toBe(5);
    expect(seen.at(-1)).toBeNull();
    await advance(4999);
    expect(reads()).toBe(5);

    // Passage programmé vu : il est rendu, et lu toutes les 250 ms.
    S.answer = progress(true, 20);
    await advance(1);
    expect(reads()).toBe(6);
    expect(seen.at(-1)).toEqual(progress(true, 20));
    await advance(249);
    expect(reads()).toBe(6);
    await advance(1);
    expect(reads()).toBe(7);
    S.answer = progress(true, 60);
    await advance(1000);
    expect(reads()).toBe(11);
    expect(seen.at(-1)).toEqual(progress(true, 60));

    // Fin du passage : rien n'est plus rendu, retour au rythme lent.
    S.answer = null;
    await advance(250);
    expect(reads()).toBe(12);
    expect(seen.at(-1)).toBeNull();
    await advance(4999);
    expect(reads()).toBe(12);
    await advance(1);
    expect(reads()).toBe(13);

    // Seule méthode lue : `backup.progress`.
    expect(new Set(S.calls)).toEqual(new Set(['backup.progress']));
    stop();
  });

  it('arrêt (démontage) au rythme lent : plus aucune lecture, plus aucun minuteur', async () => {
    const stop = watchScheduledProgress(() => undefined);
    await advance(150 + 5000);
    expect(reads()).toBe(2);
    stop();
    await advance(60_000);
    expect(reads()).toBe(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('arrêt pendant le passage (rythme rapide) : plus aucune lecture, plus aucun minuteur', async () => {
    S.answer = progress(true);
    const seen: (BackupProgress | null)[] = [];
    const stop = watchScheduledProgress((p) => seen.push(p));
    await advance(150 + 250 * 3);
    expect(reads()).toBe(4);
    stop();
    await advance(60_000);
    expect(reads()).toBe(4);
    expect(seen).toHaveLength(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('arrêt pendant une lecture en vol : la réponse arrivée après n’est ni rendue ni suivie d’une autre lecture', async () => {
    S.hold = true;
    const seen: (BackupProgress | null)[] = [];
    const stop = watchScheduledProgress((p) => seen.push(p));
    await advance(150);
    expect(reads()).toBe(1);
    stop();
    S.held!(progress(true));
    await advance(60_000);
    expect(seen).toEqual([]);
    expect(reads()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lecture en échec : rien n’est rendu, nouvelle lecture au rythme lent', async () => {
    S.answer = progress(true);
    const seen: (BackupProgress | null)[] = [];
    const stop = watchScheduledProgress((p) => seen.push(p));
    await advance(150);
    expect(seen.at(-1)).toEqual(progress(true));
    S.answer = new Error('pont indisponible');
    await advance(250);
    expect(reads()).toBe(2);
    expect(seen.at(-1)).toBeNull();
    await advance(4999);
    expect(reads()).toBe(2);
    S.answer = progress(true);
    await advance(1);
    expect(reads()).toBe(3);
    expect(seen.at(-1)).toEqual(progress(true));
    stop();
  });
});
