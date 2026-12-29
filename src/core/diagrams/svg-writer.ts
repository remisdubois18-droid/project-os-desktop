/**
 * Écrivain SVG pur d'un schéma (chantier SCHEMAS) : le **seul** chemin par lequel un schéma devient une image (export SVG,
 * PNG dessiné depuis ce SVG, figure de l'impression). Il part du modèle validé du produit, jamais d'un SVG reçu.
 *
 * Sûreté :
 * - tout texte et toute valeur d'attribut passent par `escapeXml` (`& < > "`, caractères interdits retirés) ; `escapeXml`
 *   n'échappe pas `'` : **tout attribut s'écrit entre guillemets doubles** (aide `attrs`, seule à écrire un attribut) ;
 * - aucun `<script>`, aucun `foreignObject`, aucun `href` ni `xlink:href`, aucune ressource externe, aucune feuille de
 *   style, aucun `url(…)` (les pointes de flèche sont des polygones, pas des marqueurs référencés) ;
 * - couleurs tirées d'une palette fixe par jeton (liste fermée du modèle) : aucune valeur du fichier n'entre dans un style ;
 * - l'identifiant d'une tâche reliée (`itemId`) n'est jamais écrit, ni aucun titre de tâche.
 * L'appelant passe un modèle validé (`checkDiagram`) ; l'écrivain ne revalide pas (le service et l'impression le font).
 */
import { escapeXml } from '../documents/xml';
import { diagramBounds, laneBands, LANE_HEADER, LANE_PADDING, nodeBox, shapeOf, type Box } from './geometry';
import type { AnyDiagramModel, DiagramModel, DiagramNode } from './model';
import { labelSides, linkDetours, linkPoints, type LabelSide, type LinkShape, type RoutePoint } from './routes';
import { shapeDrawing } from './shapes';
import { attrs, CHAR_W, displayLabel, el, LINE, LINE_HEIGHT, MARGIN, num, PALETTE, signs, textBlock, wrapLabel } from './svg-parts';
import { whiteboardSvg } from './whiteboard-svg';

export { displayLabel, wrapLabel } from './svg-parts';

function nodeSvg(model: DiagramModel, node: DiagramNode, at: (b: Box) => Box): string {
  const b = at(nodeBox(model, node));
  const shape = shapeOf(model, node);
  const colors = PALETTE[node.color ?? 'neutral'];
  const paint = { fill: colors.fill, stroke: colors.stroke, 'stroke-width': 1.5 };
  let outline: string;
  let textWidth = b.w - 16;
  let top = 0;
  const drawn = shapeDrawing(shape, b.w, b.h);
  if (drawn) {
    const at0 = { transform: `translate(${num(b.x)} ${num(b.y)})` };
    outline = el('g', at0, el('path', { d: drawn.outline, ...paint }) + (drawn.lines ? el('path', { d: drawn.lines, ...paint, fill: 'none' }) : ''));
    textWidth = b.w * drawn.textWidth;
    top = drawn.textTop ?? 0;
  } else if (shape === 'decision') {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    outline = el('polygon', { points: `${num(cx)},${num(b.y)} ${num(b.x + b.w)},${num(cy)} ${num(cx)},${num(b.y + b.h)} ${num(b.x)},${num(cy)}`, ...paint });
    textWidth = b.w * 0.6;
  } else {
    // Début et fin : extrémités arrondies ; étape et idée : rectangle aux coins adoucis. Fin : trait double (jamais la seule couleur).
    const radius = shape === 'start' || shape === 'end' ? b.h / 2 : 6;
    outline = el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: radius, ry: radius, ...paint, ...(shape === 'end' ? { 'stroke-width': 3 } : {}) });
  }
  const detail = node.detail?.trim();
  if (detail) {
    // Personne : le nom en gras, puis sa fonction.
    const name = wrapLabel(displayLabel(node.label), textWidth / CHAR_W, 1);
    const job = wrapLabel(detail, textWidth / CHAR_W, Math.max(1, (b.h - 8) / LINE_HEIGHT - 1));
    const first = b.y + b.h / 2 - ((name.length + job.length) * LINE_HEIGHT) / 2;
    return el('g', {}, outline + textBlock(name, b.x + b.w / 2, first + (name.length * LINE_HEIGHT) / 2, { 'font-weight': 600 }) + textBlock(job, b.x + b.w / 2, first + name.length * LINE_HEIGHT + (job.length * LINE_HEIGHT) / 2, { 'font-size': 12 }));
  }
  const lines = wrapLabel(displayLabel(node.label), textWidth / CHAR_W, Math.max(1, (b.h - top - 8) / LINE_HEIGHT));
  // Branche reliée à une tâche : une pastille, sans identifiant ni titre.
  const linked = node.itemId !== undefined ? el('circle', { cx: b.x + b.w - 8, cy: b.y + 8, r: 4, fill: colors.stroke }) : '';
  return el('g', {}, outline + textBlock(lines, b.x + b.w / 2, b.y + (top + b.h) / 2) + linked);
}

function arrowHead(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const ux = dx / len;
  const uy = dy / len;
  const size = 9;
  const bx = to.x - ux * size;
  const by = to.y - uy * size;
  const px = -uy * (size / 2);
  const py = ux * (size / 2);
  return el('polygon', { points: `${num(to.x)},${num(to.y)} ${num(bx + px)},${num(by + py)} ${num(bx - px)},${num(by - py)}`, fill: LINE });
}

/** Trait qui doit se voir de chaque côté de son étiquette : de quoi reconnaître la ligne et sa pointe. */
const SHOWN = 16;

/**
 * Étiquette d'un lien : au milieu du trait quand il se voit encore de chaque côté, sinon au-dessus ou à droite (SD-15). Entre deux formes trop
 * proches pour elle, elle passe au-dessus des deux (`top` : le haut de la plus haute).
 */
export function placeLabel(text: string, from: { x: number; y: number }, to: { x: number; y: number }, top: number): { lines: string[]; box: Box } {
  const lines = wrapLabel(text, 28, 2);
  const w = Math.max(...lines.map((l) => signs(l))) * CHAR_W + 10;
  const h = lines.length * LINE_HEIGHT + 4;
  const [dx, dy] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)];
  let cx = (from.x + to.x) / 2;
  let cy = (from.y + to.y) / 2;
  const hidden = dx >= dy ? w * Math.hypot(1, dx ? dy / dx : 0) : h * Math.hypot(1, dy ? dx / dy : 0);
  if (Math.hypot(dx, dy) < hidden + 2 * SHOWN) {
    if (dx < dy) cx += w / 2 + 6 + (h / 2) * (dx / dy);
    else if (dx >= w) cy -= h / 2 + 4 + (w / 2) * (dy / dx);
    else cy = top - h / 2 - 2;
  }
  return { lines, box: { x: cx - w / 2, y: cy - h / 2, w, h } };
}

const touches = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Étiquette d'une flèche entre `a` et `b` : sur le trait droit, ou sur le trait du milieu d'une flèche coudée, sans couvrir les deux formes. */
export function routeLabel(text: string, points: readonly RoutePoint[], a: Box, b: Box, side?: LabelSide): { lines: string[]; box: Box } {
  const top = Math.min(a.y, b.y);
  if (points.length < 4) return placeLabel(text, points[0]!, points[1]!, top);
  const [p, q] = [points[1]!, points[2]!];
  const { lines, box } = placeLabel(text, p, q, top);
  const { w, h } = box;
  const [cx, cy] = [(p.x + q.x) / 2, (p.y + q.y) / 2];
  const upright = Math.abs(p.x - q.x) < Math.abs(p.y - q.y);
  // Sur le trait du milieu quand il se voit encore de chaque côté ; sinon au-dessus ou en dessous du petit
  // coude (`side`, ou le côté où il va), ou à sa droite.
  const shown = Math.abs(p.x - q.x) + Math.abs(p.y - q.y) >= (upright ? h : w) + 2 * SHOWN;
  const at = shown ? { x: cx - w / 2, y: cy - h / 2 } : upright ? { x: cx - w / 2, y: (side ?? (q.y > p.y ? 'down' : 'up')) === 'down' ? Math.max(p.y, q.y) + 4 : Math.min(p.y, q.y) - h - 4 } : { x: Math.max(p.x, q.x) + 6, y: cy - h / 2 };
  const near = { ...at, w, h };
  if (!touches(near, a) && !touches(near, b)) return { lines, box: near };
  // Pas la place entre les formes : au-dessus des deux, ou à leur droite.
  return { lines, box: upright ? { ...near, x: cx - w / 2, y: top - h - 2 } : { ...near, x: Math.max(a.x + a.w, b.x + b.w) + 6 } };
}

/** Cadre du dessin : celui des formes, agrandi au besoin pour qu'une étiquette ou un détour ne sorte pas de la feuille. */
export function drawingBounds(model: DiagramModel, bands: ReturnType<typeof laneBands>): Box {
  const bounds = diagramBounds(model, bands);
  let [left, top, right, bottom] = [bounds.x, bounds.y, bounds.x + bounds.w, bounds.y + bounds.h];
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const inside = MARGIN - 4;
  const [detours, sides] = [linkDetours(model), labelSides(model)];
  for (const [k, e] of model.edges.entries()) {
    const [from, to, text] = [byId.get(e.from), byId.get(e.to), e.label?.trim()];
    if (!from || !to || (!text && e.route === undefined)) continue;
    const [a, b] = [nodeBox(model, from), nodeBox(model, to)];
    const points = linkPoints(a, b, { aDiamond: shapeOf(model, from) === 'decision', bDiamond: shapeOf(model, to) === 'decision', elbow: e.route === 'elbow', detour: detours[k] });
    if (points.length > 2) {
      left = Math.min(left, ...points.map((p) => p.x));
      top = Math.min(top, ...points.map((p) => p.y));
      right = Math.max(right, ...points.map((p) => p.x));
      bottom = Math.max(bottom, ...points.map((p) => p.y));
    }
    if (!text) continue;
    const { box } = routeLabel(text, points, a, b, sides[k]);
    left = Math.min(left, box.x + inside);
    top = Math.min(top, box.y + inside);
    right = Math.max(right, box.x + box.w - inside);
    bottom = Math.max(bottom, box.y + box.h - inside);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Chemin SVG d'une flèche, point par point. */
export const linkPath = (points: readonly RoutePoint[]): string => points.map((p, k) => `${k === 0 ? 'M' : 'L'}${num(p.x)},${num(p.y)}`).join('');

function linkSvg(a: Box, b: Box, opts: LinkShape & { arrow: boolean; label?: string | undefined; side?: LabelSide | undefined }): { line: string; text: string } {
  const points = linkPoints(a, b, opts);
  const [from, to] = [points.at(-2)!, points.at(-1)!];
  let line =
    points.length > 2
      ? el('path', { d: linkPath(points), fill: 'none', stroke: LINE, 'stroke-width': 1.5 })
      : el('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: LINE, 'stroke-width': 1.5 });
  if (opts.arrow) line += arrowHead(from, to);
  const text = opts.label?.trim();
  if (!text) return { line, text: '' };
  const { lines, box } = routeLabel(text, points, a, b, opts.side);
  return {
    line,
    text: el('rect', { x: box.x, y: box.y, width: box.w, height: box.h, fill: '#ffffff', stroke: 'none' }) + textBlock(lines, box.x + box.w / 2, box.y + box.h / 2, { 'font-size': 12 }),
  };
}

/** Lien hiérarchique d'un organigramme : du bas du responsable au haut de la personne, à angles droits. */
function branchSvg(a: Box, b: Box): string {
  const from = { x: a.x + a.w / 2, y: a.y + a.h };
  const to = { x: b.x + b.w / 2, y: b.y };
  // Même repère que l'écran : une personne placée plus haut que son responsable garde un trait lisible.
  const middle = (from.y + to.y) / 2;
  return el('path', { d: `M${num(from.x)},${num(from.y)}V${num(middle)}H${num(to.x)}V${num(to.y)}`, fill: 'none', stroke: LINE, 'stroke-width': 1.5 });
}

export interface DiagramSvg {
  svg: string;
  width: number;
  height: number;
}

export interface DiagramSvgOptions {
  /** Titre lu par un lecteur d'écran (`<title>`). */
  title?: string;
}

/**
 * Dessine un schéma validé. Document SVG autonome, fond blanc, dimensions en pixels. Un tableau blanc est renvoyé à son
 * propre écrivain (`whiteboardSvg`) ; il n'atteint jamais le dessin de la procédure.
 */
export function diagramSvg(model: AnyDiagramModel, options: DiagramSvgOptions = {}): DiagramSvg {
  if (model.kind === 'whiteboard') return whiteboardSvg(model, options);
  const bands = laneBands(model);
  const bounds = drawingBounds(model, bands);
  const width = Math.ceil(bounds.w + 2 * MARGIN);
  const height = Math.ceil(bounds.h + 2 * MARGIN);
  const ox = MARGIN - bounds.x;
  const oy = MARGIN - bounds.y;
  const at = (b: Box): Box => ({ x: b.x + ox, y: b.y + oy, w: b.w, h: b.h });

  const parts: string[] = [];
  const kind = { mindmap: 'Carte d’idées', procedure: 'Procédure', orgchart: 'Organigramme' }[model.kind];
  const title = options.title?.trim() || kind;
  parts.push(el('title', {}, escapeXml(title)));
  parts.push(el('desc', {}, escapeXml(`${kind} : ${model.nodes.length} nœud(s), ${model.edges.length} lien(s).`)));
  parts.push(el('rect', { x: 0, y: 0, width, height, fill: '#ffffff' }));

  // Couloirs : bandes derrière les nœuds, nom de l'acteur dans l'en-tête de gauche.
  for (const band of bands) {
    const y = band.y + oy;
    parts.push(el('rect', { x: MARGIN, y, width: width - 2 * MARGIN, height: band.h, fill: '#fafbfc', stroke: '#c5cbd3', 'stroke-width': 1 }));
    parts.push(el('line', { x1: MARGIN + LANE_HEADER, y1: y, x2: MARGIN + LANE_HEADER, y2: y + band.h, stroke: '#c5cbd3', 'stroke-width': 1 }));
    const lines = wrapLabel(displayLabel(band.label), (LANE_HEADER - 12) / CHAR_W, Math.max(1, (band.h - 2 * LANE_PADDING + 24) / LINE_HEIGHT));
    parts.push(textBlock(lines, MARGIN + LANE_HEADER / 2, y + band.h / 2, { 'font-weight': 600 }));
  }

  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const diamond = (n: DiagramNode) => shapeOf(model, n) === 'decision';
  // Liens de l'arbre (carte d'idées) : traits sans pointe, du parent à l'enfant.
  for (const n of model.nodes) {
    const parent = n.parent === undefined ? undefined : byId.get(n.parent);
    if (!parent) continue;
    if (model.kind === 'orgchart') {
      parts.push(branchSvg(at(nodeBox(model, parent)), at(nodeBox(model, n))));
      continue;
    }
    parts.push(linkSvg(at(nodeBox(model, parent)), at(nodeBox(model, n)), { arrow: false, aDiamond: false, bDiamond: false }).line);
  }
  const [detours, sides] = [linkDetours(model), labelSides(model)];
  /** Dès qu'une flèche est à angle droit, les textes se posent après tous les traits : aucun n'est barré. */
  const onTop = model.edges.some((e) => e.route === 'elbow');
  const texts: string[] = [];
  for (const [k, e] of model.edges.entries()) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    const drawn = linkSvg(at(nodeBox(model, a)), at(nodeBox(model, b)), { arrow: true, aDiamond: diamond(a), bDiamond: diamond(b), elbow: e.route === 'elbow', detour: detours[k], label: e.label, side: sides[k] });
    parts.push(drawn.line);
    (onTop ? texts : parts).push(drawn.text);
  }
  parts.push(...texts);
  for (const n of model.nodes) parts.push(nodeSvg(model, n, at));

  const svg = `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${num(width)} ${num(height)}`, width, height, role: 'img' })}>${parts.join('')}</svg>`;
  return { svg, width, height };
}
