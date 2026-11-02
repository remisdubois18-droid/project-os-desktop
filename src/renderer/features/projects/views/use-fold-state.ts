/**
 * État de repli des colonnes d'un tableau (T6a, UC-16) : un ensemble d'identifiants de colonnes, **gardé dans la mémoire de l'écran
 * seulement** (comme le filtre, D-84) : jamais écrit, jamais envoyé, oublié à la fermeture. Il est rangé avec son compte, son projet et son
 * tableau : un état né ailleurs n'est jamais lu, même un rendu (le composant est réutilisé d'un tableau à l'autre). Il ne modifie
 * ni les nombres, ni le filtre, ni le projet (D-66, D-69).
 */
import { useState } from 'react';
import { useCurrentPerson } from './use-current-person';

export interface FoldState {
  /** Identifiants repliés (sans tenir compte des colonnes qui n'existent plus : l'écran filtre avec `effectiveFolded`). */
  ids: ReadonlySet<string>;
  fold(id: string): void;
  foldMany(ids: readonly string[]): void;
  unfold(id: string): void;
  unfoldAll(): void;
  reset(): void;
}

const EMPTY: ReadonlySet<string> = new Set();

export function useFoldState(projectId: string, viewKey: string): FoldState {
  const { accountKey } = useCurrentPerson();
  const key = `${accountKey ?? ''}|${projectId}|${viewKey}`;
  const [state, setState] = useState<{ key: string; ids: ReadonlySet<string> }>({ key, ids: EMPTY });
  const ids = state.key === key ? state.ids : EMPTY;
  const set = (next: ReadonlySet<string>) => setState({ key, ids: next });
  return {
    ids,
    fold: (id) => set(new Set([...ids, id])),
    foldMany: (more) => set(new Set([...ids, ...more])),
    unfold: (id) => set(new Set([...ids].filter((x) => x !== id))),
    unfoldAll: () => set(EMPTY),
    reset: () => set(EMPTY),
  };
}
