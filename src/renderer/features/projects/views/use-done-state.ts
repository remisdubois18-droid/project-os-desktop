/**
 * État de la case « Terminé » du tableau et de la fiche (D3, UC-16, UC-37) : lecture des marques du projet (`board.getDone`) et
 * écriture sérialisée. Copie partielle : aucun appel. La marque est un repère du tableau
 * (D-66) : rien d'ici n'est lu par un calcul du projet.
 *
 * Écriture : valeur absolue. Pas de `disabled` sur l'élément qui a le focus : les envois d'une même carte sont sérialisés et un
 * double geste n'envoie que la dernière valeur. L'état affiché suit la valeur demandée tout de suite (la case ne saute pas) ; en
 * cas d'échec, la case revient à son état réel.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoardDoneState } from '../../../../core/contracts/api/boards';
import type { BoardDoneRecord } from '../../../../core/domain/board-done';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { doneFailed } from './kanban-done-messages';
import { publishCardEvent } from './automation-events';

export interface DoneSetResult {
  ok: boolean;
  /** Valeur finale demandée (la dernière, quand plusieurs gestes se sont enchaînés). */
  done: boolean;
  /** Phrase d'échec, prête à afficher ; vide quand `ok`. */
  message: string;
}

export interface DoneUiState {
  /** La case est proposée : projet modifiable, hors copie, marques lues. */
  canSet: boolean;
  /** Marques lues (avec les gestes en cours appliqués) ; vide pour une copie. */
  rows: BoardDoneRecord[];
  ready: boolean;
  busy: (itemId: string) => boolean;
  errorOf: (itemId: string) => string | null;
  /** Coche ou décoche. `null` : le geste a été absorbé par un envoi en cours de la même carte (qui rendra le résultat final). */
  set: (item: { id: string; ref: string }, done: boolean) => Promise<DoneSetResult | null>;
  reload: () => void;
}

export function useDoneState(a: { projectId: string; readOnly: boolean; copy: boolean }): DoneUiState {
  const { projectId, copy } = a;
  const q = useQuery(
    async (): Promise<BoardDoneState | null> => (copy ? null : await call('board.getDone', { projectId })),
    [projectId, copy],
    (notices) => notices.some((n) => (n.entityKind === 'board' && n.projectId === projectId) || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  // Un état rendu par un appel est adopté tout de suite ; une relecture plus récente le remplace.
  const [fresh, setFresh] = useState<BoardDoneState | null>(null);
  const { reload } = q;
  useEffect(() => setFresh(null), [q.data]);

  // Valeur demandée par carte tant qu'un envoi est en cours, et phrase d'échec.
  const [wanted, setWanted] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const running = useRef(new Set<string>());
  const asked = useRef(new Map<string, boolean>());

  const set = useCallback(
    async (item: { id: string; ref: string }, done: boolean): Promise<DoneSetResult | null> => {
      asked.current.set(item.id, done);
      setWanted((w) => ({ ...w, [item.id]: done }));
      setErrors((e) => {
        if (!(item.id in e)) return e;
        const { [item.id]: _gone, ...rest } = e;
        return rest;
      });
      if (running.current.has(item.id)) return null;
      running.current.add(item.id);
      let last: boolean | undefined;
      let sentOk: boolean | undefined;
      let result: DoneSetResult = { ok: true, done, message: '' };
      try {
        for (;;) {
          const value = asked.current.get(item.id)!;
          if (value === last) break;
          last = value;
          setFresh(await call('board.setDone', { itemId: item.id, done: value }));
          result = { ok: true, done: value, message: '' };
          sentOk = value;
          if (asked.current.get(item.id) === value) break;
        }
        // T11a : « card.done » est publié UNE fois, après la sortie de la boucle des clics rapides, si la dernière valeur envoyée avec succès est `true`.
        // Aucune écriture d'une automatisation ne passe par ici (elles appellent `board.setDone` directement) : jamais de boucle.
        if (sentOk === true) publishCardEvent({ kind: 'card.done', origin: 'person', projectId, itemId: item.id });
      } catch (e) {
        const message = doneFailed(item.ref, toApiError(e).message);
        result = { ok: false, done: asked.current.get(item.id) ?? done, message };
        setErrors((x) => ({ ...x, [item.id]: message }));
        reload();
      } finally {
        running.current.delete(item.id);
        asked.current.delete(item.id);
        setWanted((w) => {
          const { [item.id]: _gone, ...rest } = w;
          return rest;
        });
      }
      return result;
    },
    [reload, projectId],
  );

  const base = useMemo<BoardDoneRecord[]>(() => (fresh ?? q.data)?.done ?? [], [fresh, q.data]);
  const rows = useMemo(() => {
    const ids = Object.keys(wanted);
    if (ids.length === 0) return base;
    const kept = base.filter((r) => wanted[r.itemId] !== false);
    const present = new Set(kept.map((r) => r.itemId));
    const stamp = new Date().toISOString();
    return [...kept, ...ids.filter((id) => wanted[id] === true && !present.has(id)).map((id) => ({ itemId: id, doneAt: stamp }))];
  }, [base, wanted]);

  return {
    canSet: !a.readOnly && !copy && q.data !== undefined,
    rows,
    ready: copy || q.data !== undefined || q.error !== null,
    busy: (id) => id in wanted,
    errorOf: (id) => errors[id] ?? null,
    set,
    reload,
  };
}
