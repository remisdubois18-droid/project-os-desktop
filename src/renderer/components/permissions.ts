/**
 * Droit d'appeler une méthode, lu **sans trace** juste avant un appel facultatif de l'interface (revue MC69-U-2) : en
 * espace d'équipe, un appel refusé est inscrit au Journal ; un écran ne doit donc pas appeler pour voir. Lecture par
 * `access.status` et `access.myPermissions`, toujours permises et sans écriture, refaite à chaque appel (le compte
 * courant peut changer entre deux affichages). Ce n'est pas une protection : le noyau contrôle chaque appel.
 *
 * Limite (MC71-UB-3) : l'aperçu des droits ne connaît que l'espace ou un projet. Une permission à règle, ou limitée à
 * un type ou à un objet, donne `partial` (« selon l'élément ») : l'écran ne l'affirme ni permise ni refusée ;
 * `callIfAllowed` s'abstient alors (prudence : aucun refus inscrit), au risque de ne pas montrer une information que
 * le noyau aurait servie.
 *
 * Limite du changement de compte (LIV-20261006-0735-U, MC84-U-3 ; REP-20261006-0845-U, U-16 (c)) : lire le droit puis
 * appeler n'est jamais atomique vu de l'interface. De la demande de changement de compte (`access.selectAccount`)
 * jusqu'à la réception de sa notification par l'écran, un appel lancé par l'écran s'exécute sous le nouveau compte et,
 * s'il lui est refusé, le refus est inscrit au Journal. La limite vaut pour `permissionFor`, `callIfAllowed` et
 * `readProjectRights`. Une garde dans le noyau (refus sans inscription par compte attendu) est proposée à K.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../core/contracts/api';
import { accountOfStatus, call, callFor, type AccountPin } from '../api/client';

/** `yes` : permise ; `no` : refusée ; `partial` : selon l'élément visé (permission à règle, type, objet). */
export type Permission = 'yes' | 'no' | 'partial';

/** Droit décidé et compte pour lequel il l'a été (D-116) : l'appel qui en découle passe par `callFor(account, …)`. */
export interface Decision {
  permission: Permission;
  account: AccountPin;
}

/**
 * Capacités de l'aperçu des droits (`access.myPermissions`, pour le projet donné, sinon pour l'espace) **du compte
 * attendu** (D-235) : l'aide unique de toute lecture « statut, puis aperçu, puis appel » de l'interface. `account` est
 * le compte que `access.status` a rendu dans la même lecture (`accountOfStatus`), celui qui épingle l'appel fait ensuite.
 *
 * `access.myPermissions` est exemptée de la garde par compte attendu (elle sert à relire le compte), donc l'épingler ne
 * la ferait pas refuser ; son aperçu nomme en revanche le compte pour lequel il a été calculé. Si ce compte n'est pas
 * le compte attendu, le compte du poste a changé entre les deux lectures : aucune capacité n'est rendue, donc aucun
 * droit, pas d'appel, et aucun refus inscrit pour un compte qui n'a rien tenté (sans cela, un changement de compte suivi
 * d'un retour faisait partir l'appel sous le premier compte avec le droit du second). Aucun appel de plus. Les vrais
 * refus restent inscrits : le noyau contrôle chaque appel.
 *
 * Contrôle strict : en équipe, un aperçu qui ne nomme pas son compte ne donne aucun droit (`account: null` nomme
 * « aucun compte choisi » et vaut pour le compte attendu `null`). Hors équipe (`account` vaut `undefined`) : aucun
 * compte à comparer, l'aperçu est rendu tel quel.
 */
export async function capabilitiesFor(account: AccountPin, projectId?: string | null): Promise<ApiResult<'access.myPermissions'>['capabilities']> {
  const mine = await call('access.myPermissions', projectId ? { projectId } : {});
  if (account === undefined) return mine.capabilities;
  const read = (mine as { account?: { id: string } | null }).account;
  return read !== undefined && (read?.id ?? null) === account ? mine.capabilities : [];
}

/**
 * Droit du compte courant pour `method` (pour le projet donné, sinon pour l'espace), avec le compte que `access.status` a
 * rendu dans cette même lecture (D-116). Un appel préparé sous ce compte, qui arrive après un changement de compte, est
 * refusé par le noyau sans rien lire ni écrire et sans inscription au Journal. Le droit est lu pour ce même compte
 * (`capabilitiesFor`, D-235) : l'aperçu d'un autre compte donne « non ».
 */
export async function decisionFor(method: string, projectId?: string | null): Promise<Decision> {
  const status = await call('access.status');
  const account = accountOfStatus(status);
  if (!status.team) return { permission: 'yes', account };
  const decision = (await capabilitiesFor(account, projectId)).find((c) => c.method === method)?.decision;
  if (decision === 'always' || decision === 'granted') return { permission: 'yes', account };
  if (decision === 'partial') return { permission: 'partial', account };
  return { permission: 'no', account };
}

/** Droit du compte courant pour `method` (pour le projet donné, sinon pour l'espace). */
export async function permissionFor(method: string, projectId?: string | null): Promise<Permission> {
  return (await decisionFor(method, projectId)).permission;
}

/** Vrai si le compte courant peut appeler `method` sans condition sur l'élément visé. */
export async function isAllowed(method: string, projectId?: string | null): Promise<boolean> {
  return (await permissionFor(method, projectId)) === 'yes';
}

/** Appelle `method` seulement si le droit est acquis ; sinon rend `null` sans appel (donc sans refus inscrit). */
export async function callIfAllowed<M extends ApiMethod>(method: M, params: ApiParams<M>, projectId?: string | null): Promise<ApiResult<M> | null> {
  const decision = await decisionFor(method, projectId);
  if (decision.permission !== 'yes') return null;
  return (callFor as (a: AccountPin, m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(decision.account, method, params);
}

/**
 * Lecture nécessaire à un écran dont l'aperçu des droits ne connaît pas la règle qui s'applique réellement
 * (copie invitée : le noyau la sert alors que `effectiveCapability` peut la dire « refusée » — le rôle ne couvre
 * qu'un type/objet ; voir `ProjectPage.baseRead`) : l'appel part si `known` est vrai, sinon passe par
 * `callIfAllowed` (abstention au lieu d'un refus inscrit quand le droit est partiel ou absent — MC69-U-2).
 */
export async function callOrIfAllowed<M extends ApiMethod>(known: boolean, method: M, params: ApiParams<M>, projectId?: string | null): Promise<ApiResult<M> | null> {
  if (known) return (call as (m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(method, params);
  return callIfAllowed(method, params, projectId);
}

/** Un chargement plus récent du même écran a commencé, ou l'écran a été quitté : celui-ci s'arrête sans autre appel. */
// Jamais affichée : un chargement n'est dépassé que si l'écran a relancé un chargement (nouvelle génération de
// `useQuery`, qui ignore le résultat de l'ancienne) ou a été démonté (plus rien n'est affiché) ; chaque chargeur n'a
// qu'un écran appelant (MC84-U-1).
export class SupersededLoadError extends Error {
  constructor() {
    super('Chargement remplacé par un plus récent.');
    this.name = 'SupersededLoadError';
  }
}

/**
 * Chargements d'un écran (LIV-20261006-0735-U) : `start()` rend une fonction vraie tant qu'aucun chargement plus
 * récent n'a commencé et que l'écran n'a pas appelé `cancel()` (démontage). Un changement de compte inscrit un
 * événement ; l'écran relit à sa notification, ce qui dépasse le chargement lancé sous l'ancien compte : celui-ci cesse
 * d'appeler le noyau. Contrôle local, sans aller-retour (mesuré : un contrôle du compte par `access.status` avant chaque
 * appel allonge le chargement et multiplie les refus au lieu de les éviter).
 */
export function loadGenerations(): { start(): () => boolean; cancel(): void } {
  let current = 0;
  return {
    start() {
      const g = ++current;
      return () => g === current;
    },
    cancel() {
      current++;
    },
  };
}

/** Droits du compte courant pour une liste de méthodes, projet par projet (voir `readProjectRights`). */
export interface ProjectRights {
  /** `copy` : lire les droits de la copie elle-même, sans hériter des permissions globales. */
  forProject(projectId: string, copy?: boolean): Promise<(method: string) => boolean>;
  /** Compte de la lecture de l'espace (D-116) : les appels décidés par ces droits passent par `callFor(account, …)`. */
  account: AccountPin;
  /** Juste avant chaque appel : lève `SupersededLoadError` si le chargement est dépassé ou l'écran quitté. */
  ensureCurrent(): void;
}

/**
 * Lecteur des droits du compte courant pour une même liste de méthodes, projet par projet (MC73-UB-7) : une lecture
 * de l'espace d'abord ; une méthode accordée pour l'espace entier (rôle de portée espace, sans condition) l'est dans
 * chaque projet, sans autre appel. `access.myPermissions` n'est relu par projet que si une méthode de la liste reste
 * à établir. Hors équipe : tout permis. Mêmes limites que `permissionFor` (`partial` traité comme refus). Réservé aux
 * méthodes dont la portée est le projet (pas `anyScope`). `ensureCurrent` arrête un chargement dépassé (`isLatest`).
 * Chaque aperçu est lu pour le compte de la lecture de l'espace (`capabilitiesFor`, D-235) : celui d'un autre compte ne
 * donne aucun droit.
 * Limite : voir l'en-tête (fenêtre entre la demande de changement de compte et sa notification).
 */
export async function readProjectRights(methods: readonly string[], isLatest: () => boolean = () => true): Promise<ProjectRights> {
  const ensureCurrent = () => {
    if (!isLatest()) throw new SupersededLoadError();
  };
  const status = await call('access.status');
  const account = accountOfStatus(status);
  const granted = (capabilities: ApiResult<'access.myPermissions'>['capabilities']) =>
    new Set(capabilities.filter((c) => methods.includes(c.method) && (c.decision === 'always' || c.decision === 'granted')).map((c) => c.method));
  const workspace = status.team ? granted(await capabilitiesFor(account)) : new Set(methods);
  return {
    forProject: async (projectId, copy = false) => {
      ensureCurrent();
      // Une copie ne reçoit jamais les droits globaux d'écriture ou de lecture hors de sa surface.
      if (!copy && methods.every((m) => workspace.has(m))) return (m) => workspace.has(m);
      const own = granted(await capabilitiesFor(account, projectId));
      return (m) => (!copy && workspace.has(m)) || own.has(m);
    },
    account,
    ensureCurrent,
  };
}

