/** D-602 : moments d'un rappel posé par la personne (heure du poste, choix tout faits, échéance suivie). */
import { describe, expect, it } from 'vitest';
import { localDay, localInstant, localTime, reminderInstant, reminderPresets } from '../../src/core/reminders/personal';

const at = (day: string, time: string) => new Date(localInstant(day, time)!);
const labels = (now: Date, due: string | null) => reminderPresets(now, due).map((p) => p.label);

describe('D-602 — moments', () => {
  it('une date et une heure du poste donnent un instant, relu à l’identique ; une date impossible n’en donne pas', () => {
    const d = at('2026-12-24', '15:30');
    expect([localDay(d), localTime(d)]).toEqual(['2026-12-24', '15:30']);
    for (const [day, time] of [['2026-02-30', '09:00'], ['2026-13-01', '09:00'], ['', '09:00'], ['2026-12-24', ''], ['2026-12-24', '25:00'], ['2026-12-24', '10:75']] as const) {
      expect(localInstant(day, time), `${day} ${time}`).toBeNull();
    }
  });
  it('choix tout faits : l’échéance seulement si l’élément en a une et qu’elle est à venir ; le dimanche, lundi n’est dit qu’une fois', () => {
    const jeudi = at('2026-12-24', '10:00');
    expect(labels(jeudi, null)).toEqual(['Dans 1 heure', 'Demain à 9 h', 'Lundi à 9 h']);
    expect(labels(jeudi, '2026-12-30')).toEqual(['Dans 1 heure', 'Demain à 9 h', 'Lundi à 9 h', 'La veille de l’échéance à 9 h', 'Le jour de l’échéance à 9 h']);
    expect(labels(jeudi, '2026-12-25')).toEqual(['Dans 1 heure', 'Demain à 9 h', 'Lundi à 9 h', 'Le jour de l’échéance à 9 h']);
    expect(labels(at('2026-12-27', '10:00'), null)).toEqual(['Dans 1 heure', 'Demain à 9 h']);
    const lundi = reminderPresets(at('2026-12-28', '08:00'), null).find((p) => p.key === 'monday')!;
    expect(localDay(new Date(reminderInstant(lundi.when, null)!))).toBe('2027-01-04');
  });
  it('un rappel lié à l’échéance la suit ; sans échéance, il n’a pas d’instant', () => {
    const when = { kind: 'due', daysBefore: 1, time: '09:00' } as const;
    expect(reminderInstant(when, '2026-12-30')).toBe(localInstant('2026-12-29', '09:00'));
    expect(reminderInstant(when, '2027-01-01')).toBe(localInstant('2026-12-31', '09:00'));
    expect(reminderInstant(when, null)).toBeNull();
  });
});
