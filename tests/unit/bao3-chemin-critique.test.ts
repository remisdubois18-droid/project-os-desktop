/**
 * BAO-3 — chemin critique et marges en jours de travail (`src/core/domain/critical-path.ts`, fonction pure). Rouges d'abord.
 *
 * Règle essayée (proposition de BAO-3, écrite au guide) : **aucune date n'est déplacée**. Le « plus tôt » d'une tâche est sa période prévue ; le « plus tard »
 * vient d'un passage arrière sur les liens fin → début, borné par la fin prévue la plus tardive. Marge totale = jours de travail entre la fin prévue et la fin
 * au plus tard ; marge libre = jours de travail avant le successeur le plus proche (ou avant la fin du projet). Une marge négative dit un retard sur une
 * dépendance. Un jalon dure 0 jour, à la fin de sa journée.
 *
 * Toutes les valeurs attendues sont comptées **à la main** sur le calendrier posé (lundi 13 octobre 2031 ; lundi à vendredi sauf mention), jamais
 * recalculées par la fonction essayée. Numéros de jours de travail depuis le lundi 13 : 13→1, 14→2, 15→3, 16→4, 17→5, 20→6, 21→7, 22→8, 23→9, 24→10,
 * 27→11, 28→12, 29→13.
 */
import { describe, expect, it } from 'vitest';
import { criticalPath, type CriticalPathResult, type ScheduledTask } from '../../src/core/domain/critical-path';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const t = (id: string, start: string | null, end: string | null, milestone = false) => ({ id, start, end, milestone });
const l = (pred: string, succ: string, external = false) => ({ pred, succ, ...(external ? { external: true } : {}) });

function byId(r: CriticalPathResult, id: string): ScheduledTask {
  const found = r.tasks.find((x) => x.id === id);
  if (!found) throw new Error(`tâche ${id} absente du résultat`);
  return found;
}

describe('chemin critique et marges (jours de travail, dates jamais déplacées)', () => {
  it('chaîne simple : trois tâches bout à bout, toutes critiques, marges nulles', () => {
    const r = criticalPath({
      calendar: week,
      tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-20', '2031-10-24'), t('C', '2031-10-27', '2031-10-29')],
      links: [l('A', 'B'), l('B', 'C')],
    });
    expect(r.status).toBe('ok');
    expect(r.finish).toBe('2031-10-29');
    expect(byId(r, 'A')).toEqual({ id: 'A', duration: 5, earlyStart: '2031-10-13', earlyFinish: '2031-10-17', lateStart: '2031-10-13', lateFinish: '2031-10-17', totalFloat: 0, freeFloat: 0, critical: true });
    expect(byId(r, 'B')).toMatchObject({ duration: 5, lateStart: '2031-10-20', lateFinish: '2031-10-24', totalFloat: 0, freeFloat: 0, critical: true });
    expect(byId(r, 'C')).toMatchObject({ duration: 3, lateStart: '2031-10-27', lateFinish: '2031-10-29', totalFloat: 0, freeFloat: 0, critical: true });
    expect(r.lateLinks).toEqual([]);
    expect(r.excludedTasks).toEqual([]);
    expect(r.excludedLinks).toEqual([]);
  });

  it('branches parallèles : la branche courte a 3 jours de marge, la longue est critique', () => {
    // A 13-17 ; B 20-24 et C 20-21 après A ; D 27-28 après B et C. Fin du projet : jour 12 (28).
    const r = criticalPath({
      calendar: week,
      tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-20', '2031-10-24'), t('C', '2031-10-20', '2031-10-21'), t('D', '2031-10-27', '2031-10-28')],
      links: [l('A', 'B'), l('A', 'C'), l('B', 'D'), l('C', 'D')],
    });
    expect(r.finish).toBe('2031-10-28');
    // C : fin au plus tard = début au plus tard de D moins rien = jour 10 (vendredi 24) ; début au plus tard = jour 9 (jeudi 23).
    expect(byId(r, 'C')).toMatchObject({ duration: 2, lateStart: '2031-10-23', lateFinish: '2031-10-24', totalFloat: 3, freeFloat: 3, critical: false });
    expect(byId(r, 'A')).toMatchObject({ totalFloat: 0, freeFloat: 0, critical: true });
    expect(byId(r, 'B')).toMatchObject({ totalFloat: 0, freeFloat: 0, critical: true });
    expect(byId(r, 'D')).toMatchObject({ totalFloat: 0, freeFloat: 0, critical: true });
  });

  it('jalon : dure 0 jour, à la fin de sa journée ; la tâche qui le précède a la marge jusqu’à lui', () => {
    // A 13-17 (fin : jour 5) ; jalon M le vendredi 24 (jour 10) après A.
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('M', '2031-10-24', '2031-10-24', true)], links: [l('A', 'M')] });
    expect(byId(r, 'M')).toEqual({ id: 'M', duration: 0, earlyStart: '2031-10-24', earlyFinish: '2031-10-24', lateStart: '2031-10-24', lateFinish: '2031-10-24', totalFloat: 0, freeFloat: 0, critical: true });
    // A : fin au plus tard jour 10 (24), début au plus tard jour 6 (lundi 20) ; marge totale = libre = 5.
    expect(byId(r, 'A')).toMatchObject({ lateStart: '2031-10-20', lateFinish: '2031-10-24', totalFloat: 5, freeFloat: 5, critical: false });
    expect(r.finish).toBe('2031-10-24');
  });

  it('jalon suivi d’une tâche le jour de travail suivant : écart nul, chaîne critique', () => {
    const r = criticalPath({
      calendar: week,
      tasks: [t('A', '2031-10-13', '2031-10-17'), t('M', '2031-10-17', '2031-10-17', true), t('B', '2031-10-20', '2031-10-22')],
      links: [l('A', 'M'), l('M', 'B')],
    });
    expect(byId(r, 'M')).toMatchObject({ duration: 0, totalFloat: 0, freeFloat: 0, critical: true });
    expect(byId(r, 'A')).toMatchObject({ totalFloat: 0, freeFloat: 0, critical: true });
    expect(r.lateLinks).toEqual([]);
  });

  it('week-end et jour fermé au milieu : ni l’un ni l’autre ne compte comme marge', () => {
    // Fermé le mercredi 22. Depuis le jeudi 16 : 16→1, 17→2, 20→3, 21→4, 23→5, 24→6.
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2031-10-22', to: '2031-10-22' }] });
    const r = criticalPath({
      calendar: cal,
      tasks: [t('A', '2031-10-16', '2031-10-21'), t('B', '2031-10-23', '2031-10-24'), t('C', '2031-10-16', '2031-10-23')],
      links: [l('A', 'B')],
    });
    expect(byId(r, 'A')).toMatchObject({ duration: 4, totalFloat: 0, freeFloat: 0, critical: true });
    expect(byId(r, 'B')).toMatchObject({ duration: 2, totalFloat: 0, critical: true });
    // C : 5 jours de travail (16, 17, 20, 21, 23) ; fin au plus tard jour 6 (24) ; début au plus tard jour 2 (17).
    expect(byId(r, 'C')).toMatchObject({ duration: 5, lateStart: '2031-10-17', lateFinish: '2031-10-24', totalFloat: 1, freeFloat: 1, critical: false });
  });

  it('demi-journée : le vendredi matin travaillé compte 1 jour de travail', () => {
    const half = createWorkCalendar({ weeks: [[1, 2, 3, 4, { day: 5, part: 'am' }]] });
    const r = criticalPath({ calendar: half, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-20', '2031-10-20'), t('C', '2031-10-17', '2031-10-17')], links: [l('A', 'B')] });
    expect(byId(r, 'A')).toMatchObject({ duration: 5, totalFloat: 0, freeFloat: 0, critical: true });
    expect(byId(r, 'C')).toMatchObject({ duration: 1, totalFloat: 1, freeFloat: 1, lateFinish: '2031-10-20' });
  });

  it('tâche isolée : seule, elle est critique et sans marge', () => {
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-15')], links: [] });
    expect(r.finish).toBe('2031-10-15');
    expect(byId(r, 'A')).toEqual({ id: 'A', duration: 3, earlyStart: '2031-10-13', earlyFinish: '2031-10-15', lateStart: '2031-10-13', lateFinish: '2031-10-15', totalFloat: 0, freeFloat: 0, critical: true });
  });

  it('dépendance violée : le successeur commence avant la fin du prédécesseur, marge négative et retard signalé', () => {
    // A 13-17 (jours 1 à 5) ; B jeudi 16 - lundi 20 (jours 4 à 6) après A. Fin du projet : jour 6.
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-16', '2031-10-20')], links: [l('A', 'B')] });
    // A : fin au plus tard = jour 3 (mercredi 15) ; début au plus tard = jour -1, le 2e jour de travail avant le lundi 13 : jeudi 9.
    expect(byId(r, 'A')).toMatchObject({ totalFloat: -2, freeFloat: -2, lateStart: '2031-10-09', lateFinish: '2031-10-15', critical: true });
    expect(byId(r, 'B')).toMatchObject({ totalFloat: 0, critical: true });
    expect(r.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 2 }]);
    // Les dates prévues ne bougent jamais.
    expect(byId(r, 'B')).toMatchObject({ earlyStart: '2031-10-16', earlyFinish: '2031-10-20' });
  });

  it('cycle venu des données : les tâches du cycle sont écartées, le reste est calculé', () => {
    const r = criticalPath({
      calendar: week,
      tasks: [t('A', '2031-10-13', '2031-10-14'), t('B', '2031-10-15', '2031-10-16'), t('C', '2031-10-20', '2031-10-21'), t('S', '2031-10-13', '2031-10-13')],
      links: [l('A', 'B'), l('B', 'A'), l('B', 'C'), l('S', 'S')],
    });
    expect(r.status).toBe('ok');
    expect([...r.excludedTasks].sort((x, y) => x.id.localeCompare(y.id))).toEqual([
      { id: 'A', reason: 'cycle' },
      { id: 'B', reason: 'cycle' },
      { id: 'S', reason: 'cycle' },
    ]);
    expect(r.tasks.map((x) => x.id)).toEqual(['C']);
    expect(byId(r, 'C')).toMatchObject({ duration: 2, totalFloat: 0, critical: true });
    expect(r.excludedLinks).toContainEqual({ pred: 'B', succ: 'C', reason: 'excluded_end' });
  });

  it('écartés : sans dates, hors 2000 à 2999, lien vers un autre projet, lien vers un élément inconnu', () => {
    const r = criticalPath({
      calendar: week,
      tasks: [t('A', '2031-10-13', '2031-10-14'), t('N', null, null), t('X', '3001-01-01', '3001-01-02')],
      links: [l('A', 'Z', true), l('Q', 'A'), l('N', 'A')],
    });
    expect(r.excludedTasks).toEqual([
      { id: 'N', reason: 'no_dates' },
      { id: 'X', reason: 'out_of_range' },
    ]);
    expect(r.excludedLinks).toEqual([
      { pred: 'A', succ: 'Z', reason: 'other_project' },
      { pred: 'Q', succ: 'A', reason: 'unknown_end' },
      { pred: 'N', succ: 'A', reason: 'excluded_end' },
    ]);
    expect(byId(r, 'A')).toMatchObject({ totalFloat: 0, critical: true });
  });

  it('calendrier absent : aucune marge, aucun jour du calendrier en repli', () => {
    const r = criticalPath({ calendar: null, tasks: [t('A', '2031-10-13', '2031-10-17')], links: [] });
    expect(r).toEqual({ status: 'no_calendar', tasks: [], excludedTasks: [], excludedLinks: [], lateLinks: [], finish: null });
  });

  it('liens en double comptés une fois ; dates inversées remises dans l’ordre ; aucune exception', () => {
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-17', '2031-10-13'), t('B', '2031-10-20', '2031-10-20')], links: [l('A', 'B'), l('A', 'B')] });
    expect(byId(r, 'A')).toMatchObject({ duration: 5, earlyStart: '2031-10-13', earlyFinish: '2031-10-17', totalFloat: 0 });
    expect(() => criticalPath({ calendar: week, tasks: [t('A', 'n’importe quoi', '2031-02-30')], links: [] })).not.toThrow();
  });
});
