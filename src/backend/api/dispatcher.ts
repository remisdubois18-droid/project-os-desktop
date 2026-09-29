/**
 * Point d'entrée unique de l'API interne : valide les paramètres (frontière de confiance
 * avec l'interface), passe les contrôles d'accès, appelle le gestionnaire et convertit toute erreur en
 * `PosErrorData`.
 *
 * Pré-câblage P3-1 (D3-2) : chaque appel s'exécute dans un contexte (`call-context.ts`) ; un appel de premier niveau
 * ouvre une **opération** (identifiant, méthode, paramètres validés, capturable ou non) que ses appels imbriqués
 * partagent ; le rejeu d'une opération (réservé au module `sync`) ouvre toujours une nouvelle opération, sous le compte
 * auteur, avec les identifiants imposés.
 */
import { API_PARAM_SCHEMAS, type ApiResponse } from '../../core/contracts/api';
import {
  STATION_METHOD_PATTERNS,
  containsBinary,
  localPathKeys,
  matchesMethodPattern,
  type UncapturedReason,
} from '../../core/contracts/capture';
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import { newId } from '../../core/domain/ids';
import type { ApiGuard, ApiResultFilter, HandlerFn, HandlerTable, ReplayRequest } from '../modules/types';
import { currentCall, runInCall, type CallFrame, type OperationState } from '../workspace/call-context';

export function toErrorData(e: unknown): PosErrorData {
  if (PosError.is(e)) return e.toData();
  const message = e instanceof Error ? e.message : String(e);
  if (message.includes('IMMUTABLE')) {
    return { code: 'IMMUTABLE', message: 'Cette donnée est figée et ne peut pas être modifiée.', details: { message } };
  }
  if (message.includes('UNIQUE constraint failed')) {
    return { code: 'CONFLICT', message: 'Cette valeur est déjà utilisée.', details: { message } };
  }
  return { code: 'INTERNAL', message: 'Erreur interne inattendue. L’opération n’a pas été enregistrée.', details: { message } };
}

export class ApiDispatcher {
  private readonly handlers = new Map<string, HandlerFn>();
  private guards: ApiGuard[] = [];
  private resultFilters: ApiResultFilter[] = [];
  private declaredUncaptured: readonly string[] = [];
  private operationEnd: ((op: OperationState, ok: boolean) => void) | null = null;

  /** Méthodes déclarées non captées par les modules (`replication.uncapturedMethods`), en plus des règles communes. */
  setUncapturedMethods(patterns: readonly string[]): void {
    this.declaredUncaptured = [...patterns];
  }

  /** Fin d'une opération (appel de premier niveau), pour le crochet de capture (`CaptureHook.onCallEnd`). */
  setOperationEnd(fn: ((op: OperationState, ok: boolean) => void) | null): void {
    this.operationEnd = fn;
  }

  /**
   * Raison pour laquelle un appel ne sera jamais capté ni rejoué (`null` : capturable) : méthode du poste, méthode
   * déclarée par son module, paramètre de chemin local, octets (D3-2, A3L-8).
   */
  uncapturedReason(method: string, params: unknown): UncapturedReason | null {
    if (matchesMethodPattern(method, STATION_METHOD_PATTERNS)) return 'station';
    if (matchesMethodPattern(method, this.declaredUncaptured)) return 'declared';
    if (localPathKeys(params).length > 0) return 'local-path';
    if (containsBinary(params)) return 'binary';
    return null;
  }

  /**
   * Contrôles d'accès appelés avant chaque gestionnaire, après la validation des paramètres (point d'application des
   * permissions, décision R-21 ; chantier K). Tous doivent accepter ; le premier refus (erreur levée) est rendu tel
   * quel. Une erreur inattendue d'un contrôle refuse l'appel (`INTERNAL`) : jamais d'accès par défaut sur une panne.
   */
  setGuards(guards: ApiGuard[]): void {
    this.guards = [...guards];
  }

  /**
   * Filtres des résultats selon les droits (demande K-4), appelés dans l'ordre après chaque gestionnaire réussi. Un
   * refus (`PosError`) est rendu tel quel ; toute autre erreur refuse l'appel (`INTERNAL`) : jamais de résultat non
   * filtré sur une panne.
   */
  setResultFilters(filters: ApiResultFilter[]): void {
    this.resultFilters = [...filters];
  }

  register(table: HandlerTable, opts: { override?: boolean } = {}): void {
    for (const [method, fn] of Object.entries(table)) {
      if (!API_PARAM_SCHEMAS[method]) throw new Error(`Méthode ${method} absente du contrat d’API.`);
      if (this.handlers.has(method) && !opts.override) throw new Error(`Gestionnaire déjà enregistré : ${method}`);
      this.handlers.set(method, fn);
    }
  }

  methods(): string[] {
    return [...this.handlers.keys()].sort();
  }

  invoke(method: string, rawParams: unknown): Promise<ApiResponse> {
    return this.dispatch(method, rawParams, null);
  }

  /**
   * Rejoue une opération captée (réservé au module `sync` par `ModuleContext.capture`) : nouvelle opération (jamais
   * imbriquée dans l'appel qui rejoue), auteur = compte de l'opération, identifiants imposés ; mêmes validation,
   * contrôles d'accès et gestionnaire qu'un appel direct.
   */
  replay(op: ReplayRequest): Promise<ApiResponse> {
    return this.dispatch(op.method, op.params, op);
  }

  private async dispatch(method: string, rawParams: unknown, replay: ReplayRequest | null): Promise<ApiResponse> {
    const schema = API_PARAM_SCHEMAS[method];
    const handler = this.handlers.get(method);
    if (!schema || !handler) {
      return { ok: false, error: { code: 'UNSUPPORTED', message: `Opération inconnue : ${method}.` } };
    }
    const parsed = schema.safeParse(rawParams);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'Paramètres invalides.',
          details: parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
        },
      };
    }
    const parent = replay ? undefined : currentCall();
    let frame: CallFrame;
    if (parent?.operation) {
      frame = { method, depth: parent.depth + 1, operation: parent.operation, service: parent.service };
    } else {
      const uncaptured = this.uncapturedReason(method, parsed.data);
      if (replay && uncaptured) {
        return { ok: false, error: { code: 'VALIDATION', message: `Opération non rejouable (${uncaptured}) : ${method}.`, details: { operationId: replay.id } } };
      }
      const operation: OperationState = {
        id: replay?.id ?? newId(),
        method,
        params: parsed.data,
        uncaptured,
        createdIds: [],
        transactions: 0,
        replay: replay ? { actor: { id: replay.accountId, name: replay.accountName }, imposedIds: [...replay.createdIds], next: 0 } : null,
      };
      frame = { method, depth: 0, operation, service: parent?.service ?? null };
    }
    const response = await runInCall(frame, () => this.execute(method, parsed.data, handler));
    if (frame.depth > 0 || !frame.operation) return response;
    const op = frame.operation;
    let result = response;
    if (response.ok && op.replay && op.replay.next < op.replay.imposedIds.length) {
      result = {
        ok: false,
        error: {
          code: 'CONFLICT',
          message: 'Rejeu divergent : l’opération a créé moins d’entités que l’original.',
          details: { operationId: op.id, imposed: op.replay.imposedIds.length, used: op.replay.next, transactions: op.transactions },
        },
      };
    }
    if (op.transactions > 0 && this.operationEnd) {
      try {
        this.operationEnd(op, result.ok);
      } catch (e) {
        console.error(`[api] fin d'opération ${method}`, e);
      }
    }
    return result;
  }

  private async execute(method: string, params: unknown, handler: HandlerFn): Promise<ApiResponse> {
    for (const guard of this.guards) {
      try {
        await guard({ method, params });
      } catch (e) {
        // Refus explicite (PosError) rendu tel quel ; toute autre erreur d'un contrôle est une panne : INTERNAL, refus.
        if (PosError.is(e)) return { ok: false, error: e.toData() };
        console.error(`[api] contrôle d'accès ${method}`, e);
        return { ok: false, error: { code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.', details: { message: e instanceof Error ? e.message : String(e) } } };
      }
    }
    let data: unknown;
    try {
      data = await (handler as (p: unknown) => unknown)(params);
    } catch (e) {
      const error = toErrorData(e);
      if (error.code === 'INTERNAL') console.error(`[api] ${method}`, e);
      return { ok: false, error };
    }
    for (const filter of this.resultFilters) {
      try {
        data = await filter({ method, params }, data);
      } catch (e) {
        if (PosError.is(e)) return { ok: false, error: e.toData() };
        console.error(`[api] filtrage des droits ${method}`, e);
        return { ok: false, error: { code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.', details: { message: e instanceof Error ? e.message : String(e) } } };
      }
    }
    return { ok: true, data: data === undefined ? null : data };
  }
}
