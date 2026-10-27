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
/**
 * Génération du compte appris : avancée à chaque changement connu du client (notification, choix, refus
 * `account_changed`). Une réponse d'`access.status` envoyée sous une génération antérieure n'est jamais apprise : elle
 * peut décrire le compte d'avant le changement.
 */
let accountGeneration = 0;

/** Réservé aux tests et à la sortie d'un espace : oublie le compte appris. */
export function resetExpectedAccount(): void {
  expectedAccountId = undefined;
  accountGeneration++;
}

/** Actions de l'historique qui changent le compte de ce poste ou le mode équipe : le compte appris est oublié. */
const ACCOUNT_CHANGING_ACTIONS = new Set(['access.account_selected', 'access.account_left', 'access.team_enabled', 'access.team_disabled']);
const observedNotices = new WeakSet<object>();

/**
 * Notification de changement reçue (avant tout écran, voir `onAppEvent`) : le backend émet la notification d'un choix
 * de compte **avant** la réponse de l'appel. Les écrans relisent aussitôt leurs données ; sans cette suspension, ils le
 * feraient sous l'ancien compte appris et la garde les refuserait (`account_changed`). Le compte courant modifié
 * (désactivé, supprimé) suspend aussi le contrôle : il sera réappris de la prochaine lecture du statut.
 */
function observeChanges(notices: AppEventMap['data.changed']): void {
  if (observedNotices.has(notices)) return;
  observedNotices.add(notices);
  if (notices.some((n) => ACCOUNT_CHANGING_ACTIONS.has(n.action) || (n.entityKind === 'access_account' && n.entityId === expectedAccountId))) {
    resetExpectedAccount();
  }
}

/** Écouteurs locaux de `data.changed` : relancés une fois après un refus `account_changed` (voir `call`). */
const changeListeners = new Set<(payload: AppEventMap['data.changed']) => void>();

/**
 * Refus `account_changed` : l'appel est parti sous un compte qui n'est plus celui du poste. Le compte appris est oublié
 * et les écrans relisent leurs données une fois (relecture du statut comprise) — l'erreur de l'appel refusé est rendue
 * telle quelle, jamais rejouée sous l'autre compte.
 */
function onAccountChanged(): void {
  // Déjà oublié (notification reçue, ou premier refus de la rafale) : la relecture est déjà demandée.
  if (expectedAccountId === undefined) return;
  resetExpectedAccount();
  const notices = [{ entityKind: 'access_account', entityId: '', projectId: null, action: 'access.account_changed' }] as AppEventMap['data.changed'];
  observedNotices.add(notices);
  setTimeout(() => {
    for (const listener of [...changeListeners]) listener(notices);
  }, 0);
}

export function isAccountChanged(e: unknown): boolean {
  return e instanceof ApiError && e.code === 'CONFLICT' && (e.details as { reason?: unknown } | undefined)?.reason === 'account_changed';
}

export async function call<M extends ApiMethod>(method: M, ...args: Args<M>): Promise<ApiResult<M>> {
  const generation = accountGeneration;
  const r = await bridge().invoke(method, args[0], expectedAccountId === undefined ? undefined : { expectedAccountId });
  if (r.ok && (method === 'access.status' || method === 'access.selectAccount' || method === 'access.leaveAccount' || method === 'access.claimAccount' || method === 'access.recoverAdministrator')) {
    // Le choix, l'abandon, la prise et la reprise (clé de récupération) d'un compte rendent le statut d'après le geste : appris comme une lecture du statut.
    if (method !== 'access.status') accountGeneration++;
    else if (generation !== accountGeneration) return r.data as ApiResult<M>; // statut d'avant un changement connu
    const status = r.data as { team?: unknown; currentAccount?: { id?: unknown } | null };
    expectedAccountId = status.team === true ? (typeof status.currentAccount?.id === 'string' ? status.currentAccount.id : null) : undefined;
  }
  if (!r.ok) {
    if (isAccountChanged(new ApiError(r.error.code, r.error.message, r.error.details))) onAccountChanged();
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
  if (event !== 'data.changed') return window.projectOs.on(event, listener);
  // `data.changed` : le client observe d'abord les notices (compte changé), avant l'écran qui s'abonne.
  const wrapped = ((payload: AppEventMap['data.changed']) => {
    observeChanges(payload);
    (listener as (p: AppEventMap['data.changed']) => void)(payload);
  }) as (payload: AppEventMap[E]) => void;
  const local = listener as (p: AppEventMap['data.changed']) => void;
  changeListeners.add(local);
  const off = window.projectOs.on(event, wrapped);
  return () => {
    changeListeners.delete(local);
    off();
  };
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
