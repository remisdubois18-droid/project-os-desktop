/** Remise d'un livrable et réponse (D-574) : elle passe par la transition ordinaire, avec son commentaire dans l'historique. */
import type { ApiParams, ApiResult } from '../contracts/api';
import type { Item } from '../contracts/entities';
import { PosError } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import type { DeliverableTypeConfig } from './config';
import { RESERVE_LINK_KIND, reserveDrafts } from './follow-up';

/** Appel de l'API donné par l'appelant (l'écran : l'appel d'un lot). */
export type AnswerCall = <M extends 'items.transition' | 'items.create' | 'links.create'>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

export type DeliverableAnswer = 'submit' | 'accept' | 'reserves' | 'refuse';

/** Statut où mène une réponse. */
export const answerState = (cfg: DeliverableTypeConfig, answer: DeliverableAnswer): string => (answer === 'submit' ? cfg.submittedState : answer === 'refuse' ? cfg.reworkState : cfg.acceptedState);

/** Commentaire gardé dans l'historique. */
export const answerComment = (answer: DeliverableAnswer, text: string): string | undefined =>
  answer === 'reserves' ? `Validé avec réserves : ${text.trim()}` : text.trim() || undefined;

/**
 * Réponse à un livrable remis. Avec réserves : le changement de statut, chaque réserve et son lien forment un seul lot, l'appelant passe
 * l'appel de ce lot ; un refus n'écrit rien. Un texte sans aucune réserve (une puce seule) est refusé avant toute écriture.
 */
export async function answerDeliverable(call: AnswerCall, def: MethodDefinition, item: Pick<Item, 'id' | 'ref' | 'rev' | 'title' | 'projectId'>, cfg: DeliverableTypeConfig, answer: DeliverableAnswer, text: string): Promise<{ reserves: number }> {
  const drafts = answer === 'reserves' ? reserveDrafts(def, item, text) : [];
  if (answer === 'reserves' && drafts.length === 0) throw new PosError('VALIDATION', 'Écrivez au moins une réserve.');
  const comment = answerComment(answer, text);
  await call('items.transition', { id: item.id, rev: item.rev, to: answerState(cfg, answer), ...(comment ? { comment } : {}) });
  for (const draft of drafts) {
    const created = await call('items.create', { projectId: item.projectId, ...draft });
    await call('links.create', { projectId: item.projectId, fromId: created.id, toId: item.id, kind: RESERVE_LINK_KIND });
  }
  return { reserves: drafts.length };
}
