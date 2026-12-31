/** D-1495 : un horaire écrit avec sa pause garde sa vraie fin ; la pause laisse un trou. */
import { describe, expect, it } from 'vitest';
import { readHours, spanText } from '../../src/core/domain/hours-text';
import { together } from '../../src/core/domain/same-time';

const h = (n: number) => n * 60;
const day = { start: h(9), end: h(17) };
const slots = (from: number, to: number) => [{ start: h(9), end: from }, { start: to, end: h(17) }];

describe('horaire avec pause', () => {
  it.each([
    ['9 h - 17 h (pause 12 h - 14 h)', h(12), h(14)],
    ['9h à 17h, pause 12h-14h', h(12), h(14)],
    ['9 h à 17 h, déjeuner de 12 h à 13 h', h(12), h(13)],
    ['9h-17h pause déjeuner 12h-13h', h(12), h(13)],
    ['de 9 à 17 h, pause de 12 à 13 h', h(12), h(13)],
    ['9:00-17:00 (pause 12:30-13:30)', h(12.5), h(13.5)],
    ['Pause de 12 h à 14 h, de 9 h à 17 h', h(12), h(14)],
    ['9 h – 17 h, pause de midi à 14 h', h(12), h(14)],
    ['9h-17h (12h-13h libre)', h(12), h(13)],
    ['9 h - 17 h (accueil 8 h 30, pause 12 h - 13 h)', h(12), h(13)],
    ['9h-17h, pauses 12h-13h', h(12), h(13)],
    ['9h-17h, pause entre 12h et 14h', h(12), h(14)],
    ['9 h - 17 h (déjeuner entre 12 et 14 h)', h(12), h(14)],
    ['9h-12h pause 12h-14h 14h-17h', h(12), h(14)],
    ['9h-12h, pause 12h-14h, 14h-17h', h(12), h(14)],
  ])('« %s »', (text, from, to) => {
    expect(readHours(text)).toEqual({ ...day, slots: slots(from, to) });
    expect(spanText(readHours(text)!)).toBe('9 h – 17 h');
  });
  it.each(['9 h - 17 h, pause 1 h', '9 h - 17 h dont 1 h de pause', '9 h - 17 h (1 h 30 de pause)', '9 h - 17 h (pause midi)', '9h-17h sans pause', '9 h - 17 h (accueil 8 h 30)', '9 h - 17 h (déjeuner sur place)', '9 h - 17 h, déjeuner à 12 h 30', '9 h - 17 h (atelier 14 h - 16 h)'])('une durée ou une heure seule ne raccourcit pas la journée : %s', (text) =>
    expect(readHours(text)).toEqual(day));
  it('deux plages, et une pause dans la seconde', () => {
    expect(readHours('9 h - 12 h, 14 h - 18 h (pause 16 h - 16 h 15)')).toEqual({ start: h(9), end: h(18), slots: [{ start: h(9), end: h(12) }, { start: h(14), end: h(16) }, { start: h(16.25), end: h(18) }] });
  });
  it.each(['9h-17h (pauses 10h30-10h45, 12h-13h, 15h-15h15)', '9h-17h, pauses 10h30-10h45, 12h-13h et 15h-15h15'])('plusieurs pauses, chacune à sa place : %s', (text) =>
    expect(readHours(text)).toEqual({ ...day, slots: [{ start: h(9), end: h(10.5) }, { start: h(10.75), end: h(12) }, { start: h(13), end: h(15) }, { start: h(15.25), end: h(17) }] }));
  it('de nuit, seuls le début et la fin comptent', () => expect(readHours('22 h - 6 h (pause 1 h - 2 h)')).toEqual({ start: h(22), end: h(30) }));
  it.each([
    ['9h-12h pause 14h-17h', day],
    ['9 h - 12 h, pause déjeuner, 14 h - 17 h', { ...day, slots: slots(h(12), h(14)) }],
    ['9 h - 12 h (et 14 h - 17 h)', day],
    ['Déjeuner 12 h - 14 h', { start: h(12), end: h(14) }],
    ['9h-12h (salle 14)', { start: h(9), end: h(12) }],
    ['Déjeuner 12 h 30, réunion 14 h - 17 h', { start: h(12.5), end: h(17) }],
    ['Petit déjeuner 8h30, conférence 9h-12h', { start: h(8.5), end: h(12) }],
    ['9h-12h suivi d’un déjeuner jusqu’à 14h', { start: h(9), end: h(14) }],
    ['9h 12h pause 14h 17h', day],
  ])('ce qui n’est pas dans l’horaire n’est pas une pause : %s', (text, out) => expect(readHours(text)).toEqual(out));
  it('deux sessions le même jour se croisent l’après-midi, pas pendant la pause', () => {
    const at = (hours: string) => ({ date: '2027-01-05', end: null, span: readHours(hours) });
    const all = at('9 h - 17 h (pause 12 h - 14 h)');
    expect(together(all, at('14 h - 17 h'))).toBe('time');
    expect(together(all, at('12 h - 14 h'))).toBeNull();
    // Une activité entre parenthèses fait partie de la journée.
    expect(together(at('9 h - 17 h (atelier 14 h - 16 h)'), at('14 h - 16 h'))).toBe('time');
  });
});
