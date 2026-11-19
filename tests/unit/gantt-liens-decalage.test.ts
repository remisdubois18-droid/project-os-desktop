/**
 * GANTT-LIENS (D-258) — plan de repoussement des successeurs (`successor-shift.ts`, pur). Rouges d'abord.
 *
 * Décision du propriétaire (D-258, mot pour mot) : « Non, seulement repousser (Recommandé) » : un successeur n'est jamais avancé. Valeurs attendues
 * comptées **à la main**, calendrier lundi à vendredi depuis le lundi 13 octobre 2031 sauf mention (13 lu, 17 ve, 20 lu, 24 ve, 27 lu, 31 ve).
 */
import { describe, expect, it } from 'vitest';
import { planSuccessorShift, SHIFT_MAX, type ShiftLink, type ShiftTask } from '../../src/core/domain/successor-shift';
import type { DependencyType } from '../../src/core/contracts/entities';
import { createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const task = (id: string, start: string, end: string, extra: Partial<ShiftTask> = {}): ShiftTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...extra });
const l = (pred: string, succ: string, type?: DependencyType, lag?: number): ShiftLink => ({ pred, succ, ...(type ? { type } : {}), ...(lag !== undefined ? { lag } : {}) });
const plan = (moved: { id: string; start: string; end: string }, tasks: ShiftTask[], links: ShiftLink[], calendar: WorkCalendar | null = week, projectItemIds?: Set<string>) =>
  planSuccessorShift({ moved, tasks, links, calendar, ...(projectItemIds ? { projectItemIds } : {}) });

describe('repoussement des successeurs', () => {
  it('chaîne simple : A avance d’un jour de travail, B puis C sont repoussés d’un jour chacun', () => {
    // A 13-17 → 14-20. B 20-22 : écart ]20, 19] = −1 → B 21-23. C 23-24 après B (fin 23) : écart ]23, 22] = −1 → C 24-27.
    const r = plan({ id: 'A', start: '2031-10-14', end: '2031-10-20' }, [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-22'), task('C', '2031-10-23', '2031-10-24')], [l('A', 'B'), l('B', 'C')]);
    expect(r).toEqual({
      status: 'ok',
      shifts: [
        { id: 'B', days: 1, start: '2031-10-21', end: '2031-10-23', mention: null },
        { id: 'C', days: 1, start: '2031-10-24', end: '2031-10-27', mention: null },
      ],
      kept: [],
    });
  });

  it('branches qui se rejoignent : le plus grand repoussement l’emporte', () => {
    // A 13-17 → 15-21 (+ 2). B 20-21 → 22-23 (écart ]21, 19] = −2). C 20-24 → 22-28. D 23-24 après B et après C :
    // depuis B (fin 23) écart ]23, 22] = −1 → 1 jour ; depuis C (fin 28) ]28, 22] = −4 (23, 24, 27, 28) → 4 jours. Le plus grand : D 29-30.
    const r = plan(
      { id: 'A', start: '2031-10-15', end: '2031-10-21' },
      [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-21'), task('C', '2031-10-20', '2031-10-24'), task('D', '2031-10-23', '2031-10-24')],
      [l('A', 'B'), l('A', 'C'), l('B', 'D'), l('C', 'D')],
    );
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.shifts).toEqual([
      { id: 'B', days: 2, start: '2031-10-22', end: '2031-10-23', mention: null },
      { id: 'C', days: 2, start: '2031-10-22', end: '2031-10-28', mention: null },
      { id: 'D', days: 4, start: '2031-10-29', end: '2031-10-30', mention: null },
    ]);
  });

  it('successeur terminé ou annulé : jamais déplacé, dit ; ses propres successeurs suivent ses dates réelles', () => {
    for (const category of ['done', 'cancelled'] as const) {
      const r = plan(
        { id: 'A', start: '2031-10-14', end: '2031-10-20' },
        [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-22', { category }), task('C', '2031-10-23', '2031-10-24')],
        [l('A', 'B'), l('B', 'C')],
      );
      expect(r).toEqual({ status: 'ok', shifts: [], kept: [{ id: 'B', reason: category }] });
    }
  });

  it('successeur déjà assez loin : non déplacé, et rien n’est dit', () => {
    // A → 14-20 ; B 27-28 : écart ]20, 26] = 4.
    const r = plan({ id: 'A', start: '2031-10-14', end: '2031-10-20' }, [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-27', '2031-10-28')], [l('A', 'B')]);
    expect(r).toEqual({ status: 'ok', shifts: [], kept: [] });
  });

  it('la tâche recule : aucun successeur n’est avancé', () => {
    // A 13-17 → 10-16 ; B 20-22 garde ses dates (aucun « avancement » automatique, D-258).
    const r = plan({ id: 'A', start: '2031-10-10', end: '2031-10-16' }, [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-22')], [l('A', 'B')]);
    expect(r).toEqual({ status: 'ok', shifts: [], kept: [] });
  });

  it('types et décalage : début → début + 2 compté sur les jours de la personne du successeur', () => {
    // Quentin (S) : mardi à vendredi. A 13-17 → 14-20. Pv = 14 + 2 jours de Quentin (15, 16) = 16 ; S commence le 15 : écart −1.
    // S repoussé d'un jour de Quentin : 15 → 16, 17 → 21 (lundi 20 non travaillé).
    const quentin = createWorkCalendar({ weekdays: [2, 3, 4, 5] });
    const r = plan({ id: 'A', start: '2031-10-14', end: '2031-10-20' }, [task('A', '2031-10-13', '2031-10-17'), task('S', '2031-10-15', '2031-10-17', { calendar: quentin })], [l('A', 'S', 'ss', 2)]);
    expect(r).toEqual({ status: 'ok', shifts: [{ id: 'S', days: 1, start: '2031-10-16', end: '2031-10-21', mention: null }], kept: [] });
  });

  it('jalon : déplacé d’un bloc (début = fin), au soir de sa date', () => {
    // A 13-17 → 15-21 ; jalon M le lundi 20 (fin → début) : écart workdayGap(21, 20) = −1 → M au mardi 21.
    const r = plan({ id: 'A', start: '2031-10-15', end: '2031-10-21' }, [task('A', '2031-10-13', '2031-10-17'), task('M', '2031-10-20', '2031-10-20', { milestone: true })], [l('A', 'M')]);
    expect(r).toEqual({ status: 'ok', shifts: [{ id: 'M', days: 1, start: '2031-10-21', end: '2031-10-21', mention: null }], kept: [] });
  });

  it('repli sur les jours de l’équipe : la mention de la ligne est rendue avec le repoussement', () => {
    const r = plan(
      { id: 'A', start: '2031-10-14', end: '2031-10-20' },
      [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-22', { calendar: week, mention: 'jours de l’équipe : jours de Zoé non lus' })],
      [l('A', 'B')],
    );
    expect(r).toEqual({ status: 'ok', shifts: [{ id: 'B', days: 1, start: '2031-10-21', end: '2031-10-23', mention: 'jours de l’équipe : jours de Zoé non lus' }], kept: [] });
  });

  it('jours de l’équipe non lus : aucun repoussement', () => {
    const r = plan({ id: 'A', start: '2031-10-14', end: '2031-10-20' }, [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-22')], [l('A', 'B')], null);
    expect(r).toEqual({ status: 'no_calendar' });
  });

  it('cycle venu des données : refus, aucun plan', () => {
    const r = plan({ id: 'A', start: '2031-10-14', end: '2031-10-20' }, [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-22')], [l('A', 'B'), l('B', 'A')]);
    expect(r).toEqual({ status: 'cycle', ids: ['A', 'B'] });
  });

  it('successeur hors de la vue ou dans un autre projet : non déplacé, et dit', () => {
    const r = plan(
      { id: 'A', start: '2031-10-14', end: '2031-10-20' },
      [task('A', '2031-10-13', '2031-10-17')],
      [l('A', 'X'), { pred: 'A', succ: 'Y', external: true }],
      week,
      new Set(['A', 'X']),
    );
    expect(r).toEqual({
      status: 'ok',
      shifts: [],
      kept: [
        { id: 'X', reason: 'outside_view' },
        { id: 'Y', reason: 'other_project' },
      ],
    });
  });

  it(`au-delà de ${200} éléments à repousser : rien n’est planifié`, () => {
    expect(SHIFT_MAX).toBe(200);
    // Tous les jours travaillés ; T1 … T201 bout à bout, un jour chacun, après A. A avance d'un jour : les 201 sont repoussés.
    const all = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] });
    const day = (n: number) => new Date(Date.UTC(2031, 0, 1 + n)).toISOString().slice(0, 10);
    const tasks = [task('A', day(0), day(0))];
    const links: ShiftLink[] = [];
    for (let i = 1; i <= 201; i += 1) {
      tasks.push(task(`T${i}`, day(i), day(i)));
      links.push(l(i === 1 ? 'A' : `T${i - 1}`, `T${i}`));
    }
    expect(plan({ id: 'A', start: day(1), end: day(1) }, tasks, links, all)).toEqual({ status: 'too_many', max: 200 });
  });
});
