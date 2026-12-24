/** D-577 — réglage d'un cadre : ce qui ne va plus est remplacé, un filtre d'une autre sorte de lignes ne reste pas caché. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ReportWidget, ReportWidgetResult } from '../../src/core/contracts/api/portfolio-reports';
import { WidgetCard } from '../../src/renderer/features/portfolio/reports/WidgetCard';
import { settle } from '../../src/renderer/features/portfolio/reports/WidgetDialog';

const w: ReportWidget = { id: 'a', title: '', kind: 'table', source: 'projects', measures: ['count', 'late'], group: 'program', split: null, filters: [{ dim: 'program', keys: ['x'] }, { dim: 'situation', keys: ['late'] }], wide: false };

describe('réglage d’un cadre', () => {
  it('autre sorte de lignes : seuls les filtres partagés restent', () => {
    expect(settle({ ...w, source: 'items' }, 'projects').filters).toEqual([{ dim: 'program', keys: ['x'] }]);
    expect(settle({ ...w, group: 'direction' }).filters).toHaveLength(2);
  });
  it('un tableau garde les mesures de son résultat, même quand le cadre en a une de moins', () => {
    const series = (['count', 'late'] as const).map((m) => ({ key: m, label: m, measure: m, keys: [m] }));
    const group = (key: string) => ({ key, label: key, values: [1, 2], others: false, keys: [key] });
    const result: ReportWidgetResult = { id: 'a', title: 'T', series, groups: [group('A'), group('B')], totals: [2, 4], count: 2, notes: [], ignored: ['person'] };
    const html = renderToStaticMarkup(createElement(WidgetCard, { widget: { ...w, measures: ['count'] }, result, currency: '€', onPick: () => undefined, onRows: () => undefined }));
    expect(html).toContain('Ensemble');
    expect(html).toContain('Non filtré par : personne.');
  });
});
