/**
 * Chargement d'ECharts à la demande (BAO-6) : premier `import()` dynamique de l'interface ; Vite en fait un morceau
 * séparé, chargé depuis le disque (`file:`) au premier graphique affiché. Une seule promesse partagée ; un échec est
 * oublié pour qu'un affichage suivant réessaie.
 */
import type { ChartHandle } from './echarts-setup';

export type ChartFactory = (el: HTMLElement) => ChartHandle;

let pending: Promise<ChartFactory> | null = null;

export function loadChartFactory(): Promise<ChartFactory> {
  pending ??= import('./echarts-setup').then(
    (m) => m.createChart,
    (e: unknown) => {
      pending = null;
      throw e;
    },
  );
  return pending;
}
