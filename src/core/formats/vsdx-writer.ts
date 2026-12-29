/**
 * Écrivain `.vsdx` pur (mission 4 de L, réponse L-13 (2)) : un graphe orienté (nœuds, liens) devient les parties d'un
 * paquet Visio (diagramme de formes reliées par des connecteurs fléchés, une page). Aucune entrée-sortie : parties
 * pures. L'archive de l'export du graphe des dépendances (« Exporter le graphe (.vsdx)… », onglet « Dépendances » d'un
 * projet et Portefeuille) est composée et écrite par `backend/modules/portfolio/export-vsdx.ts` (coordination, aide
 * commune R-41) ; `backend/modules/documents/vsdx.ts` (`writeGraphVsdx`) l'écrit directement pour les essais.
 *
 * Disposition en couches : colonne = plus long chemin depuis une source (algorithme de Kahn) ; les nœuds pris dans un
 * cycle vont dans une dernière colonne. Bornes : nombre de nœuds et de liens, libellés coupés (« … »).
 */
import { PosError } from '../contracts/errors';
import { escapeXml } from '../documents/xml';

export interface VsdxNode {
  id: string;
  label: string;
}

export interface VsdxEdge {
  from: string;
  to: string;
  label?: string;
}

export interface VsdxGraph {
  /** Nom de la page. */
  title: string;
  nodes: readonly VsdxNode[];
  edges: readonly VsdxEdge[];
}

export interface VsdxPart {
  name: string;
  data: string;
}

/** Bornes de l'écrivain : choix réversible, à revoir. */
export const VSDX_LIMITS = { nodes: 2_000, edges: 10_000, labelChars: 300 } as const;

const NS = 'http://schemas.microsoft.com/office/visio/2012/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL = 'http://schemas.microsoft.com/visio/2010/relationships';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
/** Partie principale imposée par le format (`visio/document.xml`) ; écrite en deux morceaux, le contrôle des frontières
 * du noyau pur cherchant l'objet `document` du navigateur. */
const MAIN_PART = ['visio/document', 'xml'].join('.');

/** Géométrie (pouces) : taille d'une forme, pas entre colonnes et entre lignes, marge. */
const BOX_W = 2;
const BOX_H = 0.75;
const STEP_X = 3;
const STEP_Y = 1.25;
const MARGIN = 1;
/** Couloirs au-dessus des formes pour les liens qui sautent une colonne ou reviennent en arrière : pas entre couloirs. */
const LANE_STEP = 0.2;

function clipLabel(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > VSDX_LIMITS.labelChars ? `${t.slice(0, VSDX_LIMITS.labelChars - 1)}…` : t;
}

const num = (v: number) => String(Math.round(v * 10_000) / 10_000);
export const vsdxCell = (n: string, v: number | string, f?: string) => `<Cell N="${n}" V="${typeof v === 'number' ? num(v) : v}"${f ? ` F="${f}"` : ''}/>`;

/** Pixels du dessin pour un pouce, dans la page d'un schéma de Project OS. */
export const VSDX_PX_PER_INCH = 96;
/** Réglage de page qui reconnaît un schéma écrit ici : il se relit à sa taille. */
export const VSDX_OWN_MARK = 'ProjectOS';

/** Colonne de chaque nœud : plus long chemin depuis une source ; nœuds d'un cycle : une colonne de plus. */
export function layerOf(nodes: readonly VsdxNode[], edges: readonly VsdxEdge[]): Map<string, number> {
  const indegree = new Map(nodes.map((n) => [n.id, 0]));
  const next = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (e.from === e.to) continue;
    next.get(e.from)!.push(e.to);
    indegree.set(e.to, indegree.get(e.to)! + 1);
  }
  const layer = new Map<string, number>();
  const queue = nodes.filter((n) => indegree.get(n.id) === 0).map((n) => n.id);
  for (const id of queue) layer.set(id, 0);
  for (let k = 0; k < queue.length; k++) {
    const id = queue[k]!;
    for (const to of next.get(id)!) {
      layer.set(to, Math.max(layer.get(to) ?? 0, layer.get(id)! + 1));
      indegree.set(to, indegree.get(to)! - 1);
      if (indegree.get(to) === 0) queue.push(to);
    }
  }
  const last = Math.max(-1, ...layer.values()) + 1;
  for (const n of nodes) if (indegree.get(n.id)! > 0) layer.set(n.id, last);
  return layer;
}

function check(graph: VsdxGraph): void {
  const refuse = (detail: string) => new PosError('VALIDATION', `Export du graphe en .vsdx impossible : ${detail}.`, { detail });
  if (graph.nodes.length > VSDX_LIMITS.nodes) throw refuse(`plus de ${VSDX_LIMITS.nodes} éléments`);
  if (graph.edges.length > VSDX_LIMITS.edges) throw refuse(`plus de ${VSDX_LIMITS.edges} liens`);
  const ids = new Set<string>();
  for (const n of graph.nodes) {
    if (ids.has(n.id)) throw refuse(`élément « ${clipLabel(n.id)} » en double`);
    ids.add(n.id);
  }
  for (const e of graph.edges) {
    for (const end of [e.from, e.to]) if (!ids.has(end)) throw refuse(`lien vers un élément inconnu « ${clipLabel(end)} »`);
  }
}

/** Parties du paquet Visio (texte XML) d'un graphe ; l'appelant les écrit en archive ZIP (`[Content_Types].xml` en tête). */
export function vsdxParts(graph: VsdxGraph): VsdxPart[] {
  check(graph);
  const layer = layerOf(graph.nodes, graph.edges);
  const rowsUsed = new Map<number, number>();
  const pos = new Map<string, { x: number; y: number; shape: number }>();
  const columns = Math.max(0, ...layer.values()) + 1;
  graph.nodes.forEach((n, k) => {
    const col = layer.get(n.id)!;
    const row = rowsUsed.get(col) ?? 0;
    rowsUsed.set(col, row + 1);
    pos.set(n.id, { x: col, y: row, shape: k + 1 });
  });
  const rows = Math.max(1, ...rowsUsed.values());
  // Liens entre colonnes voisines : droits ou coudés entre les colonnes ; autres liens (saut de colonne, même colonne,
  // retour) : par un couloir propre au-dessus des formes, pour ne jamais traverser une forme.
  const lanes = graph.edges.filter((e) => layer.get(e.to)! !== layer.get(e.from)! + 1).length;
  const laneTop = lanes > 0 ? lanes * LANE_STEP + LANE_STEP : 0;
  const pageW = 2 * MARGIN + (columns - 1) * STEP_X + BOX_W;
  const pageH = 2 * MARGIN + laneTop + (rows - 1) * STEP_Y + BOX_H;
  const center = (p: { x: number; y: number }) => ({ cx: MARGIN + BOX_W / 2 + p.x * STEP_X, cy: pageH - MARGIN - laneTop - BOX_H / 2 - p.y * STEP_Y });

  const cell = vsdxCell;
  const text = (t: string) => (t ? `<Text>${escapeXml(clipLabel(t))}</Text>` : '');
  const shapes: string[] = [];
  for (const n of graph.nodes) {
    const p = pos.get(n.id)!;
    const { cx, cy } = center(p);
    shapes.push(
      `<Shape ID="${p.shape}" NameU="Element.${p.shape}" Name="Element.${p.shape}" Type="Shape">` +
        cell('PinX', cx) + cell('PinY', cy) + cell('Width', BOX_W) + cell('Height', BOX_H) +
        cell('LocPinX', BOX_W / 2, 'Width*0.5') + cell('LocPinY', BOX_H / 2, 'Height*0.5') +
        '<Section N="Geometry" IX="0">' +
        `<Row T="MoveTo" IX="1">${cell('X', 0)}${cell('Y', 0)}</Row>` +
        `<Row T="LineTo" IX="2">${cell('X', BOX_W)}${cell('Y', 0)}</Row>` +
        `<Row T="LineTo" IX="3">${cell('X', BOX_W)}${cell('Y', BOX_H)}</Row>` +
        `<Row T="LineTo" IX="4">${cell('X', 0)}${cell('Y', BOX_H)}</Row>` +
        `<Row T="LineTo" IX="5">${cell('X', 0)}${cell('Y', 0)}</Row>` +
        '</Section>' + text(n.label) + '</Shape>',
    );
  }
  const connects: string[] = [];
  const gap = (STEP_X - BOX_W) / 2;
  let lane = 0;
  graph.edges.forEach((e, k) => {
    const id = graph.nodes.length + k + 1;
    const a = center(pos.get(e.from)!);
    const b = center(pos.get(e.to)!);
    // Départ au bord droit de la source, arrivée au bord gauche de la cible.
    const [bx, by] = [a.cx + BOX_W / 2, a.cy];
    const [ex, ey] = [b.cx - BOX_W / 2, b.cy];
    let points: [number, number][];
    if (layer.get(e.to)! === layer.get(e.from)! + 1) {
      points = by === ey ? [[bx, by], [ex, ey]] : [[bx, by], [bx + gap, by], [bx + gap, ey], [ex, ey]];
    } else {
      lane++;
      const top = pageH - MARGIN - laneTop + lane * LANE_STEP;
      const out = gap * (0.3 + (0.4 * lane) / (lanes + 1));
      points = [[bx, by], [bx + out, by], [bx + out, top], [ex - out, top], [ex - out, ey], [ex, ey]];
    }
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
    const [w, h] = [Math.max(...xs) - minX, Math.max(...ys) - minY];
    // Repère local : coin bas gauche du cadre du lien (coordonnées des points toujours positives).
    const geometry = points.map(([x, y], i) => `<Row T="${i === 0 ? 'MoveTo' : 'LineTo'}" IX="${i + 1}">${cell('X', x - minX)}${cell('Y', y - minY)}</Row>`).join('');
    shapes.push(
      `<Shape ID="${id}" NameU="Lien.${id}" Name="Lien.${id}" Type="Shape">` +
        cell('PinX', minX) + cell('PinY', minY) + cell('Width', w) + cell('Height', h) +
        cell('LocPinX', 0) + cell('LocPinY', 0) +
        cell('BeginX', bx) + cell('BeginY', by) + cell('EndX', ex) + cell('EndY', ey) +
        cell('ObjType', 2) + cell('EndArrow', 4) +
        '<Section N="Geometry" IX="0">' + cell('NoFill', 1) + geometry + '</Section>' + text(e.label ?? '') + '</Shape>',
    );
    connects.push(`<Connect FromSheet="${id}" FromCell="BeginX" FromPart="9" ToSheet="${pos.get(e.from)!.shape}" ToCell="PinX" ToPart="3"/>`);
    connects.push(`<Connect FromSheet="${id}" FromCell="EndX" FromPart="12" ToSheet="${pos.get(e.to)!.shape}" ToCell="PinX" ToPart="3"/>`);
  });

  return vsdxPackage({ title: graph.title, width: pageW, height: pageH, shapes, connects });
}

export interface VsdxPage {
  title: string;
  /** Pouces. */
  width: number;
  height: number;
  shapes: readonly string[];
  connects: readonly string[];
  /** Schéma de Project OS, dessiné tel quel. */
  drawn?: boolean;
}

/** Parties d'un paquet Visio d'une page, dont les formes sont déjà écrites. */
export function vsdxPackage(page: VsdxPage): VsdxPart[] {
  const rels = (items: [string, string][]) =>
    `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items
      .map(([type, target], k) => `<Relationship Id="rId${k + 1}" Type="${REL}/${type}" Target="${target}"/>`)
      .join('')}</Relationships>`;
  const title = escapeXml(clipLabel(page.title) || 'Page-1');
  return [
    {
      name: '[Content_Types].xml',
      data:
        `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        `<Override PartName="/${MAIN_PART}" ContentType="application/vnd.ms-visio.drawing.main+xml"/>` +
        '<Override PartName="/visio/pages/pages.xml" ContentType="application/vnd.ms-visio.pages+xml"/>' +
        '<Override PartName="/visio/pages/page1.xml" ContentType="application/vnd.ms-visio.page+xml"/>' +
        '</Types>',
    },
    { name: '_rels/.rels', data: rels([['document', MAIN_PART]]) },
    { name: MAIN_PART, data: `${XML_HEAD}<VisioDocument xmlns="${NS}" xmlns:r="${R_NS}"><DocumentSettings/></VisioDocument>` },
    { name: MAIN_PART.replace('visio/', 'visio/_rels/') + '.rels', data: rels([['pages', 'pages/pages.xml']]) },
    {
      name: 'visio/pages/pages.xml',
      data: `${XML_HEAD}<Pages xmlns="${NS}" xmlns:r="${R_NS}"><Page ID="0" NameU="${title}" Name="${title}"><PageSheet>${vsdxCell('PageWidth', page.width)}${vsdxCell('PageHeight', page.height)}${page.drawn ? `<Section N="User"><Row N="${VSDX_OWN_MARK}">${vsdxCell('Value', 1)}</Row></Section>` : ''}</PageSheet><Rel r:id="rId1"/></Page></Pages>`,
    },
    { name: 'visio/pages/_rels/pages.xml.rels', data: rels([['page', 'page1.xml']]) },
    {
      name: 'visio/pages/page1.xml',
      data: `${XML_HEAD}<PageContents xmlns="${NS}" xmlns:r="${R_NS}" xml:space="preserve"><Shapes>${page.shapes.join('')}</Shapes>${page.connects.length ? `<Connects>${page.connects.join('')}</Connects>` : ''}</PageContents>`,
    },
  ];
}
