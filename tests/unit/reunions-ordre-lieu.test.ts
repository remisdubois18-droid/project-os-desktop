import { describe, expect, it } from 'vitest';
import { clockIn, compareMeetings, meetingIsOver } from '../../src/core/meetings/order';
import { meetingPlace } from '../../src/core/meetings/place';

const hours = (start: string, end: string, timeZone = 'Europe/Paris') => ({ start, end, timeZone });

describe('ordre des réunions', () => {
  it('date, heure de début, puis référence ; sans heure avant, sans date à la fin', () => {
    const rows = [
      { ref: 'R-9' },
      { ref: 'R-3', date: '2026-12-25', hours: hours('16:00', '17:00') },
      { ref: 'R-10', date: '2026-12-25', hours: hours('09:00', '10:00') },
      { ref: 'R-4', date: '2026-12-25', hours: hours('09:00', '09:30') },
      { ref: 'R-5', date: '2026-12-25', hours: null },
      { ref: 'R-6', date: '2026-12-24', hours: hours('18:00', '19:00') },
    ];
    expect([...rows].sort(compareMeetings).map((r) => r.ref)).toEqual(['R-6', 'R-5', 'R-4', 'R-10', 'R-3', 'R-9']);
  });

  it('une réunion est finie à son heure de fin, lue dans son fuseau ; sans heure, à la fin du jour', () => {
    const now = new Date('2026-12-24T12:14:00Z'); // 13 h 14 à Paris
    expect(clockIn(now, 'Europe/Paris')).toEqual({ date: '2026-12-24', time: '13:14' });
    expect(meetingIsOver('2026-12-24', hours('08:00', '08:30'), now)).toBe(true);
    expect(meetingIsOver('2026-12-24', hours('13:00', '14:00'), now)).toBe(false);
    expect(meetingIsOver('2026-12-24', hours('08:00', '08:30', 'America/New_York'), now)).toBe(false);
    expect(meetingIsOver('2026-12-24', null, now)).toBe(false);
    expect(meetingIsOver('2026-12-23', null, now)).toBe(true);
  });
});

describe('lieu d’une réunion', () => {
  const field = (key: string, label: string) => ({ key, label, type: 'text' as const });
  it('lit le champ « Lieu » de la fiche, par sa clé ou son libellé', () => {
    expect(meetingPlace({ fields: [field('lieu', 'Salle')] }, { lieu: ' Salle 2 ' })).toBe('Salle 2');
    expect(meetingPlace({ fields: [field('ou', 'Lieu')] }, { ou: 'Salle 3' })).toBe('Salle 3');
    expect(meetingPlace({ fields: [field('note', 'Note')] }, { note: 'x' })).toBe('');
  });
});
