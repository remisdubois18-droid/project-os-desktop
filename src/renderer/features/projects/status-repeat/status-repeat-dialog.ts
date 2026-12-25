/**
 * BAO-18, relance 1 — « Annuler » d'une exécution d'échéance qui se répète, depuis la fenêtre « Boutons et cartes qui se répètent… » (`views/use-automations.ts`,
 * passage borné). Pour une **action à statuts**, l'annulation est celle de la fiche (`undoStatusRepeat`) : l'action suivante va à la **corbeille**
 * (restaurable) seulement si elle n'a pas changé depuis sa création ; elle n'est **jamais archivée** (une action archivée resterait comptée dans
 * l'avancement et les rappels). L'action terminée n'est jamais touchée. Pour une carte sans statuts : `null`, la fenêtre garde l'annulation de T11b.
 * Ne lève jamais.
 */
import type { AutomationState, RunRecord } from '../../../../core/contracts/api/automations';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { call, toApiError } from '../../../api/client';
import type { UndoResult } from '../views/automation-undo';
import { createdNextOf, CREATED_REV, isStatusRun, undoStatusRepeat, type StatusCall } from './status-repeat-run';
import { STATUS_UNDO_NOTHING, statusUndone } from './status-repeat-messages';
import { inOneLot } from '../views/one-lot';

const screenCall: StatusCall = (m, p) => (call as unknown as (m: string, p: unknown) => Promise<unknown>)(m, p);

/** Rendu pour la phrase de la fenêtre (`undoSentence`) : aucune carte « remise comme avant », la phrase de BAO-18 dit ce qui s'est passé. */
const said = (ok: boolean, text: string): UndoResult => ({ restored: 0, kept: [], commentsLeft: 0, status: ok ? 'undone' : 'partly_undone', run: null, failure: text });

/** `null` : pas une exécution d'action à statuts (la fenêtre garde son annulation). Sinon la phrase de l'annulation de BAO-18. */
export async function undoStatusInDialog(a: { projectId: string; def: MethodDefinition; items: readonly { id: string; typeKey: string }[]; run: RunRecord }): Promise<UndoResult | null> {
  if (!isStatusRun(a.def, a.items, a.run)) return null;
  try {
    const state = (await screenCall('automation.list', { projectId: a.projectId })) as AutomationState;
    // Une action suivante reprise au lieu d'être créée (D-564) n'est pas au bilan : l'occurrence la nomme.
    const nextId = createdNextOf(a.run) ?? (a.run.effects ? state.dueOccurrences.find((o) => o.id === a.run.id)?.nextCardId : null);
    if (!nextId) return said(false, STATUS_UNDO_NOTHING);
    const out = await inOneLot((c) => undoStatusRepeat(c, { projectId: a.projectId, run: a.run, nextId, nextRev: CREATED_REV, state }));
    return said(out.ok, statusUndone(out));
  } catch (e) {
    return said(false, toApiError(e).message);
  }
}
