/** D-577 — dessin d'un rapport : parts bout à bout avec leur total, blocage rouge et retard jaune, légende jamais sur les barres. */
import { describe, expect, it } from 'vitest';
import type { ReportWidget, ReportWidgetResult } from '../../src/core/contracts/api/portfolio-reports';
import type { ChartColors } from '../../src/renderer/components/chart/colors';
import { buildOption } from '../../src/renderer/components/chart/option';
import { chartHeight, chartModel } from '../../src/renderer/features/portfolio/reports/report-view';

const colors = { text: '#000', axis: '#000', grid: '#000', surface: '#fff', border: '#000', decal: '#fff', font: '', tones: { planned: 'bleu', blocked: 'rouge', late: 'jaune' } } as unknown as ChartColors;
const widget: ReportWidget = { id: 'a', kind: 'bar', source: 'items', measures: ['count'], group: 'person', split: 'situation', filters: [], title: '', wide: false };
const names = ['blocked', 'late', 'ontime'];
const result = {
  title: 'Par personne',
  groups: [
    { key: 'p1', label: 'Camille', values: [1, 2, 0] },
    { key: 'p2', label: 'Alex', values: [0, 0, 0] },
  ],
  series: names.map((key) => ({ key, label: `Situation ${key}`, measure: 'count' })),
  totals: [3],
  count: 3,
  notes: [],
  ignored: [],
} as unknown as ReportWidgetResult;

describe('dessin d’un rapport', () => {
  it('parts bout à bout : le total est écrit une fois, au bout du dernier morceau', () => {
    const model = chartModel(widget, result, 'EUR');
    expect(model.series.map((s) => s.tone)).toEqual(['blocked', 'late', 'planned']);
    const series = buildOption(model, colors).series as { stack: string; label: { show: boolean }; data: (number | { value: number; label: { formatter: () => string } })[] }[];
    expect(series.every((s) => s.stack === 'total' && !s.label.show)).toBe(true);
    expect(series[0]!.data[0]).toBe(1);
    const end = series[1]!.data[0] as { value: number; label: { formatter: () => string } };
    expect(end.value).toBe(2);
    expect(end.label.formatter()).toBe('3');
    expect(series[2]!.data).toEqual([0, 0]);
  });
  it('une part en pour cent et deux mesures ne s’additionnent pas', () => {
    expect(chartModel({ ...widget, measures: ['done_share'] }, result, 'EUR').stacked).toBeUndefined();
    expect(chartModel({ ...widget, split: null, measures: ['blocked', 'late'] }, result, 'EUR').stacked).toBeUndefined();
  });
  it('une légende longue réserve sa hauteur, dans le dessin comme dans le cadre', () => {
    const top = (narrow: boolean) => (buildOption(chartModel(widget, result, 'EUR', narrow), colors).grid as { top: number }).top;
    expect(top(true) - top(false)).toBe(24);
    expect(chartHeight(widget, result, true) - chartHeight(widget, result, false)).toBe(24);
  });
});
