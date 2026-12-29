/** Chargement de données avec rafraîchissement automatique après chaque écriture validée. */
import { useEffect, useRef, useState } from 'react';
import type { ChangeNotice } from '../../core/contracts/entities';
import { onAppEvent, toApiError, type ApiError } from './client';
import { rememberFailedRead, useReportedFailure } from './read-failures';
import { screenLeft } from './read-lane';
import { ReadLoop } from './read-loop';

/**
 * État d'une lecture (RCI-03, audit du 21/12/2026) : `loading` tant que rien n'est encore lu, `error` quand la dernière lecture a
 * échoué (même si une donnée plus ancienne reste en place), `ready` sinon. Une lecture en échec n'est jamais un état vide : voir
 * `components/query-state.tsx`.
 */
export type QueryStatus = 'loading' | 'error' | 'ready';

export interface QueryState<T> {
  data: T | undefined;
  error: ApiError | null;
  loading: boolean;
  status: QueryStatus;
  /**
   * Dernière lecture en échec, sans dire que l'écran la montre : l'encart commun s'en charge. Sert à taire ce que l'échec rend faux
   * (« Aucun … », « Chargement… »), ou à retenir un geste. Lire `error` ou `status` : l'écran affiche lui-même l'échec.
   */
  failed: boolean;
  reload: () => void;
}

/** État d'une lecture d'après ses champs ; aussi pour un état construit à la main (essais, lectures composées). */
export function queryStatus(q: Pick<QueryState<unknown>, 'data' | 'error' | 'loading'>): QueryStatus {
  if (q.error) return 'error';
  return q.loading && q.data === undefined ? 'loading' : 'ready';
}

/**
 * Exécute `fetcher` et le réexécute quand `deps` changent ou quand une écriture validée
 * satisfait `refreshOn` (par défaut : toute écriture ; voir `refresh.ts`). Une seule source de vérité : le backend.
 * Échec : l'écran qui lit `error` ou `status` le montre lui-même ; sinon l'encart commun de la page ou de la fenêtre le dit
 * (`read-failures.ts`). Ne jamais avaler l'échec dans `fetcher` (`.catch(() => [])`) : plus personne ne pourrait le dire.
 * `everyMs` : au plus une relecture par intervalle, pour un écran coûteux ; `long` : travail long par nature (voir `read-loop.ts`).
 */
export function useQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[],
  refreshOn: (notices: ChangeNotice[]) => boolean = () => true,
  { everyMs = 0, long = false }: { everyMs?: number; long?: boolean } = {},
): QueryState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef({ fetcher, refreshOn, everyMs, long });
  latest.current = { fetcher, refreshOn, everyMs, long };
  const [loop] = useState(
    () =>
      new ReadLoop<T>({
        read: () => latest.current.fetcher(),
        everyMs: () => latest.current.everyMs,
        long: () => latest.current.long,
        started: () => setLoading(true),
        data: (d) => {
          setData(d);
          setError(null);
        },
        failed: (e) => {
          const failure = toApiError(e);
          rememberFailedRead(failure, loop.reload);
          setError(failure);
        },
        idle: () => setLoading(false),
      }),
  );

  useEffect(loop.reload, deps);
  useEffect(
    () => () => {
      loop.stop();
      screenLeft();
    },
    [loop],
  );
  useEffect(
    () =>
      onAppEvent('data.changed', (notices) => {
        if (loop.broken || latest.current.refreshOn(notices)) loop.changed();
      }),
    [loop],
  );

  const shown = useReportedFailure(error, loading, loop.reload);
  return {
    data,
    loading,
    failed: error !== null,
    reload: loop.reload,
    get error() {
      shown();
      return error;
    },
    get status() {
      shown();
      return queryStatus({ data, error, loading });
    },
  };
}
