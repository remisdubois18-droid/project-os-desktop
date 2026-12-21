/**
 * Point d'entrée unique de l'API interne : valide les paramètres (frontière de confiance
 * avec l'interface), passe les contrôles d'accès, appelle le gestionnaire et convertit toute erreur en
 * `PosErrorData`.
 *
 * Chaque appel s'exécute dans un contexte (`call-context.ts`) ; un appel de premier niveau ouvre une **opération**
 * (identifiant, méthode, paramètres validés) que ses appels imbriqués partagent. La capture et le rejeu des opérations
 * entre postes sont retirés (V1 locale, D-313, D-428).
 */
import { API_PARAM_SCHEMAS, type ApiResponse } from '../../core/contracts/api';
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import { newId } from '../../core/domain/ids';
import type { ApiGuard, HandlerFn, HandlerTable } from '../modules/types';
import { currentCall, runInCall, type CallFrame, type OperationState } from '../workspace/call-context';
import { errorNameOf, logTech, sanitizeTechEvent, stackFramesOf } from '../app/tech-log';
import { internalErrorData, toErrorData } from '../util/errors';

/**
 * Traduction d'une erreur pour la frontière de l'API : `util/errors.ts` (partagée avec les modules qui doivent compléter
 * un message sans masquer la traduction, relecture croisée du 2026-10-16).
 */
export { toErrorData };

/**
 * Journal technique du poste (SM-05, mission §47) : une ligne à chaque traduction en INTERNAL. Passent la méthode (nom d'API), le
 * code système éventuel et, depuis l'audit du 21/12/2026 (RCD-05, FSE-13), la classe de l'erreur d'origine et les endroits du
 * code livré où elle est passée (`fichier:ligne`, `error-trace.ts`) : jamais les paramètres de l'appel ni le message de l'erreur.
 */
function logInternal(method: string, error: PosErrorData, original: unknown): void {
  const systemCode = (error.details as { systemCode?: unknown } | undefined)?.systemCode;
  logTech({ code: 'INTERNAL', method, ...(typeof systemCode === 'string' ? { systemCode } : {}), errorName: errorNameOf(original), frames: stackFramesOf(original) });
}

/**
 * Ligne de la sortie d'erreur du processus pour une erreur traduite en INTERNAL (COORD-FUITES-D268, relance 2, D14 ; règle des
 * fuites de D-267) : ce que porte le journal technique (`logInternal`), rien de plus — le contexte, la méthode, `INTERNAL` et le
 * code système éventuel. **Jamais** l'erreur d'origine : son message et sa pile peuvent citer un nom, un taux ou un chemin
 * (vu : « [api] resources.project Error: panne Marie Durand 450 »), et cette sortie peut être recopiée hors de l'application.
 */
function printInternal(label: string, error: PosErrorData, original: unknown): void {
  // Relance 4 (m4) : le code système passe par le filtre du journal technique (`sanitizeTechEvent` : forme d'un code, 41 caractères
  // au plus) — le `code` d'une erreur est une valeur libre, qui peut porter un nom, un chemin ou une phrase ; sinon il n'est pas écrit.
  // RCD-05 : la classe et le premier endroit du code passent par le même filtre (jamais le message ni un dossier).
  const raw = (error.details as { systemCode?: unknown } | undefined)?.systemCode;
  const row = sanitizeTechEvent({ code: 'INTERNAL', systemCode: typeof raw === 'string' ? raw : undefined, errorName: errorNameOf(original), frames: stackFramesOf(original) });
  const systemCode = row?.systemCode as string | undefined;
  const errorName = row?.errorName as string | undefined;
  const where = (row?.frames as string[] | undefined)?.[0];
  console.error(`[api] ${label} : INTERNAL${systemCode ? ` (${systemCode})` : ''}${errorName ? ` ${errorName}` : ''}${where ? ` à ${where}` : ''}`);
}

export class ApiDispatcher {
  private readonly handlers = new Map<string, HandlerFn>();
  private guards: ApiGuard[] = [];

  /**
   * Contrôles d'accès appelés avant chaque gestionnaire, après la validation des paramètres (point d'application des
   * permissions, décision R-21 ; chantier K). Tous doivent accepter ; le premier refus (erreur levée) est rendu tel
   * quel. Une erreur inattendue d'un contrôle refuse l'appel (`INTERNAL`) : jamais d'accès par défaut sur une panne.
   */
  setGuards(guards: ApiGuard[]): void {
    this.guards = [...guards];
  }

  register(table: HandlerTable, opts: { override?: boolean; module?: string } = {}): void {
    for (const [method, fn] of Object.entries(table)) {
      if (!API_PARAM_SCHEMAS[method]) throw new Error(`Méthode ${method} absente du contrat d’API.`);
      if (this.handlers.has(method) && !opts.override) throw new Error(`Gestionnaire déjà enregistré : ${method}`);
      this.handlers.set(method, fn);
    }
  }

  methods(): string[] {
    return [...this.handlers.keys()].sort();
  }

  /** Les options d'appel (lot atomique, D-314) sont traitées en amont par l'application (`BatchGate`). */
  invoke(method: string, rawParams: unknown): Promise<ApiResponse> {
    return this.dispatch(method, rawParams);
  }

  /**
   * Revalide l’accès après une attente, sans handler ni nouvelle opération.
   * Le demandeur garde la responsabilité de vérifier sa session et son acteur avant/après l’attente.
   */
  async checkAccess(method: string, rawParams: unknown): Promise<void> {
    const schema = API_PARAM_SCHEMAS[method];
    if (!schema || !this.handlers.has(method)) throw new PosError('NOT_FOUND', 'Méthode d’API inconnue.');
    const parsed = schema.safeParse(rawParams);
    if (!parsed.success) throw new PosError('VALIDATION', 'Paramètres invalides.',
      parsed.error.issues.map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message })));
    const parent = currentCall();
    const control = parent ? { ...parent, method, phase: 'control' as const } : undefined;
    for (const guard of this.guards) {
      try {
        const check = () => guard({ method, params: parsed.data });
        if (control) await runInCall(control, check);
        else await check();
      } catch (error) {
        if (PosError.is(error)) throw error;
        printInternal(`revalidation des droits ${method}`, internalErrorData(error, ''), error);
        throw new PosError('INTERNAL', 'Le contrôle des droits a échoué : l’opération est refusée.');
      }
    }
  }

  private async dispatch(method: string, rawParams: unknown): Promise<ApiResponse> {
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
    const parent = currentCall();
    let frame: CallFrame;
    if (parent?.operation && !parent.operation.ended) {
      // Un appel imbriqué hérite de la phase : lancé depuis un contrôle, il reste hors de l'opération (revue de levée LP31-1).
      frame = { method, depth: parent.depth + 1, operation: parent.operation, service: parent.service, phase: parent.phase };
    } else {
      const operation: OperationState = { id: newId(), method, params: parsed.data, ended: false };
      frame = { method, depth: 0, operation, service: parent?.service ?? null, phase: 'handler' };
    }
    const response = await runInCall(frame, () => this.execute(method, parsed.data, handler, frame));
    if (frame.depth === 0) frame.operation!.ended = true;
    return response;
  }

  /**
   * Contrôles puis gestionnaire. Les contrôles s'exécutent en phase `control` : une écriture qu'ils font (trace d'un
   * refus) n'appartient pas à l'opération (revue P31-3).
   */
  private async execute(method: string, params: unknown, handler: HandlerFn, frame: CallFrame): Promise<ApiResponse> {
    const control: CallFrame = { ...frame, phase: 'control' };
    for (const guard of this.guards) {
      try {
        await runInCall(control, () => guard({ method, params }));
      } catch (e) {
        // Refus explicite (PosError) rendu tel quel ; toute autre erreur d'un contrôle est une panne : INTERNAL, refus.
        if (PosError.is(e)) return { ok: false, error: e.toData() };
        printInternal(`contrôle d'accès ${method}`, internalErrorData(e, ''), e);
        logInternal(method, internalErrorData(e, ''), e);
        return { ok: false, error: internalErrorData(e, 'Le contrôle des droits a échoué : l’opération est refusée.') };
      }
    }
    let data: unknown;
    try {
      data = await (handler as (p: unknown) => unknown)(params);
    } catch (e) {
      const error = toErrorData(e);
      if (error.code === 'INTERNAL' || error.code === 'STORAGE') {
        printInternal(method, error, e);
        logInternal(method, error, e);
      }
      return { ok: false, error };
    }
    return { ok: true, data: data === undefined ? null : data };
  }
}
