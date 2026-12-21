/** Chargement de données avec rafraîchissement automatique après chaque écriture validée. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeNotice } from '../../core/contracts/entities';
import { onAppEvent, toApiError, type ApiError } from './client';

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
  reload: () => void;
}

/** État d'une lecture d'après ses champs ; aussi pour un état construit à la main (essais, lectures composées). */
export function queryStatus(q: Pick<QueryState<unknown>, 'data' | 'error' | 'loading'>): QueryStatus {
  if (q.error) return 'error';
  return q.loading && q.data === undefined ? 'loading' : 'ready';
}

/**
 * Exécute `fetcher` et le réexécute quand `deps` changent ou quand une écriture validée
 * satisfait `refreshOn` (par défaut : toute écriture). Une seule source de vérité : le backend.
 */
export function useQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[],
  refreshOn: (notices: ChangeNotice[]) => boolean = () => true,
): QueryState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const refreshRef = useRef(refreshOn);
  refreshRef.current = refreshOn;
  const generation = useRef(0);

  const reload = useCallback(() => {
    const g = ++generation.current;
    setLoading(true);
    fetcherRef.current().then(
      (d) => {
        if (g !== generation.current) return;
        setData(d);
        setError(null);
        setLoading(false);
      },
      (e) => {
        if (g !== generation.current) return;
        setError(toApiError(e));
        setLoading(false);
      },
    );
  }, []);

  useEffect(reload, deps);

  useEffect(
    () =>
      onAppEvent('data.changed', (notices) => {
        if (refreshRef.current(notices)) reload();
      }),
    [reload],
  );

  return { data, error, loading, status: queryStatus({ data, error, loading }), reload };
}
