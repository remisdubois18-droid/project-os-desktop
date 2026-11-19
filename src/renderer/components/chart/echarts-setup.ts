/**
 * Seul fichier qui importe ECharts (portée fixée par `scripts/dependency-scopes.mjs`, BAO-6, D-255) : import découpé
 * (barres, grille, info-bulle, légende, accessibilité, rendu SVG, repère) et français. Chargé à la demande par
 * `loader.ts` (`import()` : morceau séparé, jamais dans le paquet de démarrage). Aucune requête réseau.
 */
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import langFR from 'echarts/lib/i18n/langFR.js';

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, AriaComponent, MarkLineComponent, SVGRenderer]);
echarts.registerLocale('FR', langFR as Parameters<typeof echarts.registerLocale>[1]);

export interface ChartHandle {
  draw(option: Record<string, unknown>): void;
  resize(): void;
  onClick(listener: (dataIndex: number) => void): void;
  dispose(): void;
}

export function createChart(el: HTMLElement): ChartHandle {
  const chart = echarts.init(el, null, { renderer: 'svg', locale: 'FR' });
  return {
    draw: (option) => chart.setOption(option, { notMerge: true }),
    resize: () => chart.resize(),
    onClick: (listener) => chart.on('click', (p) => typeof p.dataIndex === 'number' && listener(p.dataIndex)),
    dispose: () => chart.dispose(),
  };
}
