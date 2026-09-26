/** Client typé de l'API interne, via le pont `window.projectOs` exposé par le preload. */
import type { ApiMethod, ApiParams, ApiResult } from '../../core/contracts/api';
import type { AppEventMap, AppEventName, ProjectOsBridge } from '../../core/contracts/bridge';
import type { ErrorCode, Issue } from '../../core/contracts/errors';

declare global {
  interface Window {
    projectOs?: ProjectOsBridge;
  }
}

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }

  /** Problèmes de validation détaillés (champ → message). */
  get issues(): Issue[] {
    return Array.isArray(this.details) ? (this.details as Issue[]).filter((i) => typeof i?.message === 'string') : [];
  }

  /** Raisons d'un blocage de transition. */
  get reasons(): string[] {
    const r = (this.details as { reasons?: unknown } | undefined)?.reasons;
    return Array.isArray(r) ? r.map(String) : [];
  }
}

export function bridge(): ProjectOsBridge {
  const b = window.projectOs;
  if (!b) throw new ApiError('UNSUPPORTED', 'Cette interface doit être ouverte depuis l’application desktop Project OS.');
  return b;
}

export function hasBridge(): boolean {
  return !!window.projectOs;
}

type Args<M extends ApiMethod> = undefined extends ApiParams<M> ? [params?: ApiParams<M>] : [params: ApiParams<M>];

export async function call<M extends ApiMethod>(method: M, ...args: Args<M>): Promise<ApiResult<M>> {
  const r = await bridge().invoke(method, args[0]);
  if (!r.ok) throw new ApiError(r.error.code, r.error.message, r.error.details);
  return r.data as ApiResult<M>;
}

export function onAppEvent<E extends AppEventName>(event: E, listener: (payload: AppEventMap[E]) => void): () => void {
  if (!window.projectOs) return () => undefined;
  return window.projectOs.on(event, listener);
}

export function platform(): string {
  return window.projectOs?.platform ?? 'unknown';
}

export function joinPath(dir: string, name: string): string {
  const sep = platform() === 'win32' || dir.includes('\\') ? '\\' : '/';
  return dir.endsWith(sep) ? `${dir}${name}` : `${dir}${sep}${name}`;
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError('INTERNAL', e instanceof Error ? e.message : String(e));
}
