/** D-1242 : période vide d'un planning, la tâche la plus proche (règle pure et phrases de l'affichage Équipe). */
import { expect, it } from 'vitest';
import { nearestPlanned } from '../../src/core/domain/plan-opening';
import { goThereText, nothingHereText } from '../../src/renderer/features/projects/views/team-messages';

const span = (start: string, end = start) => ({ start, end });
const at = (...spans: { start: string; end: string }[]) => nearestPlanned(spans, '2027-03-01', '2027-03-28');

it('une tâche touche la période, même d’un jour : rien à dire', () => {
  expect(at(span('2027-05-03'), span('2027-02-01', '2027-03-01'))).toBeNull();
  expect(at(span('2027-03-28', '2027-06-01'))).toBeNull();
  expect(at(span('2027-01-01', '2027-12-31'))).toBeNull();
  expect(at()).toBeNull();
});
it('la première qui vient l’emporte sur la dernière passée', () => {
  expect(at(span('2027-06-07'), span('2027-05-03', '2027-05-07'), span('2027-02-01', '2027-02-26'))).toEqual({ date: '2027-05-03', side: 'after' });
  expect(at(span('2026-11-02', '2026-11-06'), span('2027-02-01', '2027-02-26'))).toEqual({ date: '2027-02-26', side: 'before' });
});
it('phrases de l’affichage Équipe', () => {
  expect(nothingHereText({ date: '2027-05-03', side: 'after' })).toBe('Rien sur cette période. Prochaine tâche le 03/05/2027.');
  expect(nothingHereText({ date: '2027-02-26', side: 'before' })).toBe('Rien sur cette période. Dernière tâche le 26/02/2027.');
  expect(goThereText({ date: '2027-05-03', side: 'after' })).toBe('Aller au 03/05/2027');
});
