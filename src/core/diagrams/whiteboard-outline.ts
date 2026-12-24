/**
 * Plan textuel d'un tableau blanc (chantier TABLEAU-BLANC, étape TB-2) : l'équivalent lisible par un lecteur d'écran, écrit
 * par le produit depuis son modèle. **Branché** (étape TB-3) : `index.ts` l'exporte, `outlineEntries` et `diagramOutline`
 * (`outline.ts`) y renvoient pour un tableau blanc ; aucune valeur n'est importée d'`outline.ts` en retour (type seul).
 *
 * Textes des formes, des notes et des textes dans l'ordre de lecture (de haut en bas, puis de gauche à droite) ; flèches
 * « A → B » ; puis le nombre de tracés à main levée, qui n'ont pas d'équivalent textuel. Images (étape TB-7) : « Image :
 * <description> » ou « Image sans description », après les éléments et avant les flèches, **jamais leurs octets**. Comme le plan des schémas, il ne
 * contient **ni titre de tâche ni identifiant de tâche** (`itemId`). Fonctions pures.
 */
import { plural } from '../domain/text';
import type { OutlineEntry } from './outline';
import { displayLabel } from './svg-parts';
import type { WhiteboardImage, WhiteboardModel, WhiteboardNode, WhiteboardShape } from './whiteboard-model';
import { whiteboardNodeBox } from './whiteboard-svg';
import { whiteboardSectionHolds } from './whiteboard-zones';

const SHAPE_LABEL: Readonly<Record<WhiteboardShape, string>> = { rect: 'Rectangle', ellipse: 'Ellipse', diamond: 'Losange', note: 'Note', text: 'Texte' };

/** Lignes lisibles d'un élément : celles d'une note qui portent un signe visible ; le libellé d'une forme ou d'un texte. */
function readableLines(node: WhiteboardNode): string[] {
  const lines = node.shape === 'note' ? node.label.split('\n') : [node.label];
  return lines.map((line) => line.trim()).filter((line) => line !== '');
}

/** Élément cité dans une flèche : sa première ligne, « … » s'il en a d'autres. */
function quote(node: WhiteboardNode): string {
  const lines = readableLines(node);
  return `« ${displayLabel(lines[0] ?? '')}${lines.length > 1 ? ' …' : ''} »`;
}

/** Ordre de lecture : de haut en bas, puis de gauche à droite ; à égalité, l'ordre du modèle. */
export function whiteboardReadingOrder(model: WhiteboardModel): WhiteboardNode[] {
  return model.nodes
    .map((node, rank) => ({ node, rank }))
    .sort((a, b) => a.node.y - b.node.y || a.node.x - b.node.x || a.rank - b.rank)
    .map((e) => e.node);
}

/** Ce que le plan dit d'une image (TB-7) : sa description, ou qu'elle n'en a pas. Jamais ses octets ni son type. */
export function whiteboardImageText(image: Pick<WhiteboardImage, 'label'>): string {
  const label = image.label?.trim();
  return label ? `Image : ${label}` : 'Image sans description';
}

/** Images dans l'ordre de lecture : de haut en bas, puis de gauche à droite ; à égalité, l'ordre du modèle. */
export function whiteboardImageReadingOrder(model: WhiteboardModel): WhiteboardImage[] {
  return (model.images ?? [])
    .map((image, rank) => ({ image, rank }))
    .sort((a, b) => a.image.y - b.image.y || a.image.x - b.image.x || a.rank - b.rank)
    .map((e) => e.image);
}

/** Lignes du plan, avec leur niveau : l'écran en fait une liste, l'impression un texte. */
export function whiteboardOutlineEntries(model: WhiteboardModel): OutlineEntry[] {
  const out: OutlineEntry[] = [];
  // Éléments hors section d'abord, puis chaque section suivie de ce qu'elle contient ; un élément est dit une fois, dans la plus petite.
  const sections = [...(model.sections ?? [])].sort((x, y) => x.y - y.y || x.x - y.x);
  const bySize = [...sections].sort((x, y) => x.w * x.h - y.w * y.h);
  const inside = new Map<string | undefined, WhiteboardNode[]>();
  for (const node of whiteboardReadingOrder(model)) {
    const place = bySize.find((z) => whiteboardSectionHolds(z, whiteboardNodeBox(node)))?.id;
    const list = inside.get(place);
    if (list) list.push(node);
    else inside.set(place, [node]);
  }
  const say = (node: WhiteboardNode) => {
    const lines = readableLines(node);
    const votes = node.votes === undefined ? '' : ` (${plural(node.votes, 'vote', 'votes')})`;
    out.push({ depth: 0, text: `${SHAPE_LABEL[node.shape]} : ${displayLabel(lines[0] ?? '')}${votes}`, nodeId: node.id });
    for (let k = 1; k < lines.length; k++) out.push({ depth: 1, text: lines[k]!, nodeId: node.id });
  };
  inside.get(undefined)?.forEach(say);
  for (const z of sections) {
    out.push({ depth: 0, text: `Section : ${displayLabel(z.label)}`, nodeId: z.id });
    inside.get(z.id)?.forEach(say);
  }
  // L'entrée d'une image porte son identifiant (`nodeId`) : l'écran la choisit dans le plan comme un élément.
  for (const image of whiteboardImageReadingOrder(model)) out.push({ depth: 0, text: whiteboardImageText(image), nodeId: image.id });
  if (model.edges.length > 0) {
    const byId = new Map(model.nodes.map((n) => [n.id, n]));
    out.push({ depth: 0, text: 'Flèches :' });
    for (const e of model.edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      const label = e.label?.trim();
      out.push({ depth: 1, text: `${quote(a)} → ${quote(b)}${label ? ` (${label})` : ''}` });
    }
  }
  if (model.strokes.length > 0) out.push({ depth: 0, text: `${plural(model.strokes.length, 'tracé à main levée', 'tracés à main levée')}, sans équivalent textuel` });
  if (out.length === 0) out.push({ depth: 0, text: 'Tableau blanc vide' });
  return out;
}

/** Plan en texte brut : une ligne par entrée, deux espaces par niveau. */
export function whiteboardOutline(model: WhiteboardModel): string {
  return whiteboardOutlineEntries(model)
    .map((e) => `${'  '.repeat(e.depth)}${e.text}`)
    .join('\n');
}
