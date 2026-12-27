/**
 * Liste ou graphique du projet là où il ne se dessine pas (D-717, D-718) : export en format ouvert, impression, copie. Il devient des blocs
 * ordinaires, avec ses valeurs en tableau. Logique pure.
 */
import type { NativeBlock } from '../contracts/api/documents-native';
import type { LiveChart, LiveData } from '../contracts/api/documents-live';
import type { ChartModel } from './chart-svg';
import { liveChartTable, liveStamp } from './wordml-live';

const paragraph = (text: string, kind: 'text' | 'strong' | 'em'): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind, text }] : [] });
const table = (columns: string[], rows: string[][]): NativeBlock => ({ kind: 'table', columns, rows: rows.map((cells) => ({ cells, links: cells.map(() => []) })) });

export function liveAsBlocks({ title, body, notes, asOf }: LiveData): NativeBlock[] {
  const values = body.kind === 'chart' ? liveChartTable(body.chart) : body.kind === 'table' ? body : null;
  return [...(title ? [paragraph(title, 'strong')] : []), values ? table(values.columns, values.rows) : paragraph('text' in body ? body.text : '', body.kind === 'number' ? 'strong' : 'text'), ...[...notes, liveStamp(asOf)].filter(Boolean).map((n) => paragraph(n, 'em'))];
}
export const flatLive = (blocks: readonly NativeBlock[]): NativeBlock[] => blocks.flatMap((b) => (b.kind === 'live' ? liveAsBlocks(b.data) : [b]));

/** Au-delà, les barres dessinées d'une impression ne se lisent plus : il reste le tableau. */
const DRAWN = { names: 12, series: 4 } as const;
/** Modèle dessiné par l'impression ; `null` : le tableau suffit. */
export function livePrintChart(title: string, c: LiveChart): ChartModel | null {
  if (c.names.length > DRAWN.names || c.series.length > DRAWN.series) return null;
  return {
    title,
    categoryHeader: c.header,
    categoryNoun: ['valeur', 'valeurs'],
    categories: c.names,
    series: c.series.map((s, i) => ({ key: String(i), label: s.label, tone: s.tone, values: s.values })),
    unit: c.unit === 'amount' ? { kind: 'amount', currency: c.currency } : c.unit === 'percent' ? { kind: 'percent' } : { kind: 'count', label: c.unit === 'days' ? 'j' : '' },
    ...(c.tones ? { categoryTones: c.tones } : {}),
  };
}
