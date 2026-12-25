/**
 * Contexte d'un appel d'API (pré-câblages P3-1 et P3-2, D3-2 et D3-3 du moment A des missions 3). Responsable :
 * coordination.
 *
 * Le dispatcher ouvre un contexte pour chaque appel ; un appel imbriqué (`ctx.app.call`) hérite de l'**opération** de
 * l'appel de premier niveau. Le contexte suit les attentes asynchrones (`AsyncLocalStorage`) : deux appels concurrents ne
 * se mélangent jamais. La session le lit pour l'auteur d'une opération de service, la garde d'un projet prêté et les
 * écritures faites hors d'un appel.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

/** Nature d'une opération de service (D3-3, EC-44) : écritures faites par un module pour la personne du poste ; `team` : lignes du Journal sur le geste d'un autre membre (D-548). */
export type ServiceOperationKind = 'connector' | 'import' | 'extension' | 'assistant' | 'team';

/**
 * Opération de service en cours : l'auteur écrit dans l'historique est la personne qui a **configuré ou lancé**
 * l'opération (portée par elle) ; il peut différer du profil actuel si l'espace vient d'un autre poste.
 */
export interface ServiceOperation {
  kind: ServiceOperationKind;
  /** Identifiant de l'opération (lot d'import, synchronisation d'un connecteur, exécution d'extension…). */
  operationId: string;
  /** Identifiant et nom du profil de cette personne. */
  accountId: string | null;
  accountName: string;
  /**
   * Libellé lisible de la source (ex. « Extension « nom » 1.0.0 », « Connecteur « nom » »), écrit par le module qui
   * ouvre l'opération, **jamais** par le code d'une extension : repris comme source des propositions créées (P36-11).
   */
  label?: string;
}

/**
 * Opération : l'appel de premier niveau, partagée par ses appels imbriqués. Sert de clé à l'accord d'un projet prêté
 * (`lent-guard`) et dit à la session si une écriture appartient à un appel en cours. La capture et le rejeu entre postes
 * n'existent plus (D-428).
 */
export interface OperationState {
  /** Identifiant de l'opération (UUID v7). */
  readonly id: string;
  /** Méthode de l'appel de premier niveau. */
  readonly method: string;
  /** Paramètres validés de l'appel de premier niveau. */
  readonly params: unknown;
  /** Vrai après la fin de l'appel de premier niveau : une écriture tardive (minuterie, promesse) est hors appel (P31-4). */
  ended: boolean;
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
   * Phase de l'appel : `handler` (gestionnaire) ou `control` (contrôles avant l'appel). Une écriture faite pendant `control`
   * (trace d'un refus) n'appartient pas à l'opération (revue P31-3).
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
 * ses écritures n'appartiennent à aucun appel (revue P31-3, P31-4). Une **opération de service** en cours est gardée :
 * ses écritures restent à son auteur et soumises aux gardes du projet.
 */
export function runOutsideCall<T>(fn: () => T): T {
  const service = storage.getStore()?.service ?? null;
  return service ? storage.run({ method: '', depth: 0, operation: null, service, phase: 'handler' }, fn) : storage.exit(fn);
}

/** Exécute `fn` dans le contexte `frame` (propagé à travers les attentes). */
export function runInCall<T>(frame: CallFrame, fn: () => T): T {
  return storage.run(frame, fn);
}

/** Exécute `fn` dans une opération de service (D3-3), dans le contexte courant ou hors appel. */
export function runAsServiceOperation<T>(service: ServiceOperation, fn: () => T): T {
  const frame = currentCall();
  return storage.run(frame ? { ...frame, service } : { method: '', depth: 0, operation: null, service, phase: 'handler' }, fn);
}
