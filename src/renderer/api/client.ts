/** Client typé de l'API interne, via le pont `window.projectOs` exposé par le preload. */
import type { ApiMethod, ApiResponse, ApiResult } from '../../core/contracts/api';
import type { CallArgs as Args, CallFn } from './atomic';
import type { AppEventMap, AppEventName, ProjectOsBridge } from '../../core/contracts/bridge';
import type { ErrorCode, Issue } from '../../core/contracts/errors';
import { pathNotChosenOf } from '../../core/contracts/path-access';
import { translateValidationMessage } from './issue-text';
import { asShownBeside, besideBridge } from './beside';
import { forgetSharedReads, throughSharedReads } from './shared-reads';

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
    return Array.isArray(this.details)
      ? (this.details as Issue[]).filter((i) => typeof i?.message === 'string').map((i) => ({ ...i, message: translateValidationMessage(i.message) }))
      : [];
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

/**
 * Aucun coffre sur le poste (US-045, D-340) : une opération qui doit garder un secret rend `details.vaultMissing`. Le geste
 * installé par l'interface (`VaultGate`) propose alors de créer le coffre — au moment où il sert, jamais d'avance — et rend
 * vrai si un coffre est prêt ensuite : l'appel est rejoué une fois. Rend faux si la personne renonce.
 */
export type VaultSetupHandler = () => Promise<boolean>;
let vaultSetupHandler: VaultSetupHandler | null = null;
export function onVaultSetupRequest(handler: VaultSetupHandler | null): void {
  vaultSetupHandler = handler;
}
/** Ouvre la création du coffre depuis un écran (bouton « Créer le coffre… ») ; vrai si un coffre est prêt ensuite. */
export function requestVaultSetup(): Promise<boolean> {
  return vaultSetupHandler ? vaultSetupHandler() : Promise.resolve(false);
}

/**
 * Projet donné (F3B, D-87 (2)) : une écriture chez celui qui a donné le projet est refusée par le service (`FORBIDDEN`,
 * `details.reason = 'lent_confirmation_required'`, `details.token`). Le geste installé par l'interface (`LentConfirmGate`)
 * montre la fenêtre et rend vrai (« Modifier quand même ») ou faux (« Ne rien modifier ») ; vrai : le client confirme
 * (`projectfile.confirmLentWrite`) puis **rejoue l'appel une seule fois** ; un second refus est rendu tel quel (jamais de boucle).
 * Les appels qui arrivent pendant qu'une fenêtre est ouverte pour le même projet attendent sa réponse (jamais une seconde
 * fenêtre). Jamais pour les méthodes `projectfile.*` (le relais lui-même).
 */
export interface LentRefusal {
  projectId: string;
  token: string;
  relayKind: 'lend' | 'transfer';
  counterpartName: string;
  since: string;
  until: string | null;
  overdueDays: number;
}
export interface LentConfirmRequest {
  refusal: LentRefusal;
  /** Contrôle qui avait le focus quand l'appel est parti : le focus lui revient à la fermeture (ou à un contrôle visible). */
  trigger: HTMLElement | null;
}
export type LentConfirmHandler = (request: LentConfirmRequest) => Promise<boolean>;
let lentConfirmHandler: LentConfirmHandler | null = null;
export function onLentConfirmRequest(handler: LentConfirmHandler | null): void {
  lentConfirmHandler = handler;
}
/** Réponse en cours par projet : un seul refus en attente à la fois, les autres appels attendent son résultat. */
const lentDecisions = new Map<string, Promise<boolean>>();

export const LENT_DECLINED_MESSAGE = 'Rien n’a été modifié.';
const LENT_REASON = 'lent_confirmation_required';

/** Le refus d'un projet donné, lu des détails d'une erreur ; `null` pour tout autre refus (et pour une écriture de fond : sans jeton). */
export function lentRefusalOf(code: ErrorCode, details: unknown): LentRefusal | null {
  const d = details as Partial<Record<keyof LentRefusal | 'reason', unknown>> | undefined;
  if (code !== 'FORBIDDEN' || !d || d.reason !== LENT_REASON) return null;
  if (typeof d.token !== 'string' || d.token === '' || typeof d.projectId !== 'string') return null;
  if (d.relayKind !== 'lend' && d.relayKind !== 'transfer') return null;
  return {
    projectId: d.projectId,
    token: d.token,
    relayKind: d.relayKind,
    counterpartName: typeof d.counterpartName === 'string' ? d.counterpartName : 'une autre personne',
    since: typeof d.since === 'string' ? d.since : '',
    until: typeof d.until === 'string' ? d.until : null,
    overdueDays: typeof d.overdueDays === 'number' ? d.overdueDays : 0,
  };
}

/** Réponse de la personne pour ce projet : une seule fenêtre à la fois, les gestes enchaînés attendent la même réponse. */
function askLent(refusal: LentRefusal, trigger: HTMLElement | null): Promise<boolean> {
  const handler = lentConfirmHandler;
  if (!handler) return Promise.resolve(false);
  const running = lentDecisions.get(refusal.projectId);
  if (running) return running;
  const decision = handler({ refusal, trigger }).finally(() => {
    if (lentDecisions.get(refusal.projectId) === decision) lentDecisions.delete(refusal.projectId);
  });
  lentDecisions.set(refusal.projectId, decision);
  return decision;
}

const isVaultLocked = (code: ErrorCode, details: unknown): boolean =>
  code === 'VALIDATION' && (details as { vaultLocked?: unknown } | undefined)?.vaultLocked === true;
const isVaultMissing = (details: unknown): boolean => (details as { vaultMissing?: unknown } | undefined)?.vaultMissing === true;


export async function call<M extends ApiMethod>(method: M, ...args: Args<M>): Promise<ApiResult<M>> {
  return callOnce(method, args, true);
}

/** Appel sans demande de confirmation d'un projet prêté : la personne est devant un autre logiciel (D-747). Le refus est rendu tel quel. */
export async function callQuietly<M extends ApiMethod>(method: M, ...args: Args<M>): Promise<ApiResult<M>> {
  return callOnce(method, args, false, undefined, false, 0);
}

export { atomicWhy, notSavedSentence, runAtomically, undoNotSavedSentence, type Atomic } from './atomic';

/** Appel typé injecté dans un geste en plusieurs appels : défini avec le lot (`atomic.ts`). */
export type { CallFn } from './atomic';

/**
 * Geste en plusieurs appels enregistré **en entier ou pas du tout** (audit du 2026-12-11, DATA-01, D-314) : ouvre un lot
 * (`batch.begin`), passe à `fn` un appel qui écrit dans ce lot, valide le lot si `fn` aboutit, l'annule sinon (erreur,
 * arrêt demandé). Pendant le lot, les autres appels de l'écran attendent ; l'application fermée en plein geste ne garde
 * rien. `fn` n'appelle que l'appel reçu, jamais `call` (qui attendrait la fin du lot).
 */
export async function withBatch<T>(fn: (call: CallFn) => Promise<T>, invoke: (method: string, params?: unknown, batch?: string) => Promise<unknown> = defaultBatchInvoke): Promise<T> {
  const { id } = (await invoke('batch.begin')) as { id: string };
  const inBatch = ((method: ApiMethod, ...args: unknown[]) => invoke(method, args[0], id)) as CallFn;
  let result: T;
  try {
    result = await fn(inBatch);
  } catch (e) {
    try {
      await invoke('batch.abort', { id });
    } catch {
      /* lot déjà annulé (délai, espace fermé) : rien n'a été gardé */
    }
    throw e;
  }
  await invoke('batch.commit', { id });
  return result;
}

const defaultBatchInvoke = (method: string, params?: unknown, batch?: string): Promise<unknown> =>
  callOnce(method as ApiMethod, [params] as never, true, batch);

/**
 * Témoin des appels de l'écran (FDP-04, D-465) : la mise à l'abri avant un verrouillage attend la fin des appels en cours et
 * reconnaît une saisie déjà enregistrée. Un seul témoin ; il ne change ni l'appel ni sa réponse.
 */
export interface CallWitness {
  /** `batch` : numéro du lot où l'appel écrit ; rien n'est gardé avant `batch.commit`. */
  started(method: string, params: unknown, batch?: string): void;
  ended(method: string, params: unknown, ok: boolean, batch?: string): void;
}
let witness: CallWitness | null = null;
export function watchCalls(next: CallWitness | null): void {
  witness = next;
}

async function watched(method: string, params: unknown, batch: string | undefined): Promise<ApiResponse> {
  const seen = witness;
  seen?.started(method, params, batch);
  let ok = false;
  try {
    const r = await bridge().invoke(method, params, batch === undefined ? undefined : { batch });
    ok = r.ok;
    return r;
  } finally {
    seen?.ended(method, params, ok, batch);
  }
}

/** Rien n'a été lu ni écrit : la personne n'a pas autorisé le chemin (`shell.confirmPath` répondu « Annuler »). */
export const PATH_DECLINED_MESSAGE = 'Rien n’a été lu ni écrit : cet emplacement n’a pas été autorisé.';

async function callOnce<M extends ApiMethod>(method: M, args: Args<M>, mayAskLent: boolean, batch?: string, mayAskVault = true, pathAsks = 3): Promise<ApiResult<M>> {
  const trigger = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const r = (await throughSharedReads(method, args[0], batch, () => watched(method, args[0], batch))) as Awaited<ReturnType<ProjectOsBridge['invoke']>>;
  if (!r.ok) {
    // Chemin hors de l'espace non choisi dans une fenêtre du système (SEC-N11, D-425) : le processus principal demande à la
    // personne de l'autoriser (chemin complet montré) ; autorisé, l'appel est rejoué ; au plus un rejeu par chemin de l'appel.
    const notChosen = pathAsks > 0 && !method.startsWith('shell.') ? pathNotChosenOf(r.error.code, r.error.details) : null;
    if (notChosen) {
      const asked = await bridge().invoke('shell.confirmPath', { path: notChosen.path, access: notChosen.access }, batch === undefined ? undefined : { batch });
      if (!asked.ok) throw new ApiError(asked.error.code, asked.error.message, asked.error.details);
      if ((asked.data as { confirmed?: unknown }).confirmed !== true) throw new ApiError('FORBIDDEN', PATH_DECLINED_MESSAGE, { reason: 'path_declined' });
      return callOnce(method, args, mayAskLent, batch, mayAskVault, pathAsks - 1);
    }
    // Jamais pour les méthodes du coffre elles-mêmes (vault.unlock échouant ne doit pas se relancer).
    if (isVaultLocked(r.error.code, r.error.details) && vaultUnlockHandler && !method.startsWith('vault.')) {
      if (await vaultUnlockHandler()) return callOnce(method, args, true, batch);
    }
    // Aucun coffre (US-045) : création proposée au moment où elle sert, puis un seul rejeu (le rejeu ne repropose pas).
    if (mayAskVault && isVaultMissing(r.error.details) && vaultSetupHandler && !method.startsWith('vault.')) {
      if (await vaultSetupHandler()) return callOnce(method, args, mayAskLent, batch, false);
    }
    // Projet donné (F3B) : jamais pour une méthode du relais, jamais en rejeu (pas de boucle), jamais sans fenêtre installée.
    const lent = mayAskLent && lentConfirmHandler && !method.startsWith('projectfile.') ? lentRefusalOf(r.error.code, r.error.details) : null;
    if (lent) {
      if (await askLent(lent, trigger)) {
        const confirmed = await bridge().invoke('projectfile.confirmLentWrite', { projectId: lent.projectId, token: lent.token }, batch === undefined ? undefined : { batch });
        if (confirmed.ok) return callOnce(method, args, false, batch);
        throw new ApiError(confirmed.error.code, confirmed.error.message, confirmed.error.details);
      }
      throw new ApiError('FORBIDDEN', LENT_DECLINED_MESSAGE, { reason: 'lent_declined' });
    }
    throw new ApiError(r.error.code, r.error.message, r.error.details);
  }
  const data = r.data as ApiResult<M>;
  return besideBridge() ? asShownBeside(method, data) : data;
}

/** Ponts où l'oubli des lectures partagées est inscrit. */
const warned = new WeakSet<ProjectOsBridge>();

export function onAppEvent<E extends AppEventName>(event: E, listener: (payload: AppEventMap[E]) => void): () => void {
  const b = window.projectOs;
  if (!b) return () => undefined;
  // Inscrit avant tout écran, donc prévenu avant lui : une relecture ne rejoint jamais une lecture partie avant le changement.
  if (event === 'data.changed' && !warned.has(b)) {
    warned.add(b);
    b.on('data.changed', forgetSharedReads);
    b.on('workspace.changed', forgetSharedReads);
  }
  return b.on(event, listener);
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
