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

/**
 * Coffre applicatif verrouillé (CH-87) : une opération de secret rend `VALIDATION` avec
 * `details.vaultLocked`. Le geste installé par l'interface (`VaultGate`) invite à saisir le mot de
 * passe, déverrouille (`vault.unlock`) et rend vrai : l'appel est alors rejoué une fois — le
 * déverrouillage paresseux, sans repli en clair. Rend faux si l'utilisateur renonce.
 */
export type VaultUnlockHandler = () => Promise<boolean>;
let vaultUnlockHandler: VaultUnlockHandler | null = null;
export function onVaultUnlockRequest(handler: VaultUnlockHandler | null): void {
  vaultUnlockHandler = handler;
}

const isVaultLocked = (code: ErrorCode, details: unknown): boolean =>
  code === 'VALIDATION' && (details as { vaultLocked?: unknown } | undefined)?.vaultLocked === true;

/**
 * Compte sous lequel l'interface a lu ses droits (U-16 (a)) : appris de chaque réponse de `access.status`, envoyé avec
 * chaque appel hors des paramètres. `undefined` : mode individuel ou statut pas encore lu, aucun contrôle ; `null` :
 * mode équipe sans compte choisi. Un refus `CONFLICT` `account_changed` du backend demande de recharger l'écran.
 */
let expectedAccountId: string | null | undefined;

/** Réservé aux tests et à la sortie d'un espace : oublie le compte appris. */
export function resetExpectedAccount(): void {
  expectedAccountId = undefined;
}

export function isAccountChanged(e: unknown): boolean {
  return e instanceof ApiError && e.code === 'CONFLICT' && (e.details as { reason?: unknown } | undefined)?.reason === 'account_changed';
}

export async function call<M extends ApiMethod>(method: M, ...args: Args<M>): Promise<ApiResult<M>> {
  const r = await bridge().invoke(method, args[0], expectedAccountId === undefined ? undefined : { expectedAccountId });
  if (r.ok && method === 'access.status') {
    const status = r.data as { team?: unknown; currentAccount?: { id?: unknown } | null };
    expectedAccountId = status.team === true ? (typeof status.currentAccount?.id === 'string' ? status.currentAccount.id : null) : undefined;
  } else if (r.ok && (method === 'access.selectAccount' || method === 'access.leaveAccount')) {
    // Le compte vient de changer par ce geste : contrôle suspendu jusqu'à la relecture du statut.
    expectedAccountId = undefined;
  }
  if (!r.ok) {
    // Jamais pour les méthodes du coffre elles-mêmes (vault.unlock échouant ne doit pas se relancer).
    if (isVaultLocked(r.error.code, r.error.details) && vaultUnlockHandler && !method.startsWith('vault.')) {
      if (await vaultUnlockHandler()) return call(method, ...args);
    }
    throw new ApiError(r.error.code, r.error.message, r.error.details);
  }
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
