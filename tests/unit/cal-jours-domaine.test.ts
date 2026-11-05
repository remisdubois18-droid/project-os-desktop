/**
 * CAL-a — domaine pur des jours de travail (D-132 (1) et (2), D-136) : journées entières, rythme d'une semaine, jours
 * fermés, jours « travaillé quand même », compte des jours de travail qui restent, le jour même et le jour d'échéance
 * compris. Dates écrites en dur ; aucune lecture de l'horloge. Demi-journées, rythme de deux semaines, fériés : CAL-b.
 *
 * Calendrier de référence : août 2026. Lun 3, mar 4, mer 5, jeu 6, ven 7, sam 8, dim 9, lun 10, mar 11.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays } from '../../src/core/domain/dates';
import {
  MAX_DATE,
  MIN_DATE,
  addWorkdays,
  countWorkdays,
  createWorkCalendar,
  isWorkday,
  workdaysLeft,
  type WorkCalendar,
} from '../../src/core/domain/workdays';

const MON_FRI = [1, 2, 3, 4, 5] as const;
const standard: WorkCalendar = createWorkCalendar({ weekdays: MON_FRI });

describe('CAL-a — table de D-132 (1), semaine sans férié', () => {
  it('échéance le lundi 10 août 2026, lundi à vendredi', () => {
    const due = '2026-08-10';
    expect(workdaysLeft(standard, '2026-08-05', due)).toBe(4); // mer
    expect(workdaysLeft(standard, '2026-08-06', due)).toBe(3); // jeu : la règle « 3 jours » se déclenche
    expect(workdaysLeft(standard, '2026-08-07', due)).toBe(2); // ven
    expect(workdaysLeft(standard, '2026-08-08', due)).toBe(1); // sam
    expect(workdaysLeft(standard, '2026-08-09', due)).toBe(1); // dim
    expect(workdaysLeft(standard, '2026-08-10', due)).toBe(1); // le jour d'échéance compte
  });

  it('échéance le samedi 8 août 2026 (jour non travaillé)', () => {
    const due = '2026-08-08';
    expect(workdaysLeft(standard, '2026-08-05', due)).toBe(3);
    expect(workdaysLeft(standard, '2026-08-06', due)).toBe(2);
    expect(workdaysLeft(standard, '2026-08-07', due)).toBe(1);
    expect(workdaysLeft(standard, '2026-08-08', due)).toBe(0);
  });

  it('échéance dépassée : 0, jamais un nombre négatif', () => {
    expect(workdaysLeft(standard, '2026-08-11', '2026-08-10')).toBe(0);
    expect(workdaysLeft(standard, '2026-09-30', '2026-08-10')).toBe(0);
  });

  it('équipe fermée du jeudi 6 au dimanche 9, échéance le lundi 10 : mardi 4 → 3', () => {
    const closed = createWorkCalendar({ weekdays: MON_FRI, closed: [{ from: '2026-08-06', to: '2026-08-09' }] });
    const due = '2026-08-10';
    expect(workdaysLeft(closed, '2026-08-04', due)).toBe(3); // mar, mer, lun
    expect(workdaysLeft(closed, '2026-08-06', due)).toBe(1); // lun seul
    expect(workdaysLeft(closed, '2026-08-07', due)).toBe(1);
  });

  it('« N jours ou moins » : le jour de déclenchement n’est jamais sauté (jeudi fermé, N = 3)', () => {
    const closed = createWorkCalendar({ weekdays: MON_FRI, closed: [{ from: '2026-08-06', to: '2026-08-06' }] });
    // jeu 6 fermé : le compte saute de 4 (mer 5) à 2 (ven 7) ; la règle « ≤ 3 » se déclenche quand même
    expect(workdaysLeft(closed, '2026-08-05', '2026-08-10')).toBe(3);
    expect(workdaysLeft(closed, '2026-08-06', '2026-08-10')).toBe(2);
    expect(workdaysLeft(closed, '2026-08-04', '2026-08-10')).toBe(4);
  });
});

describe('CAL-a — jours fermés et « travaillé quand même »', () => {
  it('un samedi « travaillé quand même » compte, et ouvre le samedi seulement', () => {
    const cal = createWorkCalendar({ weekdays: MON_FRI, worked: ['2026-08-08'] });
    expect(isWorkday(cal, '2026-08-08')).toBe(true);
    expect(isWorkday(cal, '2026-08-09')).toBe(false);
    expect(workdaysLeft(cal, '2026-08-06', '2026-08-10')).toBe(4); // jeu, ven, sam, lun
    expect(workdaysLeft(cal, '2026-08-08', '2026-08-08')).toBe(1);
  });

  it('un jour fermé le jeudi 6 retire ce jour ; la fermeture couvre bornes comprises', () => {
    const cal = createWorkCalendar({ weekdays: MON_FRI, closed: [{ from: '2026-08-03', to: '2026-08-04' }] });
    expect(isWorkday(cal, '2026-08-03')).toBe(false);
    expect(isWorkday(cal, '2026-08-04')).toBe(false);
    expect(isWorkday(cal, '2026-08-05')).toBe(true);
  });

  it('« travaillé quand même » l’emporte sur une fermeture de l’équipe (Q1)', () => {
    const cal = createWorkCalendar({
      weekdays: MON_FRI,
      closed: [{ from: '2026-08-06', to: '2026-08-09' }],
      worked: ['2026-08-07', '2026-08-08'],
    });
    expect(isWorkday(cal, '2026-08-06')).toBe(false);
    expect(isWorkday(cal, '2026-08-07')).toBe(true);
    expect(isWorkday(cal, '2026-08-08')).toBe(true);
    expect(isWorkday(cal, '2026-08-09')).toBe(false);
  });

  it('les sept jours de la semaine, un par un (aucun décalage du lundi)', () => {
    const week = ['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06', '2026-08-07', '2026-08-08', '2026-08-09'];
    for (let d = 1; d <= 7; d += 1) {
      const cal = createWorkCalendar({ weekdays: [d] });
      week.forEach((iso, i) => expect(isWorkday(cal, iso)).toBe(i + 1 === d));
    }
  });

  it('le rythme est indépendant de l’ordre et des doublons des jours donnés', () => {
    const cal = createWorkCalendar({ weekdays: [5, 1, 3, 1] });
    expect(isWorkday(cal, '2026-08-03')).toBe(true);
    expect(isWorkday(cal, '2026-08-04')).toBe(false);
    expect(isWorkday(cal, '2026-08-05')).toBe(true);
    expect(isWorkday(cal, '2026-08-07')).toBe(true);
  });
});

describe('CAL-a — countWorkdays (bornes comprises) et addWorkdays', () => {
  it('compte les jours de travail d’un intervalle, bornes comprises', () => {
    expect(countWorkdays(standard, '2026-08-03', '2026-08-07')).toBe(5);
    expect(countWorkdays(standard, '2026-08-03', '2026-08-09')).toBe(5);
    expect(countWorkdays(standard, '2026-08-03', '2026-08-10')).toBe(6);
    expect(countWorkdays(standard, '2026-08-08', '2026-08-09')).toBe(0);
    expect(countWorkdays(standard, '2026-08-06', '2026-08-06')).toBe(1);
    expect(countWorkdays(standard, '2026-08-08', '2026-08-08')).toBe(0);
  });

  it('un intervalle à l’envers vaut 0', () => {
    expect(countWorkdays(standard, '2026-08-10', '2026-08-03')).toBe(0);
  });

  it('addWorkdays : n = 0 rend la date de départ, même un jour non travaillé', () => {
    expect(addWorkdays(standard, '2026-08-05', 0)).toBe('2026-08-05');
    expect(addWorkdays(standard, '2026-08-08', 0)).toBe('2026-08-08');
  });

  it('addWorkdays : n jours de travail après le départ (le jour de départ ne compte pas)', () => {
    expect(addWorkdays(standard, '2026-08-05', 1)).toBe('2026-08-06');
    expect(addWorkdays(standard, '2026-08-05', 2)).toBe('2026-08-07');
    expect(addWorkdays(standard, '2026-08-05', 3)).toBe('2026-08-10'); // saute samedi et dimanche
    expect(addWorkdays(standard, '2026-08-07', 1)).toBe('2026-08-10');
    expect(addWorkdays(standard, '2026-08-08', 1)).toBe('2026-08-10'); // départ un samedi
    expect(addWorkdays(standard, '2026-08-03', 10)).toBe('2026-08-17');
  });

  it('addWorkdays saute les jours fermés et prend les jours travaillés quand même', () => {
    const cal = createWorkCalendar({
      weekdays: MON_FRI,
      closed: [{ from: '2026-08-06', to: '2026-08-07' }],
      worked: ['2026-08-08'],
    });
    expect(addWorkdays(cal, '2026-08-05', 1)).toBe('2026-08-08');
    expect(addWorkdays(cal, '2026-08-05', 2)).toBe('2026-08-10');
  });

  it('cohérence : le résultat est un jour de travail et le compte (départ exclu, résultat compris) vaut n', () => {
    const cal = createWorkCalendar({
      weekdays: [1, 2, 4],
      closed: [{ from: '2026-08-11', to: '2026-08-20' }],
      worked: ['2026-08-08', '2026-08-15'],
    });
    for (const start of ['2026-08-03', '2026-08-06', '2026-08-08', '2026-08-12']) {
      for (let n = 1; n <= 12; n += 1) {
        const end = addWorkdays(cal, start, n);
        expect(isWorkday(cal, end)).toBe(true);
        expect(countWorkdays(cal, addDays(start, 1), end)).toBe(n);
      }
    }
  });

  it('refuse un nombre de jours négatif, non entier ou infini', () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => addWorkdays(standard, '2026-08-05', bad)).toThrow(RangeError);
    }
  });
});

describe('CAL-a — bornes, rythme vide, étapes bornées', () => {
  it('bornes 2000-01-01 à 2999-12-31', () => {
    expect(MIN_DATE).toBe('2000-01-01');
    expect(MAX_DATE).toBe('2999-12-31');
    expect(isWorkday(standard, '2000-01-03')).toBe(true); // lundi
    expect(isWorkday(standard, '2999-12-31')).toBe(true); // jeudi
    expect(() => isWorkday(standard, '1999-12-31')).toThrow(RangeError);
    expect(() => isWorkday(standard, '3000-01-01')).toThrow(RangeError);
    expect(() => countWorkdays(standard, '1999-12-31', '2000-01-05')).toThrow(RangeError);
    expect(() => workdaysLeft(standard, '2026-08-05', '3000-01-01')).toThrow(RangeError);
    expect(() => addWorkdays(standard, '3000-01-01', 1)).toThrow(RangeError);
  });

  it('refuse une date mal formée ou impossible', () => {
    for (const bad of ['2026-02-30', '2026-8-5', '', 'demain', '2026-13-01']) {
      expect(() => isWorkday(standard, bad)).toThrow(RangeError);
    }
  });

  it('refuse un rythme vide, hors 1 à 7 ou non entier ; refuse une fermeture ou un jour mal formés', () => {
    expect(() => createWorkCalendar({ weekdays: [] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: [0] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: [8] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: [1.5] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, closed: [{ from: '2026-08-09', to: '2026-08-06' }] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, closed: [{ from: 'x', to: '2026-08-06' }] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, worked: ['2026-02-30'] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, worked: ['3000-01-01'] })).toThrow(RangeError);
  });

  it('étapes bornées : le plus long intervalle permis se compte, sans boucle sans fin', () => {
    const allWeek = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] });
    // 2000-01-01 à 2999-12-31 : 365 243 jours (1000 ans de 365 jours + 243 bissextiles) ; valeur fixe écrite en dur
    expect(countWorkdays(allWeek, MIN_DATE, MAX_DATE)).toBe(365_243);
  });

  it('un calendrier fermé jusqu’à la borne haute : addWorkdays refuse au lieu de boucler', () => {
    const shut = createWorkCalendar({ weekdays: MON_FRI, closed: [{ from: '2026-08-06', to: '2999-12-31' }] });
    expect(() => addWorkdays(shut, '2026-08-05', 1)).toThrow(RangeError);
    expect(addWorkdays(shut, '2026-08-04', 1)).toBe('2026-08-05');
  });

  it('un nombre de jours plus grand que la plage permise est refusé sans parcours', () => {
    expect(() => addWorkdays(standard, '2026-08-05', 1_000_000)).toThrow(RangeError);
    expect(() => addWorkdays(standard, '2999-12-31', 1)).toThrow(RangeError);
  });

  it('le calendrier créé est figé : modifier l’entrée après coup ne change rien', () => {
    const weekdays = [1, 2, 3, 4, 5];
    const worked = ['2026-08-08'];
    const cal = createWorkCalendar({ weekdays, worked });
    weekdays.push(6);
    worked.length = 0;
    expect(isWorkday(cal, '2026-08-08')).toBe(true);
    expect(isWorkday(cal, '2026-08-09')).toBe(false);
    expect(Object.isFrozen(cal)).toBe(true);
  });
});

describe('CAL-a — aucune lecture de l’horloge', () => {
  afterEach(() => vi.useRealTimers());

  it('un essai qui fige Date : aucune fonction du domaine n’en lit l’heure ni n’en construit une sans argument', () => {
    const RealDate = Date;
    const spyNow = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('horloge lue : Date.now');
    });
    class NoClockDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) throw new Error('horloge lue : new Date()');
        super(...(args as [number]));
      }
    }
    vi.stubGlobal('Date', NoClockDate);
    try {
      const cal = createWorkCalendar({ weekdays: MON_FRI, closed: [{ from: '2026-08-06', to: '2026-08-09' }], worked: ['2026-08-08'] });
      expect(isWorkday(cal, '2026-08-07')).toBe(false);
      expect(countWorkdays(cal, '2026-08-03', '2026-08-10')).toBe(5); // 3, 4, 5, 8 (travaillé), 10
      expect(workdaysLeft(cal, '2026-08-04', '2026-08-10')).toBe(4);
      expect(addWorkdays(cal, '2026-08-05', 2)).toBe('2026-08-10'); // 8 puis 10
    } finally {
      vi.unstubAllGlobals();
      spyNow.mockRestore();
    }
  });
});

describe('CAL-r — le calendrier à périodes ne lit pas l’horloge, et sans période rien ne change', () => {
  it('un calendrier sans période a `periods` vide ; avec périodes, aucun appel à l’horloge pour compter', () => {
    expect(createWorkCalendar({ weekdays: MON_FRI }).periods).toEqual([]);
    const spyNow = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('horloge lue : Date.now');
    });
    try {
      const cal = createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2026-08-05', weekdays: [1, 2] }] });
      expect(countWorkdays(cal, '2026-08-03', '2026-08-12')).toBe(4); // base lundi-vendredi jusqu'au mardi 4 ; dès le mercredi 5 lundi-mardi : lun 3, mar 4, lun 10, mar 11
    } finally {
      spyNow.mockRestore();
    }
  });
});
