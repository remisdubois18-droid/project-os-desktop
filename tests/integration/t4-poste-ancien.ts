/**
 * Rejeu simulé d'un poste ancien (T4b, D-87) : depuis « Archiver la colonne », `board.removeColumn` est **refusé à l'origine**
 * (précédent de `board.setDisplay`) mais reste appliqué quand un poste pas encore à jour l'envoie. Les essais qui appelaient
 * `board.removeColumn` à l'origine pour mettre une colonne hors du tableau passent par cette porte : l'appel est joué avec
 * `callInfo().replayed` vrai (source `point`), exactement ce que le service lit. Rien d'autre n'est simulé : les règles
 * d'origine (première colonne refusée, liste comparée à l'état réel) ne s'appliquent plus et ne sont plus essayées.
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ApiMethod, ApiParams, ApiResult } from '../../src/core/contracts/api';

export async function replayAsOldPost<M extends ApiMethod>(app: BackendApp, method: M, params: ApiParams<M>): Promise<ApiResult<M>> {
  const session = app.requireSession();
  const real = session.callInfo.bind(session);
  session.callInfo = () => ({ ...real(), replayed: true, replaySource: 'point' as const });
  try {
    return await app.call(method, ...([params] as never));
  } finally {
    session.callInfo = real;
  }
}
