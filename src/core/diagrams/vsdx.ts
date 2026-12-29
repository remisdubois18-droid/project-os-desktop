/**
 * Export Visio d'un schéma (D-884) : la page Visio montre ce que montre l'écran, avec les vraies formes, leurs places, leurs couleurs, les
 * couloirs et les traits accrochés. Mêmes contours que l'export SVG (`shapes.ts`), même cadre (`geometry.ts`) ; le nom de chaque forme est
 * celui que Visio donne à la sienne, et que `from-visio.ts` relit. Aucun identifiant de tâche (`itemId`) ni titre de tâche n'est écrit.
 */
import { escapeXml } from '../documents/xml';
import { VSDX_PX_PER_INCH, vsdxCell as cell, vsdxPackage, type VsdxPart } from '../formats/vsdx-writer';
import { laneBands, LANE_HEADER, nodeBox, shapeOf, type Box } from './geometry';
import type { DiagramModel, DiagramShape } from './model';
import { shapeDrawing } from './shapes';
import { drawingBounds, linkEnds, placeLabel } from './svg-writer';
import { displayLabel, INK, LINE, MARGIN, PALETTE } from './svg-parts';

/** Nom que Visio donne à la forme. */
const VISIO_NAMES: Readonly<Record<DiagramShape, string>> = {
  topic: 'Topic',
  start: 'Start event',
  step: 'Process',
  decision: 'Decision',
  end: 'End event',
  document: 'Document',
  data: 'Data',
  database: 'Database',
  subprocess: 'Subprocess',
  manual: 'Manual operation',
  delay: 'Delay',
  reference: 'Page reference',
  note: 'Annotation',
  person: 'Position',
};

interface Point {
  x: number;
  y: number;
}

const inches = (px: number) => px / VSDX_PX_PER_INCH;
const row = (type: string, index: number, cells: Record<string, number>) => `<Row T="${type}" IX="${index}">${Object.entries(cells).map(([n, v]) => cell(n, v)).join('')}</Row>`;

/** Part d'un quart d'ellipse tracé par une courbe de Bézier. */
const QUARTER = 0.5522847498;

/**
 * Chemin de `shapeDrawing` (`M H V L C A Z`, coordonnées absolues) en lignes de géométrie Visio, en part de la largeur et de la hauteur : la
 * forme se redimensionne dans Visio. Un arc y est toujours une demi-ellipse ; il devient deux courbes.
 */
function geometryRows(path: string, w: number, h: number): string {
  const rows: string[] = [];
  let at: Point = { x: 0, y: 0 };
  let start = at;
  const rel = (p: Point) => [p.x / w, 1 - p.y / h] as const;
  const straight = (type: 'RelMoveTo' | 'RelLineTo', p: Point) => {
    const [X, Y] = rel(p);
    rows.push(row(type, rows.length + 1, { X, Y }));
    at = p;
  };
  const curve = (c1: Point, c2: Point, p: Point) => {
    const [X, Y] = rel(p);
    const [A, B] = rel(c1);
    const [C, D] = rel(c2);
    rows.push(row('RelCubBezTo', rows.length + 1, { X, Y, A, B, C, D }));
    at = p;
  };
  for (const [, command, args] of path.matchAll(/([MHVLCAZ])([^MHVLCAZ]*)/g)) {
    const v = args!.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (command === 'M') {
      start = { x: v[0]!, y: v[1]! };
      straight('RelMoveTo', start);
    } else if (command === 'H') straight('RelLineTo', { x: v[0]!, y: at.y });
    else if (command === 'V') straight('RelLineTo', { x: at.x, y: v[0]! });
    else if (command === 'L') straight('RelLineTo', { x: v[0]!, y: v[1]! });
    else if (command === 'C') curve({ x: v[0]!, y: v[1]! }, { x: v[2]!, y: v[3]! }, { x: v[4]!, y: v[5]! });
    else if (command === 'Z') straight('RelLineTo', start);
    else {
      const [rx, ry, , , sweep, x, y] = v as [number, number, number, number, number, number, number];
      const from = at;
      const to = { x, y };
      const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      const turn = sweep === 1 ? 1 : -1;
      // Quart de tour depuis le départ, dans le sens de l'arc.
      const u = { x: (from.x - center.x) / rx, y: (from.y - center.y) / ry };
      const side = { x: -u.y * rx * turn, y: u.x * ry * turn };
      const apex = { x: center.x + side.x, y: center.y + side.y };
      const begin = { x: from.x - center.x, y: from.y - center.y };
      const shift = (p: Point, d: Point, k: number) => ({ x: p.x + d.x * k, y: p.y + d.y * k });
      curve(shift(from, side, QUARTER), shift(apex, begin, QUARTER), apex);
      curve(shift(apex, begin, -QUARTER), shift(to, side, QUARTER), to);
    }
  }
  return rows.join('');
}

/** Contour d'une forme sans dessin à elle : losange, bouts ronds, ou rectangle. */
function plainOutline(shape: DiagramShape, w: number, h: number): string {
  if (shape === 'decision') return `M${w / 2},0L${w},${h / 2}L${w / 2},${h}L0,${h / 2}Z`;
  if (shape !== 'start' && shape !== 'end') return `M0,0H${w}V${h}H0Z`;
  const r = Math.min(h / 2, w / 2);
  return `M${r},0H${w - r}A${r},${h / 2} 0 0 1 ${w - r},${h}H${r}A${r},${h / 2} 0 0 1 ${r},0Z`;
}

const geometry = (index: number, rows: string, filled: boolean) => `<Section N="Geometry" IX="${index}">${cell('NoFill', filled ? 0 : 1)}${rows}</Section>`;
/** Texte de la forme : taille en points (`px` : taille à l'écran), centré dans son cadre. */
const lettering = (px: number, bold = false) =>
  `<Section N="Character"><Row IX="0">${cell('Color', INK)}${cell('Size', inches(px))}${bold ? cell('Style', 1) : ''}</Row></Section><Section N="Paragraph"><Row IX="0">${cell('HorzAlign', 1)}</Row></Section>`;
const written = (text: string) => (text ? `<Text>${escapeXml(text)}</Text>` : '');

/** Cadre du texte : son centre et sa taille, dans le repère de la forme (pixels, ordonnée vers le bas). */
function textBox(shapeHeight: number, b: Box): string {
  const margins = ['LeftMargin', 'RightMargin', 'TopMargin', 'BottomMargin'].map((n) => cell(n, 0)).join('');
  return (
    cell('TxtPinX', inches(b.x + b.w / 2)) + cell('TxtPinY', inches(shapeHeight - b.y - b.h / 2)) + cell('TxtWidth', inches(b.w)) + cell('TxtHeight', inches(b.h)) +
    cell('TxtLocPinX', inches(b.w / 2)) + cell('TxtLocPinY', inches(b.h / 2)) + margins + cell('VerticalAlign', 1)
  );
}

/** Parties du paquet Visio d'un schéma, à écrire en archive ZIP (`[Content_Types].xml` en tête). */
export function diagramVsdxParts(model: DiagramModel, title: string): VsdxPart[] {
  const bands = laneBands(model);
  const bounds = drawingBounds(model, bands);
  const width = bounds.w + 2 * MARGIN;
  const height = bounds.h + 2 * MARGIN;
  /** Du repère du dessin à celui de la page, en pixels, ordonnée vers le bas. */
  const at = (b: Box): Box => ({ x: b.x - bounds.x + MARGIN, y: b.y - bounds.y + MARGIN, w: b.w, h: b.h });
  const frame = (b: Box) => cell('PinX', inches(b.x + b.w / 2)) + cell('PinY', inches(height - b.y - b.h / 2)) + cell('Width', inches(b.w)) + cell('Height', inches(b.h)) + cell('LocPinX', inches(b.w / 2), 'Width*0.5') + cell('LocPinY', inches(b.h / 2), 'Height*0.5');
  const paint = (fill: string, line: string, px: number) => cell('LineWeight', inches(px)) + cell('LineColor', line) + cell('LinePattern', 1) + cell('FillForegnd', fill) + cell('FillPattern', 1);
  let id = 0;
  const open = (name: string) => `<Shape ID="${++id}" NameU="${name}.${id}" Name="${name}.${id}" Type="Shape" LineStyle="0" FillStyle="0" TextStyle="0">`;
  const shapes: string[] = [];
  const connects: string[] = [];

  for (const band of bands) {
    const b = at({ x: bounds.x, y: band.y, w: bounds.w, h: band.h });
    const head = LANE_HEADER;
    shapes.push(
      open('Swimlane') + frame(b) + paint('#fafbfc', '#c5cbd3', 1) + textBox(b.h, { x: 6, y: 0, w: head - 12, h: b.h }) + lettering(13, true) +
        geometry(0, geometryRows(`M0,0H${b.w}V${b.h}H0Z`, b.w, b.h), true) + geometry(1, geometryRows(`M${head},0V${b.h}`, b.w, b.h), false) +
        written(displayLabel(band.label)) + '</Shape>',
    );
  }

  // Les formes d'abord numérotées : un trait s'accroche à leur numéro, et se dessine dessous.
  const boxes = new Map(model.nodes.map((n) => [n.id, { box: at(nodeBox(model, n)), diamond: shapeOf(model, n) === 'decision' }]));
  const links = [
    ...model.nodes.flatMap((n) => (n.parent !== undefined && boxes.has(n.parent) ? [{ from: n.parent, to: n.id, label: '', arrow: false }] : [])),
    ...model.edges.filter((e) => boxes.has(e.from) && boxes.has(e.to)).map((e) => ({ from: e.from, to: e.to, label: e.label?.trim() ?? '', arrow: true })),
  ];
  const sheets = new Map(model.nodes.map((n, k) => [n.id, bands.length + links.length + k + 1]));
  for (const l of links) {
    const [a, b] = [boxes.get(l.from)!, boxes.get(l.to)!];
    const elbow = model.kind === 'orgchart';
    const { from, to } = elbow ? { from: { x: a.box.x + a.box.w / 2, y: a.box.y + a.box.h }, to: { x: b.box.x + b.box.w / 2, y: b.box.y } } : linkEnds(a.box, b.box, a.diamond, b.diamond);
    const middle = (from.y + to.y) / 2;
    const points = elbow && from.x !== to.x ? [from, { x: from.x, y: middle }, { x: to.x, y: middle }, to] : [from, to];
    const left = Math.min(...points.map((p) => p.x));
    const bottom = Math.max(...points.map((p) => p.y));
    const [w, h] = [Math.max(...points.map((p) => p.x)) - left, bottom - Math.min(...points.map((p) => p.y))];
    const label = l.label ? placeLabel(l.label, from, to, Math.min(a.box.y, b.box.y)) : null;
    const rows = points.map((p, i) => row(i === 0 ? 'MoveTo' : 'LineTo', i + 1, { X: inches(p.x - left), Y: inches(bottom - p.y) })).join('');
    shapes.push(
      open('Dynamic connector') + cell('PinX', inches(left)) + cell('PinY', inches(height - bottom)) + cell('Width', inches(w)) + cell('Height', inches(h)) + cell('LocPinX', 0) + cell('LocPinY', 0) +
        cell('BeginX', inches(from.x)) + cell('BeginY', inches(height - from.y)) + cell('EndX', inches(to.x)) + cell('EndY', inches(height - to.y)) +
        cell('ObjType', 2) + cell('ShapeRouteStyle', elbow ? 1 : 2) + cell('LineWeight', inches(1.5)) + cell('LineColor', LINE) + cell('LinePattern', 1) + cell('EndArrow', l.arrow ? 4 : 0) +
        (label ? cell('TextBkgnd', '#ffffff') + textBox(h, { x: label.box.x - left, y: label.box.y - (bottom - h), w: label.box.w, h: label.box.h }) + lettering(12) : '') +
        geometry(0, rows, false) + written(l.label) + '</Shape>',
    );
    connects.push(`<Connect FromSheet="${id}" FromCell="BeginX" FromPart="9" ToSheet="${sheets.get(l.from)}" ToCell="PinX" ToPart="3"/>`);
    connects.push(`<Connect FromSheet="${id}" FromCell="EndX" FromPart="12" ToSheet="${sheets.get(l.to)}" ToCell="PinX" ToPart="3"/>`);
  }

  for (const n of model.nodes) {
    const { box: b } = boxes.get(n.id)!;
    const shape = shapeOf(model, n);
    const drawn = shapeDrawing(shape, b.w, b.h);
    const colors = PALETTE[n.color ?? 'neutral'];
    const wide = drawn ? b.w * drawn.textWidth : shape === 'decision' ? b.w * 0.6 : b.w - 16;
    const top = drawn?.textTop ?? 0;
    const detail = n.detail?.trim();
    shapes.push(
      open(VISIO_NAMES[shape]) + frame(b) + paint(colors.fill, colors.stroke, shape === 'end' ? 3 : 1.5) + (drawn || shape === 'decision' || shape === 'start' || shape === 'end' ? '' : cell('Rounding', inches(6))) +
        textBox(b.h, { x: (b.w - wide) / 2, y: top, w: wide, h: b.h - top }) + lettering(13) +
        geometry(0, geometryRows(drawn?.outline ?? plainOutline(shape, b.w, b.h), b.w, b.h), true) + (drawn?.lines ? geometry(1, geometryRows(drawn.lines, b.w, b.h), false) : '') +
        written(displayLabel(n.label) + (detail ? `\n${detail}` : '')) + '</Shape>',
    );
  }
  return vsdxPackage({ title: title.trim() || 'Schéma', width: inches(width), height: inches(height), shapes, connects, drawn: true });
}
