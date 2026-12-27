/**
 * Graphique du projet sur une diapositive libre (D-694) : un vrai graphique PowerPoint, dont les valeurs sont comptées à la génération.
 * Le modèle garde une seule part, nommée `{{liste.colonne}}` ; la série porte `{{liste.montant}}` quand elle additionne une colonne.
 *
 * Les valeurs sont écrites dans le graphique même, sans classeur Excel incorporé : un fichier incorporé est un contenu actif, que
 * Project OS signale à chaque ouverture. « Modifier les données » n'y est donc pas possible dans PowerPoint ; couleurs et forme, si.
 * Logique pure.
 */
import type { ChartForm, FreeBlock } from '../contracts/api/documents-template-editor';
import { parsePlaceholder, PLACEHOLDER_RE, type PlaceholderName } from '../documents/wordml-slots';
import { missingMarker, type RenderCell, type RenderModel } from '../documents/wordml';
import { el, elements, escapeXml, firstElement, innerText, rootElement, textNode, walk, type XmlDocument, type XmlElement } from '../documents/xml';
import { clip, HEAD } from './deck-shapes';

const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
/** Parts au plus selon la forme ; les plus petites sont alors réunies sous « Autres ». */
export const CHART_PARTS_MAX: Readonly<Record<ChartForm, number>> = { column: 12, bar: 12, line: 24, pie: 6 };
export const CHART_EMPTY = 'Non renseigné';
export const CHART_OTHERS = 'Autres';

/* ------------------------------------------------------------------ Écriture dans le modèle */

const FACE = '<a:latin typeface="+mn-lt"/><a:cs typeface="+mn-cs"/>';
const textLook = (size: number, bold = false) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>${FACE}</a:defRPr></a:pPr><a:endParaRPr lang="fr-FR"/></a:p></c:txPr>`;
const LINE = '<a:solidFill><a:srgbClr val="A6A6A6"/></a:solidFill>';
const fill = (n: number) => `<a:solidFill><a:schemeClr val="accent${n}"/></a:solidFill>`;

/** Graphique d'un modèle : une seule part, qui porte les données de la liste. */
export function chartXml(b: Extract<FreeBlock, { kind: 'chart' }>): string {
  const pie = b.form === 'pie';
  const shape = b.form === 'line' ? `<c:spPr><a:ln w="34925" cap="rnd">${fill(1)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="7"/><c:spPr>${fill(1)}</c:spPr></c:marker>` : pie ? '' : `<c:spPr>${fill(1)}</c:spPr><c:invertIfNegative val="0"/>`;
  const labels = `<c:dLbls>${textLook(1200)}${b.form === 'line' ? '<c:dLblPos val="t"/>' : '<c:dLblPos val="outEnd"/>'}<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;
  const series =
    `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${escapeXml(b.sum ?? 'Nombre')}</c:v></c:tx>${shape}${labels}` +
    `<c:cat><c:strLit><c:ptCount val="1"/><c:pt idx="0"><c:v>${escapeXml(b.category)}</c:v></c:pt></c:strLit></c:cat>` +
    `<c:val><c:numLit><c:formatCode>General</c:formatCode><c:ptCount val="1"/><c:pt idx="0"><c:v>1</c:v></c:pt></c:numLit></c:val>${b.form === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`;
  const across = b.form === 'bar';
  const axes = pie
    ? ''
    : `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="${across ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${across ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">${LINE}</a:ln></c:spPr>${textLook(1200)}<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      // La valeur est écrite sur chaque part : l'axe qui la répéterait est caché.
      `<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="1"/><c:axPos val="${across ? 't' : 'l'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
  const plot = pie
    ? `<c:pieChart><c:varyColors val="1"/>${series}<c:firstSliceAng val="0"/></c:pieChart>`
    : b.form === 'line'
      ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/><c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>`
      : `<c:barChart><c:barDir val="${across ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${series}<c:gapWidth val="60"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>`;
  const title = b.title.trim()
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1600" b="1"/></a:pPr><a:r><a:rPr lang="fr-FR" sz="1600" b="1"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>${FACE}</a:rPr><a:t>${escapeXml(clip(b.title))}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : '<c:autoTitleDeleted val="1"/>';
  return (
    `${HEAD}<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}"><c:roundedCorners val="0"/><c:chart>${title}<c:plotArea><c:layout/>${plot}${axes}</c:plotArea>` +
    `${pie ? `<c:legend><c:legendPos val="r"/><c:overlay val="0"/>${textLook(1200)}</c:legend>` : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`
  );
}

/* ------------------------------------------------------------------ Lecture du modèle */

export interface ChartSource {
  slot: string;
  category: string;
  /** Colonne additionnée ; `null` : on compte les éléments. */
  sum: string | null;
}
interface FoundSeries extends ChartSource {
  series: XmlElement;
  form: ChartForm;
}

const FORMS: Readonly<Record<string, ChartForm>> = { 'c:barChart': 'column', 'c:lineChart': 'line', 'c:pieChart': 'pie' };
/** Un texte fait d'un seul emplacement de liste. */
function onlyColumn(text: string): (PlaceholderName & { column: string }) | null {
  const found = [...text.trim().matchAll(PLACEHOLDER_RE)];
  const name = found.length === 1 && found[0]![0] === text.trim() ? parsePlaceholder(found[0]![1]!) : null;
  return name?.column ? { slot: name.slot, column: name.column } : null;
}
const valuesIn = (e: XmlElement | undefined): string[] => {
  const out: string[] = [];
  if (e) walk(e, (x) => void (x.name === 'c:v' && out.push(innerText(x))));
  return out;
};

/** Séries à remplir. Un graphique lié à un classeur n'en est pas : ses valeurs viennent de là. */
function seriesToFill(doc: XmlDocument): FoundSeries[] {
  const root = rootElement(doc);
  if (firstElement(root, 'c:externalData')) return [];
  const out: FoundSeries[] = [];
  walk(root, (e, parent) => {
    const form = e.name === 'c:ser' ? FORMS[parent.name] : undefined;
    if (!form) return;
    const cats = valuesIn(firstElement(e, 'c:cat'));
    const category = cats.length === 1 ? onlyColumn(cats[0]!) : null;
    if (!category) return false;
    const sum = onlyColumn(valuesIn(firstElement(e, 'c:tx')).join(''));
    out.push({ series: e, form, slot: category.slot, category: category.column, sum: sum?.slot === category.slot ? sum.column : null });
    return false;
  });
  return out;
}

export const chartSources = (doc: XmlDocument): ChartSource[] => seriesToFill(doc).map(({ slot, category, sum }) => ({ slot, category, sum }));

/* ------------------------------------------------------------------ Valeurs */

export interface ChartParts {
  names: string[];
  values: number[];
  /** Écriture des nombres dans le graphique (« 12 000 € »). */
  code: string;
}

interface Part {
  name: string;
  value: number;
  date: string | null;
  empty: boolean;
}
/** Réunit des dates par mois (`length` 7), ou par année (4) ; `parts` est déjà dans l'ordre du temps. */
function byPeriod(parts: readonly Part[], length: 7 | 4): Part[] {
  const out = new Map<string, Part>();
  for (const p of parts) {
    const date = p.date?.slice(0, length) ?? null;
    const name = date === null ? p.name : date.split('-').reverse().join('/');
    const was = out.get(name);
    out.set(name, { name, value: (was?.value ?? 0) + p.value, date, empty: p.empty });
  }
  return [...out.values()];
}

/** Compte ou additionne les lignes d'une liste, une part par valeur. */
export function chartParts(list: RenderModel['lists'][string], source: Pick<ChartSource, 'category' | 'sum'>, form: ChartForm, sample = false): ChartParts {
  const groups = new Map<string, { value: number; date: string | null; empty: boolean }>();
  let code: string | null = null;
  list.rows.forEach((row, i) => {
    const cell: RenderCell | undefined = row.cells[source.category];
    const empty = !cell?.text?.trim();
    const name = empty ? CHART_EMPTY : cell!.text!.replace(/\s+/g, ' ').trim();
    const typed = source.sum === null ? undefined : row.cells[source.sum]?.typed;
    const number = typed && typed.kind !== 'date' ? typed.value : sample ? i + 1 : 0;
    if (typed && typed.kind !== 'date') code ??= typed.code;
    const g = groups.get(name) ?? { value: 0, date: cell?.typed?.kind === 'date' ? cell.typed.iso : null, empty };
    g.value += source.sum === null ? 1 : number;
    groups.set(name, g);
  });
  let all: Part[] = [...groups].map(([name, g]) => ({ name, ...g }));
  const dated = all.some((g) => g.date !== null) && all.every((g) => g.date !== null || g.empty);
  // Des dates se suivent dans le temps ; une courbe garde l'ordre de la liste ; sinon, la plus grande part d'abord.
  if (dated) all.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  else if (form !== 'line') all.sort((a, b) => b.value - a.value);
  const max = CHART_PARTS_MAX[form];
  // Trop de dates : une part par mois, puis par année. Trop d'autres parts : les plus petites ensemble, les autres à leur place.
  if (dated && all.length > max) all = byPeriod(all, 7);
  if (dated && all.length > max) all = byPeriod(all, 4);
  const rest = all.length > max ? [...all].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(max - 1) : [];
  const shown = rest.length ? [...all.filter((g) => !rest.includes(g)), { name: CHART_OTHERS, value: rest.reduce((n, g) => n + g.value, 0) }] : all;
  // Une somme de nombres à virgule se lit sans ses restes de calcul.
  return { names: shown.map((g) => g.name), values: shown.map((g) => Number(g.value.toFixed(6))), code: code ?? 'General' };
}

/** Ce que le graphique a pris dans la liste, pour le compte rendu de génération. */
export interface FilledChart extends ChartSource {
  state: 'filled' | 'unbound' | 'none';
}

const points = (values: readonly string[]) => [el('c:ptCount', { val: String(values.length) }), ...values.map((v, i) => el('c:pt', { idx: String(i) }, [el('c:v', {}, [textNode(v)])]))];

/** Remplit les graphiques d'une partie (modifiée en place). `empty` : ce qui se lit quand la liste n'a aucun élément. */
export function fillCharts(doc: XmlDocument, model: RenderModel, empty: string): FilledChart[] {
  return seriesToFill(doc).map(({ series, form, ...source }) => {
    const list = model.lists[source.slot];
    const parts: ChartParts = !list ? { names: [missingMarker(`${source.slot}.${source.category}`)], values: [0], code: 'General' } : list.rows.length === 0 ? { names: [empty], values: [0], code: 'General' } : chartParts(list, source, form, model.sample);
    const measured = source.sum === null ? 'Nombre' : (list?.rows[0]?.cells[source.sum]?.label.split(' — ').at(-1) ?? source.sum);
    for (const c of elements(series)) {
      if (c.name === 'c:cat') c.children = [el('c:strLit', {}, points(parts.names))];
      if (c.name === 'c:val') c.children = [el('c:numLit', {}, [el('c:formatCode', {}, [textNode(parts.code)]), ...points(parts.values.map(String))])];
      if (c.name === 'c:tx') c.children = [el('c:v', {}, [textNode(measured)])];
      // Étiquettes retirées dans PowerPoint : rien à écrire. Une étiquette réglée à part se place avant l'écriture commune.
      if (c.name === 'c:dLbls' && parts.code !== 'General' && !firstElement(c, 'c:numFmt') && !firstElement(c, 'c:delete')) c.children.splice(c.children.findLastIndex((x) => x.type === 'element' && x.name === 'c:dLbl') + 1, 0, el('c:numFmt', { formatCode: parts.code, sourceLinked: '0' }));
    }
    // L'axe part de zéro, sinon deux parts proches paraîtraient très différentes ; une somme négative a besoin de la place en dessous.
    if (parts.values.some((v) => v < 0)) walk(rootElement(doc), (e) => void (e.name === 'c:scaling' && (e.children = e.children.filter((c) => c.type !== 'element' || c.name !== 'c:min'))));
    return { ...source, state: !list ? 'unbound' : list.rows.length === 0 ? 'none' : 'filled' };
  });
}
