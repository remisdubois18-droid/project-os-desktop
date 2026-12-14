/**
 * D-329 (2) : liens posés sur une tâche récapitulative, dans le chemin critique (`parent-links.ts` + `critical-path.ts`). Valeurs comptées à la main.
 * Calendrier lundi à vendredi ; janvier 2027 : lundi 4, 11, 18.
 */
import { describe, expect, it } from 'vitest';
import { criticalPath } from '../../src/core/domain/critical-path';
import { withParentLinks } from '../../src/core/domain/parent-links';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const parents = new Map<string, string | null>([
  ['A', null],
  ['P', null],
  ['C1', 'P'],
  ['C2', 'P'],
  ['S', null],
]);

describe('withParentLinks', () => {
  it('fin → début arrivant sur un parent : vers chaque sous-tâche ; partant d’un parent : depuis chaque sous-tâche', () => {
    const out = withParentLinks(parents, [
      { pred: 'A', succ: 'P' },
      { pred: 'P', succ: 'S', type: 'fs', lag: 2 },
    ]);
    expect(out.map((l) => `${l.pred}>${l.succ}:${l.type ?? 'fs'}:${l.lag ?? 0}`)).toEqual(['A>P:fs:0', 'P>S:fs:2', 'A>C2:fs:0', 'A>C1:fs:0', 'C2>S:fs:2', 'C1>S:fs:2']);
  });

  it('début → début vers un parent : hérité ; fin → fin vers un parent ou début → début depuis un parent : laissé sur le parent', () => {
    const out = withParentLinks(parents, [
      { pred: 'A', succ: 'P', type: 'ss' },
      { pred: 'A', succ: 'P', type: 'ff' },
      { pred: 'P', succ: 'S', type: 'ss' },
    ]);
    expect(out.map((l) => `${l.pred}>${l.succ}:${l.type}`)).toEqual(['A>P:ss', 'A>P:ff', 'P>S:ss', 'A>C2:ss', 'A>C1:ss']);
  });

  it('lien entre un parent et sa sous-tâche : retiré ; lien d’un autre projet : gardé tel quel ; tâche non calculée : aucun lien hérité', () => {
    const out = withParentLinks(parents, [{ pred: 'P', succ: 'C1' }, { pred: 'X', succ: 'P', external: true }, { pred: 'A', succ: 'P' }], new Set(['A', 'P', 'C1', 'S']));
    expect(out).toEqual([{ pred: 'X', succ: 'P', external: true }, { pred: 'A', succ: 'P' }, { pred: 'A', succ: 'C1', inherited: true }]);
  });

  it('lien posé sur un parent hors du calcul (annulé) : aucun lien hérité', () => {
    expect(withParentLinks(parents, [{ pred: 'A', succ: 'P' }], new Set(['A', 'C1', 'C2', 'S']))).toEqual([{ pred: 'A', succ: 'P' }]);
  });
});

describe('chemin critique avec une tâche récapitulative', () => {
  it('la marge d’une sous-tâche est bornée par le successeur de son parent', () => {
    // A 4-6 ; P (barre calculée 7-13) : C1 7-8, C2 7-13 ; S dépend de P : 14-15 (fin du projet).
    // Sans héritage, C1 aurait 7 jours de marge (jusqu'à la fin du projet, le 15) ; avec : elle doit finir avant le 14 → marge 3 (11, 12, 13).
    const tasks = [
      { id: 'A', start: '2027-01-04', end: '2027-01-06' },
      { id: 'P', start: '2027-01-07', end: '2027-01-13' },
      { id: 'C1', start: '2027-01-07', end: '2027-01-08' },
      { id: 'C2', start: '2027-01-07', end: '2027-01-13' },
      { id: 'S', start: '2027-01-14', end: '2027-01-15' },
    ];
    const links = withParentLinks(parents, [
      { pred: 'A', succ: 'P' },
      { pred: 'P', succ: 'S' },
    ]);
    const r = criticalPath({ calendar: week, tasks, links });
    const by = new Map(r.tasks.map((t) => [t.id, t]));
    expect(by.get('C1')!.totalFloat).toBe(3);
    expect(by.get('C2')!.critical).toBe(true);
    expect(by.get('C1')!.critical).toBe(false);
    expect(r.tasks.filter((t) => t.critical).map((t) => t.id)).toEqual(['A', 'P', 'C2', 'S']);
    expect(r.lateLinks).toEqual([]);
  });

  it('une sous-tâche qui commence avant la fin du prédécesseur de son parent : seul le lien écrit est listé en retard', () => {
    const tasks = [
      { id: 'A', start: '2027-01-04', end: '2027-01-06' },
      { id: 'P', start: '2027-01-06', end: '2027-01-08' },
      { id: 'C1', start: '2027-01-06', end: '2027-01-08' },
    ];
    const r = criticalPath({ calendar: week, tasks, links: withParentLinks(parents, [{ pred: 'A', succ: 'P' }]) });
    expect(r.lateLinks).toEqual([{ pred: 'A', succ: 'P', days: 1 }]);
    expect(r.tasks.find((t) => t.id === 'C1')!.critical).toBe(true);
  });

  it('un lien écrit vers une sous-tâche et un lien hérité de son parent valent tous les deux', () => {
    // A 4-8 ; A → C1 « début → début » (tenu) et A → P « fin → début » (hérité : C1 doit commencer après le 8). C1 6-7 : en retard sur le lien de P.
    const tasks = [
      { id: 'A', start: '2027-01-04', end: '2027-01-08' },
      { id: 'P', start: '2027-01-11', end: '2027-01-12' },
      { id: 'C1', start: '2027-01-06', end: '2027-01-07' },
    ];
    const links = withParentLinks(parents, [
      { pred: 'A', succ: 'C1', type: 'ss' },
      { pred: 'A', succ: 'P' },
    ]);
    const r = criticalPath({ calendar: week, tasks, links });
    // Marge libre de A : le plus petit écart de ses liens, dont le lien hérité A → C1 « fin → début » (C1 commence 3 jours trop tôt).
    expect(r.tasks.find((t) => t.id === 'A')!.freeFloat).toBe(-3);
  });
});
