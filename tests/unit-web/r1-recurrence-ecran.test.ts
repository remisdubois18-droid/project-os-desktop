/** Chantier R1 (D-478) — textes et contrôles de l'écran des réunions qui se répètent. */
import { describe, expect, it } from 'vitest';
import { NO_REPEAT, outcomeSentence, repeatOf, seriesLineText } from '../../src/renderer/features/meetings/Recurrence';

describe('« Se répète » dans « Planifier une réunion »', () => {
  it('sans rythme : réunion seule, rien à refuser', () => {
    expect(repeatOf(NO_REPEAT, '2026-10-13')).toEqual({ problem: null });
  });
  it('nombre de séances ou dernière date ; refus dits', () => {
    const r = repeatOf({ ...NO_REPEAT, rhythm: 'weekly', count: '3' }, '2026-10-13');
    expect(r.repeat).toEqual({ rhythm: 'weekly', until: '2026-10-27' });
    expect(r.dates).toHaveLength(3);
    expect(repeatOf({ ...NO_REPEAT, rhythm: 'weekly', count: '1' }, '2026-10-13').problem).toContain('de 2 à 60');
    expect(repeatOf({ ...NO_REPEAT, rhythm: 'weekly', end: 'until', until: '' }, '2026-10-13').problem).toContain('dernière séance');
    expect(repeatOf({ ...NO_REPEAT, rhythm: 'monthly_day', end: 'until', until: '2027-01-13' }, '2026-10-13').dates).toHaveLength(4);
  });
});

describe('textes de la série', () => {
  it('ligne de la séance et phrase après une modification', () => {
    expect(seriesLineText({ id: 's', rhythm: 'weekly', rhythmLabel: '', firstDate: '2026-10-13', untilDate: '2026-11-03', position: 2, count: 4, stopped: false })).toBe('Séance 2 sur 4 · chaque mardi');
    expect(seriesLineText({ id: 's', rhythm: 'weekly', rhythmLabel: '', firstDate: '2026-10-13', untilDate: '2026-11-03', position: 2, count: 4, stopped: true })).toBe('Séance 2 sur 4 · série arrêtée');
    expect(outcomeSentence({ updated: 3, added: 0, removed: 1 })).toBe('Série enregistrée : 3 séances à venir modifiées, 1 séance mise à la corbeille.');
    expect(outcomeSentence({ updated: 0, added: 0, removed: 0 })).toBe('Série enregistrée.');
  });
});
