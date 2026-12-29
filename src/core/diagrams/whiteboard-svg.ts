/**
 * Écrivain SVG pur d'un tableau blanc (chantier TABLEAU-BLANC, étape TB-2) : formes, notes, textes, flèches entre deux
 * éléments, tracés à main levée en `<polyline>`, et cadre du dessin. **Branché** (étape TB-3) : `index.ts` l'exporte et
 * `diagramSvg` (`svg-writer.ts`) y renvoie pour un tableau blanc ; aucune valeur n'est importée de `svg-writer.ts` ni de
 * `geometry.ts` en retour (types seuls).
 *
 * Sûreté — les règles de `svg-writer.ts`, dont les pièces communes (`svg-parts.ts`) sont réemployées sans recopie (`attrs`,
 * `el`, `num`, `textBlock`, `PALETTE`, `wrapLabel`, mesures du texte, `borderPoint`) avec `escapeXml` :
 * - tout texte passe par `escapeXml` ; tout attribut est écrit par `attrs` (nom fixe du code, valeur échappée, guillemets
 *   doubles) ;
 * - aucun `<script>`, aucun `foreignObject`, aucun `href`, aucune feuille de style, aucun `url(…)` ; les pointes de flèche
 *   sont des polygones ;
 * - **seule exception à « aucun `href` » (étape TB-7)** : la balise `<image>` d'une image du tableau blanc, dont l'unique
 *   attribut de lien est écrit par `whiteboardImageDataUrl` (préfixe fixe `data:image/png;base64,` ou
 *   `data:image/jpeg;base64,`, puis base64 à l'alphabet contrôlé) ; une image dont le type ou le contenu n'a pas cette
 *   forme n'est pas dessinée. Un tableau blanc sans image donne le même SVG qu'avant, octet pour octet ;
 * - couleurs tirées de la palette fixe par jeton, épaisseurs d'une table du code : aucune valeur du fichier n'entre dans
 *   un style ;
 * - l'attribut `points` d'un tracé n'est fait **que de nombres formatés par le code** (`num`) : dans la liste `points`, une
 *   valeur qui n'est pas un nombre fini n'est jamais écrite, même si le modèle n'a pas été validé. Cette garde ne vaut que
 *   pour les points : le reste d'un modèle non validé n'est pas protégé de même. Observé (relance 1) : une taille en
 *   chaîne, un libellé qui n'est pas un texte ou une couleur hors liste font lever une erreur ; une position en chaîne
 *   donne un document absurde (`NaN`, la chaîne échappée dans un attribut) — jamais une balise, toute valeur d'attribut
 *   passant par `attrs` ;
 * - ni l'identifiant d'une tâche reliée (`itemId`), ni un titre de tâche, ni un identifiant d'élément ne sont écrits.
 * L'appelant passe un modèle validé (`checkWhiteboard`) ; l'écrivain ne revalide pas.
 */
import { escapeXml } from '../documents/xml';
import { plural } from '../domain/text';
import type { Box } from './geometry';
import { attrs, borderPoint, CHAR_W, el, LINE_HEIGHT, MARGIN, num, PALETTE, textBlock, wrapLabel } from './svg-parts';
import type { DiagramColor } from './model-rules';
import type { DiagramSvg, DiagramSvgOptions } from './svg-writer';
import { whiteboardImageDataUrl } from './whiteboard-image';
import type { WhiteboardEdge, WhiteboardImage, WhiteboardModel, WhiteboardNode, WhiteboardSection, WhiteboardShape, WhiteboardStroke, WhiteboardStrokeWidth } from './whiteboard-model';

/** Taille par défaut d'un élément selon sa forme (points du dessin). */
export const WHITEBOARD_DEFAULT_SIZE: Readonly<Record<WhiteboardShape, { w: number; h: number }>> = {
  rect: { w: 180, h: 80 },
  ellipse: { w: 180, h: 100 },
  diamond: { w: 180, h: 110 },
  note: { w: 200, h: 140 },
  text: { w: 200, h: 32 },
};

/** Épaisseur dessinée d'un tracé, par jeton. */
export const WHITEBOARD_STROKE_PX: Readonly<Record<WhiteboardStrokeWidth, number>> = { thin: 1.5, medium: 3, thick: 6 };

/**
 * Taille au plus du SVG d'un tableau blanc admis (modèle validé, fichier de 4 Mio au plus), en octets UTF-8, sans titre
 * donné par l'appelant. Borne **mesurée, non démontrée** (relance 1, m1) : le pire cas trouvé aux bornes du modèle — 2 000
 * notes de 123 lignes remplies de « & », 10 000 flèches à libellé de deux lignes, coordonnées longues — écrit
 * 34 795 616 octets (33,18 Mio), arrondis au Mio supérieur ; l'essai `tableau-blanc-r1-taille` le garde. Aucune ligne de
 * note n'est coupée pour tenir une borne plus basse (réponse D-263 : retours à la ligne admis). Rien ne refuse un SVG plus
 * grand : cette constante dit à l'appelant (image PNG, impression : étapes TB-3 et TB-6) la taille à laquelle s'attendre.
 * Images (TB-7) : elles s'y ajoutent, base64 compris, pour 2,7 Mio au plus (2 Mio d'octets) ; le fichier restant borné à
 * 4 Mio, un tableau blanc à images porte d'autant moins de texte, et la mesure ci-dessus reste le pire cas.
 */
export const WHITEBOARD_SVG_MAX_BYTES = 34 * 1024 * 1024;

const LINK = PALETTE.neutral.stroke;
/**
 * Marge intérieure d'une note, en points du dessin, entre son cadre et son texte. Exportée (TB-5, « écran comme l'export ») :
 * le canevas l'emploie aussi (`whiteboard-flow.ts`), aucune autre écriture de la valeur.
 */
export const NOTE_PADDING = 10;

/**
 * Couleur dessinée d'un élément : la sienne, sinon la couleur par défaut de sa forme (une note est jaune, tout autre élément
 * neutre). Règle unique de l'export et de l'écran (TB-5) : le canevas l'appelle, il ne la recopie pas.
 */
export function whiteboardNodeColor(node: Pick<WhiteboardNode, 'shape'> & { color?: DiagramColor | undefined }): DiagramColor {
  return node.color ?? (node.shape === 'note' ? 'yellow' : 'neutral');
}

interface Point {
  x: number;
  y: number;
}

/** Rectangle d'un élément (`x`, `y` : coin haut gauche). */
export function whiteboardNodeBox(node: Pick<WhiteboardNode, 'shape' | 'x' | 'y' | 'w' | 'h'>): Box {
  const d = WHITEBOARD_DEFAULT_SIZE[node.shape];
  return { x: node.x, y: node.y, w: node.w ?? d.w, h: node.h ?? d.h };
}

/** Point du bord d'un élément sur la demi-droite qui part de son centre vers `(tx, ty)` : ellipse, losange ou rectangle. */
function edgePoint(box: Box, shape: WhiteboardShape, tx: number, ty: number): Point {
  if (shape !== 'ellipse') return borderPoint(box, tx, ty, shape === 'diamond');
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const k = 1 / Math.hypot(dx / (box.w / 2), dy / (box.h / 2));
  return { x: cx + dx * k, y: cy + dy * k };
}

/** Lignes d'un libellé de flèche (deux au plus) ; aucune pour un libellé absent ou fait d'espaces. */
function edgeLabelLines(edge: WhiteboardEdge): string[] {
  const text = edge.label?.trim();
  return text ? wrapLabel(text, 28, 2) : [];
}

interface Link {
  from: Point;
  to: Point;
  lines: string[];
  /** Fond du libellé, centré sur le milieu de la flèche. */
  labelBox?: Box;
}

/** Tracé d'une flèche entre deux éléments : du bord au bord, et la place de son libellé. Une flèche vers un élément absent n'a pas de tracé. */
function links(model: WhiteboardModel): Link[] {
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const out: Link[] = [];
  for (const e of model.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    const boxA = whiteboardNodeBox(a);
    const boxB = whiteboardNodeBox(b);
    const from = edgePoint(boxA, a.shape, boxB.x + boxB.w / 2, boxB.y + boxB.h / 2);
    const to = edgePoint(boxB, b.shape, boxA.x + boxA.w / 2, boxA.y + boxA.h / 2);
    const lines = edgeLabelLines(e);
    const link: Link = { from, to, lines };
    if (lines.length > 0) {
      let longest = 0;
      for (const line of lines) longest = Math.max(longest, Array.from(line).length);
      const w = longest * CHAR_W + 10;
      const h = lines.length * LINE_HEIGHT + 4;
      link.labelBox = { x: (from.x + to.x) / 2 - w / 2, y: (from.y + to.y) / 2 - h / 2, w, h };
    }
    out.push(link);
  }
  return out;
}

/** Vrai pour une coordonnée dessinable. Un modèle validé n'en porte pas d'autre ; un modèle non validé n'écrit rien d'autre. */
const drawable = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Cadre du dessin : tous les éléments, toutes les images (TB-7), tous les points des tracés et le libellé des flèches.
 * Tableau blanc vide : cadre minimal (celui d'un schéma vide).
 */
export function whiteboardBounds(model: WhiteboardModel): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const cover = (b: Box) => {
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.w);
    bottom = Math.max(bottom, b.y + b.h);
  };
  for (const s of model.sections ?? []) cover(s);
  for (const n of model.nodes) cover(whiteboardNodeBox(n));
  for (const i of model.images ?? []) if (drawable(i.x) && drawable(i.y) && drawable(i.w) && drawable(i.h)) cover({ x: i.x, y: i.y, w: i.w, h: i.h });
  for (const link of links(model)) if (link.labelBox) cover(link.labelBox);
  for (const s of model.strokes) {
    for (let k = 0; k + 1 < s.points.length; k += 2) {
      const x = s.points[k];
      const y = s.points[k + 1];
      if (!drawable(x) || !drawable(y)) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (left === Infinity) return { x: 0, y: 0, w: 200, h: 80 };
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Pointe de flèche : triangle plein au bout `to`, tourné dans le sens `from` → `to`. Rien si les deux points sont confondus. */
function arrowHead(from: Point, to: Point, color: string, size: number): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const ux = dx / len;
  const uy = dy / len;
  const bx = to.x - ux * size;
  const by = to.y - uy * size;
  const px = -uy * (size / 2);
  const py = ux * (size / 2);
  return el('polygon', { points: `${num(to.x)},${num(to.y)} ${num(bx + px)},${num(by + py)} ${num(bx - px)},${num(by - py)}`, fill: color });
}

/**
 * Découpe tout mot de plus de `width` signes en tronçons de `width` signes séparés par une espace ; le dernier tronçon garde
 * le reste (jamais vide). « Signe » au sens de `Array.from`, comme `splitSigns` de `svg-parts.ts` : un caractère hors du
 * plan de base n'est jamais coupé en deux. Une ligne sans mot long est rendue telle quelle.
 */
function chunkLongWords(line: string, width: number): string {
  // Un mot de `width` unités au plus porte `width` signes au plus : seul un mot plus long est compté en signes.
  if (line.length <= width) return line;
  let changed = false;
  const words = line.split(' ').map((word) => {
    if (word.length <= width) return word;
    const signs = Array.from(word);
    if (signs.length <= width) return word;
    changed = true;
    const chunks: string[] = [];
    for (let start = 0; start < signs.length; start += width) chunks.push(signs.slice(start, start + width).join(''));
    return chunks.join(' ');
  });
  return changed ? words.join(' ') : line;
}

/**
 * Lignes dessinées d'une note : chaque ligne du texte, coupée à la largeur ; au-delà de la hauteur, la suite devient « … ».
 *
 * Calcul borné (relance 1, B1 : un fichier venu d'un autre poste peut porter 2 000 notes de 2 000 signes sans espace) :
 * `wrapLabel` coupe tout ce qu'il reçoit avant d'appliquer sa limite de lignes. Chaque ligne du texte lui est donc passée
 * (i) ses suites d'espaces réduites à une espace (`wrapLabel` ignore les mots vides : le dessin ne change pas), puis
 * (ii) tronquée à `(L + 1) × (maxLines + 1)` signes, `L` étant la largeur **effective** de `wrapLabel` (4 au moins, même
 * pour une note de largeur 20 dont `maxChars` est nul). Ces signes remplissent toujours plus de `maxLines` lignes
 * (`maxLines` lignes en portent au plus `maxLines × (L + 1) + 1`) : les `maxLines` premières lignes et le « … » final sont
 * ceux du texte entier. Seul le dessin est borné ; le texte rangé n'est pas touché.
 *
 * Calcul linéaire (relance 2, TB-D10) : pour couper un mot plus long que la ligne, `wrapLabel` recopie le reste du mot à
 * chaque ligne ; la borne ci-dessus ne tronque presque rien quand `L` est moyen (`L = 15` : 1 984 signes gardés sur 2 000).
 * Avant la troncature, (iii) tout mot de plus de `L` signes est donc découpé ici en tronçons de `L` signes séparés par une
 * espace (`chunkLongWords`) : `wrapLabel` pose chaque tronçon seul sur sa ligne, exactement là où il aurait coupé le mot,
 * et le dernier tronçon (le reste) accueille le mot suivant comme avant. Le dessin ne change pas (différentiel de
 * `tableau-blanc-r1-notes`) ; `wrapLabel` ne reçoit plus aucun mot à couper (sonde de `tableau-blanc-r2-notes`).
 */
function noteLines(text: string, maxChars: number, maxLines: number): string[] {
  const width = Math.max(4, Math.floor(maxChars));
  const cap = (width + 1) * (maxLines + 1);
  const out: string[] = [];
  for (const raw of text.split('\n')) {
    let line = chunkLongWords(raw.replace(/ {2,}/g, ' '), width);
    // Une chaîne de `cap` unités au plus porte `cap` signes au plus : seule une ligne plus longue est comptée en signes.
    if (line.length > cap) {
      const signs = Array.from(line);
      if (signs.length > cap) line = signs.slice(0, cap).join('');
    }
    const wrapped = wrapLabel(line, maxChars, maxLines + 1);
    if (wrapped.length === 0) out.push('');
    else for (const w of wrapped) out.push(w);
    if (out.length > maxLines) break;
  }
  if (out.length <= maxLines) return out;
  const kept = out.slice(0, maxLines);
  kept[maxLines - 1] = `${Array.from(kept[maxLines - 1]!).slice(0, Math.max(1, Math.floor(maxChars) - 1)).join('')}…`;
  return kept;
}

/** Lignes dessinées d'une forme ou d'un texte ; plusieurs lignes se coupent comme celles d'une note (D-1086). */
const shapeLines = (text: string, maxChars: number, maxLines: number): string[] => (text.includes('\n') ? noteLines(text, maxChars, maxLines) : wrapLabel(text.trim(), maxChars, maxLines));

function nodeSvg(node: WhiteboardNode, at: (b: Box) => Box): string {
  const b = at(whiteboardNodeBox(node));
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const colors = PALETTE[whiteboardNodeColor(node)];
  const paint = { fill: colors.fill, stroke: colors.stroke, 'stroke-width': 1.5 };
  const blank = node.label.trim() === '';
  const fit = (height: number) => Math.max(1, Math.floor(height / LINE_HEIGHT));

  if (node.shape === 'text') {
    // Texte libre : aucun cadre ; la couleur choisie est celle du texte.
    if (blank) return el('g', {});
    const lines = shapeLines(node.label, b.w / CHAR_W, fit(b.h));
    return el('g', {}, textBlock(lines, b.x, cy, { 'text-anchor': 'start', ...(node.color !== undefined ? { fill: colors.stroke } : {}) }));
  }
  if (node.shape === 'note') {
    const outline = el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, ...paint });
    const text = blank ? '' : textBlock(noteLines(node.label, (b.w - 2 * NOTE_PADDING) / CHAR_W, fit(b.h - 2 * NOTE_PADDING)), b.x + NOTE_PADDING, cy, { 'text-anchor': 'start' });
    // Note reliée à une tâche : une pastille, sans identifiant ni titre.
    const linked = node.itemId !== undefined ? el('circle', { cx: b.x + b.w - 8, cy: b.y + 8, r: 4, fill: colors.stroke }) : '';
    const votes = node.votes === undefined ? '' : textBlock([plural(node.votes, 'vote', 'votes')], b.x + b.w - 8, b.y + b.h - 10, { 'text-anchor': 'end', 'font-size': 11 });
    return el('g', {}, outline + text + linked + votes);
  }
  let outline: string;
  let textWidth = b.w - 16;
  if (node.shape === 'diamond') {
    outline = el('polygon', { points: `${num(cx)},${num(b.y)} ${num(b.x + b.w)},${num(cy)} ${num(cx)},${num(b.y + b.h)} ${num(b.x)},${num(cy)}`, ...paint });
    textWidth = b.w * 0.6;
  } else if (node.shape === 'ellipse') {
    outline = el('ellipse', { cx, cy, rx: b.w / 2, ry: b.h / 2, ...paint });
    textWidth = b.w * 0.7;
  } else {
    outline = el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, ...paint });
  }
  const text = blank ? '' : textBlock(shapeLines(node.label, textWidth / CHAR_W, fit(b.h - 8)), cx, cy);
  return el('g', {}, outline + text);
}

function linkSvg(link: Link, shift: (p: Point) => Point): string {
  const from = shift(link.from);
  const to = shift(link.to);
  let out = el('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: LINK, 'stroke-width': 1.5 }) + arrowHead(from, to, LINK, 9);
  if (link.labelBox) {
    const corner = shift(link.labelBox);
    out += el('rect', { x: corner.x, y: corner.y, width: link.labelBox.w, height: link.labelBox.h, fill: '#ffffff', stroke: 'none' });
    out += textBlock(link.lines, corner.x + link.labelBox.w / 2, corner.y + link.labelBox.h / 2, { 'font-size': 12 });
  }
  return out;
}

function strokeSvg(stroke: WhiteboardStroke, shift: (p: Point) => Point): string {
  const pairs: string[] = [];
  const kept: Point[] = [];
  for (let k = 0; k + 1 < stroke.points.length; k += 2) {
    const x = stroke.points[k];
    const y = stroke.points[k + 1];
    if (!drawable(x) || !drawable(y)) continue;
    const p = shift({ x, y });
    kept.push(p);
    pairs.push(`${num(p.x)},${num(p.y)}`);
  }
  if (pairs.length < 2) return '';
  const color = PALETTE[stroke.color].stroke;
  const px = WHITEBOARD_STROKE_PX[stroke.width];
  let out = el('polyline', { points: pairs.join(' '), fill: 'none', stroke: color, 'stroke-width': px, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  if (stroke.arrow === true) {
    // La pointe suit le dernier segment qui a une longueur.
    const tip = kept[kept.length - 1]!;
    for (let k = kept.length - 2; k >= 0; k--) {
      const head = arrowHead(kept[k]!, tip, color, 8 + 2 * px);
      if (head === '') continue;
      out += head;
      break;
    }
  }
  return out;
}

/**
 * Balise `<image>` d'une image (TB-7) : position, taille dessinée, étirée à son cadre, et un seul attribut de lien écrit par
 * le code (`whiteboardImageDataUrl`). Rien n'est écrit pour une image sans adresse `data:` valide ou sans cadre dessinable.
 */
function imageSvg(image: WhiteboardImage, at: (b: Box) => Box): string {
  const href = whiteboardImageDataUrl(image);
  if (href === null || !drawable(image.x) || !drawable(image.y) || !drawable(image.w) || !drawable(image.h)) return '';
  const b = at({ x: image.x, y: image.y, w: image.w, h: image.h });
  return el('image', { x: b.x, y: b.y, width: b.w, height: b.h, preserveAspectRatio: 'none', href });
}

/** Section (D-592) : cadre teinté et titre en haut à gauche. */
function sectionSvg(section: WhiteboardSection, at: (b: Box) => Box): string {
  const b = at(section);
  const colors = PALETTE[section.color ?? 'neutral'];
  const title = wrapLabel(section.label.trim(), (b.w - 24) / CHAR_W, 1);
  return el('g', {}, el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 8, fill: colors.fill, 'fill-opacity': 0.45, stroke: colors.stroke, 'stroke-width': 1 }) + (title.length > 0 ? textBlock(title, b.x + 12, b.y + 16, { 'text-anchor': 'start', 'font-weight': 600 }) : ''));
}

/**
 * Dessine un tableau blanc validé. Document SVG autonome, fond blanc, dimensions en pixels. Ordre : sections (D-592), images (TB-7, en
 * premier : sous tout le reste), flèches, éléments (dans l'ordre du modèle), puis tracés par-dessus (on annote au crayon ce
 * qui est déjà posé).
 */
export function whiteboardSvg(model: WhiteboardModel, options: DiagramSvgOptions = {}): DiagramSvg {
  const bounds = whiteboardBounds(model);
  const width = Math.ceil(bounds.w + 2 * MARGIN);
  const height = Math.ceil(bounds.h + 2 * MARGIN);
  const ox = MARGIN - bounds.x;
  const oy = MARGIN - bounds.y;
  const at = (b: Box): Box => ({ x: b.x + ox, y: b.y + oy, w: b.w, h: b.h });
  const shift = (p: Point): Point => ({ x: p.x + ox, y: p.y + oy });

  const parts: string[] = [];
  parts.push(el('title', {}, escapeXml(options.title?.trim() || 'Tableau blanc')));
  const images = model.images ?? [];
  const summary = `Tableau blanc : ${plural(model.nodes.length, 'élément', 'éléments')}, ${plural(model.edges.length, 'flèche', 'flèches')}, ${plural(model.strokes.length, 'tracé à main levée', 'tracés à main levée')}${images.length > 0 ? `, ${plural(images.length, 'image', 'images')}` : ''}${model.sections ? `, ${plural(model.sections.length, 'section', 'sections')}` : ''}.`;
  parts.push(el('desc', {}, escapeXml(summary)));
  parts.push(el('rect', { x: 0, y: 0, width, height, fill: '#ffffff' }));
  for (const s of [...(model.sections ?? [])].sort((a, b) => b.w * b.h - a.w * a.h)) parts.push(sectionSvg(s, at));
  for (const i of images) parts.push(imageSvg(i, at));
  for (const link of links(model)) parts.push(linkSvg(link, shift));
  for (const n of model.nodes) parts.push(nodeSvg(n, at));
  for (const s of model.strokes) parts.push(strokeSvg(s, shift));

  const svg = `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${num(width)} ${num(height)}`, width, height, role: 'img' })}>${parts.join('')}</svg>`;
  return { svg, width, height };
}
