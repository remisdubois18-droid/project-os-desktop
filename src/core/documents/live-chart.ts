/**
 * Graphique du projet dans une page Word (D-718) : un vrai graphique, dont Word change les couleurs et la forme. Ses valeurs sont écrites
 * dans le graphique même, sans classeur incorporé, qui serait un contenu actif : « Modifier les données » n'y est donc pas possible.
 * L'écriture et la relecture vont ensemble. Logique pure.
 */
import type { LiveChart } from '../contracts/api/documents-live';
import type { ReportUnit } from '../contracts/report-widget';
import { CHART_PALETTE, type ChartTone } from './chart-svg';
import { attr, elements, escapeXml, firstElement, innerText, rootElement, walk, type XmlDocument, type XmlElement } from './xml';

const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
/** L'avancement a la couleur du prévu dans les impressions ; ici, deux séries voisines doivent se distinguer. */
export const LIVE_PALETTE: Readonly<Record<ChartTone, string>> = { ...CHART_PALETTE, progress: '#2f7d4f' };
const hex = (tone: ChartTone) => LIVE_PALETTE[tone].slice(1).toUpperCase();
const TONE_OF = new Map((Object.keys(LIVE_PALETTE) as ChartTone[]).map((t) => [hex(t), t]));
const MOST = { names: 200, series: 12 } as const;
/** Au-delà, les valeurs écrites sur chaque barre se chevaucheraient. */
const LABELLED_BARS = 40;

/* ------------------------------------------------------------------ Écriture */

const codeOf = (unit: ReportUnit, currency: string): string =>
  unit === 'amount' ? `#,##0.00" ${currency.replace(/["\\]/g, '')}"` : unit === 'percent' ? '0" %"' : unit === 'days' ? 'General" j"' : unit === 'other' && currency ? `General" ${currency.replace(/["\\]/g, '')}"` : 'General';
const look = (size: number, color = '404040') => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="fr-FR"/></a:p></c:txPr>`;
const fill = (tone: ChartTone) => `<a:solidFill><a:srgbClr val="${hex(tone)}"/></a:solidFill>`;
const points = (values: readonly (string | null)[]) => `<c:ptCount val="${values.length}"/>${values.map((v, i) => (v === null ? '' : `<c:pt idx="${i}"><c:v>${escapeXml(v)}</c:v></c:pt>`)).join('')}`;

export function liveChartXml(c: LiveChart): string {
  const line = c.form === 'line';
  const code = codeOf(c.unit, c.currency);
  const labelled = line ? c.series.length === 1 : c.series.length * c.names.length <= LABELLED_BARS;
  // Bout à bout, une part nulle n'a pas de place où écrire son zéro.
  const shown = c.stacked ? `${code};-${code};""` : code;
  const labels = labelled
    ? `<c:dLbls><c:numFmt formatCode="${escapeXml(shown)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${look(900, c.stacked ? 'FFFFFF' : '404040')}<c:dLblPos val="${line ? 't' : c.stacked ? 'ctr' : 'outEnd'}"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`
    : '';
  const cat = `<c:cat><c:strLit>${points(c.names)}</c:strLit></c:cat>`;
  const series = c.series
    .map((s, i) => {
      const shape = line
        ? `<c:spPr><a:ln w="28575" cap="rnd">${fill(s.tone)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${fill(s.tone)}</c:spPr></c:marker>`
        : `<c:spPr>${fill(s.tone)}</c:spPr><c:invertIfNegative val="0"/>${(c.tones ?? []).map((t, n) => `<c:dPt><c:idx val="${n}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${fill(t)}</c:spPr></c:dPt>`).join('')}`;
      const values = s.values.map((v) => (v === null ? null : String(v)));
      return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${escapeXml(s.label)}</c:v></c:tx>${shape}${labels}${cat}<c:val><c:numLit><c:formatCode>${escapeXml(code)}</c:formatCode>${points(values)}</c:numLit></c:val>${line ? '<c:smooth val="0"/>' : ''}</c:ser>`;
    })
    .join('');
  const plot = line
    ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/><c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>`
    : `<c:barChart><c:barDir val="${c.across ? 'bar' : 'col'}"/><c:grouping val="${c.stacked ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${series}<c:gapWidth val="50"/>${c.stacked ? '<c:overlap val="100"/>' : ''}<c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>`;
  const grey = '<a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill>';
  // L'axe part de zéro, sauf s'il faut de la place en dessous.
  const fromZero = c.series.some((s) => s.values.some((v) => v !== null && v < 0)) ? '' : '<c:min val="0"/>';
  const axes =
    `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="${c.across ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${c.across ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">${grey}</a:ln></c:spPr>${look(900)}<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx>` +
    `<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/>${fromZero}</c:scaling><c:delete val="${labelled ? 1 : 0}"/><c:axPos val="${c.across ? 'b' : 'l'}"/>${labelled ? '' : `<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E3E3E3"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>`}<c:numFmt formatCode="${escapeXml(code)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${look(900)}<c:crossAx val="111111111"/><c:crosses val="${c.across ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}"><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${plot}${axes}</c:plotArea>` +
    `${c.series.length > 1 ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${look(900)}</c:legend>` : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`
  );
}

/** Taille imprimée, en millimètres : une page A4 garde la largeur, les barres couchées demandent de la hauteur. */
export function liveChartSize(c: LiveChart): { width: number; height: number } {
  const legend = c.series.length > 1 ? 10 : 0;
  const height = c.across ? Math.min(180, Math.max(40, 14 + c.names.length * (c.stacked ? 9 : 5 + 5 * c.series.length))) : 75;
  return { width: 158, height: height + legend };
}

/* ------------------------------------------------------------------ Relecture */

const val = (e: XmlElement | undefined) => (e ? (attr(e, 'val') ?? '') : '');
/** Valeurs écrites dans le graphique, ou gardées par Word à côté d'un classeur. */
function cache(e: XmlElement | undefined): { count: number; at: Map<number, string>; code: string } | null {
  let count = -1;
  let code = 'General';
  const at = new Map<number, string>();
  if (e) {
    walk(e, (x) => {
      if (x.name === 'c:ptCount') count = Number(val(x));
      else if (x.name === 'c:formatCode') code = innerText(x);
      else if (x.name === 'c:pt') {
        const v = firstElement(x, 'c:v');
        at.set(Number(attr(x, 'idx')), v ? innerText(v) : '');
        return false;
      }
      return undefined;
    });
  }
  return Number.isInteger(count) && count >= 1 && count <= MOST.names ? { count, at, code } : null;
}
function toneOf(e: XmlElement | undefined): ChartTone | null {
  let found: string | null = null;
  if (e) walk(e, (x) => void (x.name === 'a:srgbClr' && (found ??= val(x))));
  return found === null ? null : (TONE_OF.get(String(found).toUpperCase()) ?? null);
}
function unitOf(code: string): { unit: ReportUnit; currency: string } {
  const quoted = /"([^"]*)"$/.exec(code)?.[1]?.trim();
  if (quoted === undefined) return { unit: 'count', currency: '' };
  return quoted === '%' ? { unit: 'percent', currency: '' } : code.startsWith('General') ? (quoted === 'j' ? { unit: 'days', currency: '' } : { unit: 'other', currency: quoted }) : { unit: 'amount', currency: quoted };
}

/** Graphique relu dans le fichier ; `null` : autre chose que ce que Project OS écrit. `header` n'y est pas : l'appelant le tient des réglages. */
export function readLiveChart(doc: XmlDocument, header: string): LiveChart | null {
  const chart = firstElement(rootElement(doc), 'c:chart');
  const area = chart && firstElement(chart, 'c:plotArea');
  const plots = area ? elements(area).filter((e) => e.name.endsWith('Chart')) : [];
  const plot = plots[0];
  if (plots.length !== 1 || !plot || (plot.name !== 'c:barChart' && plot.name !== 'c:lineChart')) return null;
  const found = elements(plot, 'c:ser');
  if (found.length === 0 || found.length > MOST.series) return null;
  const names = cache(firstElement(found[0]!, 'c:cat'));
  if (!names) return null;
  const range = Array.from({ length: names.count }, (_, i) => i);
  let unit: ReturnType<typeof unitOf> = { unit: 'count', currency: '' };
  const series: LiveChart['series'] = [];
  for (const s of found) {
    const values = cache(firstElement(s, 'c:val'));
    if (!values || values.count !== names.count) return null;
    unit = unitOf(values.code);
    let label = '';
    const tx = firstElement(s, 'c:tx');
    if (tx) walk(tx, (x) => void (x.name === 'c:v' && (label = innerText(x))));
    const read = range.map((i) => {
      const v = values.at.get(i);
      return v === undefined || v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v);
    });
    series.push({ label, tone: toneOf(firstElement(s, 'c:spPr')) ?? 'planned', values: read });
  }
  const single = found.length === 1 ? elements(found[0]!, 'c:dPt') : [];
  const own = new Map(single.map((d) => [Number(val(firstElement(d, 'c:idx'))), toneOf(firstElement(d, 'c:spPr'))]));
  const line = plot.name === 'c:lineChart';
  return {
    form: line ? 'line' : 'bar',
    across: !line && val(firstElement(plot, 'c:barDir')) === 'bar',
    stacked: val(firstElement(plot, 'c:grouping')) === 'stacked',
    header,
    names: range.map((i) => names.at.get(i) ?? ''),
    series,
    ...(own.size > 0 ? { tones: range.map((i) => own.get(i) ?? series[0]!.tone) } : {}),
    ...unit,
  };
}
