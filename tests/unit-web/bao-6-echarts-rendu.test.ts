/**
 * BAO-6 — dessin réel par ECharts 6.1.0 sans navigateur : mode serveur (`init(null, null, { renderer: 'svg', ssr: true })`
 * puis `renderToSVGString()`), avec les modules enregistrés par `echarts-setup.ts` (seul fichier qui importe la
 * bibliothèque) et l'option fabriquée par `option.ts`. Vérifie : SVG produit, aucune description générée par ECharts,
 * valeur absente non dessinée, libellé hostile en texte échappé, motifs (decal) présents, français enregistré.
 */
import { init } from 'echarts/core';
import { describe, expect, it } from 'vitest';
import '../../src/renderer/components/chart/echarts-setup';
import { readChartColors } from '../../src/renderer/components/chart/colors';
import type { ChartModel } from '../../src/renderer/components/chart/model';
import { buildOption } from '../../src/renderer/components/chart/option';

const COLORS = readChartColors((name) => ({ '--chart-planned': '#2b5797', '--chart-committed': '#c2620a', '--chart-actual': '#7a4fc4', '--chart-envelope': '#4a5465', '--chart-decal': 'rgba(255, 255, 255, 0.55)' })[name] ?? '#4a5465');

function svg(model: ChartModel): string {
  const chart = init(null as unknown as HTMLElement, null, { renderer: 'svg', ssr: true, width: 600, height: 300, locale: 'FR' });
  chart.setOption(buildOption(model, COLORS));
  const out = chart.renderToSVGString();
  chart.dispose();
  return out;
}

const base: ChartModel = {
  title: 'Budget par catégorie',
  categoryHeader: 'Catégorie',
  categoryNoun: ['catégorie', 'catégories'],
  categories: ['Matériel', '<img src=x onerror=alert(1)>', 'Vide'],
  series: [
    { key: 'planned', label: 'Prévu', tone: 'planned', values: [12000, 5000, null] },
    { key: 'committed', label: 'Engagé', tone: 'committed', values: [13500, 1000, null] },
  ],
  unit: { kind: 'amount', currency: 'EUR' },
  marker: { label: 'Enveloppe', value: 20000 },
};

describe('rendu SVG réel (mode serveur d’ECharts 6.1.0)', () => {
  const out = svg(base);
  it('produit un SVG avec les libellés d’axe et la légende', () => {
    expect(out.startsWith('<svg')).toBe(true);
    expect(out).toContain('Matériel');
    expect(out).toContain('Prévu');
    expect(out).toContain('Engagé');
    expect(out).toContain('Enveloppe : 20\u00a0000,00 EUR');
  });
  it('aucune description générée par ECharts (« C’est une carte… »)', () => {
    expect(out).not.toMatch(/aria-label/);
    expect(out).not.toMatch(/C'est une carte|This is a chart/);
  });
  it('libellé hostile : texte échappé, aucun élément img', () => {
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
  it('barres : 4 valeurs présentes dessinées, les 2 absentes non dessinées (jamais 0)', () => {
    const bars = (s: string) => (s.match(/<path d="M[^"]*"[^>]*fill="#2b5797"/g) ?? []).length + (s.match(/<path d="M[^"]*"[^>]*fill="#c2620a"/g) ?? []).length;
    const withNull = bars(out);
    const allFilled = bars(svg({ ...base, series: base.series.map((s) => ({ ...s, values: s.values.map((v) => v ?? 1) })) }));
    expect(allFilled - withNull).toBe(2);
  });
  it('relance 1 : libellé du repère `{a} {b}` affiché tel quel (formatter fonction)', () => {
    expect(svg({ ...base, marker: { label: '{a} {b}', value: 20000 } })).toContain('{a} {b} : 20\u00a0000,00 EUR');
  });
  it('relance 1 : montant négatif (avoir) : l’axe descend sous 0', () => {
    const neg = svg({ ...base, series: [{ key: 'planned', label: 'Prévu', tone: 'planned', values: [12000, -3000, null] }] });
    expect(neg).toMatch(/−\d[\d\u00a0]*,\d{2} EUR/);
  });
  it('motifs (decal) présents pour la deuxième série', () => {
    expect(out).toMatch(/<pattern/);
  });
});
