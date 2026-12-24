/** D-578 — dessins de la fiche d'un programme : calendrier sur une même échelle, courbe d'un objectif, dates en mots. */
import { describe, expect, it } from 'vitest';
import type { PortfolioGoal } from '../../src/core/contracts/api/portfolio-goals';
import { goalChart } from '../../src/renderer/features/portfolio/programs/GoalDialogs';
import { money, periodText, timeline, typedNumber } from '../../src/renderer/features/portfolio/programs/program-text';

const day = (iso: string): number => Date.parse(iso) / 86_400_000;

describe('fiche d’un programme', () => {
  it('calendrier : une seule échelle, aujourd’hui compris, un jour reste visible sans déborder', () => {
    const t = timeline([{ start: '2031-01-01', end: '2031-04-11' }, null, { start: '2031-04-11', end: '2031-04-11' }], '2031-02-20', day);
    expect(t.today).toBe(50);
    expect(t.bars).toEqual([{ left: 0, width: 100 }, null, { left: 99, width: 1 }]);
    expect(timeline([{ start: '2031-01-01', end: '2031-01-11' }], '2031-01-21', day)).toEqual({ bars: [{ left: 0, width: 50 }], today: 100 });
  });

  it('calendrier : sans période, rien ne se divise par zéro', () => {
    expect(timeline([null], '2031-02-20', day)).toEqual({ bars: [null], today: 0 });
  });

  it('dates, montants et nombres en mots', () => {
    expect(periodText({ startsOn: '2031-01-01', endsOn: '2031-12-31' })).toBe('Du 01/01/2031 au 31/12/2031');
    expect(periodText({ startsOn: null, endsOn: '2031-12-31' })).toBe('Jusqu’au 31/12/2031');
    expect(periodText({ startsOn: '2031-01-01', endsOn: null })).toBe('Depuis le 01/01/2031');
    expect(periodText({ startsOn: null, endsOn: null })).toBe('');
    expect([money(null, '€'), typedNumber(82.5), typedNumber(null)]).toEqual(['—', '82,5', '']);
    expect(money(0, '€')).toMatch(/^0,00\s€$/);
  });

  it('courbe d’un objectif : chaque mesure dans l’ordre, et la valeur à atteindre', () => {
    const g = { title: 'Dossiers', unit: '%', kind: 'number', start: 20, target: 80, measures: [{ on: '2031-03-01', value: 30, note: '' }, { on: '2031-06-01', value: 55, note: '' }] } as unknown as PortfolioGoal;
    const model = goalChart(g);
    expect(model.series[0]!.values).toEqual([30, 55]);
    expect(JSON.stringify(model)).toContain('80');
  });
});
