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
import type { Actor } from '../../core/contracts/entities';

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
}

/** Rejeu d'une opération captée (réservé au module `sync`) : auteur et identifiants imposés, dans l'ordre. */
export interface ReplayState {
  readonly actor: Actor;
  readonly imposedIds: readonly string[];
  /** Rang du prochain identifiant imposé. */
  next: number;
}

/** Opération : l'appel de premier niveau, partagée par ses appels imbriqués. */
export interface OperationState {
  /** Identifiant de l'opération (UUID v7) ; au rejeu, celui de l'opération rejouée. */
  readonly id: string;
  readonly method: string;
  /** Paramètres validés de l'appel de premier niveau. */
  readonly params: unknown;
  /** `null` si l'appel peut être capté ; sinon la raison. */
  readonly uncaptured: UncapturedReason | null;
  /** Identifiants des entités créées, dans l'ordre (appels imbriqués compris). */
  readonly createdIds: string[];
  /** Nombre de transactions validées de l'opération qui ont écrit dans l'historique. */
  transactions: number;
  readonly replay: ReplayState | null;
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
}

const storage = new AsyncLocalStorage<CallFrame>();

/** Contexte de l'appel en cours, s'il y en a un. */
export function currentCall(): CallFrame | undefined {
  return storage.getStore();
}

/** Exécute `fn` dans le contexte `frame` (propagé à travers les attentes). */
export function runInCall<T>(frame: CallFrame, fn: () => T): T {
  return storage.run(frame, fn);
}

/** Exécute `fn` au nom d'une opération de service (D3-3), dans le contexte courant ou hors appel. */
export function runAsServiceOperation<T>(service: ServiceOperation, fn: () => T): T {
  const frame = currentCall();
  return storage.run(frame ? { ...frame, service } : { method: '', depth: 0, operation: null, service }, fn);
}
