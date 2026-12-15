/**
 * Chantier BAO-12 — écriture d'une case de la matrice RACI. Chaque appel (relecture des liens, création, retrait) part
 * **épinglé au compte de la décision de droit** (`callFor`, D-116) : si le compte du poste a changé depuis que l'écran a lu les
 * droits, le noyau refuse sans rien lire ni écrire, et rien n'est fait au nom d'un autre compte.
 *
 * Le plan part de l'état réel : les liens sont relus, et la case est cherchée dans les éléments que l'écran tient au moment
 * d'écrire. Si l'activité ou la partie prenante n'y est plus (supprimée, type sorti de la matrice, plus lue), **rien n'est
 * écrit et c'est dit** — jamais un changement qui disparaît en silence. Création d'abord, retraits ensuite ; un plan qui demande
 * un retrait n'est pas lancé sans le droit de retirer ; les écritures forment un seul lot (DATA-01, D-351) : le premier refus annule tout.
 */
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { computeRaciMatrix, isRaciKind, planRaciChange, type RaciLetter, type StakeholdersConfig } from '../../../core/stakeholders';
import { callFor, withBatch, type AccountPin } from '../../api/client';

export interface RaciWriteInput {
  projectId: string;
  def: MethodDefinition;
  config: StakeholdersConfig;
  /** Éléments du projet que l'écran tient **au moment d'écrire** (pas ceux du moment du choix). */
  items: readonly Item[];
  cell: { stakeholderId: string; activityId: string };
  /** Lettre voulue ; `null` : aucune. La lettre déjà là : seuls les liens en trop (doublon) sont retirés. */
  target: RaciLetter | null;
  /** Droit de retirer un lien, tel que l'écran l'a établi. */
  mayRemove: boolean;
  /** Compte pour lequel les droits ont été décidés. */
  account: AccountPin;
}

export interface RaciWriteResult {
  /** Écritures faites. */
  done: number;
  /** Écritures du plan. */
  total: number;
  /** Ce que l'écran doit dire ; `null` : rien. */
  failure: string | null;
}

const NOT_DONE = 'Le changement n’a pas été fait : ';

export async function applyRaciChange(input: RaciWriteInput): Promise<RaciWriteResult> {
  const { projectId, def, config, items, cell, target, account } = input;
  let done = 0;
  let total = 0;
  try {
    // Sans liens : dit qui manque, de l'activité (ligne) ou de la partie prenante (colonne), avant tout appel.
    const frame = computeRaciMatrix(def, config, items, [], { scope: 'all' });
    if (!frame.columns.some((c) => c.id === cell.stakeholderId)) {
      return { done, total, failure: `${NOT_DONE}la partie prenante de cette case n’est plus dans le projet (supprimée, ou plus lue avec vos droits).` };
    }
    if (!frame.rows.some((r) => r.activity.id === cell.activityId)) {
      return { done, total, failure: `${NOT_DONE}l’activité de cette case n’est plus dans le projet (supprimée, d’un type sorti de la matrice, ou plus lue avec vos droits).` };
    }
    const fresh = (await callFor(account, 'links.list', { projectId })).filter((l) => isRaciKind(l.kind));
    const now = computeRaciMatrix(def, config, items, fresh, { scope: 'all' })
      .rows.find((r) => r.activity.id === cell.activityId)!
      .cells.find((c) => c.stakeholderId === cell.stakeholderId)!;
    const steps = planRaciChange(now, target);
    total = steps.length;
    if (!input.mayRemove && steps.some((s) => s.op === 'delete')) {
      return { done, total, failure: `${NOT_DONE}il demande de retirer une lettre, et il vous manque le droit de supprimer un lien.` };
    }
    // Un seul lot (DATA-01, D-351) : la case change en entier ou pas du tout (jamais deux lettres laissées par une écriture à moitié).
    await withBatch(async (c) => {
      for (const s of steps) {
        if (s.op === 'create') await c('links.create', { projectId, fromId: s.fromId, toId: s.toId, kind: s.kind });
        else await c('links.delete', { id: s.linkId });
      }
    });
    done = steps.length;
    return { done, total, failure: null };
  } catch (e) {
    const reason = (e as { message?: string }).message ?? 'erreur inconnue';
    return {
      done,
      total,
      // Lot annulé : rien n'est écrit, quelle que soit l'étape refusée.
      failure: `${NOT_DONE}${reason}`,
    };
  }
}
