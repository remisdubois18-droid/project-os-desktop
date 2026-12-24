/**
 * Gestes d'un tableau blanc sur plusieurs éléments, sections, groupes, verrous et votes (D-592). Mêmes règles que
 * `whiteboard-ops.ts` : fonctions pures, modèle neuf revalidé par le noyau, phrase annoncée, refus qui dit pourquoi.
 */
import { DIAGRAM_LIMITS, WHITEBOARD_LIMITS, WHITEBOARD_SECTION_SIZE, whiteboardBoxOf, whiteboardDragged, whiteboardMovedWith, whiteboardWithGroups, type DiagramColor, type WhiteboardImage, type WhiteboardModel, type WhiteboardNode, type WhiteboardSection } from '../../../core/diagrams';
import { plural } from '../../../core/domain/text';
import { cleanLabel } from './model-ops';
import { cleanNoteText, finish, newWhiteboardId, q, refuse, without, type WhiteboardOpResult } from './whiteboard-ops';

const NOTHING = 'Rien n’est choisi.';
const elements = (n: number) => plural(n, 'élément', 'éléments');

const choose = (r: WhiteboardOpResult, ids: readonly string[]): WhiteboardOpResult => (r.ok ? { ...r, selected: ids.length === 1 ? ids[0]! : null, selection: ids } : r);

/** Modèle dont chaque élément, image et section passe par `change` ; ce qui ne change pas reste le même objet. */
function mapAll(model: WhiteboardModel, change: <T extends WhiteboardNode | WhiteboardImage | WhiteboardSection>(x: T) => T): WhiteboardModel {
  return { ...model, nodes: model.nodes.map((n) => change(n)), ...(model.images ? { images: model.images.map((i) => change(i)) } : {}), ...(model.sections ? { sections: model.sections.map((s) => change(s)) } : {}) };
}
const isLocked = (model: WhiteboardModel, id: string) => [...model.nodes, ...(model.images ?? []), ...(model.sections ?? [])].some((x) => x.id === id && x.locked === true);

/** Décale des éléments, chacun du sien ; un tracé suit ses points. */
function shiftBy(model: WhiteboardModel, by: ReadonlyMap<string, readonly [number, number]>): WhiteboardModel {
  const round = (v: number) => Math.round(v * 10) / 10;
  const next = mapAll(model, (x) => {
    const d = by.get(x.id);
    return d && (d[0] !== 0 || d[1] !== 0) ? { ...x, x: Math.round(x.x + d[0]), y: Math.round(x.y + d[1]) } : x;
  });
  if (!model.strokes.some((s) => by.has(s.id))) return next;
  return { ...next, strokes: model.strokes.map((s) => { const d = by.get(s.id); return d ? { ...s, points: s.points.map((v, k) => round(v + d[k % 2]!)) } : s; }) };
}

/** Déplace ces éléments avec leurs groupes et le contenu des sections. Un élément verrouillé reste en place, sauf dans une section qui bouge. */
export function moveMany(model: WhiteboardModel, ids: readonly string[], dx: number, dy: number): WhiteboardOpResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return refuse('Position non valide.');
  if (whiteboardDragged(model, ids).length === 0) return refuse(ids.length === 0 ? NOTHING : 'Ce qui est choisi est verrouillé : déverrouillez-le d’abord.');
  const moved = whiteboardDragged(model, ids);
  const step = [Math.round(dx), Math.round(dy)] as const;
  return choose(finish(shiftBy(model, new Map(moved.map((id) => [id, step]))), null, `${elements(moved.length)} déplacé${moved.length > 1 ? 's' : ''}.`), ids);
}

/** Supprime ces éléments et leurs flèches. Une section part seule : ce qu'elle contient reste. */
export function removeMany(model: WhiteboardModel, ids: readonly string[]): WhiteboardOpResult {
  const gone = new Set(ids.filter((id) => !isLocked(model, id)));
  if (gone.size === 0) return refuse(ids.length === 0 ? NOTHING : 'Ce qui est choisi est verrouillé : déverrouillez-le d’abord.');
  const images = model.images?.filter((i) => !gone.has(i.id));
  const sections = model.sections?.filter((s) => !gone.has(s.id));
  const { images: _images, sections: _sections, ...rest } = model;
  const next: WhiteboardModel = { ...rest, nodes: model.nodes.filter((n) => !gone.has(n.id)), edges: model.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)), ...(images?.length ? { images } : {}), ...(sections?.length ? { sections } : {}) };
  return finish(next, null, gone.size === 1 && model.sections?.some((s) => gone.has(s.id)) ? 'Section supprimée ; ce qu’elle contenait reste en place.' : `${elements(gone.size)} supprimé${gone.size > 1 ? 's' : ''}.`);
}

const COPY_STEP = 24;
/** Copie ces éléments un peu plus bas, avec les flèches entre eux. Une section est copiée avec son contenu ; ni tâche, ni vote, ni verrou. */
export function duplicateMany(model: WhiteboardModel, ids: readonly string[]): WhiteboardOpResult {
  const all = whiteboardMovedWith(model, ids);
  if (all.size === 0) return refuse(NOTHING);
  // Une section copiée va sous tout le dessin : posée sur une autre, elle prendrait son contenu.
  const boxes = (of: Iterable<string>) => [...of].flatMap((id) => whiteboardBoxOf(model, id) ?? []);
  const everything = boxes([...model.nodes, ...(model.images ?? []), ...(model.sections ?? []), ...model.strokes].map((x) => x.id));
  const [dx, dy] = model.sections?.some((s) => all.has(s.id))
    ? [0, Math.ceil(Math.max(...everything.map((b) => b.y + b.h)) - Math.min(...boxes(all).map((b) => b.y))) + COPY_STEP]
    : [COPY_STEP, COPY_STEP];
  const next: WhiteboardModel = { ...model, nodes: [...model.nodes], edges: [...model.edges], strokes: [...model.strokes] };
  const renamed = new Map<string, string>();
  const groups = new Map<string, string>();
  const used = new Set([...model.nodes, ...(model.images ?? [])].flatMap((x) => (x.group ? [x.group] : [])));
  const groupOf = (g: string | undefined) => {
    if (g === undefined) return {};
    if (!groups.has(g)) groups.set(g, freeGroup(used));
    return { group: groups.get(g)! };
  };
  for (const n of model.nodes) {
    if (!all.has(n.id)) continue;
    const id = newWhiteboardId(next);
    renamed.set(n.id, id);
    next.nodes.push({ ...without(without(without(n, 'itemId'), 'votes'), 'locked'), ...groupOf(n.group), id, x: n.x + dx, y: n.y + dy });
  }
  for (const i of model.images ?? []) {
    if (!all.has(i.id)) continue;
    const id = newWhiteboardId(next, 'i');
    renamed.set(i.id, id);
    next.images = [...(next.images ?? []), { ...without(i, 'locked'), ...groupOf(i.group), id, x: i.x + dx, y: i.y + dy }];
  }
  for (const s of model.sections ?? []) {
    if (!all.has(s.id)) continue;
    const id = newWhiteboardId(next, 'z');
    renamed.set(s.id, id);
    next.sections = [...(next.sections ?? []), { ...without(s, 'locked'), id, x: s.x + dx, y: s.y + dy }];
  }
  for (const s of model.strokes) {
    if (!all.has(s.id)) continue;
    next.strokes.push({ ...s, id: newWhiteboardId(next, 's'), points: s.points.map((v, k) => Math.round((v + (k % 2 === 0 ? dx : dy)) * 10) / 10) });
  }
  for (const e of model.edges) {
    const [from, to] = [renamed.get(e.from), renamed.get(e.to)];
    if (from && to) next.edges.push({ ...e, from, to });
  }
  return choose(finish(next, null, `${elements(all.size)} copié${all.size > 1 ? 's' : ''}.`), whiteboardWithGroups(model, ids).flatMap((id) => renamed.get(id) ?? []));
}

export type AlignSide = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export const ALIGN_LABELS: Readonly<Record<AlignSide, string>> = { left: 'À gauche', center: 'Au centre', right: 'À droite', top: 'En haut', middle: 'Au milieu', bottom: 'En bas' };

/** Blocs à ranger : un groupe compte pour un seul bloc, une section emporte son contenu ; ce qui est verrouillé ne bouge pas. */
function blocks(model: WhiteboardModel, ids: readonly string[]) {
  const seen = new Set<string>();
  const out: { moved: string[]; fixed: boolean; x: number; y: number; w: number; h: number }[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const members = whiteboardWithGroups(model, [id]);
    members.forEach((m) => seen.add(m));
    const boxes = members.flatMap((m) => whiteboardBoxOf(model, m) ?? []);
    if (boxes.length === 0) continue;
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    out.push({ moved: [...whiteboardMovedWith(model, members)], fixed: members.some((m) => isLocked(model, m)), x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y });
  }
  // Un élément choisi avec la section qui le contient suit la section, et n'est pas rangé une seconde fois.
  const covered = out.map((b) => ({ b, all: new Set(b.moved) })).filter((o) => o.b.moved.length > 1);
  return out.filter((b) => !covered.some((o) => o.b !== b && o.b.moved.length > b.moved.length && b.moved.every((m) => o.all.has(m))));
}

export function alignMany(model: WhiteboardModel, ids: readonly string[], side: AlignSide): WhiteboardOpResult {
  const list = blocks(model, ids);
  if (list.length < 2) return refuse('Choisissez au moins deux éléments à aligner.');
  // Un élément verrouillé sert de repère : les autres viennent à lui.
  const fixed = list.filter((b) => b.fixed);
  if (fixed.length > 1) return refuse('Plusieurs éléments choisis sont verrouillés : gardez-en un seul comme repère.');
  const marks = fixed.length > 0 ? fixed : list;
  const [left, top] = [Math.min(...marks.map((b) => b.x)), Math.min(...marks.map((b) => b.y))];
  const [right, bottom] = [Math.max(...marks.map((b) => b.x + b.w)), Math.max(...marks.map((b) => b.y + b.h))];
  const by = new Map<string, readonly [number, number]>();
  for (const b of list) {
    if (b.fixed) continue;
    const dx = side === 'left' ? left - b.x : side === 'right' ? right - b.x - b.w : side === 'center' ? (left + right) / 2 - b.x - b.w / 2 : 0;
    const dy = side === 'top' ? top - b.y : side === 'bottom' ? bottom - b.y - b.h : side === 'middle' ? (top + bottom) / 2 - b.y - b.h / 2 : 0;
    for (const id of b.moved) by.set(id, [dx, dy]);
  }
  if ([...by.values()].every(([dx, dy]) => Math.round(dx) === 0 && Math.round(dy) === 0)) return refuse('Ces éléments sont déjà alignés.');
  return choose(finish(shiftBy(model, by), null, `Éléments alignés : ${ALIGN_LABELS[side].toLowerCase()}.`), ids);
}

/** Même espace entre les éléments ; le premier et le dernier ne bougent pas. */
export function distributeMany(model: WhiteboardModel, ids: readonly string[], axis: 'x' | 'y'): WhiteboardOpResult {
  const size = axis === 'x' ? 'w' : 'h';
  const list = blocks(model, ids).sort((a, b) => a[axis] - b[axis]);
  if (list.length < 3) return refuse('Choisissez au moins trois éléments à répartir.');
  if (list.some((b) => b.fixed)) return refuse('Un des éléments est verrouillé : déverrouillez-le pour les répartir.');
  const last = list[list.length - 1]!;
  const gap = (last[axis] + last[size] - list[0]![axis] - list.reduce((n, b) => n + b[size], 0)) / (list.length - 1);
  const by = new Map<string, readonly [number, number]>();
  let at = list[0]![axis];
  for (const b of list) {
    const d = at - b[axis];
    for (const id of b.moved) by.set(id, axis === 'x' ? [d, 0] : [0, d]);
    at += b[size] + gap;
  }
  return choose(finish(shiftBy(model, by), null, 'Éléments répartis à distance égale.'), ids);
}

function freeGroup(used: Set<string>): string {
  let k = 1;
  while (used.has(`g${k}`)) k++;
  used.add(`g${k}`);
  return `g${k}`;
}

/** Groupe ces éléments et images ; une section ne se groupe pas (elle tient déjà son contenu). */
export function groupMany(model: WhiteboardModel, ids: readonly string[]): WhiteboardOpResult {
  const members = [...model.nodes, ...(model.images ?? [])];
  const wanted = new Set(whiteboardWithGroups(model, ids).filter((id) => members.some((m) => m.id === id)));
  if (wanted.size < 2) return refuse('Choisissez au moins deux éléments à grouper (une section tient déjà son contenu).');
  const group = freeGroup(new Set(members.flatMap((m) => (m.group ? [m.group] : []))));
  const next = mapAll(model, (x) => (wanted.has(x.id) ? { ...x, group } : x));
  return choose(finish(next, null, `${elements(wanted.size)} groupés : ils bougent ensemble.`), [...wanted]);
}

export function ungroupMany(model: WhiteboardModel, ids: readonly string[]): WhiteboardOpResult {
  const wanted = new Set(whiteboardWithGroups(model, ids));
  if (![...model.nodes, ...(model.images ?? [])].some((m) => wanted.has(m.id) && m.group !== undefined)) return refuse('Aucun groupe dans ce qui est choisi.');
  return choose(finish(mapAll(model, (x) => (wanted.has(x.id) && 'group' in x ? without(x as typeof x & { group?: string }, 'group') as typeof x : x)), null, 'Groupe défait.'), [...wanted]);
}

export function lockMany(model: WhiteboardModel, ids: readonly string[], locked: boolean): WhiteboardOpResult {
  if (ids.length === 0) return refuse(NOTHING);
  const wanted = new Set(ids);
  const next = mapAll(model, (x) => (!wanted.has(x.id) || (x.locked === true) === locked ? x : locked ? { ...x, locked: true as const } : without(x as typeof x & { locked?: true }, 'locked') as typeof x));
  return choose(finish(next, null, locked ? `${elements(ids.length)} : position verrouillée.` : `${elements(ids.length)} : position libérée.`), ids);
}

/** Vote de plus (ou de moins) sur une note. */
export function voteNote(model: WhiteboardModel, id: string, delta: 1 | -1): WhiteboardOpResult {
  const node = model.nodes.find((n) => n.id === id);
  if (!node || node.shape !== 'note') return refuse('On vote sur une note.');
  const votes = (node.votes ?? 0) + delta;
  if (votes < 0) return refuse('Cette note n’a aucun vote.');
  if (votes > WHITEBOARD_LIMITS.votes) return refuse(`Une note reçoit ${WHITEBOARD_LIMITS.votes} votes au plus.`);
  return finish({ ...model, nodes: model.nodes.map((n) => (n.id === id ? (votes === 0 ? without(n, 'votes') : { ...n, votes }) : n)) }, id, `${q(node)} : ${votes === 0 ? 'aucun vote' : plural(votes, 'vote', 'votes')}.`);
}

export function clearVotes(model: WhiteboardModel): WhiteboardOpResult {
  if (!model.nodes.some((n) => n.votes !== undefined)) return refuse('Aucun vote à effacer.');
  return finish({ ...model, nodes: model.nodes.map((n) => (n.votes === undefined ? n : without(n, 'votes'))) }, null, 'Votes remis à zéro.');
}

/** Notes les plus votées, dans l'ordre. */
export function voteRanking(model: WhiteboardModel): WhiteboardNode[] {
  return model.nodes.filter((n) => n.votes !== undefined).sort((a, b) => b.votes! - a.votes!);
}

export const NOTES_AT_ONCE = 100;
const PER_ROW = 5;
/** Une note par ligne de texte, en rangées, à partir de `(x, y)`. */
export function addNotes(model: WhiteboardModel, text: string, x: number, y: number): WhiteboardOpResult {
  const lines = text.split(/\r?\n/).map(cleanLabel).filter((l) => l !== '');
  if (lines.length === 0) return refuse('Écrivez au moins une idée.');
  if (lines.length > NOTES_AT_ONCE) return refuse(`${NOTES_AT_ONCE} notes au plus à la fois.`);
  const next: WhiteboardModel = { ...model, nodes: [...model.nodes] };
  const ids: string[] = [];
  for (const [k, line] of lines.entries()) {
    const id = newWhiteboardId(next);
    ids.push(id);
    next.nodes.push({ id, label: cleanNoteText(line), shape: 'note', x: Math.round(x) + (k % PER_ROW) * 220, y: Math.round(y) + Math.floor(k / PER_ROW) * 160 });
  }
  return choose(finish(next, null, `${plural(ids.length, 'note ajoutée', 'notes ajoutées')}.`), ids);
}

/* ------------------------------------------------------------------ Sections */

const withSection = (model: WhiteboardModel, id: string, change: (s: WhiteboardSection) => WhiteboardSection): WhiteboardModel => ({ ...model, sections: (model.sections ?? []).map((s) => (s.id === id ? change(s) : s)) });
const section = (model: WhiteboardModel, id: string) => model.sections?.find((s) => s.id === id);

export function addSection(model: WhiteboardModel, x: number, y: number, label = 'Nouvelle section'): WhiteboardOpResult {
  const id = newWhiteboardId(model, 'z');
  return finish({ ...model, sections: [...(model.sections ?? []), { id, label: cleanLabel(label), x: Math.round(x), y: Math.round(y), ...WHITEBOARD_SECTION_SIZE }] }, id, 'Section ajoutée. F2 pour changer son titre.');
}

export function editSection(model: WhiteboardModel, id: string, change: { label?: string; color?: DiagramColor | null }): WhiteboardOpResult {
  const s = section(model, id);
  if (!s) return refuse('Section introuvable.');
  const label = change.label === undefined ? s.label : cleanLabel(change.label);
  const next = { ...(change.color === null ? without(s, 'color') : s), label, ...(change.color ? { color: change.color } : {}) };
  return finish(withSection(model, id, () => next), id, change.label === undefined ? `Couleur de la section ${q(s)} changée.` : `Section renommée en ${q(next)}.`);
}

/** Nouveau cadre d'une section ; ce qu'elle contient ne bouge pas. */
export function resizeSection(model: WhiteboardModel, id: string, box: { x: number; y: number; w: number; h: number }): WhiteboardOpResult {
  const s = section(model, id);
  if (!s) return refuse('Section introuvable.');
  if (s.locked) return refuse(`La section ${q(s)} est verrouillée : déverrouillez-la d’abord.`);
  const fit = (v: number) => Math.min(WHITEBOARD_LIMITS.sectionSize, Math.max(DIAGRAM_LIMITS.minSize, Math.round(v)));
  return finish(withSection(model, id, (z) => ({ ...z, x: Math.round(box.x), y: Math.round(box.y), w: fit(box.w), h: fit(box.h) })), id, `Section ${q(s)} redimensionnée.`);
}
