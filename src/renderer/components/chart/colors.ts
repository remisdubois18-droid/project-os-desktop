/**
 * Couleurs des graphiques lues dans les jetons `--chart-…` de `jetons.css` (thème clair `:root`, thème sombre
 * `:root[data-theme='dark']`) : aucune couleur écrite en dur ici. Relues à chaque dessin, donc à chaque changement de thème.
 */
import type { ChartTone } from './model';

export interface ChartColors {
  tones: Record<ChartTone, string>;
  text: string;
  axis: string;
  grid: string;
  surface: string;
  border: string;
  decal: string;
  font: string;
}

const TONES: ChartTone[] = ['planned', 'committed', 'actual', 'envelope', 'progress', 'blocked', 'late'];

/** `read('--chart-text')` → valeur calculée du jeton (vide si absent). */
export function readChartColors(read: (name: string) => string): ChartColors {
  const v = (name: string) => read(name).trim();
  return {
    tones: Object.fromEntries(TONES.map((t) => [t, v(`--chart-${t}`)])) as Record<ChartTone, string>,
    text: v('--chart-text'),
    axis: v('--chart-axis'),
    grid: v('--chart-grid'),
    surface: v('--chart-surface'),
    border: v('--chart-border'),
    decal: v('--chart-decal'),
    font: v('font-family'),
  };
}

/** Couleurs du document affiché (thème courant). */
export function documentChartColors(): ChartColors {
  const style = getComputedStyle(document.documentElement);
  return readChartColors((name) => style.getPropertyValue(name));
}
