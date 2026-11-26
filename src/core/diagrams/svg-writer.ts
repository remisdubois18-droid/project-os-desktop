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
import { borderPoint, diagramBounds, laneBands, LANE_HEADER, LANE_PADDING, nodeBox, shapeOf, type Box } from './geometry';
import type { DiagramColor, DiagramModel, DiagramNode } from './model';

/** Palette fixe de l'export (fond clair) : fond, trait. Le texte est toujours sombre. */
export const PALETTE: Readonly<Record<DiagramColor, { fill: string; stroke: string }>> = {
  neutral: { fill: '#f4f5f7', stroke: '#5f6b7a' },
  blue: { fill: '#dbeafe', stroke: '#1d4ed8' },
  green: { fill: '#dcfce7', stroke: '#15803d' },
  yellow: { fill: '#fef9c3', stroke: '#a16207' },
  orange: { fill: '#ffedd5', stroke: '#c2410c' },
  red: { fill: '#fee2e2', stroke: '#b91c1c' },
  purple: { fill: '#f3e8ff', stroke: '#7e22ce' },
};
const INK = '#111111';
const LINE = '#5f6b7a';
const FONT = 'Segoe UI, Liberation Sans, Arial, sans-serif';
const FONT_SIZE = 13;
const LINE_HEIGHT = 16;
/** Largeur moyenne d'un caractère à cette taille (estimation : aucun moteur de rendu dans le noyau). */
const CHAR_W = 7;
const MARGIN = 24;

export const num = (v: number) => String(Math.round(v * 100) / 100);

/** Seule écriture d'un attribut : nom fixe (du code), valeur échappée, guillemets doubles. */
export function attrs(values: Record<string, string | number>): string {
  let out = '';
  for (const [name, value] of Object.entries(values)) out += ` ${name}="${escapeXml(typeof value === 'number' ? num(value) : value)}"`;
  return out;
}

export const el = (tag: string, a: Record<string, string | number>, inner?: string) => (inner === undefined ? `<${tag}${attrs(a)}/>` : `<${tag}${attrs(a)}>${inner}</${tag}>`);

/** Libellé affiché : un nœud sans texte se lit « (sans titre) ». */
export function displayLabel(text: string): string {
  const t = text.trim();
  return t === '' ? '(sans titre)' : t;
}

/** Nombre de signes d'un texte (un caractère hors du plan de base compte pour un, pas pour deux unités UTF-16). */
const signs = (text: string): number => Array.from(text).length;
/** Début et suite d'un texte coupé après `n` signes : un caractère n'est jamais coupé en deux. */
function splitSigns(text: string, n: number): [string, string] {
  const all = Array.from(text);
  return [all.slice(0, n).join(''), all.slice(n).join('')];
}

/** Coupe un libellé en lignes d'au plus `maxChars` signes, `maxLines` lignes ; la suite est remplacée par « … ». */
export function wrapLabel(text: string, maxChars: number, maxLines: number): string[] {
  const width = Math.max(4, Math.floor(maxChars));
  const limit = Math.max(1, Math.floor(maxLines));
  const lines: string[] = [];
  let current = '';
  for (const raw of text.split(' ')) {
    let word = raw;
    while (word !== '') {
      const candidate = current ? `${current} ${word}` : word;
      if (signs(candidate) <= width) {
        current = candidate;
        break;
      }
      if (current) {
        lines.push(current);
        current = '';
        continue;
      }
      // Mot plus long que la ligne : coupé entre deux signes.
      const [head, rest] = splitSigns(word, width);
      lines.push(head);
      word = rest;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= limit) return lines;
  const kept = lines.slice(0, limit);
  kept[limit - 1] = `${splitSigns(kept[limit - 1]!, width - 1)[0]}…`;
  return kept;
}

export function textBlock(lines: readonly string[], cx: number, cy: number, extra: Record<string, string | number> = {}): string {
  const first = cy - ((lines.length - 1) * LINE_HEIGHT) / 2;
  const spans = lines.map((line, k) => el('tspan', { x: cx, y: first + k * LINE_HEIGHT }, escapeXml(line))).join('');
  return el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': FONT, 'font-size': FONT_SIZE, fill: INK, ...extra }, spans);
}

function nodeSvg(model: DiagramModel, node: DiagramNode, at: (b: Box) => Box): string {
  const b = at(nodeBox(model, node));
  const shape = shapeOf(model, node);
  const colors = PALETTE[node.color ?? 'neutral'];
  const paint = { fill: colors.fill, stroke: colors.stroke, 'stroke-width': 1.5 };
  let outline: string;
  let textWidth = b.w - 16;
  if (shape === 'decision') {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    outline = el('polygon', { points: `${num(cx)},${num(b.y)} ${num(b.x + b.w)},${num(cy)} ${num(cx)},${num(b.y + b.h)} ${num(b.x)},${num(cy)}`, ...paint });
    textWidth = b.w * 0.6;
  } else {
    // Début et fin : extrémités arrondies ; étape et idée : rectangle aux coins adoucis. Fin : trait double (jamais la seule couleur).
    const radius = shape === 'start' || shape === 'end' ? b.h / 2 : 6;
    outline = el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: radius, ry: radius, ...paint, ...(shape === 'end' ? { 'stroke-width': 3 } : {}) });
  }
  const lines = wrapLabel(displayLabel(node.label), textWidth / CHAR_W, Math.max(1, (b.h - 8) / LINE_HEIGHT));
  // Branche reliée à une tâche : une pastille, sans identifiant ni titre.
  const linked = node.itemId !== undefined ? el('circle', { cx: b.x + b.w - 8, cy: b.y + 8, r: 4, fill: colors.stroke }) : '';
  return el('g', {}, outline + textBlock(lines, b.x + b.w / 2, b.y + b.h / 2) + linked);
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

function linkSvg(a: Box, b: Box, opts: { arrow: boolean; aDiamond: boolean; bDiamond: boolean; label?: string | undefined }): string {
  const from = borderPoint(a, b.x + b.w / 2, b.y + b.h / 2, opts.aDiamond);
  const to = borderPoint(b, a.x + a.w / 2, a.y + a.h / 2, opts.bDiamond);
  let out = el('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: LINE, 'stroke-width': 1.5 });
  if (opts.arrow) out += arrowHead(from, to);
  const text = opts.label?.trim();
  if (text) {
    const lines = wrapLabel(text, 28, 2);
    const w = Math.max(...lines.map((l) => signs(l))) * CHAR_W + 10;
    const h = lines.length * LINE_HEIGHT + 4;
    const cx = (from.x + to.x) / 2;
    const cy = (from.y + to.y) / 2;
    out += el('rect', { x: cx - w / 2, y: cy - h / 2, width: w, height: h, fill: '#ffffff', stroke: 'none' }) + textBlock(lines, cx, cy, { 'font-size': 12 });
  }
  return out;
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

/** Dessine un schéma validé. Document SVG autonome, fond blanc, dimensions en pixels. */
export function diagramSvg(model: DiagramModel, options: DiagramSvgOptions = {}): DiagramSvg {
  const bands = laneBands(model);
  const bounds = diagramBounds(model, bands);
  const width = Math.ceil(bounds.w + 2 * MARGIN);
  const height = Math.ceil(bounds.h + 2 * MARGIN);
  const ox = MARGIN - bounds.x;
  const oy = MARGIN - bounds.y;
  const at = (b: Box): Box => ({ x: b.x + ox, y: b.y + oy, w: b.w, h: b.h });

  const parts: string[] = [];
  const title = options.title?.trim() || (model.kind === 'mindmap' ? 'Carte d’idées' : 'Procédure');
  parts.push(el('title', {}, escapeXml(title)));
  parts.push(el('desc', {}, escapeXml(`${model.kind === 'mindmap' ? 'Carte d’idées' : 'Procédure'} : ${model.nodes.length} nœud(s), ${model.edges.length} lien(s).`)));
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
    parts.push(linkSvg(at(nodeBox(model, parent)), at(nodeBox(model, n)), { arrow: false, aDiamond: false, bDiamond: false }));
  }
  for (const e of model.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    parts.push(linkSvg(at(nodeBox(model, a)), at(nodeBox(model, b)), { arrow: true, aDiamond: diamond(a), bDiamond: diamond(b), label: e.label }));
  }
  for (const n of model.nodes) parts.push(nodeSvg(model, n, at));

  const svg = `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${num(width)} ${num(height)}`, width, height, role: 'img' })}>${parts.join('')}</svg>`;
  return { svg, width, height };
}
