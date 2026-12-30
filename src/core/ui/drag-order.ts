/**
 * Ranger une liste à la souris (D-910) : où se pose ce que l'on glisse. Fonctions pures, sur des rectangles ; l'écran les mesure
 * (`components/sort/use-sort-drag.tsx`). La même règle sert à une liste, à une grille de champs et à des en-têtes de colonnes.
 */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Une ligne occupe presque toute la largeur de sa liste : on se pose au-dessus ou au-dessous ; sinon à sa gauche ou à sa droite. */
const FULL_ROW = 0.7;

/** Rang où se poser parmi `boxes` (sans l'élément tenu), lues dans l'ordre : ligne après ligne, de gauche à droite. */
export function dropIndex(boxes: readonly Box[], zone: Box, x: number, y: number): number {
  const width = zone.right - zone.left;
  const at = boxes.findIndex((b) => {
    if (y < b.top) return true;
    if (y > b.bottom) return false;
    return b.right - b.left > width * FULL_ROW ? y < (b.top + b.bottom) / 2 : x < (b.left + b.right) / 2;
  });
  return at < 0 ? boxes.length : at;
}

/** Distance d'un point à un rectangle ; 0 dedans. */
export const distanceTo = (b: Box, x: number, y: number): number => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));

/** Zone visée : la plus petite sous la souris, sinon la plus proche à moins de `reach` points ; `-1` : aucune. */
export function zoneAt(zones: readonly Box[], x: number, y: number, reach: number): number {
  const area = (b: Box) => (b.right - b.left) * (b.bottom - b.top);
  let best = -1;
  let far = Infinity;
  zones.forEach((b, i) => {
    const d = distanceTo(b, x, y);
    if (d > reach || d > far || (d === far && best >= 0 && area(b) >= area(zones[best]!))) return;
    best = i;
    far = d;
  });
  return best;
}

/** Élément du rang `from` posé au rang `to` de la liste sans lui (borné). */
export function moveTo<T>(list: readonly T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item as T);
  return out;
}
