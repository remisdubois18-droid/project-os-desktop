/**
 * Fiche précédente, fiche suivante (D-1385) : l'ordre est celui de l'écran d'où la fiche s'ouvre. Un écran qui ne dessine qu'une partie de ses
 * lignes donne son ordre entier (`useSheetOrder`) ; les autres se lisent là où ils sont dessinés. L'ordre lu tient tant que la personne avance
 * de fiche en fiche : terminer une tâche qui quitte la liste ne fait pas perdre la suivante.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { Route } from '../../shell/navigation';

let given: readonly string[] | null = null;

/** Éléments de l'écran, dans l'ordre où ils se lisent, même ceux qui ne sont pas encore dessinés. */
export function useSheetOrder(ids: readonly string[]): void {
  useEffect(() => {
    given = ids;
    return () => {
      if (given === ids) given = null;
    };
  }, [ids]);
}

/** Ordre où se trouve cet élément ; vide : l'écran ne le montre pas. */
export function orderAround(id: string, root: ParentNode | null, idOfRef: (ref: string) => string | undefined): string[] {
  if (given?.includes(id)) return [...new Set(given)];
  const seen = new Set<string>();
  for (const el of root?.querySelectorAll<HTMLElement>('[data-item-id], [data-item-ref]') ?? []) {
    // Un élément seulement cité (dépendance d'un autre) n'a pas de rang dans l'écran.
    if (el.dataset.cited !== undefined) continue;
    const own = el.dataset.itemId ?? idOfRef(el.dataset.itemRef!);
    if (own) seen.add(own);
  }
  return seen.has(id) ? [...seen] : [];
}

export interface SheetPlace {
  projectId: string;
  itemId: string;
}
/** Ordre d'un écran de tous les projets, quitté pour ouvrir la fiche dans son projet. */
let outside: readonly SheetPlace[] = [];
export const keepOutside = (places: readonly SheetPlace[]): void => {
  outside = places;
};

export interface SheetSteps {
  /** Rang, à partir de 1, et nombre de fiches. */
  at: number;
  of: number;
  /** Absent : première ou dernière fiche. */
  previous?: (() => void) | undefined;
  next?: (() => void) | undefined;
}

export function useSheetSteps({ itemId, items, projectId, route, open, navigate }: { itemId: string | null; items: readonly Item[]; projectId: string; route: Route; open: (id: string) => void; navigate: (route: Route) => void }): SheetSteps | null {
  const [order, setOrder] = useState<readonly string[]>([]);
  /** Fiche où l'on vient d'avancer : l'ordre déjà lu reste. */
  const stepped = useRef<string | null>(null);
  const latest = useRef(items);
  latest.current = items;
  useLayoutEffect(() => {
    const kept = stepped.current === itemId;
    stepped.current = null;
    if (itemId === null) setOrder([]);
    else if (!kept) setOrder(orderAround(itemId, document.querySelector('[data-project-panel]'), (ref) => latest.current.find((i) => i.ref === ref)?.id));
  }, [itemId]);
  return useMemo(() => {
    if (itemId === null) return null;
    const far = route.kind === 'project' && route.returnTo === 'all-tasks' && outside.some((p) => p.projectId === projectId && p.itemId === itemId) ? outside : null;
    const list: readonly SheetPlace[] = far ?? order.filter((id) => id === itemId || items.some((i) => i.id === id)).map((id) => ({ projectId, itemId: id }));
    const at = list.findIndex((p) => p.projectId === projectId && p.itemId === itemId);
    if (at < 0 || list.length < 2) return null;
    const go = (to: SheetPlace | undefined) =>
      to &&
      (() => {
        if (far) return navigate({ kind: 'project', ...to, returnTo: 'all-tasks' });
        stepped.current = to.itemId;
        open(to.itemId);
      });
    return { at: at + 1, of: list.length, previous: go(list[at - 1]), next: go(list[at + 1]) };
  }, [itemId, items, projectId, route, order, open, navigate]);
}
