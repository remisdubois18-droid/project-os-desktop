/**
 * Lot atomique de l'écran (audit du 2026-12-11, DATA-01, D-314), vu des gestes « sans React » : types et aide sans DOM, importables par les
 * essais du projet node. L'ouverture réelle du lot (`withBatch`) est dans `client.ts`.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../core/contracts/api';

export type Args<M extends ApiMethod> = undefined extends ApiParams<M> ? [params?: ApiParams<M>] : [params: ApiParams<M>];

/** Appel typé injecté dans un geste en plusieurs appels (`call`, ou l'appel d'un lot rendu par `withBatch`). */
export type CallFn = <M extends ApiMethod>(method: M, ...args: Args<M>) => Promise<ApiResult<M>>;

/**
 * Lot atomique (D-314) vu d'un geste « sans React » : exécute `fn` avec un appel qui écrit dans un lot, validé en entier si `fn` aboutit, annulé
 * sinon. L'écran passe `withBatch` ; les essais, un faux ou un lot de la partie locale de l'application.
 */
export type Atomic<C> = <T>(fn: (call: C) => Promise<T>) => Promise<T>;

/**
 * Geste « sans React » qui ne lève jamais et rend un compte rendu (`run`), exécuté dans un lot (D-314) : validé si `complete` le dit, annulé
 * sinon. `rolledBack` vrai : rien n'est écrit, `result` dit pourquoi le geste s'est arrêté (ses compteurs sont ceux d'avant l'annulation).
 * Sans `atomic` (essais), `run` s'exécute tel quel. Une erreur levée avant tout compte rendu (ouverture du lot) est relancée. `why` : raison de
 * l'annulation (geste incomplet, ou validation du lot refusée alors que le compte rendu est complet).
 */
export async function runAtomically<C, R>(atomic: Atomic<C> | undefined, call: C, run: (call: C) => Promise<R>, complete: (result: R) => boolean): Promise<{ result: R; rolledBack: boolean; why?: string }> {
  if (!atomic) return { result: await run(call), rolledBack: false };
  let last: { result: R } | null = null;
  try {
    const result = await atomic(async (inBatch) => {
      const r = await run(inBatch);
      last = { result: r };
      if (!complete(r)) throw new Error('Geste incomplet : annulé en entier.');
      return r;
    });
    return { result, rolledBack: false };
  } catch (e) {
    const got = last as { result: R } | null;
    if (!got) throw e;
    return { result: got.result, rolledBack: true, why: atomicWhy(e) };
  }
}

/** Raison lisible d'un refus ou d'une erreur levée par un lot (ouverture, validation). */
export const atomicWhy = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' && (e as { message: string }).message !== '' ? (e as { message: string }).message : 'échec inattendu');

/** Lot disparu (délai, espace fermé) : le message du service dit déjà que rien n'est enregistré (`BATCH_GONE_MESSAGE`). */
const BATCH_GONE = /rien n’a été enregistré/;

/**
 * Geste annulé en entier sans refus nommé (validation du lot impossible, délai dépassé…) : rien n'est écrit (D-314, D-351). La raison est
 * dite sans le point final de son message.
 */
export const notSavedSentence = (why: string): string =>
  BATCH_GONE.test(why) ? why : `L’enregistrement n’a pas abouti (${why.replace(/[.\s]+$/, '')}) : rien n’a été écrit. Recommencez.`;


/** Annulation (« Annuler ») elle-même passée en lot et refusée : rien n'a été remis, l'annulation reste offerte. */
export const undoNotSavedSentence = (why: string): string =>
  BATCH_GONE.test(why) ? `${why.replace(/\s*Recommencez\.?$/, '')} L’annulation reste offerte.` : `L’annulation n’a pas abouti (${why.replace(/[.\s]+$/, '')}) : rien n’a été remis. Vous pouvez réessayer.`;
