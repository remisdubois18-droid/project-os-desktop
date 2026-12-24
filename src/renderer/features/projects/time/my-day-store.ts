/**
 * « Ma journée » vue des écrans (D-562, D-563) : la lecture commune et les écritures. Ces données n'ont pas d'événement au Journal ; chaque
 * écriture prévient donc elle-même les écrans ouverts (bandeau du minuteur, fiche, « Mon travail »).
 */
import { useEffect } from 'react';
import type { ApiParams, ApiResult } from '../../../../core/contracts/api';
import type { MyDay, MyDayApi } from '../../../../core/contracts/api/myday';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

const listeners = new Set<() => void>();

export function useMyDay() {
  const q = useQuery<MyDay>(() => call('myday.get', undefined), [], (n) => n.some((x) => x.entityKind === 'item' || x.entityKind === 'project' || x.entityKind === 'board'), { everyMs: 500 });
  const { reload } = q;
  useEffect(() => {
    listeners.add(reload);
    return () => void listeners.delete(reload);
  }, [reload]);
  return q;
}

/** À appeler après une écriture faite dans un lot. */
export const tellMyDay = (): void => {
  for (const tell of listeners) tell();
};

type Write = Exclude<keyof MyDayApi & string, 'myday.get'>;
export async function writeMyDay<M extends Write>(method: M, params: ApiParams<M>): Promise<ApiResult<M>> {
  const done = await (call as (m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(method, params);
  tellMyDay();
  return done;
}
