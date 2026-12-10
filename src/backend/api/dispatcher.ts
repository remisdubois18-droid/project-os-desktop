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
import type { InvokeOptions } from '../../core/contracts/bridge';
import {
  REPLAY_ONLY_METHODS,
  SECRET_METHOD_PATTERNS,
  STATION_METHOD_PATTERNS,
  containsBinary,
  localPathKeys,
  matchesMethodPattern,
  secretKeys,
  type UncapturedReason,
} from '../../core/contracts/capture';
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import { newId } from '../../core/domain/ids';
import { rowScopeSchema } from '../../core/sync';
import { REPLAY_SOURCES, type ApiGuard, type ApiResultFilter, type HandlerFn, type HandlerTable, type ReplayRequest } from '../modules/types';
import { currentCall, runInCall, type CallFrame, type OperationState } from '../workspace/call-context';
import { logTech, sanitizeTechEvent } from '../app/tech-log';
import { internalErrorData, toErrorData } from '../util/errors';

/**
 * Traduction d'une erreur pour la frontière de l'API : `util/errors.ts` (partagée avec les modules qui doivent compléter
 * un message sans masquer la traduction, relecture croisée du 2026-10-16).
 */
export { toErrorData };

/**
 * Clés qu'une méthode peut AJOUTER à ses propres paramètres journalisés (`journalUnder(<même méthode>, …)`), liste
 * fermée : `projects.create` porte la version de méthode résolue par le poste d'origine (CORR-VERSION-PROJET) ;
 * `methods.createDraft` porte l'identité (`methodUid`) tirée par le poste d'origine (SM-11, D-173), pour que le rejeu la retrouve.
 */
const JOURNAL_ADDABLE_KEYS: Readonly<Record<string, readonly string[]>> = {
  'projects.create': ['methodVersion'],
  'methods.createDraft': ['methodUid'],
  // Mandat D-288, j4b (D-298, relance 1) : rôle tenu au moment du visa, calculé par le poste d'origine, porté tel quel par l'opération.
  'docReview.giveVisa': ['givenAs'],
  'docReview.inscribeVisa': ['givenAs'],
  'docReview.changeVisa': ['givenAs'],
  // Mandat D-288, jalons-suites (suite de j4a et j4b) : relevé d'une absence (titulaire, délégataires prévus), calculé par le poste d'origine.
  'phases.assignRole': ['absenceRecord'],
};

/** Égalité profonde de valeurs JSON (objets simples, tableaux, scalaires). */
/**
 * Journal technique du poste (SM-05, mission §47) : une ligne à chaque traduction en INTERNAL. Seuls la méthode (nom d'API) et
 * le code système éventuel passent : jamais les paramètres de l'appel ni le message de l'erreur d'origine.
 */
function logInternal(method: string, error: PosErrorData): void {
  const systemCode = (error.details as { systemCode?: unknown } | undefined)?.systemCode;
  logTech({ code: 'INTERNAL', method, ...(typeof systemCode === 'string' ? { systemCode } : {}) });
}

/**
 * Ligne de la sortie d'erreur du processus pour une erreur traduite en INTERNAL (COORD-FUITES-D268, relance 2, D14 ; règle des
 * fuites de D-267) : ce que porte le journal technique (`logInternal`), rien de plus — le contexte, la méthode, `INTERNAL` et le
 * code système éventuel. **Jamais** l'erreur d'origine : son message et sa pile peuvent citer un nom, un taux ou un chemin
 * (vu : « [api] resources.project Error: panne Marie Durand 450 »), et cette sortie peut être recopiée hors de l'application.
 */
function printInternal(label: string, error: PosErrorData): void {
  // Relance 4 (m4) : le code système passe par le filtre du journal technique (`sanitizeTechEvent` : forme d'un code, 41 caractères
  // au plus) — le `code` d'une erreur est une valeur libre, qui peut porter un nom, un chemin ou une phrase ; sinon il n'est pas écrit.
  const raw = (error.details as { systemCode?: unknown } | undefined)?.systemCode;
  const systemCode = typeof raw === 'string' ? sanitizeTechEvent({ code: 'INTERNAL', systemCode: raw })?.systemCode : undefined;
  console.error(`[api] ${label} : INTERNAL${typeof systemCode === 'string' ? ` (${systemCode})` : ''}`);
}

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Vrai si `next` reprend toutes les clés de `original` à l'identique et n'en ajoute que parmi `addable`. */
function onlyAddsKeys(original: unknown, next: unknown, addable: readonly string[]): boolean {
  if (typeof original !== 'object' || original === null || Array.isArray(original) || typeof next !== 'object' || next === null || Array.isArray(next)) return false;
  const before = original as Record<string, unknown>;
  const after = next as Record<string, unknown>;
  for (const key of Object.keys(before)) {
    if (!Object.prototype.hasOwnProperty.call(after, key) || !sameJson(before[key], after[key])) return false;
  }
  return Object.keys(after).every((key) => Object.prototype.hasOwnProperty.call(before, key) || addable.includes(key));
}

export class ApiDispatcher {
  private readonly handlers = new Map<string, HandlerFn>();
  private guards: ApiGuard[] = [];
  private resultFilters: ApiResultFilter[] = [];
  /** Module qui a enregistré chaque méthode (capture sur déclaration explicite, revue P31-2). */
  private readonly moduleOf = new Map<string, string>();
  private policy: { declaredModules: ReadonlySet<string>; uncaptured: readonly string[]; external: readonly string[] } = {
    declaredModules: new Set(),
    uncaptured: [],
    external: [],
  };
  private operationEnd: ((op: OperationState, ok: boolean, error: PosErrorData | null) => void) | null = null;

  /**
   * Règles de capture fournies par les modules (`BackendModule.replication`) : modules qui déclarent leur réplication
   * (seules leurs méthodes peuvent être captées), méthodes déclarées non captées, méthodes à effet externe.
   */
  setCapturePolicy(policy: { declaredModules: Iterable<string>; uncaptured: readonly string[]; external: readonly string[] }): void {
    this.policy = { declaredModules: new Set(policy.declaredModules), uncaptured: [...policy.uncaptured], external: [...policy.external] };
  }

  /** Fin d'une opération (appel de premier niveau), pour le crochet de capture (`CaptureHook.onCallEnd`). */
  setOperationEnd(fn: ((op: OperationState, ok: boolean, error: PosErrorData | null) => void) | null): void {
    this.operationEnd = fn;
  }

  /**
   * Raison pour laquelle un appel ne sera jamais capté ni rejoué (`null` : capturable), D3-2, A3L-8, revue P31-1 et
   * P31-2 : secret (paramètres jamais transmis), octets (idem), méthode du poste, chemin local, méthode déclarée non
   * captée ou à effet externe par son module, module sans déclaration de réplication.
   */
  uncapturedReason(method: string, params: unknown): UncapturedReason | null {
    if (matchesMethodPattern(method, SECRET_METHOD_PATTERNS) || secretKeys(params).length > 0) return 'secret';
    if (containsBinary(params)) return 'binary';
    if (matchesMethodPattern(method, STATION_METHOD_PATTERNS)) return 'station';
    if (localPathKeys(params).length > 0) return 'local-path';
    if (matchesMethodPattern(method, this.policy.uncaptured)) return 'declared';
    if (matchesMethodPattern(method, this.policy.external)) return 'external';
    const module = this.moduleOf.get(method);
    if (!module || !this.policy.declaredModules.has(module)) return 'undeclared';
    return null;
  }

  /**
   * « Journaliser sous » (`journalUnder`, REP-IMP) : substitue, pour le journal de synchronisation, la méthode et les
   * paramètres de l'opération. Garde-fous : jamais pendant un rejeu ni deux fois ; avant toute transaction de l'opération
   * (le journal est ouvert à la première) ; méthode **du même module** que l'appel de premier niveau, **capturable**
   * (`uncapturedReason` nul) et paramètres valides pour **son** schéma (les paramètres validés remplacent ceux de l'appel).
   * Aucun nom de module n'est codé ici.
   *
   * Branche « même méthode » (CORR-VERSION-PROJET) : la méthode déclarée peut être celle de l'appel, **à la seule condition**
   * de n'AJOUTER que des clés absentes et listées dans `JOURNAL_ADDABLE_KEYS` ; les autres clés sont reprises à l'identique
   * (comparaison profonde), les paramètres finaux repassent par le schéma, et tous les garde-fous ci-dessus restent. Les
   * contrôles d'accès ont jugé les paramètres d'origine : la clé ajoutée n'ouvre aucun droit.
   */
  private declareJournal(op: OperationState, method: string, params: unknown): void {
    const refuse = (message: string, details?: unknown): never => {
      throw new PosError('FORBIDDEN', message, details);
    };
    if (op.replay) refuse('Un rejeu ne se journalise pas sous un autre nom.');
    if (op.journaledAs) refuse('Cette opération est déjà journalisée sous un autre nom.');
    if (op.transactions > 0) refuse('La journalisation sous un autre nom doit être déclarée avant la première écriture.');
    const module = this.moduleOf.get(op.method);
    const addable = method === op.method ? JOURNAL_ADDABLE_KEYS[method] : undefined;
    if (!module || (method === op.method && !addable) || this.moduleOf.get(method) !== module) {
      refuse('Une opération ne peut être journalisée que sous une autre méthode du même module.');
    }
    // Opération déjà non captée (module non déclaré, secret…) : rien n'est journalisé, il n'y a rien à compléter.
    if (addable && op.uncaptured !== null) return;
    const schema = API_PARAM_SCHEMAS[method];
    if (!schema || !this.handlers.has(method)) refuse(`Méthode inconnue : ${method}.`);
    const parsed = schema!.safeParse(params);
    if (!parsed.success) {
      refuse('Paramètres invalides pour la méthode de journalisation.', parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })));
      return;
    }
    if (addable && !onlyAddsKeys(op.params, parsed.data, addable)) {
      refuse('Une opération ne peut être complétée que par les clés prévues pour sa méthode ; aucune autre valeur ne peut changer.');
    }
    const reason = this.uncapturedReason(method, parsed.data);
    if (reason) refuse(`La méthode de journalisation n’est pas capturable (${reason}).`);
    op.method = method;
    op.params = parsed.data;
    op.uncaptured = null;
    op.journaledAs = method;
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

  /** `module` : module qui fournit ces gestionnaires (capture sur déclaration explicite). */
  register(table: HandlerTable, opts: { override?: boolean; module?: string } = {}): void {
    for (const [method, fn] of Object.entries(table)) {
      if (!API_PARAM_SCHEMAS[method]) throw new Error(`Méthode ${method} absente du contrat d’API.`);
      if (this.handlers.has(method) && !opts.override) throw new Error(`Gestionnaire déjà enregistré : ${method}`);
      this.handlers.set(method, fn);
      if (opts.module) this.moduleOf.set(method, opts.module);
      else if (!opts.override) this.moduleOf.delete(method);
    }
  }

  methods(): string[] {
    return [...this.handlers.keys()].sort();
  }

  /** `options.expectedAccountId` : compte attendu par l'écran (U-16 (a)), remis aux contrôles d'accès de cet appel seulement. */
  invoke(method: string, rawParams: unknown, options?: InvokeOptions): Promise<ApiResponse> {
    return this.dispatch(method, rawParams, null, options?.expectedAccountId);
  }

  /**
   * Revalide l’accès après une attente, sans handler, filtre de résultat ni nouvelle opération.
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
        printInternal(`revalidation des droits ${method}`, internalErrorData(error, ''));
        throw new PosError('INTERNAL', 'Le contrôle des droits a échoué : l’opération est refusée.');
      }
    }
  }

  /**
   * Rejoue une opération captée (réservé au module `sync` par `ModuleContext.capture`) : nouvelle opération (jamais
   * imbriquée dans l'appel qui rejoue), auteur = compte de l'opération, identifiants imposés ; mêmes validation,
   * contrôles d'accès et gestionnaire qu'un appel direct. Auteur de l'historique distinct (EC-56) : seulement par
   * `actorId`/`actorName`, les droits restant ceux de `accountId`.
   */
  replay(op: ReplayRequest): Promise<ApiResponse> {
    if (op.at !== undefined && !(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(op.at) && !Number.isNaN(Date.parse(op.at)))) {
      return Promise.resolve({ ok: false, error: { code: 'VALIDATION', message: 'Heure d’origine invalide (ISO 8601 UTC attendu).', details: { operationId: op.id } } });
    }
    // Auteur distinct pour l'historique (EC-56) : refusé s'il est incomplet, blanc ou trop long, jamais ignoré en silence
    // (sinon l'historique nommerait le compte emprunté pour le contrôle d'accès, ce que le champ sert justement à
    // éviter). Bornes du fil de synchronisation (`src/core/sync/protocol.ts` : identifiant ≤ 64, nom ≤ 200) (EC56-5).
    const filled = (v: unknown, max: number) => typeof v === 'string' && v.trim() !== '' && v.length <= max;
    if ((op.actorId !== undefined || op.actorName !== undefined) && !(filled(op.actorId, 64) && filled(op.actorName, 200))) {
      return Promise.resolve({
        ok: false,
        error: {
          code: 'VALIDATION',
          message: 'Auteur de l’historique invalide : son identifiant (64 caractères au plus) et son nom (200 au plus) vont ensemble, en texte non blanc.',
          details: { operationId: op.id, fields: ['actorId', 'actorName'] },
        },
      });
    }
    // Source du rejeu (K14L-4) : valeur fermée, jamais ignorée en silence (un contrôle d'échéance en dépend).
    if (op.source !== undefined && !(REPLAY_SOURCES as readonly unknown[]).includes(op.source)) {
      return Promise.resolve({
        ok: false,
        error: { code: 'VALIDATION', message: 'Source du rejeu invalide (« point » ou « received » attendu).', details: { operationId: op.id, fields: ['source'] } },
      });
    }
    // Portée transmise par l'opération tirée (L3.3) : forme du fil (`rowScopeSchema`, bornée comme `scopes` de
    // `pulledOperationV2Schema`), jamais ignorée en silence — le court-circuit « le point fait foi » en dépend.
    if (op.scopes !== undefined && !(Array.isArray(op.scopes) && op.scopes.length <= 1000 && op.scopes.every((s) => rowScopeSchema.safeParse(s).success))) {
      return Promise.resolve({
        ok: false,
        error: { code: 'VALIDATION', message: 'Portée du rejeu invalide (tableau de portées de ligne attendu).', details: { operationId: op.id, fields: ['scopes'] } },
      });
    }
    return this.dispatch(op.method, op.params, op);
  }

  private async dispatch(method: string, rawParams: unknown, replay: ReplayRequest | null, expectedAccountId?: string | null): Promise<ApiResponse> {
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
    // Méthode interne de rejeu (REP-IMP, garde (iv)) : seul `dispatcher.replay` (module `sync`) l'atteint ; un appel de
    // l'écran ou d'un gestionnaire est refusé, avant tout contrôle d'accès ni gestionnaire.
    if (!replay && matchesMethodPattern(method, REPLAY_ONLY_METHODS)) {
      return {
        ok: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Cette méthode n’est appelée que par la synchronisation de l’équipe, jamais directement : utilisez le geste de l’écran concerné (aperçu, création ou import) et laissez l’équipe la reprendre.',
        },
      };
    }
    const parent = replay ? undefined : currentCall();
    const reason = this.uncapturedReason(method, parsed.data);
    let frame: CallFrame;
    if (parent?.operation && !parent.operation.ended) {
      // Un appel imbriqué hérite de la phase : lancé depuis un contrôle ou un filtre, il reste hors de l'opération
      // (écritures `outside-call`, aucun identifiant imposé ; revue de levée LP31-1).
      frame = { method, depth: parent.depth + 1, operation: parent.operation, service: parent.service, phase: parent.phase };
    } else {
      if (replay && reason) {
        return { ok: false, error: { code: 'VALIDATION', message: `Opération non rejouable (${reason}) : ${method}.`, details: { operationId: replay.id } } };
      }
      const operation: OperationState = {
        id: replay?.id ?? newId(),
        method,
        params: parsed.data,
        uncaptured: reason,
        createdIds: [],
        transactions: 0,
        // Rejeu : droits du compte auteur (`actor`) ; historique au nom de `actorId`/`actorName` s'ils sont fournis
        // (EC-56, validés par `replay()`). Un appel ordinaire n'a pas de rejeu : aucun auteur ne peut y être imposé.
        replay: replay
          ? {
              actor: { id: replay.accountId, name: replay.accountName },
              ...(replay.actorId !== undefined && replay.actorName !== undefined ? { historyActor: { id: replay.actorId, name: replay.actorName } } : {}),
              imposedIds: [...replay.createdIds],
              at: replay.at ?? null,
              source: replay.source ?? null,
              scopes: replay.scopes ? [...replay.scopes] : undefined,
              next: 0,
              diverged: false,
            }
          : null,
        ended: false,
        session: null,
        journaledAs: null,
        declareJournal: (target, targetParams) => this.declareJournal(operation, target, targetParams),
      };
      frame = { method, depth: 0, operation, service: parent?.service ?? null, phase: 'handler' };
    }
    const op = frame.operation!;
    const txBefore = op.transactions;
    // Compte attendu : seulement pour l'appel de premier niveau d'un écran (jamais au rejeu ni pour un appel imbriqué).
    const expected = !replay && frame.depth === 0 ? expectedAccountId : undefined;
    const response = await runInCall(frame, () => this.execute(method, parsed.data, handler, frame, expected));
    if (frame.depth > 0) {
      // Appel imbriqué non capturable (secret, poste, chemin local, externe…) : toute l'opération devient non
      // capturable ; une lecture d'un module non déclaré (aucune écriture) ne change rien (revue P31-2).
      if (frame.phase === 'handler' && reason && op.uncaptured === null && (reason !== 'undeclared' || op.transactions > txBefore)) op.uncaptured = reason;
      return response;
    }
    op.ended = true;
    let result = response;
    if (response.ok && op.replay && (op.replay.diverged || op.replay.next < op.replay.imposedIds.length)) {
      result = {
        ok: false,
        error: {
          code: 'CONFLICT',
          message: 'Rejeu divergent : l’opération n’a pas créé les mêmes entités que l’original.',
          details: { operationId: op.id, imposed: op.replay.imposedIds.length, used: op.replay.next, transactions: op.transactions },
        },
      };
    }
    if (op.transactions > 0 && this.operationEnd) {
      try {
        this.operationEnd(op, result.ok, result.ok ? null : result.error);
      } catch (e) {
        printInternal(`fin d'opération ${method}`, internalErrorData(e, ''));
      }
    }
    return result;
  }

  /**
   * Contrôles, gestionnaire, filtres. Les contrôles et les filtres s'exécutent en phase `control` : une écriture qu'ils
   * font (trace d'un refus) n'appartient pas à l'opération (revue P31-3) ; l'auteur reste celui de l'opération.
   */
  private async execute(method: string, params: unknown, handler: HandlerFn, frame: CallFrame, expectedAccountId?: string | null): Promise<ApiResponse> {
    const control: CallFrame = { ...frame, phase: 'control' };
    for (const guard of this.guards) {
      try {
        await runInCall(control, () => guard(expectedAccountId === undefined ? { method, params } : { method, params, expectedAccountId }));
      } catch (e) {
        // Refus explicite (PosError) rendu tel quel ; toute autre erreur d'un contrôle est une panne : INTERNAL, refus.
        if (PosError.is(e)) return { ok: false, error: e.toData() };
        printInternal(`contrôle d'accès ${method}`, internalErrorData(e, ''));
        logInternal(method, internalErrorData(e, ''));
        return { ok: false, error: internalErrorData(e, 'Le contrôle des droits a échoué : l’opération est refusée.') };
      }
    }
    let data: unknown;
    try {
      data = await (handler as (p: unknown) => unknown)(params);
    } catch (e) {
      const error = toErrorData(e);
      if (error.code === 'INTERNAL') {
        printInternal(method, error);
        logInternal(method, error);
      }
      return { ok: false, error };
    }
    for (const filter of this.resultFilters) {
      try {
        const current = data;
        data = await runInCall(control, () => filter({ method, params }, current));
      } catch (e) {
        if (PosError.is(e)) return { ok: false, error: e.toData() };
        printInternal(`filtrage des droits ${method}`, internalErrorData(e, ''));
        logInternal(method, internalErrorData(e, ''));
        return { ok: false, error: internalErrorData(e, 'Le contrôle des droits a échoué : l’opération est refusée.') };
      }
    }
    return { ok: true, data: data === undefined ? null : data };
  }
}
