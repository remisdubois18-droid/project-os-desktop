/**
 * Lot atomique de l'écran (audit du 2026-12-11, DATA-01, D-314), vu des gestes « sans React » : types et aide sans DOM, importables par les
 * essais du projet node. L'ouverture réelle du lot (`withBatch`) est dans `client.ts`.
 */

/**
 * Lot atomique (D-314) vu d'un geste « sans React » : exécute `fn` avec un appel qui écrit dans un lot, validé en entier si `fn` aboutit, annulé
 * sinon. L'écran passe `withBatch` ; les essais, un faux ou un lot de la partie locale de l'application.
 */
export type Atomic<C> = <T>(fn: (call: C) => Promise<T>) => Promise<T>;

/**
 * Geste « sans React » qui ne lève jamais et rend un compte rendu (`run`), exécuté dans un lot (D-314) : validé si `complete` le dit, annulé
 * sinon. `rolledBack` vrai : rien n'est écrit, `result` dit pourquoi le geste s'est arrêté (ses compteurs sont ceux d'avant l'annulation).
 * Sans `atomic` (essais), `run` s'exécute tel quel. Une erreur levée avant tout compte rendu (ouverture du lot) est relancée.
 */
export async function runAtomically<C, R>(atomic: Atomic<C> | undefined, call: C, run: (call: C) => Promise<R>, complete: (result: R) => boolean): Promise<{ result: R; rolledBack: boolean }> {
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
    return { result: got.result, rolledBack: true };
  }
}
