/**
 * Plan textuel d'un schéma (chantier SCHEMAS) : l'équivalent lisible par un lecteur d'écran, écrit par le produit depuis
 * son modèle. Carte d'idées et organigramme : liste imbriquée. Procédure : étapes numérotées avec « si… alors… ».
 *
 * Le plan est rangé comme texte de recherche du document (`content_text`) et suit la figure à l'impression : il ne
 * contient **ni titre de tâche ni identifiant de tâche** (`itemId`) — un lecteur du schéma peut ne pas lire la tâche.
 * Fonctions pures, itératives (un arbre de 2 000 niveaux ne creuse pas la pile).
 */
import { shapeOf } from './geometry';
import { isTreeKind, type AnyDiagramModel, type DiagramModel, type DiagramNode } from './model';
import { SHAPE_NAMES } from './shapes';
import { displayLabel } from './svg-parts';
import { whiteboardOutline, whiteboardOutlineEntries } from './whiteboard-outline';

export interface OutlineEntry {
  /** Niveau d'imbrication, à partir de 0. */
  depth: number;
  text: string;
  /** Nœud décrit (absent pour une ligne de liaison ou de couloir). */
  nodeId?: string;
}

const quote = (text: string) => `« ${displayLabel(text)} »`;

/** Titre des liens libres d'un arbre, au plan et à l'écran. */
export const treeLinksTitle = (model: Pick<DiagramModel, 'kind'>): string => (model.kind === 'mindmap' ? 'Liens entre les idées :' : 'Autres liens entre les personnes :');

function treeEntries(model: DiagramModel): OutlineEntry[] {
  const children = new Map<string, DiagramNode[]>();
  const roots: DiagramNode[] = [];
  const ids = new Set(model.nodes.map((n) => n.id));
  for (const n of model.nodes) {
    if (n.parent !== undefined && ids.has(n.parent)) {
      const list = children.get(n.parent);
      if (list) list.push(n);
      else children.set(n.parent, [n]);
    } else roots.push(n);
  }
  const out: OutlineEntry[] = [];
  // Parcours en profondeur avec une pile explicite. Chaque nœud n'a qu'un parent : il est atteint au plus une fois ; les
  // nœuds d'un cycle de parents (modèle non validé) n'ont pas de racine et ne sont jamais atteints : le parcours finit toujours.
  const stack: { node: DiagramNode; depth: number }[] = roots.map((node) => ({ node, depth: 0 })).reverse();
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    out.push({ depth, text: `${displayLabel(node.label)}${node.detail?.trim() ? `, ${node.detail.trim()}` : ''}`, nodeId: node.id });
    const kids = children.get(node.id) ?? [];
    for (let k = kids.length - 1; k >= 0; k--) stack.push({ node: kids[k]!, depth: depth + 1 });
  }
  if (model.edges.length > 0) {
    const byId = new Map(model.nodes.map((n) => [n.id, n]));
    out.push({ depth: 0, text: treeLinksTitle(model) });
    for (const e of model.edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      const label = e.label?.trim();
      out.push({ depth: 1, text: `${quote(a.label)} vers ${quote(b.label)}${label ? ` (${label})` : ''}` });
    }
  }
  return out;
}

/** Ordre de lecture d'une procédure : depuis les débuts, en largeur, par les liens ; puis le reste, dans l'ordre du modèle. */
export function procedureOrder(model: DiagramModel): DiagramNode[] {
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const next = new Map<string, string[]>();
  const indegree = new Map<string, number>(model.nodes.map((n) => [n.id, 0]));
  for (const e of model.edges) {
    if (!byId.has(e.from) || !byId.has(e.to)) continue;
    const list = next.get(e.from);
    if (list) list.push(e.to);
    else next.set(e.from, [e.to]);
    indegree.set(e.to, (indegree.get(e.to) ?? 0) + 1);
  }
  const starts = model.nodes.filter((n) => shapeOf(model, n) === 'start');
  const sources = model.nodes.filter((n) => indegree.get(n.id) === 0 && shapeOf(model, n) !== 'start');
  const order: DiagramNode[] = [];
  const seen = new Set<string>();
  const visit = (from: DiagramNode) => {
    const queue = [from];
    for (let k = 0; k < queue.length; k++) {
      const n = queue[k]!;
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      order.push(n);
      for (const to of next.get(n.id) ?? []) if (!seen.has(to)) queue.push(byId.get(to)!);
    }
  };
  for (const n of [...starts, ...sources, ...model.nodes]) visit(n);
  return order;
}

function procedureEntries(model: DiagramModel): OutlineEntry[] {
  const order = procedureOrder(model);
  const rank = new Map(order.map((n, k) => [n.id, k + 1]));
  const lanes = new Map((model.lanes ?? []).map((l) => [l.id, l.label]));
  const out: OutlineEntry[] = [];
  for (const n of order) {
    const follow: string[] = [];
    for (const e of model.edges) {
      if (e.from !== n.id || !rank.has(e.to)) continue;
      const label = e.label?.trim();
      follow.push(label ? `si « ${label} » alors étape ${rank.get(e.to)}` : `ensuite étape ${rank.get(e.to)}`);
    }
    const lane = n.lane !== undefined && lanes.has(n.lane) ? ` (couloir : ${displayLabel(lanes.get(n.lane)!)})` : '';
    const tail = follow.length > 0 ? ` — ${follow.join(' ; ')}` : '';
    out.push({ depth: 0, text: `${rank.get(n.id)}. ${SHAPE_NAMES[shapeOf(model, n)]} : ${displayLabel(n.label)}${lane}${tail}`, nodeId: n.id });
  }
  return out;
}

/** Lignes du plan, avec leur niveau : l'écran en fait une liste, l'impression un texte. Un tableau blanc est renvoyé à son propre plan. */
export function outlineEntries(model: AnyDiagramModel): OutlineEntry[] {
  if (model.kind === 'whiteboard') return whiteboardOutlineEntries(model);
  return isTreeKind(model.kind) ? treeEntries(model) : procedureEntries(model);
}

/** Plan en texte brut : une ligne par entrée, deux espaces par niveau ; les entrées d'un arbre portent un tiret. */
export function diagramOutline(model: AnyDiagramModel): string {
  if (model.kind === 'whiteboard') return whiteboardOutline(model);
  const bullet = isTreeKind(model.kind);
  return outlineEntries(model)
    .map((e) => `${'  '.repeat(e.depth)}${bullet && e.nodeId !== undefined ? '- ' : ''}${e.text}`)
    .join('\n');
}
