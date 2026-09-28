/**
 * Point d'entrée unique de l'API interne : valide les paramètres (frontière de confiance
 * avec l'interface), passe les contrôles d'accès, appelle le gestionnaire et convertit toute erreur en
 * `PosErrorData`.
 */
import { API_PARAM_SCHEMAS, type ApiResponse } from '../../core/contracts/api';
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import type { ApiGuard, ApiResultFilter, HandlerFn, HandlerTable } from '../modules/types';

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

  async invoke(method: string, rawParams: unknown): Promise<ApiResponse> {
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
    for (const guard of this.guards) {
      try {
        await guard({ method, params: parsed.data });
      } catch (e) {
        // Refus explicite (PosError) rendu tel quel ; toute autre erreur d'un contrôle est une panne : INTERNAL, refus.
        if (PosError.is(e)) return { ok: false, error: e.toData() };
        console.error(`[api] contrôle d'accès ${method}`, e);
        return { ok: false, error: { code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.', details: { message: e instanceof Error ? e.message : String(e) } } };
      }
    }
    let data: unknown;
    try {
      data = await (handler as (p: unknown) => unknown)(parsed.data);
    } catch (e) {
      const error = toErrorData(e);
      if (error.code === 'INTERNAL') console.error(`[api] ${method}`, e);
      return { ok: false, error };
    }
    for (const filter of this.resultFilters) {
      try {
        data = await filter({ method, params: parsed.data }, data);
      } catch (e) {
        if (PosError.is(e)) return { ok: false, error: e.toData() };
        console.error(`[api] filtrage des droits ${method}`, e);
        return { ok: false, error: { code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.', details: { message: e instanceof Error ? e.message : String(e) } } };
      }
    }
    return { ok: true, data: data === undefined ? null : data };
  }
}
