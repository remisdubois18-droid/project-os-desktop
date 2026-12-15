/**
 * Lot de l'écran (DATA-01, D-314, D-351) branché sur une application d'essai : le vrai `withBatch` du client, dont l'appel passe par la porte de
 * l'application (`app.invoke` avec le numéro du lot). `fail` simule un refus du service pour un appel du lot (le lot est alors annulé par le
 * geste) ; `cut` simule une coupure juste avant la validation (le geste a tout écrit, le lot est annulé).
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ApiResponse } from '../../src/core/contracts/api';

// Chemin calculé : le client de l'écran tire les types du DOM, absents du projet node (import à l'exécution seulement).
const CLIENT = '../../src/renderer/api/client';
type Call = (method: string, params?: unknown) => Promise<unknown>;
type WithBatch = <T>(fn: (call: Call) => Promise<T>, invoke: (m: string, p?: unknown, batch?: string) => Promise<unknown>) => Promise<T>;

const ok = (r: ApiResponse): unknown => {
  if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code, details: r.error.details });
  return r.data;
};

export interface LotOptions {
  /** Appel du lot refusé (`true`) : l'erreur levée porte ce message. */
  fail?: (method: string, params: unknown) => boolean;
  /** Coupure avant la validation : le geste aboutit, puis le lot est annulé. */
  cut?: boolean;
}

/** Fonction « lot » au format `Atomic<C>` de l'écran. */
export async function lotOf<C>(app: BackendApp, o: LotOptions = {}): Promise<<T>(fn: (call: C) => Promise<T>) => Promise<T>> {
  const { withBatch } = (await import(CLIENT)) as { withBatch: WithBatch };
  const invoke = async (m: string, p?: unknown, batch?: string): Promise<unknown> => ok(await app.invoke(m, p, batch === undefined ? undefined : { batch }));
  return <T>(fn: (call: C) => Promise<T>) =>
    withBatch(async (c) => {
      const inBatch = ((m: string, p?: unknown) => (o.fail?.(m, p) ? Promise.reject(Object.assign(new Error('Refus simulé.'), { code: 'VALIDATION' })) : c(m, p))) as unknown as C;
      const r = await fn(inBatch);
      if (o.cut) throw new Error('Coupure simulée avant la validation.');
      return r;
    }, invoke);
}
