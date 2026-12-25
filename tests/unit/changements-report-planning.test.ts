/**
 * BAO-15, étape 3 — aperçu du report d'une demande approuvée au planning (`src/core/changes/report-plan.ts`, pur). Rouges d'abord.
 *
 * Valeurs attendues comptées **à la main**, calendrier lundi à vendredi depuis le lundi 13 octobre 2031 (13 lu, 17 ve, 20 lu, 24 ve, 27 lu, 31 ve) sauf
 * mention. Les successeurs suivent le plan de GANTT-LIENS (`planSuccessorShift`), appelé en boucle sur chaque élément concerné.
 */
import { describe, expect, it } from 'vitest';
import { planChangeReport, REPORT_MAX, reportDays, type ReportInput } from '../../src/core/changes/report-plan';
import type { ImpactValue } from '../../src/core/changes/impacts';
import type { ShiftLink, ShiftTask } from '../../src/core/domain/successor-shift';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const monThu = createWorkCalendar({ weekdays: [1, 2, 3, 4] });
const task = (id: string, start: string | null, end: string | null, extra: Partial<ShiftTask> = {}): ShiftTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...extra });
const l = (pred: string, succ: string): ShiftLink => ({ pred, succ });
const value = (v: number): ImpactValue => ({ kind: 'value', value: v });
const report = (a: Partial<ReportInput> & Pick<ReportInput, 'tasks'>) => planChangeReport({ approved: true, delay: value(3), affected: ['A'], links: [], calendar: week, ...a });

describe('report d’une demande approuvée au planning', () => {
  it('élément concerné repoussé de l’impact en jours de travail, puis son successeur juste assez ; le suivant déjà assez loin ne bouge pas', () => {
    // A 13-17 + 3 j : début 13 → 16 (je), fin 17 → 22 (me). B (après A) 20-21 doit commencer le 23 : + 3 j → 23-24.
    // C (après B) 27-28 : B finit le ve 24, C commence le lu 27 : écart 0, il ne bouge pas.
    const r = report({ tasks: [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-20', '2031-10-21'), task('C', '2031-10-27', '2031-10-28')], links: [l('A', 'B'), l('B', 'C')] });
    expect(r).toEqual({
      status: 'ok',
      days: 3,
      steps: [
        { id: 'A', days: 3, start: '2031-10-16', end: '2031-10-22', mention: null, direct: true },
        { id: 'B', days: 3, start: '2031-10-23', end: '2031-10-24', mention: null, direct: false },
      ],
      kept: [],
    });
  });

  it('deux éléments concernés et un successeur commun : le plus grand repoussement l’emporte', () => {
    // Impact 1. A 13-17 → 14-20 ; B 13-20 → 14-21. D (après A et après B) 20-21 : depuis A, début ≥ 21 → + 1 ; depuis B, début ≥ 22 → + 2.
    // Le plus grand : D 22-23.
    const r = report({
      delay: value(1),
      affected: ['A', 'B'],
      tasks: [task('A', '2031-10-13', '2031-10-17'), task('B', '2031-10-13', '2031-10-20'), task('D', '2031-10-20', '2031-10-21')],
      links: [l('A', 'D'), l('B', 'D')],
    });
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.steps).toEqual([
      { id: 'A', days: 1, start: '2031-10-14', end: '2031-10-20', mention: null, direct: true },
      { id: 'B', days: 1, start: '2031-10-14', end: '2031-10-21', mention: null, direct: true },
      { id: 'D', days: 2, start: '2031-10-22', end: '2031-10-23', mention: null, direct: false },
    ]);
  });

  it('un élément concerné qui est aussi le successeur d’un autre : le plus grand des deux repoussements', () => {
    // Impact 1, A 13-21 (lu-ma) → 14-22 ; B 20-24 : depuis A, début ≥ 23 → + 3 (21, 22, 23) → 23-29 ; seul, + 1. Le plus grand : 3, toujours concerné.
    const r = report({ delay: value(1), affected: ['A', 'B'], tasks: [task('A', '2031-10-13', '2031-10-21'), task('B', '2031-10-20', '2031-10-24')], links: [l('A', 'B')] });
    expect(r.status === 'ok' && r.steps).toEqual([
      { id: 'A', days: 1, start: '2031-10-14', end: '2031-10-22', mention: null, direct: true },
      { id: 'B', days: 3, start: '2031-10-23', end: '2031-10-29', mention: null, direct: true },
    ]);
  });

  it('calendrier de la personne en charge (lundi à jeudi) et sa mention ; jalon repoussé d’un bloc', () => {
    // P 13-16 (lu-je) + 2 j de lundi à jeudi : début 13 → 15 (me), fin 16 → 21 (ma ; le ve 17 n'est pas travaillé). Jalon J le ve 17 + 2 → me 21.
    const r = report({
      delay: value(2),
      affected: ['P', 'J'],
      tasks: [task('P', '2031-10-13', '2031-10-16', { calendar: monThu, mention: 'jours de l’équipe : jours de Paule non lus' }), task('J', '2031-10-17', '2031-10-17', { milestone: true })],
    });
    expect(r.status === 'ok' && r.steps).toEqual([
      { id: 'P', days: 2, start: '2031-10-15', end: '2031-10-21', mention: 'jours de l’équipe : jours de Paule non lus', direct: true },
      { id: 'J', days: 2, start: '2031-10-21', end: '2031-10-21', mention: null, direct: true },
    ]);
  });

  it('jamais déplacés, et dits : concerné terminé, annulé, sans dates, hors de la liste, absent du projet ; successeur terminé', () => {
    const r = planChangeReport({
      approved: true,
      delay: value(2),
      affected: ['T', 'X', 'N', 'U', 'O', 'A', 'A'],
      tasks: [
        task('T', '2031-10-13', '2031-10-14', { category: 'done' }),
        task('X', '2031-10-13', '2031-10-14', { category: 'cancelled' }),
        task('N', null, null),
        task('A', '2031-10-13', '2031-10-14'),
        task('S', '2031-10-15', '2031-10-16', { category: 'done' }),
      ],
      links: [l('A', 'S')],
      calendar: week,
      projectItemIds: new Set(['T', 'X', 'N', 'U', 'A', 'S']),
    });
    expect(r).toEqual({
      status: 'ok',
      days: 2,
      steps: [{ id: 'A', days: 2, start: '2031-10-15', end: '2031-10-16', mention: null, direct: true }],
      kept: [
        { id: 'T', reason: 'done' },
        { id: 'X', reason: 'cancelled' },
        { id: 'N', reason: 'no_dates' },
        { id: 'U', reason: 'outside_view' },
        // Corrigé avec planning-15 : un lien « concerne » ne sort jamais du projet ; un élément concerné absent est supprimé, pas « dans un autre projet ».
        { id: 'O', reason: 'absent' },
        { id: 'S', reason: 'done' },
      ],
    });
  });

  it('rien ne bouge, et le statut le dit : non approuvée, impact nul, négatif, décimal, vide, non réglé, aucun élément concerné, jours non lus', () => {
    const tasks = [task('A', '2031-10-13', '2031-10-14')];
    expect(report({ tasks, approved: false })).toEqual({ status: 'not_approved' });
    expect(report({ tasks, delay: value(0) })).toEqual({ status: 'zero' });
    expect(report({ tasks, delay: value(-4) })).toEqual({ status: 'negative' });
    expect(report({ tasks, delay: value(1.5) })).toEqual({ status: 'not_integer' });
    expect(report({ tasks, delay: { kind: 'empty' } })).toEqual({ status: 'unrated' });
    expect(report({ tasks, delay: { kind: 'unset' } })).toEqual({ status: 'unset' });
    expect(report({ tasks, affected: [] })).toEqual({ status: 'no_affected' });
    expect(report({ tasks, calendar: null })).toEqual({ status: 'no_calendar' });
    expect(reportDays(true, value(7))).toEqual({ ok: true, days: 7 });
  });

  it('dépendances en boucle atteintes : refus, aucun plan', () => {
    const r = report({ tasks: [task('A', '2031-10-13', '2031-10-14'), task('B', '2031-10-15', '2031-10-16'), task('C', '2031-10-17', '2031-10-20')], links: [l('A', 'B'), l('B', 'C'), l('C', 'B')] });
    expect(r).toEqual({ status: 'cycle', ids: ['B', 'C'] });
  });

  it('borne de 200 éléments repoussés sur le total du report : deux chaînes de 100 successeurs chacune → 202, aucun plan', () => {
    expect(REPORT_MAX).toBe(200);
    const tasks: ShiftTask[] = [task('A', '2031-10-13', '2031-10-13'), task('B', '2031-10-13', '2031-10-13')];
    const links: ShiftLink[] = [];
    for (const head of ['A', 'B']) {
      let prev = head;
      for (let i = 0; i < 100; i += 1) {
        // Chaque successeur commence le jour de la fin de son prédécesseur repoussé : il est repoussé à son tour.
        const id = `${head}${i}`;
        tasks.push(task(id, '2031-10-14', '2031-10-14'));
        links.push(l(prev, id));
        prev = id;
      }
    }
    const each = report({ delay: value(1), affected: ['A'], tasks, links });
    expect(each.status === 'ok' && each.steps.length).toBe(101);
    expect(report({ delay: value(1), affected: ['A', 'B'], tasks, links })).toEqual({ status: 'too_many', max: 200 });
  });
});
