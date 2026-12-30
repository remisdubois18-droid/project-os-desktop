/**
 * Fonctions pures du moteur de rendu partagé (séance et visionneuse des documents ; B1-VISIONNEUSE-DOCUMENTS) :
 * quelles pages rendre, bornes, vignettes visibles, éviction du cache. Aucune dépendance : essayées sans navigateur.
 */

/** Largeur de rendu maximale d'une page affichée en grand (mémoire bornée). */
export const MAX_RENDER_WIDTH = 1600;
/** Largeur de rendu minimale d'une page affichée en grand. */
export const MIN_RENDER_WIDTH = 320;
/** Largeur de rendu d'une vignette. */
export const THUMB_WIDTH = 160;

const inRange = (pages: number[], count: number): number[] => pages.filter((n) => n >= 1 && n <= count);

/** Séance : la page courante, puis la suivante à l'avance. */
export const slideWindow = (page: number, count: number): number[] => inRange([page, page + 1], count);

/** Visionneuse : la page courante, la suivante, puis la précédente. */
export const viewerWindow = (page: number, count: number): number[] => inRange([page, page + 1, page - 1], count);

/** Ramène un numéro de page dans 1…`count` (valeur non numérique : 1 ; partie entière). */
export function clampPage(value: number, count: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(Math.max(Math.trunc(value), 1), Math.max(count, 1));
}

/** Vignettes à rendre : celles de `first` à `last` (visibles) plus `margin` de part et d'autre, dans 1…`count`. */
export function thumbWindow(first: number, last: number, count: number, margin = 2): number[] {
  const out: number[] = [];
  for (let n = Math.max(1, first - margin); n <= Math.min(count, last + margin); n += 1) out.push(n);
  return out;
}

/** Grandeurs proposées pour un plan (D-1408) : 1, la page ajustée à la largeur. */
export const ZOOMS = [1, 1.5, 2, 3, 4] as const;
/** Largeur de rendu maximale d'une page agrandie : une seule est alors gardée. */
export const MAX_ZOOMED_WIDTH = 4800;

/** Largeur de rendu pour un conteneur de `containerPx` pixels à la densité `dpr`, bornée ; `zoom` : page agrandie d'autant. */
export function renderWidthFor(containerPx: number, dpr: number, zoom = 1): number {
  if (zoom > 1) return Math.min(MAX_ZOOMED_WIDTH, Math.round(containerPx * Math.max(dpr, 1) * zoom));
  return Math.min(MAX_RENDER_WIDTH, Math.max(MIN_RENDER_WIDTH, Math.round(containerPx * Math.max(dpr, 1))));
}

/** Oublie toutes les pages du cache qui ne sont pas dans `keep`. */
export function evictExcept<T>(cache: Map<number, T>, keep: Iterable<number>): void {
  const wanted = new Set(keep);
  for (const n of [...cache.keys()]) if (!wanted.has(n)) cache.delete(n);
}
