/**
 * Contexte d'un appel d'API (pré-câblages P3-1 et P3-2, D3-2 et D3-3 du moment A des missions 3). Responsable :
 * coordination.
 *
 * Le dispatcher ouvre un contexte pour chaque appel ; un appel imbriqué (`ctx.app.call`) hérite de l'**opération** de
 * l'appel de premier niveau (même identifiant, mêmes identifiants créés, même rejeu). Le contexte suit les attentes
 * asynchrones (`AsyncLocalStorage`) : deux appels concurrents ne se mélangent jamais. La session le lit pour l'auteur des
 * écritures (rejeu), les identifiants des entités créées (imposés au rejeu), le crochet de capture et le contrôle des
 * écritures faites au nom d'une opération de service.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { UncapturedReason } from '../../core/contracts/capture';
import { PosError } from '../../core/contracts/errors';
import type { Actor } from '../../core/contracts/entities';
import type { RowScope } from '../../core/sync';

/** Nature d'une opération de service (D3-3, EC-44) : écritures faites au nom d'un compte par un module. */
export type ServiceOperationKind = 'connector' | 'import' | 'extension' | 'assistant';

/**
 * Opération de service en cours (D3-3) : le compte est celui qui a **configuré ou lancé** l'opération (porté par elle),
 * pas le compte actif du poste au moment de l'application.
 */
export interface ServiceOperation {
  kind: ServiceOperationKind;
  /** Identifiant de l'opération (lot d'import, synchronisation d'un connecteur, exécution d'extension…). */
  operationId: string;
  accountId: string | null;
  accountName: string;
  /**
   * Libellé lisible de la source (ex. « Extension « nom » 1.0.0 », « Connecteur « nom » »), écrit par le module qui
   * ouvre l'opération, **jamais** par le code d'une extension : repris comme source des propositions créées (P36-11).
   */
  label?: string;
}

/** Rejeu d'une opération captée (réservé au module `sync`) : auteur, heure et identifiants imposés, dans l'ordre. */
export interface ReplayState {
  /** Compte auteur : celui dont les droits décident du rejeu (`session.actor`) et des colonnes d'auteur du contenu. */
  readonly actor: Actor;
  /**
   * Auteur inscrit à l'historique (`events`), s'il est distinct du compte auteur (EC-56, `ReplayRequest.actorId`) ;
   * absent : `actor`.
   */
  readonly historyActor?: Actor;
  readonly imposedIds: readonly string[];
  /** Heure de l'opération d'origine, rendue par `session.now()` pendant le rejeu (revue P31-7) ; sinon l'heure du poste. */
  readonly at: string | null;
  /** Source du rejeu (`ReplayRequest.source`, K14L-4) : `'point'`, `'received'` ou `null` si elle n'est pas dite. */
  readonly source?: 'point' | 'received' | null;
  /**
   * Portée transmise par l'opération tirée (`ReplayRequest.scopes`, champ `scopes` de `pulledOperationV2Schema`,
   * R-48 lot L1 ; propagation complétée au lot L3.3) : un rejeu reçu « le point fait foi » ne refait ni décision,
   * ni délégation, ni existence quand elle couvre la cible. Transportée par l'opération, jamais déduite de la
   * méthode ; absente hors tirage (rejeu local) ou si elle n'est pas dite.
   */
  readonly scopes?: readonly RowScope[];
  /** Rang du prochain identifiant imposé. */
  next: number;
  /** Vrai dès qu'un identifiant a manqué (même si l'erreur a été rattrapée) : le rejeu finit en `CONFLICT` (P31-10). */
  diverged: boolean;
}

/** Opération : l'appel de premier niveau, partagée par ses appels imbriqués. */
export interface OperationState {
  /** Identifiant de l'opération (UUID v7) ; au rejeu, celui de l'opération rejouée. */
  readonly id: string;
  /**
   * Méthode journalisée : celle de l'appel de premier niveau, ou celle que son gestionnaire a déclarée par
   * `journalUnder` (« journaliser sous », REP-IMP) avant sa première écriture.
   */
  method: string;
  /** Paramètres validés de l'appel de premier niveau (ou ceux de la méthode déclarée par `journalUnder`). */
  params: unknown;
  /**
   * `null` si l'appel peut être capté ; sinon la raison. Peut devenir non nul en cours d'appel (appel imbriqué non
   * capturable, revue P31-2) : l'état final est celui de la fin d'appel.
   */
  uncaptured: UncapturedReason | null;
  /** Identifiants des entités créées, dans l'ordre (appels imbriqués compris). */
  readonly createdIds: string[];
  /** Nombre de transactions validées de l'opération qui ont écrit dans l'historique. */
  transactions: number;
  readonly replay: ReplayState | null;
  /** Vrai après la fin de l'appel de premier niveau : une écriture tardive (minuterie, promesse) est hors appel (P31-4). */
  ended: boolean;
  /** Session de la première transaction signalée (fin d'appel signalée pour la bonne session, P31-12). */
  session: unknown;
  /** Méthode déclarée par `journalUnder`, `null` sinon. */
  journaledAs?: string | null;
  /**
   * Contrôles et substitution de `journalUnder`, fournis par le dispatcher (qui connaît les schémas, les modules et les
   * règles de capture) ; refus par `PosError`.
   */
  readonly declareJournal?: (method: string, params: unknown) => void;
}

export interface CallFrame {
  /** Méthode de cet appel (celle de l'appel imbriqué, le cas échéant). */
  readonly method: string;
  /** 0 : appel de premier niveau ; 1 et plus : appel imbriqué. */
  readonly depth: number;
  /** `null` hors d'un appel d'API (ex. opération de service lancée hors du dispatcher). */
  readonly operation: OperationState | null;
  /** Opération de service en cours (D3-3), sinon `null`. */
  readonly service: ServiceOperation | null;
  /**
   * Phase de l'appel : `handler` (gestionnaire) ou `control` (contrôles d'accès et filtres des résultats). Une
   * écriture faite pendant `control` (trace d'un refus) n'appartient pas à l'opération (revue P31-3).
   */
  readonly phase: 'handler' | 'control';
}

const storage = new AsyncLocalStorage<CallFrame>();

/** Contexte de l'appel en cours, s'il y en a un (jamais celui d'un appel terminé). */
export function currentCall(): CallFrame | undefined {
  return storage.getStore();
}

/** Opération en cours pour une écriture : aucune hors appel, pendant les contrôles, ni après la fin de l'appel. */
export function currentOperation(frame: CallFrame | undefined = currentCall()): OperationState | null {
  const op = frame?.operation;
  return op && !op.ended && frame.phase === 'handler' ? op : null;
}

/**
 * Exécute `fn` **hors de l'opération en cours** (boucles, minuteries, traces qui n'appartiennent pas à l'opération) :
 * ses écritures sont signalées `outside-call`, sous le compte actif du poste (revue P31-3, P31-4). Une **opération de
 * service** en cours est gardée : ses écritures restent soumises à la décision d'accès (revue de levée LP31-2).
 */
export function runOutsideCall<T>(fn: () => T): T {
  const service = storage.getStore()?.service ?? null;
  return service ? storage.run({ method: '', depth: 0, operation: null, service, phase: 'handler' }, fn) : storage.exit(fn);
}

/** Exécute `fn` dans le contexte `frame` (propagé à travers les attentes). */
export function runInCall<T>(frame: CallFrame, fn: () => T): T {
  return storage.run(frame, fn);
}

/** Exécute `fn` au nom d'une opération de service (D3-3), dans le contexte courant ou hors appel. */
export function runAsServiceOperation<T>(service: ServiceOperation, fn: () => T): T {
  const frame = currentCall();
  return storage.run(frame ? { ...frame, service } : { method: '', depth: 0, operation: null, service, phase: 'handler' }, fn);
}

/**
 * « Journaliser sous » (REP-IMP, décision d'ORCH du 2026-10-26) : le gestionnaire d'une méthode **locale** (paramètre
 * propre au poste, par exemple un chemin) déclare, **avant sa première écriture**, l'opération réplicable qui la remplace
 * dans le journal : même module, capturable, paramètres valides pour **son** schéma. L'auteur, son compte et les identifiants
 * créés restent ceux de l'appel ; au rejeu sur un autre poste, la méthode déclarée est rejouée comme toute opération
 * (droits de l'auteur revalidés). Au plus une fois par opération, jamais depuis un appel imbriqué ni pendant un rejeu.
 * Les contrôles sont ceux du dispatcher (`ApiDispatcher.declareJournal`) : refus par `PosError`.
 */
export function journalUnder(method: string, params: unknown): void {
  const frame = currentCall();
  const op = currentOperation(frame);
  if (!frame || !op || frame.depth !== 0 || !op.declareJournal) {
    throw new PosError('FORBIDDEN', 'La journalisation sous un autre nom n’est possible que depuis le gestionnaire de l’appel de premier niveau.');
  }
  op.declareJournal(method, params);
}
