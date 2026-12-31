/** Planning à l'écran, reprises de l'audit du 31/12 : demi-journées d'une tâche d'un seul jour (PN-07), courbe des jalons (PN-11). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod_1_3_0 as def } from '../../src/core/methods/builtin';
import type { TrendRow } from '../../src/core/whatif/trend';
import { readChartColors } from '../../src/renderer/components/chart/colors';
import { describe as describeChart } from '../../src/renderer/components/chart/model';
import { buildOption } from '../../src/renderer/components/chart/option';
import { ToastProvider } from '../../src/renderer/components/toast';
import { ItemSchedulingSection } from '../../src/renderer/features/projects/ItemSchedulingSection';
import { trendModel } from '../../src/renderer/features/projects/views/PlanTrendDialog';

describe('demi-journées de la fiche (PN-07)', () => {
  const shown = (echeance: string, marks: Partial<Item>) => {
    const item = { id: 'a', projectId: 'p', typeKey: 'action', ref: 'A-1', title: 'Livrer', state: 'a_faire', fields: { debut: '2027-03-01', echeance }, rev: 1, parentId: null, deletedAt: null, ...marks } as unknown as Item;
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(ItemSchedulingSection, { item, def, items: [item] })));
    return /data-testid="item-scheduling-value">(.*?)<\/p>/.exec(html)![1];
  };
  it('après-midi puis midi du même jour : rien à dire ; sur deux jours, ou une seule marque, elles se disent', () => {
    expect(shown('2027-03-02', { startHalf: true, endHalf: true })).toBe('Commence l’après-midi, finit à midi.');
    expect(shown('2027-03-01', { startHalf: true, endHalf: true })).toBe(shown('2027-03-01', {}));
    expect(shown('2027-03-01', { endHalf: true })).toBe('Finit à midi.');
  });
});

describe('jalons qui glissent (PN-11)', () => {
  const row: TrendRow = { key: 'j', label: 'J-1 Livraison', dates: ['2027-03-01', '2027-03-01'], slips: [0, 0] };
  const model = trendModel([row], ['N° 1, 01/03/2027', 'Aujourd’hui']);
  it('une référence et aujourd’hui : deux dates, pas deux références', () => {
    expect(describeChart(model)).toContain('Glissement des jalons, en jours : 2 dates.');
  });
  it('l’axe ne porte que des jours entiers', () => {
    const option = buildOption(model, readChartColors((name) => name)) as { yAxis: { minInterval?: number; axisLabel: { formatter(v: number): string } } };
    expect(option.yAxis.minInterval).toBe(1);
    expect(option.yAxis.axisLabel.formatter(2)).toBe('2');
  });
});
