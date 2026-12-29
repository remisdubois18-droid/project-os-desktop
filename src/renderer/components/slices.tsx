/**
 * Longues listes affichées par tranches de 200 (RCI-11, audit du 21/12/2026) : la suite s'ajoute quand sa fin approche de l'écran, ou par
 * le bouton. Seul l'affichage est coupé : comptes, tri, filtre, export et gestes groupés portent toujours sur la liste entière.
 */
import { useEffect, useRef, useState } from 'react';
import { focusWhenReady } from './focus-when-ready';
import { plural } from './text';
import { Button } from './ui';

export const SLICE = 200;

export interface Slices {
  /** Nombre d'éléments affichés de cette liste. */
  limitOf(key: string): number;
  /** Tranche suivante ; `shown` : nombre déjà affiché, s'il dépasse la limite (`sliceWith`). */
  more(key: string, shown?: number): void;
}

/** Une limite par liste (colonne du Kanban, vue Liste) ; une autre liste repart de la première tranche. */
export function useSlices(): Slices {
  const [limits, setLimits] = useState<Readonly<Record<string, number>>>({});
  return {
    limitOf: (key) => limits[key] ?? SLICE,
    more: (key, shown = 0) => setLimits((now) => ({ ...now, [key]: Math.max(now[key] ?? SLICE, shown) + SLICE })),
  };
}

/** Première tranche, agrandie jusqu'à l'élément de ce rang (-1 : aucun) : au retour d'une fiche, il est dessiné. */
export const sliceWith = (index: number, slice: number): number => Math.max(1, Math.ceil((index + 1) / slice)) * slice;

/** Marge, en pixels, à laquelle la tranche suivante est ajoutée avant d'être vue. */
const AHEAD = '800px';

/** Fin d'une tranche. À placer dans un `<li>` ou un `<td>` : l'élément suivant de la liste reçoit le focus quand le bouton a servi. */
export function MoreButton({ what, rest, onMore }: { what: string; rest: number; onMore: () => void }) {
  const root = useRef<HTMLSpanElement>(null);
  const latest = useRef(onMore);
  latest.current = onMore;
  // `rest` change à chaque tranche : l'observateur repart, et une fin encore visible charge la suivante.
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(
      (seen) => {
        // Un bouton qui a le focus ne se dérobe pas sous la touche Entrée.
        if (seen.some((s) => s.isIntersecting) && !el.contains(document.activeElement)) latest.current();
      },
      { rootMargin: AHEAD, scrollMargin: AHEAD } as IntersectionObserverInit,
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [rest]);
  const press = () => {
    const holder = root.current?.closest('li, tr');
    const before = holder?.previousElementSibling;
    onMore();
    focusWhenReady(() => (before?.nextElementSibling !== holder ? before?.nextElementSibling?.querySelector<HTMLElement>('button, a') : null));
  };
  return (
    <span ref={root}>
      <Button size="sm" onClick={press}>
        Afficher plus de {what} ({plural(rest, 'restante', 'restantes')})
      </Button>
    </span>
  );
}
