/** D-1513 (UXE-11) : reporter ne propose plus un jour chômé d'office, et un jour chômé choisi à la main se lit. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DayDialog, dayChoices, dayHint, nextWorkday } from '../../src/renderer/features/my-work/DayDialogs';

const THURSDAY = '2026-12-31';
const OFF = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-09', '2027-01-10'];
const labels = (today: string, off?: string[]) => dayChoices(today, off).map((c) => `${c.label} ${c.day}`);

it('veille d’un jour férié et d’un week-end : le prochain jour de travail, une seule fois', () => {
  expect(nextWorkday(THURSDAY, OFF)).toBe('2027-01-04');
  expect(labels(THURSDAY, OFF)).toEqual(['Prochain jour de travail 2027-01-04', 'Dans une semaine 2027-01-07']);
});

it('demain travaillé, ou jours de travail non lus : « Demain » comme avant', () => {
  expect(labels('2027-01-05', OFF)).toEqual(['Demain 2027-01-06', 'Lundi prochain 2027-01-11', 'Dans une semaine 2027-01-12']);
  expect(labels(THURSDAY)[0]).toBe('Demain 2027-01-01');
});

it('la fenêtre s’ouvre sur ce jour ; un jour chômé porte sa mention', () => {
  const show = (from: string, off?: string[]) => renderToStaticMarkup(createElement(DayDialog, { title: 'Quel jour ?', subject: 'X', from, off, confirm: 'Reporter', onPick: () => undefined, onClose: () => undefined }));
  expect(show(THURSDAY, OFF)).toContain('lundi 4 janvier 2027');
  expect(show(THURSDAY, OFF)).not.toContain('jour non travaillé');
  expect(dayHint('2027-01-01', OFF)).toBe('vendredi 1 janvier 2027, jour non travaillé');
});
