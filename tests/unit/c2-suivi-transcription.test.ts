/**
 * C2 (UC-31) — suivi en mémoire de la transcription du poste (`src/backend/util/transcription-run.ts`) : un seul à la
 * fois, lié au compte et à l'enregistrement, fermeture appelée une fois, jamais de NaN.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { activeTranscriptionRun, cancelTranscriptionRun, readTranscriptionRun, startTranscriptionRun } from '../../src/backend/util/transcription-run';

let live: { finish: () => void } | null = null;
afterEach(() => {
  live?.finish();
  live = null;
});

describe('C2 — suivi de la transcription du poste', () => {
  it('rien ne tourne : lecture nulle', () => {
    expect(readTranscriptionRun('r1')).toBeNull();
    expect(activeTranscriptionRun()).toBeNull();
  });

  it('un seul suivi à la fois ; la seconde demande est refusée par une phrase claire', () => {
    live = startTranscriptionRun({ recordingId: 'r1', audioSeconds: 60 });
    expect(() => startTranscriptionRun({ recordingId: 'r2', audioSeconds: 10 })).toThrowError(/déjà en cours/);
    try {
      startTranscriptionRun({ recordingId: 'r1', audioSeconds: 10 });
    } catch (e) {
      expect(e).toBeInstanceOf(PosError);
      expect((e as PosError).code).toBe('CONFLICT');
    }
  });

  it('lié à l’enregistrement : null en lecture, FORBIDDEN à l’annulation', () => {
    live = startTranscriptionRun({ recordingId: 'r1', audioSeconds: 60 });
    expect(readTranscriptionRun('r1')).not.toBeNull();
    expect(readTranscriptionRun('r2')).toBeNull();
    expect(() => cancelTranscriptionRun('r2')).toThrowError(expect.objectContaining({ code: 'FORBIDDEN' }));
  });

  it('annulation : sans rien en cours, rien à annuler ; la fermeture enregistrée n’est appelée qu’une fois', () => {
    expect(cancelTranscriptionRun('r1')).toBe(false);
    const stop = vi.fn();
    const run = startTranscriptionRun({ recordingId: 'r1', audioSeconds: 60 });
    live = run;
    run.onCancel(stop);
    expect(cancelTranscriptionRun('r1')).toBe(true);
    expect(cancelTranscriptionRun('r1')).toBe(true);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(readTranscriptionRun('r1')!.phase).toBe('cancelling');
  });

  it('annulation demandée avant l’enregistrement de la fermeture : appelée dès son enregistrement, une fois', () => {
    const stop = vi.fn();
    const run = startTranscriptionRun({ recordingId: 'r1', audioSeconds: null });
    live = run;
    cancelTranscriptionRun('r1');
    run.onCancel(stop);
    run.onCancel(stop);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(run.cancelRequested()).toBe(true);
  });

  it('fin ou échec : suivi vidé, un nouveau peut commencer', () => {
    const run = startTranscriptionRun({ recordingId: 'r1', audioSeconds: 60 });
    run.finish();
    run.finish();
    expect(readTranscriptionRun('r1')).toBeNull();
    live = startTranscriptionRun({ recordingId: 'r1', audioSeconds: 60 });
    expect(activeTranscriptionRun()).not.toBeNull();
  });

  it('avancement par phases, jamais en arrière, borné de 0 à 100, jamais NaN (of nul)', () => {
    const run = startTranscriptionRun({ recordingId: 'r1', audioSeconds: 60 });
    live = run;
    const seen: number[] = [];
    const pct = () => readTranscriptionRun('r1')!.percent;
    seen.push(pct());
    run.update('loading', 0, 0);
    seen.push(pct());
    run.update('detecting', 0, 0);
    seen.push(pct());
    run.update('transcribing', 0, 4);
    seen.push(pct());
    run.update('transcribing', 2, 4);
    seen.push(pct());
    run.update('transcribing', 1, 4); // recul : ignoré
    seen.push(pct());
    run.update('transcribing', 9, 4); // dépassement : borné
    seen.push(pct());
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]!);
    expect(seen[0]).toBe(0);
    expect(Math.max(...seen)).toBeLessThanOrEqual(100);
    expect(seen.every((x) => Number.isFinite(x) && x >= 0 && x <= 100)).toBe(true);
    run.update('transcribing', Number.NaN, Number.NaN);
    expect(Number.isFinite(pct())).toBe(true);
  });

  it('la lecture rend la phase, le temps écoulé et la durée du son', () => {
    live = startTranscriptionRun({ recordingId: 'r1', audioSeconds: 123 });
    const v = readTranscriptionRun('r1')!;
    expect(v).toMatchObject({ recordingId: 'r1', phase: 'preparing', audioSeconds: 123, cancelRequested: false });
    expect(v.elapsedSeconds).toBeGreaterThanOrEqual(0);
  });
});
