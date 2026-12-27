/**
 * Option ECharts fabriquée à partir du modèle neutre (`model.ts`) et des couleurs du thème (`colors.ts`) : fonction pure,
 * essayée sous Node. Objet simple, sans type d'ECharts (seul `echarts-setup.ts` importe la bibliothèque).
 *
 * - Valeur absente : `'-'`, la marque d'ECharts pour « pas de donnée » (aucune barre, jamais 0).
 * - Accessibilité : la description générée par ECharts est coupée (`aria.label.enabled: false`) ; le produit écrit la
 *   sienne. Motifs (`decal`) par série pour ne pas dépendre de la couleur seule, plus la légende et le tableau.
 * - Sécurité : aucun `formatter` d'info-bulle qui rend du HTML ; l'info-bulle garde la mise en forme par défaut d'ECharts,
 *   qui échappe les noms. Les libellés d'axe sont du texte SVG. Tout `formatter` de libellé est une fonction : une chaîne
 *   ferait interpréter `{a}`, `{b}`… d'un libellé saisi par l'utilisateur.
 * - Animation coupée : le dessin est le même à l'écran, à l'impression et dans les essais.
 */
import type { ChartColors } from './colors';
import type { ChartModel, ChartSeries, ChartTone } from './model';
import { valueText } from './model';

/** Motifs par rang de série (ou de catégorie pour un graphique à une série) : aucun, hachures, points, hachures inverses. */
function decal(rank: number, color: string): Record<string, unknown> {
  switch (rank % 4) {
    case 1:
      return { color, symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: Math.PI / 4 };
    case 2:
      return { color, symbol: 'circle', symbolSize: 0.8, dashArrayX: [[4, 4]], dashArrayY: [4, 4] };
    case 3:
      return { color, symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: -Math.PI / 4 };
    default:
      return { symbol: 'none' };
  }
}

const CATEGORY_LABEL_WIDTH = 160;
/** Petit graphique d'un encart : « Montant commandé » passe sur deux lignes au lieu de toucher son voisin. */
const COMPACT_LABEL_WIDTH = 62;
const LEGEND_LINE = 24;

/** Barres mises bout à bout (D-577) : aucun nombre sur les morceaux, le total au bout du dernier morceau dessiné. */
function asStacked(bar: Record<string, unknown>, model: ChartModel, rank: number, fmt: (v: number) => string): Record<string, unknown> {
  const data = (bar.data as unknown[]).map((v, i) => {
    const last = model.series.reduce((k, s, n) => (s.values[i] ? n : k), -1);
    const total = model.series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0);
    return rank === last ? { value: v, label: { show: true, formatter: () => fmt(total) } } : v;
  });
  return { ...bar, stack: 'total', data, label: { ...(bar.label as object), position: model.horizontal ? 'right' : 'top', show: false } };
}

/**
 * Série en courbe (BAO-19, `shape: 'line'`) tirée de la série en barres : mêmes nom, libellés et données (`'-'` = trou, jamais 0 ;
 * `connectNulls: false`), sans largeur de barre ni coins arrondis ; trait pointillé pour `dashed`. Une série sans `shape` n'y passe pas.
 */
function asLine(bar: Record<string, unknown>, s: ChartSeries, color: string): Record<string, unknown> {
  const line: Record<string, unknown> = { ...bar, type: 'line' };
  delete line.barMaxWidth;
  line.itemStyle = { color };
  line.lineStyle = { color, width: 2, type: s.dashed ? 'dashed' : 'solid' };
  line.symbol = 'circle';
  line.symbolSize = 6;
  line.connectNulls = false;
  return line;
}

export function buildOption(model: ChartModel, colors: ChartColors, { compact = false }: { compact?: boolean } = {}): Record<string, unknown> {
  const tone = (t: ChartTone) => colors.tones[t];
  const fmt = (v: number) => valueText(model.unit, v);
  const textStyle = { color: colors.text, fontFamily: colors.font || undefined };
  const legend = model.series.length > 1;
  const categoryAxis = {
    type: 'category',
    data: model.categories,
    axisLine: { lineStyle: { color: colors.axis } },
    axisTick: { show: false },
    axisLabel: { color: colors.text, interval: model.manyCategories ? 'auto' : 0, hideOverlap: model.manyCategories === true, overflow: compact ? 'break' : 'truncate', width: model.horizontal ? CATEGORY_LABEL_WIDTH : compact ? COMPACT_LABEL_WIDTH : undefined },
  };
  const valueAxis = {
    type: 'value',
    // Relance 1 : 0 au moins, mais un montant négatif (avoir) reste dans le dessin comme dans le tableau ; pour cent : 0.
    min: model.unit.kind === 'percent' ? 0 : (extent: { min: number }) => Math.min(0, extent.min),
    // L'axe englobe toujours le repère (une enveloppe au-dessus des barres resterait sinon hors du dessin).
    // Un nombre d'éléments n'a pas de demi.
    ...(model.unit.kind === 'count' && model.unit.label === '' ? { minInterval: 1 } : {}),
    max: model.unit.kind === 'percent' ? 100 : model.marker ? (extent: { max: number }) => Math.max(extent.max, model.marker!.value) : undefined,
    ...(model.whole ? { minInterval: 1 } : {}),
    axisLabel: { color: colors.text, formatter: model.whole ? (v: number) => String(v) : fmt, show: !compact },
    axisLine: { show: false },
    splitLine: { lineStyle: { color: colors.grid } },
  };
  const single = model.series.length === 1 && model.categoryTones;
  const series = model.series.map((s, k) => ({
    type: 'bar',
    name: s.label,
    barMaxWidth: compact ? 28 : 40,
    itemStyle: { color: tone(s.tone), borderRadius: model.horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0], decal: decal(k, colors.decal) },
    label: model.horizontal || compact ? { show: true, position: model.horizontal ? 'right' : 'top', color: colors.text, formatter: (p: { value: unknown }) => (typeof p.value === 'number' ? fmt(p.value) : '') } : { show: false },
    data: s.values.map((v, i) => {
      if (v === null || v === undefined) return '-';
      const ct = single ? model.categoryTones![i] : undefined;
      return ct ? { value: v, itemStyle: { color: tone(ct), decal: decal(i, colors.decal) } } : v;
    }),
    ...(k === 0 && model.marker
      ? {
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: tone('envelope'), type: 'dashed', width: 2 },
            label: { color: colors.text, formatter: () => `${model.marker!.label} : ${fmt(model.marker!.value)}`, position: 'insideEndTop' },
            data: [model.horizontal ? { xAxis: model.marker.value } : { yAxis: model.marker.value }],
          },
        }
      : {}),
  }));
  return {
    animation: false,
    aria: { enabled: true, label: { enabled: false }, decal: { show: true } },
    textStyle,
    color: model.series.map((s) => tone(s.tone)),
    grid: { left: 8, right: model.horizontal ? 56 : 16, top: legend ? 36 + ((model.legendLines ?? 1) - 1) * LEGEND_LINE : compact ? 20 : 16, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    legend: legend ? { show: true, top: 0, textStyle, itemGap: 16 } : { show: false },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      className: 'chart-tooltip',
      backgroundColor: colors.surface,
      borderColor: colors.border,
      textStyle: { color: colors.text },
      valueFormatter: (v: unknown) => (typeof v === 'number' ? fmt(v) : '—'),
    },
    xAxis: model.horizontal ? valueAxis : categoryAxis,
    yAxis: model.horizontal ? { ...categoryAxis, inverse: true } : valueAxis,
    series: series.map((o, k) => (model.series[k]!.shape === 'line' ? asLine(o, model.series[k]!, tone(model.series[k]!.tone)) : model.stacked ? asStacked(o, model, k, fmt) : o)),
  };
}
