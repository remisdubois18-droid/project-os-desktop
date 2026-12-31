/**
 * Gestes d'un schéma sur plusieurs formes, copie et collage (D-960), forme suivante et forme posée depuis la palette (D-961). Mêmes règles
 * que `model-ops.ts` : fonctions pures, modèle neuf revalidé par le noyau, phrase annoncée, refus qui dit pourquoi.
 */
import { DEFAULT_NODE_SIZE, DIAGRAM_KIND_LABELS, displayLabel, isTreeKind, laneBands, nodeBox, SHAPE_NAMES, shapeOf, type Box, type DiagramColor, type DiagramModel, type DiagramNode, type DiagramShape } from '../../../core/diagrams';
import { foldText, plural } from '../../../core/domain/text';
import { pushTo } from '../../../core/domain/grouping';
import { ALIGN_LABELS, alignShifts, distributeShifts, isStill, type AlignSide, type Shift } from './arrange';
import { cleanLabel, finish, freeId, GAP_X, GAP_Y, newLink, refuse, SHAPE_LABELS, without, type OpResult } from './model-ops';

const forms = (n: number) => plural(n, 'forme', 'formes');
const s = (n: number) => (n > 1 ? 's' : '');
const NOTHING = 'Rien n’est choisi.';

const choose = (r: OpResult, ids: readonly string[]): OpResult => (r.ok ? { ...r, selected: ids.length === 1 ? ids[0]! : null, selection: ids } : r);
const chosenIn = (model: DiagramModel, ids: readonly string[]) => {
  const wanted = new Set(ids);
  return model.nodes.filter((n) => wanted.has(n.id));
};
const change = (model: DiagramModel, ids: readonly string[], edit: (n: DiagramNode) => DiagramNode): DiagramModel => {
  const wanted = new Set(ids);
  return { ...model, nodes: model.nodes.map((n) => (wanted.has(n.id) ? edit(n) : n)) };
};

/* ------------------------------------------------------------ Plusieurs formes */

const shiftBy = (model: DiagramModel, by: ReadonlyMap<string, Shift>): DiagramModel => ({
  ...model,
  nodes: model.nodes.map((n) => {
    const d = by.get(n.id);
    return d ? { ...n, x: Math.round(n.x + d[0]), y: Math.round(n.y + d[1]) } : n;
  }),
});

export function moveMany(model: DiagramModel, ids: readonly string[], dx: number, dy: number): OpResult {
  if (ids.length === 0) return refuse(NOTHING);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return refuse('Position non valide.');
  return choose(finish(shiftBy(model, new Map(ids.map((id) => [id, [dx, dy] as const]))), null, `${forms(ids.length)} déplacée${s(ids.length)}.`), ids);
}

export function alignMany(model: DiagramModel, ids: readonly string[], side: AlignSide): OpResult {
  const list = chosenIn(model, ids);
  if (list.length < 2) return refuse('Choisissez au moins deux formes à aligner.');
  const shifts = alignShifts(list.map((n) => nodeBox(model, n)), side);
  if (isStill(shifts)) return refuse('Ces formes sont déjà alignées.');
  return choose(finish(shiftBy(model, new Map(list.map((n, k) => [n.id, shifts[k]!]))), null, `Formes alignées : ${ALIGN_LABELS[side].toLowerCase()}.`), ids);
}

export function distributeMany(model: DiagramModel, ids: readonly string[], axis: 'x' | 'y'): OpResult {
  const list = chosenIn(model, ids);
  if (list.length < 3) return refuse('Choisissez au moins trois formes à répartir.');
  const shifts = distributeShifts(list.map((n) => nodeBox(model, n)), axis);
  if (isStill(shifts)) return refuse('Ces formes sont déjà à distance égale.');
  return choose(finish(shiftBy(model, new Map(list.map((n, k) => [n.id, shifts[k]!]))), null, 'Formes réparties à distance égale.'), ids);
}

export function colorMany(model: DiagramModel, ids: readonly string[], color: DiagramColor | null): OpResult {
  return choose(finish(change(model, ids, (n) => (color === null ? without(n, 'color') : { ...n, color })), null, `Couleur changée : ${forms(ids.length)}.`), ids);
}

export function shapeMany(model: DiagramModel, ids: readonly string[], shape: DiagramShape): OpResult {
  if (model.kind !== 'procedure') return refuse('Les formes sont réservées à la procédure.');
  // La taille reprise d'un fichier Visio vaut pour sa forme d'origine.
  return choose(finish(change(model, ids, (n) => ({ ...without(without(n, 'w'), 'h'), shape })), null, `${forms(ids.length)} : ${SHAPE_LABELS[shape].toLowerCase()}.`), ids);
}

export function laneMany(model: DiagramModel, ids: readonly string[], laneId: string | null): OpResult {
  const lane = (model.lanes ?? []).find((l) => l.id === laneId);
  if (laneId !== null && !lane) return refuse('Couloir introuvable.');
  return choose(finish(change(model, ids, (n) => (lane ? { ...n, lane: lane.id } : without(n, 'lane'))), null, lane ? `${forms(ids.length)} dans le couloir « ${displayLabel(lane.label)} ».` : `${forms(ids.length)} hors couloir.`), ids);
}

/** Formes choisies et, dans une carte d'idées, leurs sous-branches : ce que prennent la copie et la suppression. */
export function withBranches(model: DiagramModel, ids: readonly string[]): ReadonlySet<string> {
  const all = new Set(chosenIn(model, ids).map((n) => n.id));
  if (model.kind !== 'mindmap') return all;
  const under = new Map<string, string[]>();
  for (const n of model.nodes) if (n.parent !== undefined) pushTo(under, n.parent, n.id);
  for (const at of all) for (const child of under.get(at) ?? []) all.add(child);
  return all;
}

/** Supprime ces formes et leurs liens. Carte d'idées : les sous-branches aussi. Organigramme : l'équipe passe au responsable du dessus. */
export function removeMany(model: DiagramModel, ids: readonly string[]): OpResult {
  const gone = withBranches(model, ids);
  if (gone.size === 0) return refuse(NOTHING);
  const parentOf = new Map(model.nodes.map((n) => [n.id, n.parent]));
  const kept = model.nodes.flatMap((n) => {
    if (gone.has(n.id)) return [];
    let parent = n.parent;
    while (parent !== undefined && gone.has(parent)) parent = parentOf.get(parent);
    return parent === n.parent ? [n] : parent === undefined ? [without(n, 'parent')] : [{ ...n, parent }];
  });
  return choose(finish({ ...model, nodes: kept, edges: model.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)) }, null, `${forms(gone.size)} supprimée${s(gone.size)}.`), []);
}

/* ------------------------------------------------------------ Copier, coller */

/** Type du presse-papiers d'un morceau de schéma ; le texte simple l'accompagne, pour un autre logiciel. */
export const CLIP_TYPE = 'application/x-project-os-schema';
const CLIP_STEP = 24;

export interface Clip {
  /** Schéma d'origine : une branche recollée chez elle retrouve sa place. */
  from: string;
  /** Morceau, schéma valide à lui seul. */
  model: DiagramModel;
  /** Dans le schéma d'origine : parent resté hors du morceau. */
  parents: Record<string, string>;
}

/** Morceau à copier : les formes, leurs liens entre elles, leurs couloirs, sans donnée affichée. `cut` : coupé, il garde ses tâches reliées. `null` : rien de choisi. */
export function clipOf(model: DiagramModel, ids: readonly string[], from: string, cut = false): Clip | null {
  const taken = withBranches(model, ids);
  if (taken.size === 0) return null;
  const parents: Record<string, string> = {};
  const nodes = model.nodes.flatMap((n) => {
    if (!taken.has(n.id)) return [];
    const copy = cut ? n : without(n, 'itemId');
    if (n.parent === undefined || taken.has(n.parent)) return [copy];
    parents[n.id] = n.parent;
    return [without(copy, 'parent')];
  });
  const lanes = (model.lanes ?? []).filter((l) => nodes.some((n) => n.lane === l.id));
  const part = finish({ schemaVersion: 1, kind: model.kind, nodes, edges: model.edges.filter((e) => taken.has(e.from) && taken.has(e.to)), ...(lanes.length > 0 ? { lanes } : {}) }, null, '');
  return part.ok ? { from, model: part.model, parents } : null;
}

export const clipText = (clip: Clip): string => clip.model.nodes.map((n) => displayLabel(n.label)).join('\n');

/** Lit un morceau du presse-papiers : entrée non fiable, revalidée comme tout schéma. */
export function readClip(text: string): Clip | null {
  try {
    const raw = JSON.parse(text) as Partial<Clip> | null;
    if (!raw || typeof raw.from !== 'string' || typeof raw.model !== 'object' || raw.model === null) return null;
    const part = finish(raw.model, null, '');
    if (!part.ok || part.model.nodes.length === 0) return null;
    const parents = Object.fromEntries(Object.entries(raw.parents ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string'));
    return { from: raw.from, model: part.model, parents };
  } catch {
    return null;
  }
}

/**
 * Pose un morceau, un peu décalé de l'original. Arbre : sous la forme choisie si elle est seule et n'est pas l'original ; sinon, dans son
 * schéma d'origine, à côté de l'original. Un couloir se retrouve par son nom ; sans lui, l'étape est hors couloir.
 */
export function pasteClip(model: DiagramModel, clip: Clip, into: string, selection: readonly string[]): OpResult {
  const part = clip.model;
  if (part.kind !== model.kind) return refuse(`Ces formes viennent d’un autre type de schéma (${DIAGRAM_KIND_LABELS[part.kind].toLowerCase()}) et ne se collent pas ici.`);
  const home = clip.from === into;
  const used = new Set(model.nodes.map((n) => n.id));
  const renamed = new Map<string, string>();
  for (const n of part.nodes) {
    const id = freeId(used, 'n');
    used.add(id);
    renamed.set(n.id, id);
  }
  const alone = selection.length === 1 ? selection[0]! : null;
  const target = isTreeKind(model.kind) && alone !== null && !(home && part.nodes.some((n) => n.id === alone)) ? alone : null;
  const parentOf = (n: DiagramNode): string | undefined => {
    if (n.parent !== undefined) return renamed.get(n.parent);
    if (target !== null) return target;
    const before = home ? clip.parents[n.id] : undefined;
    return before !== undefined && model.nodes.some((x) => x.id === before) ? before : undefined;
  };
  const laneOf = (n: DiagramNode): string | undefined => {
    const name = part.lanes?.find((l) => l.id === n.lane)?.label;
    return name === undefined ? undefined : model.lanes?.find((l) => foldText(l.label) === foldText(name))?.id;
  };
  // Déjà une copie à cet endroit : la suivante se pose un cran plus loin.
  const taken = new Set(model.nodes.map((n) => `${n.x} ${n.y}`));
  let step = 0;
  while (part.nodes.some((n) => taken.has(`${n.x + step} ${n.y + step}`))) step += CLIP_STEP;
  let lost = 0;
  // Coupée puis collée chez elle, une forme garde sa tâche ; pas une seconde fois, ni dans un autre schéma.
  const linked = new Set(model.nodes.flatMap((n) => (n.itemId === undefined ? [] : [n.itemId])));
  let untied = 0;
  const nodes = part.nodes.map((n): DiagramNode => {
    const { parent: _parent, lane: _lane, itemId, ...rest } = n;
    const [parent, lane] = [parentOf(n), laneOf(n)];
    if (n.lane !== undefined && lane === undefined) lost += 1;
    const keeps = itemId !== undefined && home && !linked.has(itemId);
    if (itemId !== undefined && !keeps) untied += 1;
    return { ...rest, id: renamed.get(n.id)!, x: n.x + step, y: n.y + step, ...(parent !== undefined ? { parent } : {}), ...(lane !== undefined ? { lane } : {}), ...(keeps ? { itemId } : {}) };
  });
  const edges = part.edges.map((e) => ({ ...e, from: renamed.get(e.from)!, to: renamed.get(e.to)! }));
  const said = `${forms(nodes.length)} collée${s(nodes.length)}${lost > 0 ? `, dont ${lost} hors couloir` : ''}${untied > 0 ? `, dont ${untied} sans sa tâche reliée` : ''}.`;
  return choose(finish({ ...model, nodes: [...model.nodes, ...nodes], edges: [...model.edges, ...edges] }, null, said), nodes.map((n) => n.id));
}

export function duplicateMany(model: DiagramModel, ids: readonly string[]): OpResult {
  const clip = clipOf(model, ids, '');
  if (!clip) return refuse(NOTHING);
  const r = pasteClip(model, clip, '', []);
  const n = clip.model.nodes.length;
  return r.ok ? { ...r, message: `${forms(n)} copiée${s(n)}.` } : r;
}

/* ------------------------------------------------------------ Forme suivante, palette */

export type NextSide = 'right' | 'bottom';
/** Entre une forme et celle d'en dessous. */
const GAP_DOWN = 56;

/** Place libre à partir d'un cadre, en glissant en travers du sens d'ajout. */
function clearSpot(model: DiagramModel, box: Box, side: NextSide): Box {
  const at = { ...box };
  const others = model.nodes.map((n) => nodeBox(model, n)).sort((a, b) => (side === 'right' ? a.y - b.y : a.x - b.x));
  for (const b of others) {
    if (at.x >= b.x + b.w || at.x + at.w <= b.x || at.y >= b.y + b.h || at.y + at.h <= b.y) continue;
    if (side === 'right') at.y = b.y + b.h + GAP_Y;
    else at.x = b.x + b.w + GAP_Y;
  }
  return at;
}

const laneAt = (model: DiagramModel, y: number): string | undefined => laneBands(model).find((b) => y >= b.y && y <= b.y + b.h)?.id;
const sizeOf = (model: DiagramModel, shape: DiagramShape) => DEFAULT_NODE_SIZE[shapeOf(model, { shape })];

/** Vrai si « + » a un sens de ce côté : une idée centrale n'a pas de voisine. */
export const hasNext = (model: DiagramModel, node: DiagramNode, side: NextSide): boolean => (model.kind === 'mindmap' ? side === 'right' || node.parent !== undefined : !(model.kind === 'procedure' && shapeOf(model, node) === 'end'));

/**
 * Crée la forme suivante, déjà reliée. À droite ou en dessous de `fromId`, ou centrée sur un point du dessin. Procédure : une flèche ; carte
 * d'idées : à droite une sous-branche, en dessous une branche voisine ; organigramme : en dessous une personne de l'équipe, à droite un collègue.
 */
export function addNext(model: DiagramModel, fromId: string, where: NextSide | { x: number; y: number }, label: string, shape: DiagramShape = 'step'): OpResult {
  const from = model.nodes.find((n) => n.id === fromId);
  if (!from) return refuse('Forme introuvable.');
  const box = nodeBox(model, from);
  const size = sizeOf(model, shape);
  const spot =
    typeof where === 'object'
      ? { x: where.x - size.w / 2, y: where.y - size.h / 2, ...size }
      : clearSpot(model, where === 'right' ? { x: box.x + box.w + GAP_X, y: box.y + (box.h - size.h) / 2, ...size } : { x: box.x + (box.w - size.w) / 2, y: box.y + box.h + (model.kind === 'mindmap' ? GAP_Y : GAP_DOWN), ...size }, where);
  const id = freeId(new Set(model.nodes.map((n) => n.id)), 'n');
  const base = { id, label: cleanLabel(label), x: Math.round(spot.x), y: Math.round(spot.y) };
  const said = `« ${displayLabel(label)} » ajouté, relié à « ${displayLabel(from.label)} ».`;
  if (model.kind === 'procedure') {
    // Deux couloirs se chevauchent quand une étape a été glissée loin : la suite reste chez le même acteur tant qu'elle est dans sa bande.
    const middle = spot.y + size.h / 2;
    const own = laneBands(model).find((b) => b.id === from.lane && box.y >= b.y && box.y + box.h <= b.y + b.h);
    const stays = own !== undefined && typeof where !== 'object' && (where === 'right' || (middle >= own.y && middle <= own.y + own.h));
    const lane = stays ? from.lane : (laneAt(model, middle) ?? (typeof where === 'object' ? undefined : from.lane));
    return finish({ ...model, nodes: [...model.nodes, { ...base, shape, ...(lane !== undefined ? { lane } : {}) }], edges: [...model.edges, newLink(model, fromId, id)] }, id, said);
  }
  const beside = where === (model.kind === 'mindmap' ? 'bottom' : 'right');
  const parent = beside ? from.parent : fromId;
  return finish({ ...model, nodes: [...model.nodes, { ...base, ...(parent !== undefined ? { parent } : {}) }] }, id, beside ? `« ${displayLabel(label)} » ajouté à côté de « ${displayLabel(from.label)} ».` : said);
}

/** Formes de la palette posées sans lien : un début ouvre un parcours, un commentaire se lit à côté. */
const UNLINKED: ReadonlySet<DiagramShape> = new Set(['start', 'note']);

/** Forme de la palette. Glissée (`at`) : seule, là où elle est lâchée. Cliquée : après la forme choisie, ou la dernière, et reliée à elle. */
export function addShape(model: DiagramModel, shape: DiagramShape, label: string, at: { x: number; y: number } | null, selectedId: string | null): OpResult {
  if (model.kind !== 'procedure') return refuse('Les formes sont réservées à la procédure.');
  const anchor = model.nodes.find((n) => n.id === selectedId) ?? model.nodes[model.nodes.length - 1];
  if (at === null && anchor && !UNLINKED.has(shape) && hasNext(model, anchor, 'right')) return addNext(model, anchor.id, 'right', label, shape);
  const size = sizeOf(model, shape);
  const under = anchor ? nodeBox(model, anchor) : null;
  const spot = at ? { x: at.x - size.w / 2, y: at.y - size.h / 2, ...size } : under ? clearSpot(model, { x: under.x, y: under.y + under.h + GAP_DOWN, ...size }, 'bottom') : { x: 0, y: 0, ...size };
  const lane = laneAt(model, spot.y + size.h / 2);
  const id = freeId(new Set(model.nodes.map((n) => n.id)), 'n');
  return finish({ ...model, nodes: [...model.nodes, { id, label: cleanLabel(label), shape, x: Math.round(spot.x), y: Math.round(spot.y), ...(lane !== undefined ? { lane } : {}) }] }, id, `${SHAPE_NAMES[shape]} « ${displayLabel(label)} » posé${at ? ' à cet endroit' : ''}, sans lien.`);
}
