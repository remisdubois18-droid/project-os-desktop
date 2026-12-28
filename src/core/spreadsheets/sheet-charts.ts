/**
 * Graphiques d'une feuille (D-713) : de vrais graphiques Excel, liés à leurs cases. Changer un nombre dans le classeur change le graphique.
 * À la génération, une plage qui finit sur la ligne d'une liste va jusqu'à sa dernière ligne, dans un modèle composé ici comme dans un
 * modèle importé ; les valeurs lues sont gardées dans le graphique, pour un aperçu qui ne recalcule rien. Logique pure.
 */
import { columnLetters, parseRange } from '../connectors/xlsx-sheet';
import type { SheetChartDesign, SheetChartSize, SheetDesign } from '../contracts/api/documents-template-editor';
import { el, elements, escapeXml, innerText, parseXml, rootElement, serializeXml, textNode, walk, type XmlElement } from '../documents/xml';
import { formatDateFr } from '../domain/dates';
import { serialToIso } from '../imports/xlsx';
import type { ReadCell } from './calc-results';
import { readZone, type Zone } from './sheet-rules';
import { shownNumber, type CellStyles } from './typed-cells';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
/** Taille en pixels du tableur. */
export const CHART_SIZES: Readonly<Record<SheetChartSize, { label: string; width: number; height: number }>> = {
  small: { label: 'Petit', width: 400, height: 240 },
  medium: { label: 'Moyen', width: 560, height: 320 },
  wide: { label: 'Large', width: 820, height: 360 },
};
/** Séries d'un graphique au plus. */
const SERIES_MAX = 6;
/** Couleurs après la couleur du classeur. */
const MORE_COLORS = ['E08A1E', '7A8594', '2E8B78', '9A5BB5', 'C2483C'];

/* ------------------------------------------------------------------ Du modèle au fichier */

/** Zones d'un graphique, ou la raison pour laquelle il ne sera pas dessiné. */
export function chartZones(c: SheetChartDesign, listLine: number | null): { names: Zone; values: Zone; at: Zone } | { why: string } {
  const [names, values, at] = [readZone(c.names), readZone(c.values), readZone(c.at)];
  if (!values) return { why: 'Écrivez les cases des valeurs, par exemple C6:C10.' };
  if (!names || names.c1 !== names.c2) return { why: 'Écrivez les cases des noms, dans une seule colonne, par exemple A6:A10.' };
  if (names.r1 !== values.r1 || names.r2 !== values.r2) return { why: 'Les noms et les valeurs doivent être sur les mêmes lignes.' };
  if (!at || at.r1 !== at.r2 || at.c1 !== at.c2) return { why: 'Écrivez la case où placer le graphique, par exemple H2.' };
  if (listLine !== null && values.r2 > listLine) return { why: 'Ces cases sont sous la ligne d’une liste : arrêtez-vous à la ligne de la liste.' };
  if (values.c2 - values.c1 >= SERIES_MAX) return { why: `Un graphique compare au plus ${SERIES_MAX} colonnes.` };
  if (c.form === 'pie' && values.c1 !== values.c2) return { why: 'Un graphique en secteurs montre une seule colonne de valeurs.' };
  return { names, values, at };
}

/** Largeur d'une colonne sans réglage et hauteur d'une ligne, en pixels. */
const COLUMN_PX = 64;
const ROW_PX = 20;
/** Lignes couvertes par un graphique de cette taille. */
export const chartLines = (size: SheetChartSize): number => Math.ceil(CHART_SIZES[size].height / ROW_PX);
/** Cases remplies que le graphique cacherait, d'après la largeur des colonnes ; `null` : aucune. */
export function chartCovers(s: SheetDesign, c: SheetChartDesign, listLine: number | null): string | null {
  const at = readZone(c.at);
  if (!at) return null;
  const size = CHART_SIZES[c.size];
  let right = at.c1;
  for (let left = size.width; left > 0; right++) left -= (s.widths[right] ?? 0) * 7 + 5 || COLUMN_PX;
  const bottom = at.r1 - 1 + chartLines(c.size);
  const filled = (line: number, col: number) => (s.rows[line - 1]?.[col]?.text ?? '') !== '';
  for (let col = at.c1; col < right; col++) {
    for (let line = at.r1; line <= Math.min(bottom, s.rows.length); line++) if (filled(line, col)) return `${columnLetters(col)}${line}`;
    // La liste descend sous sa ligne : un graphique posé plus bas la couvrirait.
    if (listLine !== null && bottom >= listLine && filled(listLine, col)) return `${columnLetters(col)}${listLine}`;
  }
  return null;
}

export const sheetPrefix = (name: string): string => `'${name.replace(/'/g, "''")}'!`;
const cited = (sheet: string, z: Zone): string => `${sheetPrefix(sheet)}$${columnLetters(z.c1)}$${z.r1}${z.r1 === z.r2 && z.c1 === z.c2 ? '' : `:$${columnLetters(z.c2)}$${z.r2}`}`;

const look = (size: number, bold = false) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="1C2330"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="fr-FR"/></a:p></c:txPr>`;
const solid = (color: string) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;

function chartXml(s: SheetDesign, c: SheetChartDesign, zones: { names: Zone; values: Zone }, accent: string): string {
  const { names, values } = zones;
  const several = values.c1 !== values.c2;
  const pie = c.form === 'pie';
  const series = Array.from({ length: values.c2 - values.c1 + 1 }, (_, i) => {
    const col = values.c1 + i;
    const color = i === 0 ? accent : MORE_COLORS[i - 1]!;
    // Le nom d'une série est l'en-tête de sa colonne, juste au-dessus des valeurs.
    const header = values.r1 > 1 && (s.rows[values.r1 - 2]?.[col]?.text ?? '') !== '';
    // Une couleur par part, écrite : un classeur sans thème n'en propose pas partout.
    const slices = pie ? Array.from({ length: 24 }, (_, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${solid([accent, ...MORE_COLORS][k % (MORE_COLORS.length + 1)]!)}<a:ln w="9525">${solid('FFFFFF')}</a:ln></c:spPr></c:dPt>`).join('') : '';
    const shape = c.form === 'line' ? `<c:spPr><a:ln w="28575" cap="rnd">${solid(color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${solid(color)}</c:spPr></c:marker>` : pie ? '' : `<c:spPr>${solid(color)}</c:spPr><c:invertIfNegative val="0"/>`;
    const labels = pie ? `<c:dLbls>${look(900)}<c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="0"/></c:dLbls>` : '';
    return (
      `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${header ? `<c:tx><c:strRef><c:f>${escapeXml(cited(s.name, { r1: values.r1 - 1, r2: values.r1 - 1, c1: col, c2: col }))}</c:f></c:strRef></c:tx>` : ''}${shape}${slices}${labels}` +
      `<c:cat><c:strRef><c:f>${escapeXml(cited(s.name, names))}</c:f></c:strRef></c:cat><c:val><c:numRef><c:f>${escapeXml(cited(s.name, { ...values, c1: col, c2: col }))}</c:f></c:numRef></c:val>${c.form === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`
    );
  }).join('');
  const across = c.form === 'bar';
  const thin = (color: string) => `<c:spPr><a:ln w="9525">${solid(color)}</a:ln></c:spPr>`;
  const axes = pie
    ? ''
    : `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="${across ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${across ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${thin('A6A6A6')}${look(900)}<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      `<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${across ? 'b' : 'l'}"/><c:majorGridlines>${thin('E1E5EA')}</c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${look(900)}<c:crossAx val="111111111"/><c:crosses val="${across ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  const plot = pie
    ? `<c:pieChart><c:varyColors val="1"/>${series}<c:firstSliceAng val="0"/></c:pieChart>`
    : c.form === 'line'
      ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/><c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>`
      : `<c:barChart><c:barDir val="${across ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${series}<c:gapWidth val="60"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>`;
  const title = c.title.trim()
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="fr-FR" sz="1200" b="1">${solid('1C2330')}</a:rPr><a:t>${escapeXml(c.title.trim())}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : '<c:autoTitleDeleted val="1"/>';
  return (
    `${HEAD}<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_R}"><c:roundedCorners val="0"/><c:chart>${title}<c:plotArea><c:layout/>${plot}${axes}</c:plotArea>` +
    `${pie || several ? `<c:legend><c:legendPos val="${pie ? 'r' : 'b'}"/><c:overlay val="0"/>${look(900)}</c:legend>` : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${solid('FFFFFF')}<a:ln w="9525">${solid('C9D0D9')}</a:ln></c:spPr></c:chartSpace>`
  );
}

export interface SheetDrawing {
  /** Parties du fichier : dessin, graphiques et leurs relations. */
  parts: { name: string; text: string }[];
  /** Types à déclarer. */
  overrides: { name: string; type: string }[];
  /** Relations de la feuille. */
  sheetRels: string;
}
const rels = (list: readonly (readonly [id: string, type: string, target: string])[]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${NS_R}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const EMU = 9525;
export const DRAWING_REL = 'rId1';

/** Image posée sur une feuille, à la taille de l'écran, en pixels. */
export interface SheetPicture {
  at: string;
  alt: string;
  width: number;
  height: number;
  /** Sa partie, vue du dessin. */
  target: string;
}

/** Dessin d'une feuille ; `drawing` : son rang dans le classeur, `firstChart` : celui de son premier graphique. `null` : rien à dessiner. */
export function sheetDrawing(s: SheetDesign, listLine: number | null, accent: string, drawing: number, firstChart: number, logo?: SheetPicture): SheetDrawing | null {
  const drawn = (s.charts ?? []).flatMap((c) => {
    const zones = chartZones(c, listLine);
    return 'why' in zones ? [] : [{ c, zones }];
  });
  if (drawn.length === 0 && !logo) return null;
  const anchors = drawn.map(({ c, zones }, i) => {
    const { width, height } = CHART_SIZES[c.size];
    return `<xdr:oneCellAnchor><xdr:from><xdr:col>${zones.at.c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${zones.at.r1 - 1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${width * EMU}" cy="${height * EMU}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Graphique ${i + 1}" descr="${escapeXml(c.title.trim() || `Graphique ${i + 1}`)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`;
  });
  const picture = drawn.length + 1;
  if (logo) {
    // Une case illisible se corrige à l'écran : en attendant, l'image est en haut à gauche.
    const from = readZone(logo.at) ?? { c1: 0, r1: 1 };
    const size = `cx="${logo.width * EMU}" cy="${logo.height * EMU}"`;
    anchors.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${from.c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${from.r1 - 1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext ${size}/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${picture + 1}" name="Image" descr="${escapeXml(logo.alt.trim() || 'Logo')}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${picture}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`);
  }
  const chartName = (i: number) => `chart${firstChart + i}.xml`;
  return {
    parts: [
      { name: `xl/drawings/drawing${drawing}.xml`, text: `${HEAD}<xdr:wsDr xmlns:xdr="${NS_XDR}" xmlns:a="${NS_A}" xmlns:r="${NS_R}">${anchors.join('')}</xdr:wsDr>` },
      { name: `xl/drawings/_rels/drawing${drawing}.xml.rels`, text: rels([...drawn.map((_, i) => [`rId${i + 1}`, 'chart', `../charts/${chartName(i)}`] as const), ...(logo ? [[`rId${picture}`, 'image', logo.target] as const] : [])]) },
      ...drawn.map(({ c, zones }, i) => ({ name: `xl/charts/${chartName(i)}`, text: chartXml(s, c, zones, accent) })),
    ],
    overrides: [
      { name: `/xl/drawings/drawing${drawing}.xml`, type: 'application/vnd.openxmlformats-officedocument.drawing+xml' },
      ...drawn.map((_, i) => ({ name: `/xl/charts/${chartName(i)}`, type: 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml' })),
    ],
    sheetRels: rels([[DRAWING_REL, 'drawing', `../drawings/drawing${drawing}.xml`]]),
  };
}

/* ------------------------------------------------------------------ Du modèle au document produit */

export interface FilledSheet {
  /** Lignes de liste : ligne du modèle → dernière ligne écrite. */
  grown: ReadonlyMap<number, number>;
  /** Cases de la feuille produite, « ligne:colonne ». */
  cells: ReadonlyMap<string, ReadCell>;
}
/** Points gardés au plus dans un graphique : au-delà, le tableur les lit à l'ouverture. */
const CACHE_MAX = 5000;

const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
const prefixOf = (e: XmlElement) => e.name.slice(0, e.name.length - local(e).length);

/** Graphique d'un document produit : ses plages suivent les lignes ajoutées. `null` : rien à changer. */
export function filledChart(xml: string, sheets: ReadonlyMap<string, FilledSheet>, styles: CellStyles | null, date1904 = false): string | null {
  const doc = parseXml(xml);
  let changed = false;
  let dates: string | null = null;
  walk(rootElement(doc), (ref, parent) => {
    if (local(ref) !== 'strRef' && local(ref) !== 'numRef') return;
    const f = elements(ref).find((x) => local(x) === 'f');
    const m = f && /^(?:'((?:[^']|'')+)'|([^'!]+))!(.+)$/.exec(innerText(f).trim());
    const sheet = m && sheets.get((m[1] ?? m[2]!).replace(/''/g, "'"));
    const zone = m && parseRange(m[3]!);
    if (!f || !m || !sheet || !zone) return false;
    const end = zone.c1 === zone.c2 ? sheet.grown.get(zone.r2) : undefined;
    const last = end ?? zone.r2;
    const moved = last !== zone.r2;
    if (moved) f.children = [textNode(cited((m[1] ?? m[2]!).replace(/''/g, "'"), { ...zone, r2: last }))];
    changed ||= moved;
    const kept = ref.children.filter((x) => !(x.type === 'element' && /^(?:str|num)Cache$/.test(local(x))));
    const count = (last - zone.r1 + 1) * (zone.c2 - zone.c1 + 1);
    const cells: (ReadCell | undefined)[] = [];
    if (count <= CACHE_MAX) for (let line = zone.r1; line <= last; line++) for (let col = zone.c1; col <= zone.c2; col++) cells.push(sheet.cells.get(`${line}:${col}`));
    // Trop de points, ou une valeur que seul le tableur sait calculer : il relira les cases.
    if (count > CACHE_MAX || cells.some((c) => c && c.value === undefined)) {
      if (moved) ref.children = kept;
      return false;
    }
    const p = prefixOf(ref);
    const values = cells.map((c) => c?.value ?? null);
    // Un format propre au tableur ne se lit pas par son numéro : celui que le graphique gardait reste.
    const had = ref.children.filter((x) => x.type === 'element').find((x) => /^(?:str|num)Cache$/.test(local(x)));
    const before = had && elements(had).filter((x) => local(x) === 'formatCode').map(innerText)[0];
    const code = cells.map((c) => (c && typeof c.value === 'number' ? (styles?.codeAt(c.style) ?? null) : null)).find((x) => x !== null) ?? before ?? 'General';
    // Des noms qui sont des dates ou des nombres : lus comme du texte, ils perdraient leur format.
    const numeric = local(ref) === 'numRef' || (local(parent) === 'cat' && values.some((v) => typeof v === 'number') && values.every((v) => v === null || typeof v === 'number'));
    if (numeric) ref.name = `${p}numRef`;
    if (numeric && local(parent) === 'cat' && code.includes('yy')) dates ??= code;
    const points = values.flatMap((v, i) => {
      if (v === null || v === '' || (numeric && typeof v !== 'number')) return [];
      const text = numeric || typeof v !== 'number' ? String(v) : code.includes('yy') ? formatDateFr(serialToIso(v, date1904).slice(0, 10)) : shownNumber(v, code === 'General' ? null : code);
      return [el(`${p}pt`, { idx: String(i) }, [el(`${p}v`, {}, [textNode(text)])])];
    });
    const cache = el(`${p}${numeric ? 'num' : 'str'}Cache`, {}, [...(numeric ? [el(`${p}formatCode`, {}, [textNode(code)])] : []), el(`${p}ptCount`, { val: String(count) }), ...points]);
    ref.children = [...kept.slice(0, kept.indexOf(f) + 1), cache, ...kept.slice(kept.indexOf(f) + 1)];
    changed = true;
    return false;
  });
  // LibreOffice ne lit pas le format des dates dans les valeurs gardées : l'axe le porte aussi.
  if (dates !== null) {
    walk(rootElement(doc), (e, parent) => {
      const said = e.attrs.find((a) => a.name === 'formatCode');
      if (said?.raw === 'General' && local(e) === 'numFmt' && /^(?:cat|date)Ax$/.test(local(parent))) said.raw = escapeXml(dates!);
    });
  }
  return changed ? serializeXml(doc) : null;
}
