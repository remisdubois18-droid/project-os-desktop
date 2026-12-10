/**
 * Mandat D-288, tranche rd-4g (RD-4g) : libellés d'une transcription partielle (fonctions pures, sans écran).
 */
import { describe, expect, it } from 'vitest';
import { partialUntilLabel } from '../../src/core/contracts/api/recordings';
import { partialView } from '../../src/renderer/features/recordings/transcription-progress';

describe('RD-4g — fin d’une partielle', () => {
  it('minutes entières reçues, secondes sous la minute, heures au-delà', () => {
    expect(partialUntilLabel(12 * 60_000)).toBe('jusqu’à 12 min');
    expect(partialUntilLabel(12 * 60_000 + 59_000)).toBe('jusqu’à 12 min');
    expect(partialUntilLabel(45_000)).toBe('jusqu’à 45 s');
    expect(partialUntilLabel(65 * 60_000)).toBe('jusqu’à 1 h 05 min');
    expect(partialUntilLabel(Number.NaN)).toBe('jusqu’à 0 s');
    expect(partialUntilLabel(-5)).toBe('jusqu’à 0 s');
  });
});

describe('RD-4g — signalement à l’écran', () => {
  it('rien pour une transcription complète (ancienne ou nouvelle)', () => {
    expect(partialView({ partialUntilMs: null, replacedBy: null })).toBeNull();
    expect(partialView({})).toBeNull();
  });
  it('partielle en cours de validité : badge, fin et relance', () => {
    const v = partialView({ partialUntilMs: 12 * 60_000, replacedBy: null })!;
    expect(v.badge).toBe('Partielle (jusqu’à 12 min)');
    expect(v.sentence).toMatch(/passages reçus avant l’arrêt/);
    expect(v.sentence).toMatch(/Relancez la transcription/);
    expect(v.sentence).not.toMatch(/\(s\)/);
  });
  it('partielle remplacée : nomme la version complète', () => {
    expect(partialView({ partialUntilMs: 60_000, replacedBy: 3 })!.sentence).toBe('Transcription partielle, remplacée par la transcription complète n° 3.');
  });
});
