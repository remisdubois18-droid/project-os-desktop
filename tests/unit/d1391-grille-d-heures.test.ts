/** D-1391 — affichage « Heures » : place des lignes, colonnes, chevauchements, heures montrées, et ce que la personne règle. */
import { describe, expect, it } from 'vitest';
import { endOf, hourText, lanesOf, minuteOf, moved, overlapsOf, shownHours, snapped, spanText, stepped, stretched, workHours } from '../../src/core/domain/day-hours';
import { dayDocument, DayLengthSchema, dayPrefsOf } from '../../src/core/ui/layout';

const at = (text: string) => minuteOf(text);
const block = (id: string, from: string, to: string) => ({ id, from: at(from), to: at(to) });

describe('D-1391 — place d’une ligne', () => {
  it('se pose au quart d’heure et tient dans la journée', () => {
    expect([['10:07', 30], ['10:08', 30], ['23:50', 60], ['00:00', 30]].map(([t, n]) => hourText(snapped(at(t as string), n as number)))).toEqual(['10 h 00', '10 h 15', '23 h 00', '00 h 00']);
    // Une journée entière ne laisse qu'une place.
    expect(snapped(at('09:00'), 24 * 60)).toBe(0);
  });
  it('avance d’un cran depuis une heure quelconque, puis de quart en quart', () => {
    expect([stepped(at('09:10'), 1), stepped(at('09:15'), 1), stepped(at('09:10'), -1), stepped(at('09:15'), -1)].map(hourText)).toEqual(['09 h 15', '09 h 30', '09 h 00', '09 h 00']);
    // Aux bords, la ligne ne sort pas du jour.
    expect(snapped(stepped(0, -1), 30)).toBe(0);
    expect(hourText(snapped(stepped(at('23:30'), 1), 30))).toBe('23 h 30');
  });
  it('s’allonge et se raccourcit d’un cran, un quart d’heure au moins, minuit au plus', () => {
    expect([stretched(at('09:00'), 50, 1), stretched(at('09:00'), 60, -1), stretched(at('09:00'), 15, -1), stretched(at('23:30'), 30, 1)]).toEqual([60, 45, 15, 30]);
  });
  it('au bout du jour, un cran ne ramène jamais en arrière', () => {
    expect([moved(at('09:10'), 30, 1), moved(at('09:10'), 30, -1), moved(at('23:30'), 60, 1), moved(at('23:30'), 60, -1), moved(0, 30, -1)].map(hourText)).toEqual(['09 h 15', '09 h 00', '23 h 30', '23 h 00', '00 h 00']);
    expect([stretched(at('23:30'), 60, 1), stretched(at('09:00'), 10, -1)]).toEqual([60, 10]);
  });
  it('sans durée prévue, montre une demi-heure sans l’écrire', () => {
    expect(endOf(at('14:00'), null)).toBe(at('14:30'));
    expect([spanText('14:00', null), spanText('14:00', 90), spanText('23:30', 60)]).toEqual(['14 h 00', '14 h 00 – 15 h 30', '23 h 30 – 24 h 00']);
  });
});

describe('D-1391 — côte à côte et chevauchements', () => {
  it('ce qui se touche se partage la largeur, le reste la garde', () => {
    const lanes = lanesOf([block('a', '09:00', '10:00'), block('b', '09:30', '10:30'), block('c', '10:00', '11:00'), block('d', '14:00', '15:00')]);
    expect(Object.fromEntries(lanes)).toEqual({ a: { lane: 0, lanes: 2 }, b: { lane: 1, lanes: 2 }, c: { lane: 0, lanes: 2 }, d: { lane: 0, lanes: 1 } });
  });
  it('ce qui commence quand tout le reste finit reprend toute la largeur', () => {
    const lanes = lanesOf([block('a', '09:00', '10:00'), block('b', '09:30', '10:00'), block('c', '10:00', '11:00')]);
    expect(Object.fromEntries(lanes)).toEqual({ a: { lane: 0, lanes: 2 }, b: { lane: 1, lanes: 2 }, c: { lane: 0, lanes: 1 } });
  });
  it('deux tâches de cinq minutes qui se suivent ne se recouvrent pas à l’écran', () => {
    expect([...lanesOf([block('a', '09:00', '09:05'), block('b', '09:05', '09:10')]).values()]).toEqual([{ lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }]);
  });
  it('bout à bout n’est pas un chevauchement ; dedans en est un', () => {
    expect(overlapsOf([block('a', '09:00', '10:00'), block('b', '10:00', '11:00')])).toEqual([]);
    expect(overlapsOf([block('b', '09:15', '09:30'), block('a', '09:00', '10:00'), block('c', '09:20', '12:00')]).map(({ a, b, from }) => `${a.id}${b.id} ${hourText(from)}`)).toEqual(['ab 09 h 15', 'ac 09 h 20', 'bc 09 h 20']);
  });
});

describe('D-1391 — heures de travail', () => {
  it('partent de 9 h avec une heure de pause, ou de ce que la personne a écrit', () => {
    const text = (h: { from: number; to: number }) => `${hourText(h.from)} ${hourText(h.to)}`;
    expect(text(workHours(undefined, 7 * 60))).toBe('09 h 00 17 h 00');
    expect(text(workHours({ from: '08:30', to: '16:30' }, 7 * 60))).toBe('08 h 30 16 h 30');
    expect(text(workHours(undefined, 24 * 60))).toBe('00 h 00 24 h 00');
  });
  it('la grille montre une heure autour, et s’élargit à ce qui est posé', () => {
    const work = workHours(undefined, 7 * 60);
    expect(shownHours(work, [])).toEqual({ from: at('08:00'), to: at('18:00') });
    expect(shownHours(work, [block('a', '06:45', '07:00'), block('b', '21:37', '22:07')])).toEqual({ from: at('06:00'), to: at('23:00') });
    expect(shownHours(work, [block('a', '23:50', '24:00')]).to).toBe(24 * 60);
  });
  it('le réglage se garde avec la durée de la journée, et le départ ne laisse rien d’écrit', () => {
    expect(dayPrefsOf(undefined)).toEqual({ minutes: 420, view: 'list' });
    expect(dayDocument({ minutes: 420, view: 'list' })).toBeNull();
    const chosen = dayDocument({ minutes: 450, hours: { from: '08:30', to: '17:00' }, view: 'hours' });
    expect(dayPrefsOf(DayLengthSchema.parse(chosen))).toEqual({ minutes: 450, hours: { from: '08:30', to: '17:00' }, view: 'hours' });
    // Un document d'avant ne portait que la durée.
    expect(dayPrefsOf(DayLengthSchema.parse({ format: 'project-os/ui-day', version: 1, minutes: 480 }))).toMatchObject({ minutes: 480, view: 'list' });
    expect(DayLengthSchema.safeParse({ ...chosen, hours: { from: '17:00', to: '08:30' } }).success).toBe(false);
  });
});
