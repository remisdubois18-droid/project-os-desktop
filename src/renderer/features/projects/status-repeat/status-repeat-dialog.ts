/**
 * BAO-18, relance 1 — « Annuler » d'une exécution d'échéance qui se répète, depuis la fenêtre « Automatisations… » (`views/use-automations.ts`,
 * passage borné). Pour une **action à statuts**, l'annulation est celle de la fiche (`undoStatusRepeat`) : l'action suivante va à la **corbeille**
 * (restaurable) seulement si elle n'a pas changé depuis sa création ; elle n'est **jamais archivée** (une action archivée resterait comptée dans
 * l'avancement et les rappels). L'action terminée n'est jamais touchée. Pour une carte sans statuts : `null`, la fenêtre garde l'annulation de T11b.
 * Droits lus sans trace (`status-rights.ts`) ; ne lève jamais.
 */
import type { AutomationState, RunRecord } from '../../../../core/contracts/api/automations';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { callFor, toApiError, type AccountPin } from '../../../api/client';
import type { UndoResult } from '../views/automation-undo';
import { createdNextOf, CREATED_REV, isStatusRun, undoStatusRepeat, type StatusCall } from './status-repeat-run';
import { STATUS_UNDO_NOTHING, STATUS_UNDONE, statusRefused } from './status-repeat-messages';
import { readStatusRights } from './status-rights';

const pinnedOf = (account: AccountPin): StatusCall => (m, p) => (callFor as unknown as (acc: AccountPin, m: string, p: unknown) => Promise<unknown>)(account, m, p);

/** Rendu pour la phrase de la fenêtre (`undoSentence`) : aucune carte « remise comme avant », la phrase de BAO-18 dit ce qui s'est passé. */
const said = (ok: boolean, text: string): UndoResult => ({ restored: 0, kept: [], commentsLeft: 0, status: ok ? 'undone' : 'partly_undone', run: null, failure: text });

/** `null` : pas une exécution d'action à statuts (la fenêtre garde son annulation). Sinon la phrase de l'annulation de BAO-18. */
export async function undoStatusInDialog(a: { projectId: string; def: MethodDefinition; items: readonly { id: string; typeKey: string }[]; run: RunRecord }): Promise<UndoResult | null> {
  if (!isStatusRun(a.def, a.items, a.run)) return null;
  try {
    const nextId = createdNextOf(a.run);
    if (!nextId) return said(false, STATUS_UNDO_NOTHING);
    const r = await readStatusRights(a.projectId);
    if (!r.list || !r.board) return said(false, statusRefused('votre compte ne lit pas les répétitions ou les actions du tableau.'));
    const pinned = pinnedOf(r.account);
    const state = (await pinned('automation.list', { projectId: a.projectId })) as AutomationState;
    const out = await undoStatusRepeat(pinned, { projectId: a.projectId, run: a.run, nextId, nextRev: CREATED_REV, state, rights: { trash: r.trash, press: r.run.press } });
    return out.ok ? said(true, STATUS_UNDONE) : said(false, out.why ?? STATUS_UNDO_NOTHING);
  } catch (e) {
    return said(false, toApiError(e).message);
  }
}
