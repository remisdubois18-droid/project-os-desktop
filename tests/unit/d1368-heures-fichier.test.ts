/** D-1368 (UC-19) : heures d'un fichier Microsoft Project lues comme des demi-journées, selon la journée de travail du fichier. */
import { describe, expect, it } from 'vitest';
import type { DayHalves } from '../../src/core/domain/day-halves';
import { fileHalves, type PlanningDay } from '../../src/core/imports/planning-marks';

const read = (day: PlanningDay, hours: number, startTime: string, finishTime: string, finish = '2027-01-04') =>
  fileHalves({ start: '2027-01-04', finish, startTime, finishTime, durationHours: hours, milestone: false, summary: false, elapsed: false, inactive: false } as unknown as Parameters<typeof fileHalves>[0], day);
const WHOLE: DayHalves = { start: false, end: false };
const MORNING: DayHalves = { start: false, end: true };
const AFTERNOON: DayHalves = { start: true, end: false };

describe('heures d’un fichier', () => {
  it.each<[string, PlanningDay, [number, string, string], [number, string, string]]>([
    ['8 h à 17 h, pause d’une heure', {}, [4, '08:00', '12:00'], [4, '13:00', '17:00']],
    // Matin plus court que l'après-midi, puis l'inverse : la coupure est à midi, pas à la moitié des heures.
    ['9 h à 12 h, 14 h à 18 h', { start: '09:00', end: '18:00', minutesPerDay: 420 }, [3, '09:00', '12:00'], [4, '14:00', '18:00']],
    ['8 h à 12 h, 13 h à 16 h', { start: '08:00', end: '16:00', minutesPerDay: 420 }, [4, '08:00', '12:00'], [3, '13:00', '16:00']],
  ])('%s', (_name, day, am, pm) => {
    expect([read(day, ...am), read(day, ...pm)]).toEqual([MORNING, AFTERNOON]);
    expect(read(day, (day.minutesPerDay ?? 480) / 60, day.start ?? '08:00', day.end ?? '17:00')).toEqual(WHOLE);
  });
  it('un horaire d’un seul tenant n’a pas de moitiés', () => {
    expect(read({ start: '08:00', end: '12:00', minutesPerDay: 240 }, 2, '10:00', '12:00')).toEqual(WHOLE);
  });
});
