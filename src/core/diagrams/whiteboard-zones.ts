/** Sections et groupes d'un tableau blanc (D-592) : ce qu'une section contient, ce qui bouge ensemble. Fonctions pures. */
import type { Box } from './geometry';
import type { WhiteboardModel, WhiteboardSection } from './whiteboard-model';
import { whiteboardNodeBox } from './whiteboard-svg';

/** Taille d'une section posée d'un clic. */
export const WHITEBOARD_SECTION_SIZE = { w: 480, h: 360 } as const;
/** Bandeau du titre d'une section. */
export const WHITEBOARD_SECTION_HEAD = 32;

/** Cadre d'un élément, d'une image, d'une section ou d'un tracé ; `null` : identifiant inconnu. */
export function whiteboardBoxOf(model: WhiteboardModel, id: string): Box | null {
  const node = model.nodes.find((n) => n.id === id);
  if (node) return whiteboardNodeBox(node);
  const framed = model.images?.find((i) => i.id === id) ?? model.sections?.find((s) => s.id === id);
  if (framed) return { x: framed.x, y: framed.y, w: framed.w, h: framed.h };
  const stroke = model.strokes.find((s) => s.id === id);
  return stroke ? strokeBox(stroke.points) : null;
}

function strokeBox(points: readonly number[]): Box {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = 0; k + 1 < points.length; k += 2) {
    left = Math.min(left, points[k]!);
    right = Math.max(right, points[k]!);
    top = Math.min(top, points[k + 1]!);
    bottom = Math.max(bottom, points[k + 1]!);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Élément posé dans la section : son centre y est. */
export const whiteboardSectionHolds = (s: Box, b: Box) => b.x + b.w / 2 >= s.x && b.x + b.w / 2 <= s.x + s.w && b.y + b.h / 2 >= s.y && b.y + b.h / 2 <= s.y + s.h;
/** Section dans une section : tenue en entier, et plus petite (deux sections de même cadre ne se contiennent pas l'une l'autre). */
const encloses = (a: Box, b: Box) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h && b.w * b.h < a.w * a.h;

/** Identifiants de tout ce qu'une section contient : éléments, images, tracés et sections. */
export function whiteboardSectionContents(model: WhiteboardModel, section: WhiteboardSection): string[] {
  return [
    ...model.nodes.filter((n) => whiteboardSectionHolds(section, whiteboardNodeBox(n))).map((n) => n.id),
    ...(model.images ?? []).filter((i) => whiteboardSectionHolds(section, i)).map((i) => i.id),
    ...model.strokes.filter((s) => whiteboardSectionHolds(section, strokeBox(s.points))).map((s) => s.id),
    ...(model.sections ?? []).filter((s) => s.id !== section.id && encloses(section, s)).map((s) => s.id),
  ];
}

/** Membres des groupes de ces éléments, eux compris, dans l'ordre reçu puis celui du modèle. */
export function whiteboardWithGroups(model: WhiteboardModel, ids: readonly string[]): string[] {
  const members = [...model.nodes, ...(model.images ?? [])];
  const wanted = new Set(ids);
  const groups = new Set(members.flatMap((m) => (wanted.has(m.id) && m.group !== undefined ? [m.group] : [])));
  return [...new Set([...ids, ...members.filter((m) => m.group !== undefined && groups.has(m.group)).map((m) => m.id)])];
}

/** Tout ce qui bouge quand ces éléments bougent : leurs groupes, et le contenu des sections. */
export function whiteboardMovedWith(model: WhiteboardModel, ids: readonly string[]): Set<string> {
  const out = new Set<string>();
  const queue = whiteboardWithGroups(model, ids);
  for (const id of queue) {
    if (out.has(id)) continue;
    out.add(id);
    const section = model.sections?.find((s) => s.id === id);
    if (section) queue.push(...whiteboardSectionContents(model, section));
  }
  return out;
}
