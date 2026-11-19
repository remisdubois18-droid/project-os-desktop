/**
 * GANTT-LIENS (D-258) — chemin critique et marges avec les quatre types de lien et le décalage (`critical-path.ts`, règles de `link-timing.ts`). Rouges
 * d'abord.
 *
 * Toutes les valeurs attendues sont comptées **à la main** (jamais recalculées par la fonction essayée), sur le calendrier lundi à vendredi depuis le
 * lundi 13 octobre 2031 sauf mention. Numéros de jours de travail : 13→1, 14→2, 15→3, 16→4, 17→5, 20→6, 21→7, 22→8, 23→9, 24→10, 27→11, 28→12.
 * Rappel des règles (`link-timing.ts`) : Pv = le bout de P décalé de d jours de travail du calendrier du lien ; écart soir → matin
 * `workdayGap(Pv, veille(début de S))`, même moment `workdayGap(Pv, bout de S)`, matin → soir `workdayGap(veille(Pv), fin de S)`.
 */
import { describe, expect, it } from 'vitest';
import { criticalPath, type CriticalPathResult, type ScheduledTask } from '../../src/core/domain/critical-path';
import type { DependencyType } from '../../src/core/contracts/entities';
import { createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const t = (id: string, start: string, end: string, milestone = false, calendar?: WorkCalendar) => ({ id, start, end, milestone, ...(calendar ? { calendar } : {}) });
const l = (pred: string, succ: string, type?: DependencyType, lag?: number) => ({ pred, succ, ...(type ? { type } : {}), ...(lag !== undefined ? { lag } : {}) });

function byId(r: CriticalPathResult, id: string): ScheduledTask {
  const found = r.tasks.find((x) => x.id === id);
  if (!found) throw new Error(`tâche ${id} absente du résultat`);
  return found;
}

describe('début → début', () => {
  it('décalage + 2 : B peut commencer 2 jours de travail après le début de A ; un jour d’avance donne 1 jour de marge', () => {
    // A 13-17 ; B 16-22 (16, 17, 20, 21, 22 : 5 jours). Pv = 13 + 2 jours de travail = 15. Écart = ]15, 16] = 1.
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-16', '2031-10-22')], links: [l('A', 'B', 'ss', 2)] });
    expect(r.finish).toBe('2031-10-22');
    expect(byId(r, 'B')).toMatchObject({ duration: 5, lateStart: '2031-10-16', lateFinish: '2031-10-22', totalFloat: 0, critical: true });
    // Passage arrière : début au plus tard de A ≤ 16 − 2 jours de travail = 14 ; fin au plus tard = 14 + 4 jours de travail = 20.
    expect(byId(r, 'A')).toEqual({ id: 'A', duration: 5, earlyStart: '2031-10-13', earlyFinish: '2031-10-17', lateStart: '2031-10-14', lateFinish: '2031-10-20', totalFloat: 1, freeFloat: 1, critical: false });
    expect(r.lateLinks).toEqual([]);
  });

  it('B commence le même jour que A sans décalage : aucun écart, chaîne critique', () => {
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-13', '2031-10-17')], links: [l('A', 'B', 'ss')] });
    expect(byId(r, 'A')).toMatchObject({ lateStart: '2031-10-13', lateFinish: '2031-10-17', totalFloat: 0, freeFloat: 0, critical: true });
    expect(r.lateLinks).toEqual([]);
  });
});

describe('fin → fin', () => {
  it('décalage + 1 : B finit au plus tôt 1 jour de travail après A ; un jour de plus donne 1 jour de marge', () => {
    // A 13-17 ; B 15-21. Pv = 17 + 1 = 20 (lundi). Écart = ]20, 21] = 1.
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-15', '2031-10-21')], links: [l('A', 'B', 'ff', 1)] });
    expect(r.finish).toBe('2031-10-21');
    // Fin au plus tard de A ≤ 21 − 1 jour de travail = 20 ; début au plus tard = 20 − 4 = 14.
    expect(byId(r, 'A')).toMatchObject({ lateStart: '2031-10-14', lateFinish: '2031-10-20', totalFloat: 1, freeFloat: 1, critical: false });
    expect(byId(r, 'B')).toMatchObject({ totalFloat: 0, critical: true });
  });

  it('retard : B finit avant la fin de A, compté sur le lien typé', () => {
    // A 13-17 ; B 13-16. Pv = 17. Écart = workdayGap(17, 16) = −1.
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-13', '2031-10-16')], links: [l('A', 'B', 'ff')] });
    expect(r.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 1, type: 'ff' }]);
    expect(byId(r, 'A').freeFloat).toBe(-1);
  });
});

describe('début → fin', () => {
  it('B peut finir la veille du début de A (même instant) : écart nul ; un jour plus tôt : retard d’un jour', () => {
    // A 20-24 ; B 13-17. Pv = 20 ; écart = workdayGap(veille(20) = 19, 17) = −]17, 19] = 0 (samedi, dimanche).
    const ok = criticalPath({ calendar: week, tasks: [t('A', '2031-10-20', '2031-10-24'), t('B', '2031-10-13', '2031-10-17')], links: [l('A', 'B', 'sf')] });
    expect(ok.lateLinks).toEqual([]);
    // Passage arrière : début au plus tard de A ≤ lendemain(fin au plus tard de B = 24) = 25 → 24 ; fin = 24 + 4 = 30 ; bornée par la fin du projet (24).
    expect(byId(ok, 'A')).toMatchObject({ lateStart: '2031-10-20', lateFinish: '2031-10-24', totalFloat: 0, freeFloat: 0, critical: true });
    // B n'a pas de successeur : jusqu'à la fin du projet (24), 5 jours.
    expect(byId(ok, 'B')).toMatchObject({ totalFloat: 5, freeFloat: 5 });
    // B finit jeudi 16 : écart = −]16, 19] = −1.
    const late = criticalPath({ calendar: week, tasks: [t('A', '2031-10-20', '2031-10-24'), t('B', '2031-10-13', '2031-10-16')], links: [l('A', 'B', 'sf')] });
    expect(late.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 1, type: 'sf' }]);
  });
});

describe('fin → début avec décalage', () => {
  it('décalage positif : attente de 2 jours de travail', () => {
    // A 13-15 ; B 20-22. Pv = 15 + 2 = 17 ; écart = ]17, 19] = 0.
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-15'), t('B', '2031-10-20', '2031-10-22')], links: [l('A', 'B', 'fs', 2)] });
    expect(r.lateLinks).toEqual([]);
    // Fin au plus tard de A ≤ veille(20) = 19 → dernier jour de travail 17 → − 2 = 15.
    expect(byId(r, 'A')).toMatchObject({ lateStart: '2031-10-13', lateFinish: '2031-10-15', totalFloat: 0, freeFloat: 0, critical: true });
    // Sans le décalage (BAO-3), A aurait 2 jours de marge.
    const plain = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-15'), t('B', '2031-10-20', '2031-10-22')], links: [l('A', 'B')] });
    expect(byId(plain, 'A')).toMatchObject({ totalFloat: 2, freeFloat: 2 });
  });

  it('décalage négatif : chevauchement de 2 jours permis (le même plan sans décalage est en retard de 2 jours)', () => {
    // A 13-17 ; B 16-20. Pv = 17 − 2 = 15 ; écart = ]15, 15] = 0.
    const r = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-16', '2031-10-20')], links: [l('A', 'B', 'fs', -2)] });
    expect(r.lateLinks).toEqual([]);
    // Fin au plus tard de A ≤ veille(16) = 15 → + 2 = 17.
    expect(byId(r, 'A')).toMatchObject({ lateStart: '2031-10-13', lateFinish: '2031-10-17', totalFloat: 0, freeFloat: 0, critical: true });
    const plain = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-16', '2031-10-20')], links: [l('A', 'B')] });
    expect(plain.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 2 }]);
  });

  it('week-end et jour fermé dans le décalage ; retard d’un jour avec un décalage trop grand', () => {
    // Fermé le mercredi 22. Pv = 17 + 2 = 21 (20, 21) ; B le jeudi 23 : écart = ]21, 22] = 0 (le 22 est fermé).
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2031-10-22', to: '2031-10-22' }] });
    const r = criticalPath({ calendar: cal, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-23', '2031-10-24')], links: [l('A', 'B', 'fs', 2)] });
    expect(r.lateLinks).toEqual([]);
    // Fin au plus tard de A ≤ veille(23) = 22 → dernier jour de travail 21 → − 2 = 17.
    expect(byId(r, 'A')).toMatchObject({ lateFinish: '2031-10-17', totalFloat: 0, critical: true });
    // Décalage 3 : Pv = 23 (20, 21, 23) ; écart = workdayGap(23, 22) = −1.
    const late = criticalPath({ calendar: cal, tasks: [t('A', '2031-10-13', '2031-10-17'), t('B', '2031-10-23', '2031-10-24')], links: [l('A', 'B', 'fs', 3)] });
    expect(late.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 1, lag: 3 }]);
  });
});

describe('jalon', () => {
  it('un jalon est au soir de sa date : début → début depuis un jalon = fin → début ; fin → fin vers un jalon le même jour : écart nul', () => {
    // Jalon M le mercredi 15 ; B commence jeudi 16 (début → début) : écart = workdayGap(15, veille(16) = 15) = 0.
    const r = criticalPath({ calendar: week, tasks: [t('M', '2031-10-15', '2031-10-15', true), t('B', '2031-10-16', '2031-10-17')], links: [l('M', 'B', 'ss')] });
    expect(r.lateLinks).toEqual([]);
    expect(byId(r, 'M')).toMatchObject({ duration: 0, lateStart: '2031-10-15', lateFinish: '2031-10-15', totalFloat: 0, freeFloat: 0, critical: true });
    // B commence le mercredi 15 : écart = workdayGap(15, 14) = −1.
    const late = criticalPath({ calendar: week, tasks: [t('M', '2031-10-15', '2031-10-15', true), t('B', '2031-10-15', '2031-10-17')], links: [l('M', 'B', 'ss')] });
    expect(late.lateLinks).toEqual([{ pred: 'M', succ: 'B', days: 1, type: 'ss' }]);
    // A 13-17, jalon N vendredi 17 (fin → fin) : écart = workdayGap(17, 17) = 0 ; décalage + 1 : N au lundi 20, écart 0.
    const ff = criticalPath({ calendar: week, tasks: [t('A', '2031-10-13', '2031-10-17'), t('N', '2031-10-20', '2031-10-20', true)], links: [l('A', 'N', 'ff', 1)] });
    expect(ff.lateLinks).toEqual([]);
    expect(byId(ff, 'A')).toMatchObject({ lateFinish: '2031-10-17', totalFloat: 0, critical: true });
  });
});

describe('deux calendriers de personnes', () => {
  it('le décalage se compte sur les jours de la personne du successeur', () => {
    // Paule (A) : lundi à jeudi ; Quentin (B) : mardi à vendredi. A 13-16 ; début → début + 4.
    // Sur les jours de Quentin : 14, 15, 16, 17 → Pv = 17 ; B commence vendredi 17 : écart 0.
    // (Sur ceux de Paule : 14, 15, 16, 20 → Pv = 20, ce qui ferait un retard.)
    const paule = createWorkCalendar({ weekdays: [1, 2, 3, 4] });
    const quentin = createWorkCalendar({ weekdays: [2, 3, 4, 5] });
    const r = criticalPath({
      calendar: week,
      tasks: [t('A', '2031-10-13', '2031-10-16', false, paule), t('B', '2031-10-17', '2031-10-22', false, quentin)],
      links: [l('A', 'B', 'ss', 4)],
    });
    expect(r.lateLinks).toEqual([]);
    expect(byId(r, 'A').freeFloat).toBe(0);
    // B commence jeudi 16 : retard d'un jour de Quentin (]16, 17] = 1).
    const late = criticalPath({
      calendar: week,
      tasks: [t('A', '2031-10-13', '2031-10-16', false, paule), t('B', '2031-10-16', '2031-10-22', false, quentin)],
      links: [l('A', 'B', 'ss', 4)],
    });
    expect(late.lateLinks).toEqual([{ pred: 'A', succ: 'B', days: 1, type: 'ss', lag: 4 }]);
  });
});

describe('bornes de 2000 à 2999', () => {
  const all = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] });

  it('bout décalé de P après 2999 : écart inconnu, lien listé, aucun retard inventé, aucune exception', () => {
    // A finit le 29 décembre 2999 ; + 5 jours sort de 2999.
    let r: CriticalPathResult | null = null;
    expect(() => {
      r = criticalPath({ calendar: all, tasks: [t('A', '2999-12-27', '2999-12-29'), t('B', '2999-12-30', '2999-12-31')], links: [l('A', 'B', 'fs', 5)] });
    }).not.toThrow();
    const res = r as unknown as CriticalPathResult;
    expect(res.outOfRangeLinks).toEqual([{ pred: 'A', succ: 'B' }]);
    expect(res.lateLinks).toEqual([]);
  });

  it('borne au plus tard avant 2000 : dates au plus tard nulles, aucune exception', () => {
    // Tous les jours travaillés. B 1er-2 janvier 2000, A 3-4 ; fin du projet le 4. B : fin au plus tard 4, début au plus tard 3.
    // A (fin → début + 3 vers B) : borne = veille(3) = 2, puis − 3 jours de travail : 1er janvier, puis avant 2000 → nulle.
    let r: CriticalPathResult | null = null;
    expect(() => {
      r = criticalPath({ calendar: all, tasks: [t('A', '2000-01-03', '2000-01-04'), t('B', '2000-01-01', '2000-01-02')], links: [l('A', 'B', 'fs', 3)] });
    }).not.toThrow();
    const res = r as unknown as CriticalPathResult;
    expect(byId(res, 'A')).toMatchObject({ lateFinish: null, lateStart: null });
    expect(byId(res, 'B')).toMatchObject({ lateStart: '2000-01-03', lateFinish: '2000-01-04' });
  });
});
