/**
 * Avancement réel (D-333 ; UC-16, UC-19 ; suite de D-323 et D-329), noyau : règles de saisie (`actual-progress.ts`) et recalcul qui respecte le réel
 * (`reschedule.ts`), comme le suivi de Microsoft Project.
 *
 * Valeurs comptées à la main, jamais recalculées par la fonction essayée. Calendrier lundi à vendredi ; janvier 2027 : lundi 4, 11, 18, 25.
 */
import { describe, expect, it } from 'vitest';
import {
  checkProgress,
  END_BEFORE_START_MESSAGE,
  END_NOT_FULL_MESSAGE,
  END_WITHOUT_START_MESSAGE,
  FULL_WITHOUT_END_MESSAGE,
  FUTURE_MESSAGE,
  isEmptyProgress,
  PERCENT_RANGE_MESSAGE,
  PERCENT_WITHOUT_START_MESSAGE,
  RANGE_MESSAGE,
  progressOf,
  rollupPercent,
  suggestProgress,
} from '../../src/core/domain/actual-progress';
import { reschedule, type RescheduleLink, type RescheduleTask } from '../../src/core/domain/reschedule';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const TODAY = '2027-01-20';

describe('règles de saisie (checkProgress)', () => {
  const ok = (percentComplete: number, actualStart: string | null, actualEnd: string | null) => checkProgress({ percentComplete, actualStart, actualEnd }, TODAY);
  it('valeurs permises : rien, commencée à 0 %, avancée, finie', () => {
    expect(ok(0, null, null)).toEqual({ ok: true });
    expect(ok(0, '2027-01-04', null)).toEqual({ ok: true });
    expect(ok(40, '2027-01-04', null)).toEqual({ ok: true });
    expect(ok(100, '2027-01-04', '2027-01-08')).toEqual({ ok: true });
    expect(ok(100, '2027-01-20', '2027-01-20')).toEqual({ ok: true });
  });
  it('refus, chacun au champ visé, jamais corrigé', () => {
    expect(ok(101, null, null)).toEqual({ ok: false, field: 'percentComplete', message: PERCENT_RANGE_MESSAGE });
    expect(ok(-1, null, null)).toMatchObject({ ok: false, field: 'percentComplete' });
    expect(ok(12.5, '2027-01-04', null)).toMatchObject({ ok: false, field: 'percentComplete' });
    expect(ok(100, null, '2027-01-08')).toEqual({ ok: false, field: 'actualStart', message: END_WITHOUT_START_MESSAGE });
    expect(ok(100, '2027-01-08', '2027-01-07')).toEqual({ ok: false, field: 'actualEnd', message: END_BEFORE_START_MESSAGE });
    expect(ok(60, '2027-01-04', '2027-01-08')).toEqual({ ok: false, field: 'percentComplete', message: END_NOT_FULL_MESSAGE });
    expect(ok(100, '2027-01-04', null)).toEqual({ ok: false, field: 'actualEnd', message: FULL_WITHOUT_END_MESSAGE });
    expect(ok(30, null, null)).toEqual({ ok: false, field: 'actualStart', message: PERCENT_WITHOUT_START_MESSAGE });
    expect(ok(0, '2027-01-21', null)).toEqual({ ok: false, field: 'actualStart', message: FUTURE_MESSAGE });
    expect(ok(100, '2027-01-04', '2027-01-21')).toEqual({ ok: false, field: 'actualEnd', message: FUTURE_MESSAGE });
    expect(ok(0, '2027-02-30', null)).toMatchObject({ ok: false, field: 'actualStart' });
    // Relecture D-333 : bornes du calcul des jours de travail.
    expect(ok(10, '1999-12-27', null)).toEqual({ ok: false, field: 'actualStart', message: RANGE_MESSAGE });
  });
  it('lecture d’un élément : champs absents = rien de saisi', () => {
    expect(progressOf({})).toEqual({ percentComplete: 0, actualStart: null, actualEnd: null });
    expect(isEmptyProgress(progressOf({}))).toBe(true);
    expect(progressOf({ percentComplete: 40, actualStart: '2027-01-04' })).toEqual({ percentComplete: 40, actualStart: '2027-01-04', actualEnd: null });
  });
});

describe('valeurs proposées comme Microsoft Project (suggestProgress)', () => {
  const planned = { start: '2027-01-04', end: '2027-01-08' };
  it('au-dessus de 0 % : début prévu ; à 100 % : fin prévue ; une fin réelle met 100 %', () => {
    expect(suggestProgress({ percentComplete: 50, actualStart: null, actualEnd: null }, planned, TODAY)).toEqual({ percentComplete: 50, actualStart: '2027-01-04', actualEnd: null });
    expect(suggestProgress({ percentComplete: 100, actualStart: null, actualEnd: null }, planned, TODAY)).toEqual({ percentComplete: 100, actualStart: '2027-01-04', actualEnd: '2027-01-08' });
    expect(suggestProgress({ percentComplete: 0, actualStart: '2027-01-05', actualEnd: '2027-01-07' }, planned, TODAY)).toEqual({ percentComplete: 100, actualStart: '2027-01-05', actualEnd: '2027-01-07' });
  });
  it('jamais après aujourd’hui, jamais une fin avant le début réel, jamais une valeur saisie remplacée', () => {
    expect(suggestProgress({ percentComplete: 100, actualStart: null, actualEnd: null }, { start: '2027-01-18', end: '2027-01-29' }, TODAY)).toEqual({
      percentComplete: 100,
      actualStart: '2027-01-18',
      actualEnd: TODAY,
    });
    expect(suggestProgress({ percentComplete: 100, actualStart: '2027-01-12', actualEnd: null }, planned, TODAY).actualEnd).toBe('2027-01-12');
    expect(suggestProgress({ percentComplete: 20, actualStart: '2027-01-06', actualEnd: null }, planned, TODAY).actualStart).toBe('2027-01-06');
    expect(suggestProgress({ percentComplete: 0, actualStart: null, actualEnd: null }, planned, TODAY)).toEqual({ percentComplete: 0, actualStart: null, actualEnd: null });
    // Un pourcentage tapé n'est jamais remplacé par 100 : la règle le refuse au bon champ (relecture D-333).
    expect(suggestProgress({ percentComplete: 50, actualStart: '2027-01-04', actualEnd: '2027-01-08' }, planned, TODAY).percentComplete).toBe(50);
  });
});

describe('pourcentage d’une tâche parente (rollupPercent)', () => {
  it('pondéré par la durée : 10 j à 50 % et 5 j à 100 % → 67 %', () => {
    expect(rollupPercent([{ percentComplete: 50, duration: 10 }, { percentComplete: 100, duration: 5 }])).toBe(67);
  });
  it('un jalon (0 jour) ne compte pas ; aucune durée : null', () => {
    expect(rollupPercent([{ percentComplete: 100, duration: 0 }, { percentComplete: 0, duration: 4 }])).toBe(0);
    expect(rollupPercent([{ percentComplete: 100, duration: 0 }])).toBeNull();
    expect(rollupPercent([])).toBeNull();
  });
});

const task = (id: string, start: string, end: string, extra: Partial<RescheduleTask> = {}): RescheduleTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...extra });
const fs = (pred: string, succ: string): RescheduleLink => ({ pred, succ });
const asap = (tasks: RescheduleTask[], links: RescheduleLink[]) => {
  const first = tasks.map((t) => t.start!).sort()[0]!;
  return reschedule({ tasks, links, calendar: week, projectStart: first });
};
/** Mode « seulement repousser » : la date écrite de chaque tâche est son début au plus tôt (comme la vue). */
const push = (tasks: RescheduleTask[], links: RescheduleLink[]) =>
  reschedule({ tasks: tasks.map((t) => ({ ...t, notBefore: t.milestone ? t.end : t.start })), links, calendar: week });
const okPlan = (p: ReturnType<typeof reschedule>) => {
  if (p.status !== 'ok') throw new Error(`plan ${p.status}`);
  return p;
};
const moved = (p: ReturnType<typeof reschedule>) => Object.fromEntries(okPlan(p).moves.map((m) => [m.id, [m.start, m.end, m.days, m.actual === true]]));

describe('recalcul qui respecte le réel (reschedule)', () => {
  it('A finie plus tôt (lundi 4 → mercredi 6) : A alignée sur le réel ; B, dès que possible, part du jeudi 7 avec ses 5 jours', () => {
    const p = asap([task('A', '2027-01-04', '2027-01-08', { actualStart: '2027-01-04', actualEnd: '2027-01-06', category: 'done' }), task('B', '2027-01-11', '2027-01-15')], [fs('A', 'B')]);
    expect(moved(p)).toEqual({ A: ['2027-01-04', '2027-01-06', 0, true], B: ['2027-01-07', '2027-01-13', -2, false] });
    expect(okPlan(p).fixed).toEqual([]);
    expect(okPlan(p).finishAfter).toBe('2027-01-13');
  });

  it('seulement repousser : B, déjà assez loin, ne bouge pas ; A est alignée sur le réel quand même', () => {
    const p = push([task('A', '2027-01-04', '2027-01-08', { actualStart: '2027-01-04', actualEnd: '2027-01-06' }), task('B', '2027-01-11', '2027-01-15')], [fs('A', 'B')]);
    expect(moved(p)).toEqual({ A: ['2027-01-04', '2027-01-06', 0, true] });
  });

  it('A commencée en retard (mercredi 6, 40 %, sans fin) : 5 jours depuis le réel → mardi 12 ; B repoussée au mercredi 13', () => {
    const p = push([task('A', '2027-01-04', '2027-01-08', { actualStart: '2027-01-06', category: 'active' }), task('B', '2027-01-11', '2027-01-15')], [fs('A', 'B')]);
    expect(moved(p)).toEqual({ A: ['2027-01-06', '2027-01-12', 2, true], B: ['2027-01-13', '2027-01-19', 2, false] });
  });

  it('seulement repousser : une tâche commencée plus tôt que prévu est avancée sur son réel (la date écrite ne la retient pas)', () => {
    const p = push([task('A', '2027-01-11', '2027-01-15', { actualStart: '2027-01-07', actualEnd: '2027-01-12' })], []);
    expect(moved(p)).toEqual({ A: ['2027-01-07', '2027-01-12', -2, true] });
    expect(okPlan(p).fixed).toEqual([]);
  });

  it('un lien qui voudrait repousser une tâche commencée ne la déplace pas : elle est dite (réel, 4 jours de travail manquants)', () => {
    const p = asap([task('A', '2027-01-04', '2027-01-08'), task('B', '2027-01-11', '2027-01-15', { actualStart: '2027-01-05' })], [fs('A', 'B')]);
    // B garde ses 5 jours depuis le mardi 5 : 5, 6, 7, 8, 11 ; elle devrait commencer le lundi 11 (6, 7, 8, 11 : 4 jours plus tard).
    expect(moved(p)).toEqual({ B: ['2027-01-05', '2027-01-11', -4, true] });
    expect(okPlan(p).fixed).toEqual([{ id: 'B', reason: 'actual', days: 4 }]);
  });

  it('début réel un samedi : gardé tel quel, la fin compte les jours de travail qui suivent', () => {
    const p = push([task('A', '2027-01-11', '2027-01-12', { actualStart: '2027-01-09' })], []);
    // Écart compté comme partout (`workdayGap`, ]samedi 9, lundi 11]) : un jour de travail plus tôt.
    expect(moved(p)).toEqual({ A: ['2027-01-09', '2027-01-12', -1, true] });
  });

  it('jalon fini au réel après sa date : placé à sa fin réelle, son successeur le suit', () => {
    const p = push(
      [task('M', '2027-01-08', '2027-01-08', { milestone: true, actualStart: '2027-01-12', actualEnd: '2027-01-12' }), task('C', '2027-01-11', '2027-01-11')],
      [fs('M', 'C')],
    );
    // Jalon le mardi 12 (fin de journée) → C le mercredi 13.
    expect(moved(p)).toEqual({ M: ['2027-01-12', '2027-01-12', 2, true], C: ['2027-01-13', '2027-01-13', 2, false] });
  });

  it('dates non modifiables (locked) : la tâche n’est pas écrite, mais ses successeurs partent de son réel', () => {
    const p = push([task('A', '2027-01-04', '2027-01-08', { locked: true, actualStart: '2027-01-04', actualEnd: '2027-01-12' }), task('B', '2027-01-11', '2027-01-15')], [fs('A', 'B')]);
    expect(moved(p)).toEqual({ B: ['2027-01-13', '2027-01-19', 2, false] });
    // Dite dans la proposition : la cause du déplacement de B est visible (relecture D-333).
    expect(okPlan(p).fixed).toEqual([{ id: 'A', reason: 'locked', days: 0 }]);
  });

  it('tâche parente avec un réel resté d’avant : jamais déplacée (sa barre suit ses sous-tâches)', () => {
    const p = push([task('P', '2027-01-11', '2027-01-15', { hasChildren: true, actualStart: '2027-01-04' }), task('P1', '2027-01-11', '2027-01-15', { parentId: 'P' })], []);
    expect(moved(p)).toEqual({});
  });

  it('date réelle hors de 2000 à 2999 : ignorée, jamais d’exception', () => {
    expect(() => push([task('A', '2027-01-04', '2027-01-08', { actualStart: '1999-12-27' })], [])).not.toThrow();
    expect(moved(push([task('A', '2027-01-04', '2027-01-08', { actualStart: '1999-12-27' })], []))).toEqual({});
  });

  it('réel identique aux dates écrites : rien à déplacer ; tâche annulée : hors du calcul même avec un réel', () => {
    expect(moved(push([task('A', '2027-01-04', '2027-01-08', { actualStart: '2027-01-04', actualEnd: '2027-01-08' })], []))).toEqual({});
    expect(moved(push([task('A', '2027-01-04', '2027-01-08', { category: 'cancelled', actualStart: '2027-01-06' })], []))).toEqual({});
  });

  it('sous-tâche finie au réel : la barre du parent suit, le successeur du parent aussi', () => {
    const p = push(
      [
        task('P', '2027-01-04', '2027-01-08', { hasChildren: true }),
        task('P1', '2027-01-04', '2027-01-08', { parentId: 'P', actualStart: '2027-01-04', actualEnd: '2027-01-13' }),
        task('S', '2027-01-11', '2027-01-12'),
      ],
      [fs('P', 'S')],
    );
    expect(moved(p)).toEqual({ P1: ['2027-01-04', '2027-01-13', 0, true], S: ['2027-01-14', '2027-01-15', 3, false] });
  });
});
