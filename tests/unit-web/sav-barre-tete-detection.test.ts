/**
 * Fiche SAV § 4.A 6 (décision du propriétaire du 2026-11-18) — détection économe d'un passage de la sauvegarde programmée
 * pour la barre de tête : `backup.progress` (seule méthode lue, aucune nouvelle) toutes les 5 s quand rien ne tourne ; dès
 * qu'un passage programmé est vu, au rythme rapide de l'avancement (250 ms) jusqu'à sa fin, puis de nouveau toutes les 5 s ;
 * une opération lancée à la main n'est pas rendue ; plus aucune lecture après l'arrêt (démontage). Pendant un passage déjà
 * vu, une lecture en échec ne fait pas disparaître la barre : la dernière valeur reste, relue au rythme rapide (relecture
 * adverse, point 3). Le suivi de l'écran de sauvegarde (`watchBackupProgress`) relit de même après un échec. Minuteurs
 * simulés, faux client.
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

const { PROGRESS_FAST_MS, PROGRESS_IDLE_MS, watchBackupProgress, watchScheduledProgress } = await import('../../src/renderer/features/backup/common');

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

  it('passage déjà vu, lecture en échec : la barre reste (dernière valeur gardée), relue au rythme rapide', async () => {
    S.answer = progress(true, 20);
    const seen: (BackupProgress | null)[] = [];
    const stop = watchScheduledProgress((p) => seen.push(p));
    await advance(150);
    expect(seen).toEqual([progress(true, 20)]);
    // Deux lectures en échec de suite : rien ne fait disparaître la barre, chacune relue 250 ms plus tard.
    S.answer = new Error('pont indisponible');
    await advance(250);
    expect(reads()).toBe(2);
    await advance(250);
    expect(reads()).toBe(3);
    expect(seen.filter((p) => p === null)).toEqual([]);
    expect(seen.at(-1)).toEqual(progress(true, 20));
    // La lecture suivante réussit : la nouvelle valeur est rendue, toujours au rythme rapide.
    S.answer = progress(true, 70);
    await advance(250);
    expect(reads()).toBe(4);
    expect(seen.at(-1)).toEqual(progress(true, 70));
    await advance(250);
    expect(reads()).toBe(5);
    // Fin du passage (réponse `null`), puis une lecture en échec : rien n'est plus vu, retour au rythme lent.
    S.answer = null;
    await advance(250);
    expect(seen.at(-1)).toBeNull();
    S.answer = new Error('pont indisponible');
    await advance(5000);
    expect(reads()).toBe(7);
    expect(seen.at(-1)).toBeNull();
    await advance(4999);
    expect(reads()).toBe(7);
    await advance(1);
    expect(reads()).toBe(8);
    stop();
  });

  it('rien vu, lecture en échec : rien n’est rendu, nouvelle lecture au rythme lent (comme avant)', async () => {
    S.answer = new Error('pont indisponible');
    const seen: (BackupProgress | null)[] = [];
    const stop = watchScheduledProgress((p) => seen.push(p));
    await advance(150);
    expect(reads()).toBe(1);
    expect(seen.every((p) => p === null)).toBe(true);
    await advance(4999);
    expect(reads()).toBe(1);
    S.answer = progress(true);
    await advance(1);
    expect(reads()).toBe(2);
    expect(seen.at(-1)).toEqual(progress(true));
    stop();
  });
});

/*
 * Suivi de l'écran « Sauvegarde et restauration » et de la restauration (`useBackupProgress`, corps de l'effet extrait dans
 * `watchBackupProgress`) : il s'arrêtait définitivement à la première lecture en échec (la barre de l'écran restait figée).
 */
describe('suivi de l’opération en cours (écran de sauvegarde)', () => {
  it('lit au rythme rapide ; une lecture en échec garde la dernière valeur et relit 250 ms plus tard, tant qu’il est actif', async () => {
    S.answer = progress(false, 10);
    const seen: (BackupProgress | null)[] = [];
    const stop = watchBackupProgress((p) => seen.push(p));
    await advance(149);
    expect(reads()).toBe(0);
    await advance(1);
    expect(reads()).toBe(1);
    expect(seen).toEqual([progress(false, 10)]);
    await advance(250);
    expect(reads()).toBe(2);
    // Lectures en échec : aucune valeur rendue (la dernière reste), relecture au rythme rapide, sans s'arrêter.
    S.answer = new Error('pont indisponible');
    await advance(250);
    expect(reads()).toBe(3);
    await advance(250 * 4);
    expect(reads()).toBe(7);
    expect(seen).toEqual([progress(false, 10), progress(false, 10)]);
    // De nouveau lisible : la valeur suivante est rendue, y compris « plus rien en cours ».
    S.answer = progress(false, 90);
    await advance(250);
    expect(reads()).toBe(8);
    expect(seen.at(-1)).toEqual(progress(false, 90));
    S.answer = null;
    await advance(250);
    expect(seen.at(-1)).toBeNull();
    expect(new Set(S.calls)).toEqual(new Set(['backup.progress']));
    stop();
  });

  it('arrêt (démontage) après des lectures en échec : plus aucune lecture, plus aucun minuteur', async () => {
    S.answer = new Error('pont indisponible');
    const stop = watchBackupProgress(() => undefined);
    await advance(150 + 250 * 2);
    expect(reads()).toBe(3);
    stop();
    await advance(60_000);
    expect(reads()).toBe(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('arrêt pendant une lecture en vol : la réponse arrivée après n’est ni rendue ni suivie d’une autre lecture', async () => {
    S.hold = true;
    const seen: (BackupProgress | null)[] = [];
    const stop = watchBackupProgress((p) => seen.push(p));
    await advance(150);
    expect(reads()).toBe(1);
    stop();
    S.held!(progress(false));
    await advance(60_000);
    expect(seen).toEqual([]);
    expect(reads()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
