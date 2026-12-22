/**
 * BAO-19 — ajouts facultatifs et additifs au modèle commun des graphiques (passage borné accordé, BAO-6 clos) :
 * `shape: 'line'` (courbe), `dashed` (trait pointillé), unité `count` (« 12 points »). Un graphique sans ces ajouts rend la même
 * option qu'avant (les essais `bao-6-*` le prouvent, inchangés). Une valeur absente d'une courbe est un trou, jamais 0.
 * Dessin réel par le mode serveur d'ECharts avec les modules de `echarts-setup.ts` (courbe enregistrée).
 */
import { init } from 'echarts/core';
import { describe as group, expect, it } from 'vitest';
import '../../src/renderer/components/chart/echarts-setup';
import { readChartColors } from '../../src/renderer/components/chart/colors';
import { describe, tableRows, valueText, type ChartModel } from '../../src/renderer/components/chart/model';
import { buildOption } from '../../src/renderer/components/chart/option';

const COLORS = readChartColors((name) => ({ '--chart-planned': '#2b5797', '--chart-actual': '#7a4fc4', '--chart-decal': 'rgba(255, 255, 255, 0.55)' })[name] ?? '#4a5465');

const burndown = (): ChartModel => ({
  title: 'Burndown du sprint',
  categoryHeader: 'Jour',
  categoryNoun: ['jour', 'jours'],
  categories: ['lun. 06/01', 'mar. 07/01', 'mer. 08/01'],
  series: [
    { key: 'restant', label: 'Restant', tone: 'actual', shape: 'line', values: [10, 7, null] },
    { key: 'ideal', label: 'Idéal', tone: 'planned', shape: 'line', dashed: true, values: [10, 5, 0] },
  ],
  unit: { kind: 'count', label: 'points' },
});

type Series = Record<string, unknown> & { type: string; data: unknown[]; lineStyle?: { type?: string; color?: string } };
const seriesOf = (m: ChartModel) => (buildOption(m, COLORS) as { series: Series[] }).series;

group('unité « count »', () => {
  it('valeur suivie de son libellé ; montants et pour cent inchangés', () => {
    expect(valueText({ kind: 'count', label: 'points' }, 12)).toBe('12 points');
    expect(valueText({ kind: 'count', label: 'points' }, 2.5)).toBe('2,5 points');
    expect(valueText({ kind: 'count', label: 'jours' }, 1200)).toBe('1 200 jours');
    expect(valueText({ kind: 'amount', currency: 'EUR' }, 12000)).toBe('12 000,00 EUR');
    expect(valueText({ kind: 'percent' }, 41.6)).toBe('42 %');
  });
  it('tableau et description : trou dit « — » / « non renseigné », jamais 0', () => {
    expect(tableRows(burndown())[2]!.cells).toEqual(['—', '0 points']);
    expect(describe(burndown())).toContain('mer. 08/01 : restant non renseigné, idéal 0 points.');
  });
});

group('forme « line » et trait pointillé', () => {
  it('courbe : type line, trou pour null (connectNulls false), sans largeur de barre ni coins arrondis', () => {
    const [restant, ideal] = seriesOf(burndown());
    expect(restant!.type).toBe('line');
    expect(restant!.connectNulls).toBe(false);
    expect(restant!.data).toEqual([10, 7, '-']);
    expect(restant).not.toHaveProperty('barMaxWidth');
    expect(JSON.stringify(restant!.itemStyle ?? {})).not.toContain('borderRadius');
    expect(restant!.lineStyle?.type).toBe('solid');
    expect(ideal!.lineStyle?.type).toBe('dashed');
    expect(ideal!.lineStyle?.color).toBe('#2b5797');
  });
  it('série sans forme, ou forme « bar » : barre identique à celle d’avant', () => {
    const bars = burndown();
    bars.series = bars.series.map(({ shape: _s, dashed: _d, ...rest }) => rest);
    const withBar = burndown();
    withBar.series = withBar.series.map((s) => ({ ...s, shape: 'bar' as const, dashed: undefined }));
    const a = seriesOf(bars);
    expect(a.map((s) => s.type)).toEqual(['bar', 'bar']);
    expect(a[0]).toHaveProperty('barMaxWidth', 40);
    expect(JSON.stringify(seriesOf(withBar))).toBe(JSON.stringify(a));
  });
  it('mélange barre et courbe : chaque série garde sa forme', () => {
    const m = burndown();
    m.series[1] = { ...m.series[1]!, shape: undefined, dashed: undefined };
    expect(seriesOf(m).map((s) => s.type)).toEqual(['line', 'bar']);
  });
  it('dessin réel (mode serveur) : courbe enregistrée, trait pointillé présent', () => {
    const chart = init(null as unknown as HTMLElement, null, { renderer: 'svg', ssr: true, width: 600, height: 300, locale: 'FR' });
    chart.setOption(buildOption(burndown(), COLORS));
    const out = chart.renderToSVGString();
    chart.dispose();
    expect(out.startsWith('<svg')).toBe(true);
    expect(out).toContain('Idéal');
    expect(out).toMatch(/stroke-dasharray/);
    expect(out).toContain('10 points');
  });
});
