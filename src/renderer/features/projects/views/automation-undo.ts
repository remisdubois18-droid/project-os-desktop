/**
 * Annulation d'une exécution de bouton (T11a, UC-37) : **remettre les valeurs d'avant, sans rien supprimer**. Carte par carte, et **seulement si
 * la carte est encore dans l'état laissé par l'exécution** (une carte déplacée à la main entre-temps n'est pas touchée, la phrase le dit) ;
 * une carte créée par l'exécution s'annule en l'**archivant** (jamais supprimée) ; un commentaire ajouté **ne s'annule pas** (un commentaire
 * n'est jamais effacé par la machine : il se retire à la main par son auteur). Sans React, `call` injecté, ne lève jamais.
 * L'annulation passe par les méthodes existantes (`call` direct : aucun événement n'est publié, rien ne se redéclenche).
 */
import type { RunRecord } from '../../../../core/contracts/api/automations';
import { dueKeyOf } from '../../../../core/domain/automation-dates';
import type { RunEffects } from '../../../../core/domain/automation-steps';
import { columnOf, readButtonContext, LENT_REASON, type ButtonContext, type RunCall, type RunRights } from './automation-run';
import { UNEXPECTED_FAILURE } from '../../../components/error-messages';

export interface UndoResult {
  /** Cartes revenues entièrement en arrière. */
  restored: number;
  /** Cartes qui n'ont pas pu revenir en arrière (en tout ou en partie), avec la raison. */
  kept: { ref: string; why: string }[];
  /** Commentaires ajoutés par le bouton, qui restent (ne s'annulent pas tout seul). */
  commentsLeft: number;
  status: 'undone' | 'partly_undone';
  run: RunRecord | null;
  failure: string | null;
}

const msg = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : UNEXPECTED_FAILURE);

export async function undoRun(call: RunCall, a: { ctx: ButtonContext; runId: string; effects: RunEffects; rights: RunRights; read: { labels: boolean; done: boolean; templates: boolean } }): Promise<UndoResult> {
  const out: UndoResult = { restored: 0, kept: [], commentsLeft: 0, status: 'undone', run: null, failure: null };
  // État à jour (l'exécution a changé les cartes depuis).
  const ctx = await readButtonContext(call, { projectId: a.ctx.projectId, viewKey: a.ctx.viewKey, def: a.ctx.def, me: a.ctx.me, read: a.read });
  let stopped = false;
  for (const card of [...a.effects.cards].reverse()) {
    // `items.list` ne rend pas les cartes supprimées : on les relit une à une pour dire leur référence.
    const item = ctx.items.find((i) => i.id === card.id) ?? ((await call('items.get', { id: card.id }).catch(() => null)) as (typeof ctx.items)[number] | null);
    const ref = item?.ref ?? '?';
    if (!item || item.deletedAt) {
      out.kept.push({ ref, why: 'la carte est supprimée' });
      continue;
    }
    if (stopped) {
      out.kept.push({ ref, why: 'l’annulation s’est arrêtée avant cette carte' });
      continue;
    }
    const problems: string[] = [];
    if (card.created) {
      if (ctx.archivedCards.has(item.id)) out.restored += 1;
      else if (!a.rights.archive) out.kept.push({ ref, why: 'votre compte ne peut pas archiver cette carte' });
      else {
        try {
          await call('board.archiveCards', { projectId: ctx.projectId, viewKey: ctx.viewKey, itemIds: [item.id] });
          out.restored += 1;
        } catch (e) {
          out.kept.push({ ref, why: msg(e) });
          if ((e as { details?: { reason?: string } })?.details?.reason === LENT_REASON) stopped = true;
        }
      }
      out.commentsLeft += card.changes.filter((c) => c.kind === 'comment').length;
      continue;
    }
    for (const ch of [...card.changes].reverse()) {
      try {
        switch (ch.kind) {
          case 'move': {
            const after = ch.after as { column: string | null };
            const before = ch.before as { column: string | null; rank: string | null };
            if (columnOf(ctx, item.id) !== after.column) problems.push('déplacée à la main depuis : elle reste où elle est');
            else if (!a.rights.place || before.column === null) problems.push('le déplacement n’a pas pu être défait');
            else if (!ctx.columns.some((c) => c.id === before.column && !c.archived)) problems.push('la colonne d’avant n’existe plus');
            else await call('board.placeCard', { itemId: item.id, viewKey: ctx.viewKey, columnId: before.column, ...(before.rank ? { rank: before.rank } : {}) });
            break;
          }
          case 'done':
            if (ctx.doneIds.has(item.id) !== ch.after) problems.push('« Terminé » a été changé à la main depuis');
            else if (!a.rights.setDone) problems.push('votre compte ne peut pas changer « Terminé »');
            else await call('board.setDone', { itemId: item.id, done: ch.before });
            break;
          case 'label': {
            const has = ctx.assignments.some((x) => x.itemId === item.id && x.labelId === ch.labelId);
            if (has !== ch.after) problems.push('l’étiquette a été changée à la main depuis');
            else if (!a.rights.labels || !ch.labelId) problems.push('votre compte ne peut pas changer les étiquettes');
            else await call(ch.before ? 'label.attach' : 'label.detach', { itemId: item.id, labelId: ch.labelId });
            break;
          }
          case 'due':
          case 'assignee': {
            // L'échéance se lit comme le bouton l'a écrite : rôle « échéance », sinon rôle « date » (« Tableau libre »), par `dueKeyOf` (D-166, D-169).
            const type = ctx.def.objectTypes.find((t) => t.key === item.typeKey);
            const key = ch.kind === 'due' ? dueKeyOf(type) : type?.roles?.assignee;
            const fresh = (await call('items.get', { id: item.id })) as typeof item;
            const now = key ? (typeof fresh.fields[key] === 'string' && fresh.fields[key] !== '' ? (fresh.fields[key] as string) : null) : null;
            if (!key || now !== ch.after) problems.push(ch.kind === 'due' ? 'l’échéance a été changée à la main depuis' : 'le responsable a été changé à la main depuis');
            else if (!a.rights.edit) problems.push('votre compte ne peut pas modifier la carte');
            else await call('items.update', { id: item.id, rev: fresh.rev, fields: { [key]: ch.before } });
            break;
          }
          case 'archive':
            if (!ctx.archivedCards.has(item.id)) problems.push('la carte a été restaurée à la main depuis');
            else if (!a.rights.restore) problems.push('votre compte ne peut pas restaurer la carte');
            else await call('board.restoreCards', { projectId: ctx.projectId, viewKey: ctx.viewKey, cards: [{ itemId: item.id, columnId: null }] });
            break;
          case 'comment':
            out.commentsLeft += 1;
            break;
        }
      } catch (e) {
        problems.push(msg(e));
        if ((e as { details?: { reason?: string } })?.details?.reason === LENT_REASON) stopped = true;
      }
      if (stopped) break;
    }
    if (problems.length === 0) out.restored += 1;
    else out.kept.push({ ref, why: problems.join(' ; ') });
  }
  out.status = out.kept.length === 0 ? 'undone' : 'partly_undone';
  try {
    out.run = (await call('automation.markUndone', { projectId: ctx.projectId, runId: a.runId, status: out.status, restored: out.restored })) as RunRecord;
  } catch (e) {
    out.failure = msg(e);
  }
  return out;
}
