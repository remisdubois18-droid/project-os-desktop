/** Relecture des réunions (reunions-15, reunions-16) : la fenêtre de répétition annonce les jours non travaillés et n'a aucun identifiant en double. */
import { createElement as h, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createWorkCalendar } from '../../src/core/domain/workdays';

(globalThis as unknown as { window: object }).window = {};

const { NO_REPEAT, RepeatFields, repeatToSend, withNumbers } = await import('../../src/renderer/features/meetings/RepeatFields');
const { HoursFields } = await import('../../src/renderer/features/meetings/BeforeSession');

const calendar = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2027-02-10', to: '2027-02-10' }] });
const read = { calendar, failed: false };
const render = (rhythm: string, date: string, workdays: { calendar: typeof calendar | null; failed: boolean } = read, count = '6') =>
  renderToStaticMarkup(h(RepeatFields, { idPrefix: 'essai', title: 'Réunion', date, choice: { ...NO_REPEAT, rhythm, count }, onChange: () => {}, workdays }));
const summary = (html: string) => /data-repeat-summary="true">(.*?)<\/p>/s.exec(html)?.[1];

describe('« Chaque jour de travail »', () => {
  it('se nomme ainsi et ne compte que des jours de travail', () => {
    const html = render('day-1', '2027-02-04');
    expect(html).toContain('>Chaque jour de travail</option>');
    expect(summary(html)).toBe('6 réunions, du 04/02/2027 au 12/02/2027.');
  });
  it('dit la première date choisie un samedi', () => {
    expect(summary(render('day-1', '2027-02-06', read, '3'))).toBe('3 réunions, du 06/02/2027 au 09/02/2027. Un jour non travaillé : 06/02/2027.');
  });
  it('n’envoie rien tant que les jours de travail ne sont pas lus, et le dit', () => {
    const choice = { ...NO_REPEAT, rhythm: 'day-1' };
    expect(repeatToSend(choice, '2027-02-04')).toBeUndefined();
    expect(repeatToSend(choice, '2027-02-04', null, calendar)).toEqual({ unit: 'day', interval: 1, count: 6 });
    expect(summary(render('day-1', '2027-02-04', { calendar: null, failed: false }))).toBe('Lecture des jours de travail…');
    const failed = render('day-1', '2027-02-04', { calendar: null, failed: true });
    expect(summary(failed)).toBe('Jours de travail non lus : choisissez un autre rythme, ou réessayez plus tard.');
    expect(failed).toContain('role="alert"');
  });
});

describe('autres rythmes', () => {
  it('annoncent les dates qui tombent un jour non travaillé, sans les déplacer', () => {
    expect(summary(render('week-1', '2027-02-03', read, '3'))).toBe('3 réunions, du 03/02/2027 au 17/02/2027. Un jour non travaillé : 10/02/2027.');
    expect(summary(render('week-1', '2027-02-06', read, '3'))).toBe('3 réunions, du 06/02/2027 au 20/02/2027. 3 jours non travaillés : 06/02/2027, 13/02/2027, 20/02/2027.');
    expect(summary(render('week-1', '2027-02-06', read, '9'))).toBe('9 réunions, du 06/02/2027 au 03/04/2027. 9 jours non travaillés, le premier le 06/02/2027.');
  });
  it('proposent quoi faire d’un jour non travaillé, seulement s’il y en a un après la première date (D-680)', () => {
    expect(render('week-1', '2027-02-03', read, '3')).toContain('Si le jour n’est pas travaillé');
    expect(render('week-1', '2027-02-04', read, '3')).not.toContain('Si le jour n’est pas travaillé');
    expect(render('day-1', '2027-02-04')).not.toContain('Si le jour n’est pas travaillé');
    const choice = { ...NO_REPEAT, rhythm: 'week-1', count: '3', offDays: 'next' as const };
    expect(repeatToSend(choice, '2027-02-03', null, calendar)).toEqual({ unit: 'week', interval: 1, count: 3, offDays: 'next' });
    expect(repeatToSend(choice, '2027-02-04', null, calendar)).toEqual({ unit: 'week', interval: 1, count: 3 });
    const html = renderToStaticMarkup(h(RepeatFields, { idPrefix: 'essai', title: 'Réunion', date: '2027-02-03', choice, onChange: () => {}, workdays: read }));
    expect(summary(html)).toBe('3 réunions, du 03/02/2027 au 17/02/2027.');
  });
  it('« Ne pas créer » qui ne laisse rien le dit, et le choix reste affiché', () => {
    const choice = { ...NO_REPEAT, rhythm: 'week-1', count: '3', offDays: 'skip' as const };
    expect(repeatToSend(choice, '2027-02-06', null, calendar)).toBeUndefined();
    const html = renderToStaticMarkup(h(RepeatFields, { idPrefix: 'essai', title: 'Réunion', date: '2027-02-06', choice, onChange: () => {}, workdays: read }));
    expect(summary(html)).toContain('aucune ne serait créée');
    expect(html).toContain('Ne pas créer la réunion');
  });
  it('restent possibles sans les jours de travail', () => {
    expect(summary(render('week-1', '2027-02-03', { calendar: null, failed: true }, '3'))).toBe('3 réunions, du 03/02/2027 au 17/02/2027.');
  });
});

it('reunions-16 : heure de fin et fin de la série ont chacune leur identifiant et leur étiquette', () => {
  const html = renderToStaticMarkup(
    h(
      Fragment,
      null,
      h(HoursFields, { idPrefix: 'essai', start: '10:00', end: '11:00', onStart: () => {}, onEnd: () => {}, problem: null }),
      h(RepeatFields, { idPrefix: 'essai', title: 'Réunion', date: '2027-02-04', choice: { ...NO_REPEAT, rhythm: 'week-1' }, onChange: () => {}, workdays: read }),
    ),
  );
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
  expect(ids.length).toBeGreaterThan(4);
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  const target = /<label for="([^"]+)">Fin de la série<\/label>/.exec(html)![1]!;
  expect(html).toContain(`<select id="${target}"`);
});

describe('numéro du titre (D-1407)', () => {
  const read = { calendar: null, failed: false };
  const html = (title: string, rhythm = 'week-1') => renderToStaticMarkup(h(RepeatFields, { idPrefix: 'essai', title, date: '2027-02-04', choice: { ...NO_REPEAT, rhythm }, onChange: () => {}, workdays: read }));
  it('la case n’apparaît que pour une réunion répétée dont le titre porte un numéro, et montre le titre suivant', () => {
    expect(html('Réunion de chantier n°1')).toContain('« Réunion de chantier n°2 »');
    expect(html('Réunion de chantier n°1', '')).not.toContain('Numéroter');
    expect(html('Bilan 2027')).not.toContain('Numéroter');
  });
  it('rien n’est envoyé si la case est décochée ou si le titre n’a pas de numéro', () => {
    const repeat = { unit: 'week' as const, interval: 1, count: 3 };
    expect(withNumbers(repeat, NO_REPEAT, 'Point n°1')).toEqual({ ...repeat, numbered: true });
    expect(withNumbers(repeat, { ...NO_REPEAT, numbered: false }, 'Lot n°1')).toBe(repeat);
    expect(withNumbers(repeat, NO_REPEAT, 'Point')).toBe(repeat);
  });
});
