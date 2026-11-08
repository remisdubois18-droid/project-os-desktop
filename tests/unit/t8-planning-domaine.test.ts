/** T8b — échelle du temps : « Automatique » redonne exactement l'échelle d'avant, graduations, plafonds, dates extrêmes. */
import { describe, expect, it } from 'vitest';
import { dayNumber } from '../../src/core/domain/dates';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import {
  AUTO_DAY_MAX_DAYS, AUTO_WEEK_MAX_DAYS, DAY_WIDTH, MAX_GRADUATIONS, MAX_TOTAL_WIDTH, dayAtLeft, graduations, levelFits, monthSegments, planScale, rescaleScroll,
  scaleAvailable, type TimelineLevel,
} from '../../src/core/domain/timeline-scale';

/** La règle codée en dur dans TimelineView avant T8 (`days <= 120 ? 26 : days <= 365 ? 10 : 4`). */
const before = (days: number) => (days <= 120 ? 26 : days <= 365 ? 10 : 4);

describe('« Automatique » = la règle d’avant T8', () => {
  it('les trois seuils sont figés', () => {
    expect(AUTO_DAY_MAX_DAYS).toBe(120);
    expect(AUTO_WEEK_MAX_DAYS).toBe(365);
    expect(DAY_WIDTH).toEqual({ day: 26, week: 10, month: 4 });
  });
  it('mêmes largeurs aux seuils 120, 121, 365, 366 et partout en deçà du plafond', () => {
    for (const days of [35, 119, 120, 121, 200, 364, 365, 366, 1000, 5000, 7500]) {
      const p = planScale('auto', days);
      expect(p.dayWidth, String(days)).toBe(before(days));
      expect(p.width).toBe(days * before(days));
      expect(p.truncated).toBe(false);
      expect(p.drawnDays).toBe(days);
    }
  });
});

describe('niveaux explicites', () => {
  it('par jour, par semaine, par mois : largeurs 26, 10, 4', () => {
    expect(planScale('day', 60).dayWidth).toBe(26);
    expect(planScale('week', 60).dayWidth).toBe(10);
    expect(planScale('month', 60).dayWidth).toBe(4);
    expect(planScale('day', 60).width).toBe(60 * 26);
  });
  it('graduations : jours à 26 px, débuts de semaine à 10 px, mois seulement à 4 px', () => {
    expect(planScale('day', 60).ticks).toBe('day');
    expect(planScale('week', 60).ticks).toBe('week');
    expect(planScale('month', 60).ticks).toBe('none');
  });
});

describe('graduations et mois', () => {
  const from = dayNumber('2026-11-02'); // un lundi
  it('un repère par jour ; les jours non travaillés viennent du calendrier de l’équipe qu’on donne (CAL-h : plus de samedi ni de dimanche en dur)', () => {
    const calendar = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
    const g = graduations(from, planScale('day', 14), calendar);
    expect(g).toHaveLength(14);
    expect(g.map((x) => x.label).slice(0, 8)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(g.filter((x) => x.off).map((x) => x.key)).toEqual(['2026-11-07', '2026-11-08', '2026-11-14', '2026-11-15']);
    // Sans calendrier : rien n'est grisé, ni le samedi ni le dimanche (jamais deviné).
    expect(graduations(from, planScale('day', 14)).filter((x) => x.off)).toEqual([]);
    expect(g[3]!.left).toBe(3 * 26);
    expect(g[3]!.width).toBe(26);
  });
  it('un repère par début de semaine (le premier jour compris)', () => {
    const g = graduations(from + 2, planScale('week', 20)); // débute un mercredi
    expect(g.map((x) => x.key)).toEqual(['2026-11-04', '2026-11-09', '2026-11-16', '2026-11-23']);
    expect(g[0]!.width).toBe(5 * 10);
    expect(g[1]!.width).toBe(7 * 10);
    expect(g[2]!.left).toBe(12 * 10);
    expect(g[3]!.width).toBe(1 * 10);
  });
  it('aucun repère par mois ; les mois sont toujours écrits, comme avant', () => {
    expect(graduations(from, planScale('month', 90))).toEqual([]);
    const m = monthSegments(dayNumber('2026-10-30'), 6, 26);
    expect(m).toEqual([
      { label: 'oct. 2026', left: 0, width: 2 * 26 },
      { label: 'nov. 2026', left: 2 * 26, width: 4 * 26 },
    ]);
  });
});

describe('la date au bord gauche reste au bord gauche', () => {
  it('d’un niveau à l’autre, à un jour près', () => {
    const from = dayNumber('2026-01-01');
    for (const [a, b] of [[26, 10], [10, 4], [4, 26], [26, 4]] as const) {
      for (const scrollLeft of [0, 130, 1300, 4321]) {
        const day = dayAtLeft(from, scrollLeft, a);
        const next = rescaleScroll(scrollLeft, a, b);
        expect(Math.abs(dayAtLeft(from, next, b) - day)).toBeLessThanOrEqual(1);
      }
    }
    expect(rescaleScroll(0, 26, 4)).toBe(0);
  });
});

describe('plafonds et dates extrêmes', () => {
  it('« Par jour » devient indisponible au-delà du plafond de largeur, « Par semaine » plus tard, « Par mois » plus tard encore', () => {
    const dayMax = Math.floor(MAX_TOTAL_WIDTH / 26);
    expect(levelFits('day', dayMax)).toBe(true);
    expect(levelFits('day', dayMax + 1)).toBe(false);
    expect(scaleAvailable('day', 2500)).toBe(false);
    expect(scaleAvailable('week', 2500)).toBe(true);
    expect(scaleAvailable('week', 3500)).toBe(false);
    expect(scaleAvailable('month', 5000)).toBe(true);
    expect(scaleAvailable('month', 8000)).toBe(false);
    expect(scaleAvailable('auto', 10_000_000)).toBe(true);
  });
  it('choix indisponible : repli sur « Automatique », qui prend le niveau le plus large permis', () => {
    const p = planScale('day', 5000);
    expect(p.level).toBe('month');
    expect(p.width).toBeLessThanOrEqual(MAX_TOTAL_WIDTH);
    expect(p.truncated).toBe(false);
  });
  const extremes: [string, string, string][] = [
    ['an 100', '0100-01-01', '0100-06-01'],
    ['an 9999', '9999-01-01', '9999-12-31'],
    ['un élément daté loin des autres', '2026-11-01', '9999-12-31'],
    ['début après fin (lignes remises dans l’ordre par l’écran)', '2026-12-01', '2026-11-01'],
  ];
  for (const [name, a, b] of extremes) {
    it(`${name} : pas de figeage, graduations bornées`, () => {
      const lo = a < b ? a : b;
      const hi = a < b ? b : a;
      const days = dayNumber(hi) + 7 - (dayNumber(lo) - 3) + 1;
      for (const scale of ['auto', 'day', 'week', 'month'] as const) {
        const p = planScale(scale, days);
        expect(p.width).toBeLessThanOrEqual(MAX_TOTAL_WIDTH);
        const from = dayNumber(lo) - 3;
        expect(graduations(from, p).length).toBeLessThanOrEqual(MAX_GRADUATIONS);
        expect(monthSegments(from, p.drawnDays, p.dayWidth).length).toBeLessThanOrEqual(p.drawnDays);
      }
    });
  }
  it('même « Par mois » dépassé : une fenêtre de jours est dessinée et le dit', () => {
    const p = planScale('auto', 3_000_000);
    expect(p.truncated).toBe(true);
    expect(p.level as TimelineLevel).toBe('month');
    expect(p.drawnDays).toBe(MAX_TOTAL_WIDTH / 4);
    expect(p.width).toBe(MAX_TOTAL_WIDTH);
  });
  it('une date au-delà de l’an 9999 ne fait pas échouer les repères', () => {
    const from = dayNumber('9999-12-28');
    const p = planScale('day', 20);
    expect(() => graduations(from, p)).not.toThrow();
    expect(monthSegments(from, 20, 26).map((m) => m.label)).toEqual(['déc. 9999', 'janv. 10000']);
  });
  it('ne lit ni l’heure ni le jour courant', async () => {
    const { readFileSync } = await import('node:fs');
    const t = readFileSync('src/core/domain/timeline-scale.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(t).not.toMatch(/new Date\(|Date\.now/);
  });
});
