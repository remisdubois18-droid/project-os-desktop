/**
 * Passage du modèle d'un tableau blanc vers les nœuds et flèches de la brique d'affichage (chantier TABLEAU-BLANC, étape
 * TB-4). Sens unique, comme `flow.ts` des schémas : le modèle du produit est la seule vérité ; **le format de la brique
 * n'est jamais rangé** ni relu (l'écran ne rend à l'opération que des identifiants et des nombres). Fonctions pures (types de
 * la brique seuls). Tailles et noms accessibles viennent du noyau (`whiteboardNodeBox`, `whiteboardOutlineEntries`) ; les
 * tracés ne sont pas des nœuds : ils sont dessinés par le calque du crayon (`whiteboard-ink.tsx`).
 *
 * Écran comme l'export (TB-5) : la couleur d'un élément est celle du SVG (`whiteboardNodeColor` : note jaune par défaut), le
 * remplissage d'une note est `NOTE_PADDING` du noyau, et le texte s'aligne comme dans le SVG (note et texte à gauche, au
 * milieu en hauteur ; formes au centre).
 *
 * Images (étape TB-7) : une image du modèle devient un nœud à part (`whiteboardImage`), sous les éléments ; son adresse est
 * celle que le noyau écrit (`whiteboardImageDataUrl` : `data:` d'un PNG ou d'un JPEG au base64 contrôlé, jamais autre chose),
 * son texte de remplacement celui du plan (`whiteboardImageText`). Une image n'a aucune poignée : aucune flèche n'y arrive.
 *
 * `fixed` : lecture seule, ou outil autre que « Sélection ». Rien ne se déplace, ne change de taille ni ne se relie par les
 * poignées. Chaque nœud le dit lui-même : son `draggable` l'emporte sur le `nodesDraggable` de la brique.
 */
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { plural } from '../../../core/domain/text';
import { displayLabel, NOTE_PADDING, whiteboardImageDataUrl, whiteboardImageText, whiteboardNodeBox, whiteboardNodeColor, whiteboardOutlineEntries, whiteboardSectionsInOrder, type DiagramColor, type WhiteboardImage, type WhiteboardModel, type WhiteboardShape } from '../../../core/diagrams';

/** Outils du tableau blanc : liste fermée. */
export const WHITEBOARD_TOOLS = ['select', 'rect', 'ellipse', 'diamond', 'note', 'text', 'section', 'arrow', 'pen', 'eraser', 'vote'] as const;
export type WhiteboardTool = (typeof WHITEBOARD_TOOLS)[number];

/** Forme posée par un outil, ou `null` pour un outil qui ne pose pas d'élément. */
export function toolShape(tool: WhiteboardTool): WhiteboardShape | null {
  return tool === 'rect' || tool === 'ellipse' || tool === 'diamond' || tool === 'note' || tool === 'text' ? tool : null;
}

export interface WhiteboardNodeData extends Record<string, unknown> {
  /** Lignes à montrer : celles d'une note, ou le libellé d'une forme ou d'un texte (une ligne). Rendues par React en texte. */
  lines: string[];
  shape: WhiteboardShape;
  color: DiagramColor;
  /** Vrai si l'élément porte sa propre couleur (un texte coloré prend la couleur de son trait, comme dans le SVG). */
  colored: boolean;
  /** Alignement du texte, comme l'ancrage du SVG : `start` (note, texte), `middle` (formes). */
  align: 'start' | 'middle';
  /** Marge intérieure du texte, en points (note : `NOTE_PADDING` du noyau ; sinon `null`). */
  padding: number | null;
  /** Libellé de la tâche reliée tel que l'écran peut le montrer ; `null` : note libre, forme ou texte. */
  task: string | null;
  connectable: boolean;
  resizable: boolean;
  /** Votes d'une note (D-592), ou `null`. */
  votes: string | null;
  locked: boolean;
}

/** Choix à l'écran : un identifiant, plusieurs (D-592), ou aucun. */
export type WhiteboardChosen = string | null | readonly string[];
const isChosen = (chosen: WhiteboardChosen, id: string) => (typeof chosen === 'string' ? chosen === id : (chosen?.includes(id) ?? false));

export type WhiteboardFlowNode = Node<WhiteboardNodeData, 'whiteboard'>;

/** Nom accessible de chaque élément : la première ligne de son entrée dans le plan textuel du noyau (« Note : … »). */
function accessibleNames(model: WhiteboardModel): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of whiteboardOutlineEntries(model)) if (e.depth === 0 && e.nodeId !== undefined && !out.has(e.nodeId)) out.set(e.nodeId, e.text);
  return out;
}

/** Ancrage du texte d'une forme, tel que l'écrit le SVG du noyau (`whiteboard-svg.ts`) ; l'essai `tableau-blanc-5-ecran-export` garde l'accord. */
export function textAlign(shape: WhiteboardShape): 'start' | 'middle' {
  return shape === 'note' || shape === 'text' ? 'start' : 'middle';
}

export function toWhiteboardFlowNodes(model: WhiteboardModel, chosen: WhiteboardChosen, taskLabelOf: (itemId: string) => string, fixed: boolean): WhiteboardFlowNode[] {
  const names = accessibleNames(model);
  return model.nodes.map((n) => {
    const box = whiteboardNodeBox(n);
    const task = n.itemId === undefined ? null : taskLabelOf(n.itemId);
    const lines = n.shape === 'note' || n.label.includes('\n') ? n.label.split('\n') : [displayLabel(n.label)];
    return {
      id: n.id,
      type: 'whiteboard',
      position: { x: box.x, y: box.y },
      data: { lines, shape: n.shape, color: whiteboardNodeColor(n), colored: n.color !== undefined, align: textAlign(n.shape), padding: n.shape === 'note' ? NOTE_PADDING : null, task, connectable: !fixed, resizable: !fixed && !n.locked, votes: n.votes === undefined ? null : plural(n.votes, 'vote', 'votes'), locked: n.locked === true },
      width: box.w,
      height: box.h,
      draggable: !fixed && !n.locked,
      selected: isChosen(chosen, n.id),
      focusable: false,
      zIndex: 1,
      ariaLabel: `${names.get(n.id) ?? displayLabel(n.label)}${task ? `, reliée à la tâche ${task}` : ''}${n.locked ? ', position verrouillée' : ''}`,
    };
  });
}

export interface WhiteboardImageData extends Record<string, unknown> {
  /** Adresse `data:` écrite par le noyau depuis les octets validés. */
  src: string;
  /** Texte de remplacement : la description de l'image, ou « Image sans description ». */
  alt: string;
  locked: boolean;
}

export type WhiteboardImageFlowNode = Node<WhiteboardImageData, 'whiteboardImage'>;

export interface WhiteboardSectionData extends Record<string, unknown> {
  label: string;
  color: DiagramColor;
  resizable: boolean;
  locked: boolean;
}
export type WhiteboardSectionFlowNode = Node<WhiteboardSectionData, 'whiteboardSection'>;
export type WhiteboardAnyFlowNode = WhiteboardFlowNode | WhiteboardImageFlowNode | WhiteboardSectionFlowNode;

/** Nœuds des sections (D-592), sous tout le reste. Seul le bandeau du titre se prend : le fond laisse passer les gestes. */
export function toWhiteboardFlowSections(model: WhiteboardModel, chosen: WhiteboardChosen, fixed: boolean): WhiteboardSectionFlowNode[] {
  // La plus grande d'abord : une section posée dans une autre reste au-dessus, donc prenable.
  return whiteboardSectionsInOrder(model).map((s) => ({
    id: s.id,
    type: 'whiteboardSection',
    position: { x: s.x, y: s.y },
    data: { label: displayLabel(s.label), color: s.color ?? 'neutral', resizable: !fixed && !s.locked, locked: s.locked === true },
    width: s.w,
    height: s.h,
    draggable: !fixed && !s.locked,
    dragHandle: '.whiteboard-section__title',
    connectable: false,
    selected: isChosen(chosen, s.id),
    focusable: false,
    zIndex: -1,
    style: { pointerEvents: 'none' },
    ariaLabel: `Section : ${displayLabel(s.label)}`,
  }));
}

/** Adresse `data:` d'une image, gardée par objet : une image non modifiée ne refait pas son adresse d'un rendu à l'autre. */
const IMAGE_URLS = new WeakMap<WhiteboardImage, string | null>();
function imageUrl(image: WhiteboardImage): string | null {
  let url = IMAGE_URLS.get(image);
  if (url === undefined) {
    url = whiteboardImageDataUrl(image);
    IMAGE_URLS.set(image, url);
  }
  return url;
}

/** Nœuds des images (TB-7), dans l'ordre du modèle, sous les éléments (`zIndex: 0`). Une image sans adresse valide n'est pas montrée. */
export function toWhiteboardFlowImages(model: WhiteboardModel, chosen: WhiteboardChosen, fixed: boolean): WhiteboardImageFlowNode[] {
  const out: WhiteboardImageFlowNode[] = [];
  for (const image of model.images ?? []) {
    const src = imageUrl(image);
    if (src === null) continue;
    const alt = whiteboardImageText(image);
    out.push({
      id: image.id,
      type: 'whiteboardImage',
      position: { x: image.x, y: image.y },
      data: { src, alt, locked: image.locked === true },
      width: image.w,
      height: image.h,
      draggable: !fixed && !image.locked,
      connectable: false,
      selected: isChosen(chosen, image.id),
      focusable: false,
      zIndex: 0,
      ariaLabel: alt,
    });
  }
  return out;
}

export function toWhiteboardFlowEdges(model: WhiteboardModel): Edge[] {
  const ids = new Set(model.nodes.map((n) => n.id));
  const out: Edge[] = [];
  for (const e of model.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    const label = e.label?.trim();
    out.push({
      id: `e:${e.from}>${e.to}`,
      source: e.from,
      target: e.to,
      type: 'straight',
      selectable: false,
      focusable: false,
      className: 'diagram-edge diagram-edge--link',
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
      ...(label ? { label } : {}),
    });
  }
  return out;
}

/**
 * Attribut `points` d'un `<polyline>` : paires « x,y » faites **de nombres seulement** ; une paire dont une valeur n'est pas
 * un nombre fini n'est pas écrite (un modèle validé n'en porte pas).
 */
export function strokePointsAttr(points: readonly number[]): string {
  const out: string[] = [];
  for (let k = 0; k + 1 < points.length; k += 2) {
    const x = points[k];
    const y = points[k + 1];
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) out.push(`${x},${y}`);
  }
  return out.join(' ');
}
