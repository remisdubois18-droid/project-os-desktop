/**
 * Lignes en attente d'une synchronisation (fiche `connecteurs-familles` v11, tranche CF-E0) : lignes signalées
 * (`signal` : ligne disparue du fichier, objet supprimé…) et lignes en erreur (`error` : seconde ligne d'une référence
 * en double, ligne invalide…). Elles ne sont pas écrites ; l'écran les cite pour que
 * « Rien à synchroniser » ou « Synchronisation appliquée » ne les taise pas.
 *
 * Règle des messages face au filtre d'accès (R9 c de la fiche) : la liste est calculée **seulement** à partir des
 * lignes rendues par `connectors.analyse` ou `connectors.run` (`analysis.rows`), donc après le filtre d'accès ; elle ne
 * lit jamais le texte des raisons, des avertissements ou des erreurs. Le nombre affiché est celui de ces lignes : une
 * ligne retirée par le filtre n'est ni citée ni comptée.
 */
import type { ConnectorSyncRow } from '../../../core/contracts/api/connectors';
import { plural } from '../../components/text';

/** Lignes citées au plus ; au-delà, le message dit combien d'autres attendent. */
export const PENDING_ROWS_CITED = 10;

export interface PendingRows {
  /** Lignes signalées ou en erreur, dans l'ordre des lignes rendues. */
  count: number;
  signals: number;
  errors: number;
  /** Désignations des premières lignes (au plus `PENDING_ROWS_CITED`). */
  cited: string[];
  /** Lignes en attente non citées. */
  more: number;
}

/** Désignation d'une ligne : son numéro dans le fichier, sinon sa référence, sinon son titre. */
function designation(row: Pick<ConnectorSyncRow, 'line' | 'ref' | 'title'>): string {
  if (row.line !== null) return `ligne ${row.line}`;
  if (row.ref) return row.ref;
  return `« ${row.title} »`;
}

export function pendingRows(rows: readonly Pick<ConnectorSyncRow, 'status' | 'line' | 'ref' | 'title'>[]): PendingRows {
  const pending = rows.filter((r) => r.status === 'signal' || r.status === 'error');
  const errors = pending.filter((r) => r.status === 'error').length;
  const cited = pending.slice(0, PENDING_ROWS_CITED).map(designation);
  return { count: pending.length, signals: pending.length - errors, errors, cited, more: pending.length - cited.length };
}

/** « ligne 3, ligne 4 » ; au-delà de dix : « ligne 3, …, ligne 12 et 2 autres ». */
function citation(p: PendingRows): string {
  return p.more > 0 ? `${p.cited.join(', ')} et ${plural(p.more, 'autre', 'autres')}` : p.cited.join(', ');
}

/**
 * Ce que les lignes en attente de l'analyse sont : signalées, ou signalées ou en erreur dès qu'une ligne est en erreur
 * (une ligne en erreur rend `nothingToDo` faux à la tête ; la variante reste vraie si la condition change).
 */
function what(p: PendingRows): string {
  const signalled = p.count > 1 ? 'signalées' : 'signalée';
  return p.errors > 0 ? `${signalled} ou en erreur` : signalled;
}

/** Message affiché quand l'analyse n'a rien à écrire (`analysis.nothingToDo`). */
export const NOTHING_TO_SYNC = 'Rien à synchroniser : Project OS et le fichier sont à jour.';
/** Même message pour un outil lu : seul le projet reçoit. */
export const NOTHING_TO_READ = 'Rien à synchroniser : le projet est à jour avec l’outil.';

/**
 * Message de l'analyse quand rien n'est à écrire : « Rien à synchroniser … à jour » seulement si aucune ligne n'attend ;
 * sinon il compte et cite les lignes en attente (montrées dans le tableau ci-dessous). `fromTool` : un outil est lu, pas un fichier.
 */
export function nothingToDoMessage(rows: readonly Pick<ConnectorSyncRow, 'status' | 'line' | 'ref' | 'title'>[], fromTool = false): string {
  const p = pendingRows(rows);
  if (p.count === 0) return fromTool ? NOTHING_TO_READ : NOTHING_TO_SYNC;
  return `Rien à écrire. ${plural(p.count, 'ligne', 'lignes')} ${what(p)} ci-dessous (${citation(p)}) ${p.count > 1 ? 'attendent' : 'attend'} votre choix ou une correction ${fromTool ? 'dans l’outil' : 'du fichier'}.`;
}

/**
 * Compte rendu d'une application par politique (`connectors.run`) : lignes signalées ou en erreur de
 * `runResult.analysis`, non traitées. `null` : aucune ligne en attente.
 */
export function policyPendingMessage(rows: readonly Pick<ConnectorSyncRow, 'status' | 'line' | 'ref' | 'title'>[]): string | null {
  const p = pendingRows(rows);
  if (p.count === 0) return null;
  return `${plural(p.count, 'ligne signalée ou en erreur n’a pas été traitée', 'lignes signalées ou en erreur n’ont pas été traitées')} (${citation(p)}) : utilisez « Analyser la synchronisation » pour choisir ou corriger le fichier.`;
}
