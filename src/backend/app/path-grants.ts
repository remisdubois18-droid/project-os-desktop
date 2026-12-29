/**
 * Garde des chemins hors de l'espace reçus de l'écran (constat SEC-N11, D-425 ; règle dans `core/contracts/path-access.ts`).
 *
 * La partie locale note chaque chemin que le processus principal rend après une fenêtre du système (« Ouvrir »,
 * « Enregistrer sous », choix d'un dossier, confirmation d'un chemin tapé) : c'est un **accord** de durée limitée
 * (`PATH_GRANT_TTL_MS`, 2 heures après le choix ou le dernier appel accepté qui l'a utilisé, jamais plus de `PATH_GRANT_MAX_MS`,
 * 8 heures, après le choix). Avant un appel de l'écran à une méthode gardée, chaque chemin est jugé :
 * 1. dans l'espace ouvert ou dans son dossier des documents : accepté (les services y ont leurs propres contrôles) ;
 * 2. fichier qui est un lien symbolique : refusé (`VALIDATION`), même choisi ;
 * 3. chemin connu et légitime (destination de la sauvegarde programmée déjà réglée) ou racine d'essai : accepté ;
 * 4. couvert par un accord : accepté ; sinon refusé (`FORBIDDEN`, `details.reason = 'path_not_chosen'`).
 * Un accord d'écriture d'un fichier (« Enregistrer sous ») sert **une fois** : il est consommé par la première écriture
 * réussie ; le fichier écrit reste lisible le temps de l'accord (rangement d'un export comme document). Un dossier choisi
 * couvre ce qu'il contient le temps de l'accord, pour le seul geste annoncé à la fenêtre (`purpose`, SAP-03) et avec son
 * accès (lecture, ou lecture et écriture) ; sans geste annoncé, aucun accord ; un dossier d'espace, aucun accord de contenu ; un
 * dossier trop large (contient le dossier personnel, racine du disque du système, dossier du système), aucun accord. Un
 * dossier tapé puis autorisé (`shell.confirmPath`) couvre ce qu'il contient avec l'accès demandé, pour toute méthode.
 * Les chemins sont comparés sur le chemin réel (liens des dossiers résolus, `realPathOf`), à la casse près sous Windows.
 * Un chemin qui porte un segment `..` est refusé (`VALIDATION`) : `resolve` le replie sur le texte alors que le système
 * résout d'abord les liens, et la garde jugerait un autre fichier que celui ouvert.
 * Un chemin sur un autre disque ou un serveur n'est jamais touché ici : son chemin réel est demandé avant au programme à part
 * (`PathFacts`, D-490). Serveur muet : son texte seul sert, le temps qu'il réponde.
 * L'accord d'écriture d'un fichier est réservé dès qu'un appel l'utilise (deux appels simultanés n'écrivent pas deux fois),
 * puis rendu si l'appel échoue. Les accords sont oubliés quand l'espace ouvert change (`clear`).
 */
import { isAbsolute, posix, resolve, win32 } from 'node:path';
import type { ApiResponse } from '../../core/contracts/api';
import { CHOSEN_FILES_MAX } from '../../core/contracts/api/shell';
import { DIRECTORY_PURPOSES, guardedPathParams, WORKSPACE_LOCATION_PROBE, NETWORK_GUARDED_PATH_PARAMS, PATH_GRANT_MAX_MS, PATH_GRANT_TTL_MS, PATH_NOT_CHOSEN, type PathAccess, type PathNotChosenDetails } from '../../core/contracts/path-access';
import type { Whereabouts } from '../shared/chosen';
import { isSymbolicLinkPath, LINK_REFUSAL } from '../util/bounded-file';
import { isNetworkPath, realPathOf } from '../util/paths';
import { broadFolderOf } from '../util/system-folders';

/** Chemins relevés par le programme à part. `null` : leur serveur ne répond pas ; absent : le chemin est sur un disque du poste. */
export type PathFacts = ReadonlyMap<string, Whereabouts | null>;
const NO_FACTS: PathFacts = new Map();

interface Grant {
  scope: 'file' | 'dir';
  /** Texte du chemin choisi. */
  text: string;
  /** Choisi pendant que son serveur ne répondait pas : son chemin réel n'est pas connu, son texte sert seul. */
  unseen: boolean;
  read: boolean;
  write: boolean;
  /** Paramètres (`méthode.clé`) que l'accord permet ; absent : tous (SAP-03 : dossier choisi pour un geste précis). */
  uses?: readonly string[];
  /** Fin de l'accord s'il ne sert plus : 2 heures après le choix ou le dernier appel accepté qui l'a utilisé. */
  expiresAt: number;
  /** Fin de l'accord quels que soient ses usages : 8 heures après le choix (D-461). */
  hardExpiresAt: number;
}

/** Ce que la garde doit savoir de l'état de la partie locale au moment de l'appel. */
export interface PathGateContext {
  workspaceDir: string | null;
  documentsDir: string | null;
  /** Chemins déjà connus et légitimes pour ce paramètre (ex. destination de la sauvegarde programmée réglée). */
  known?: (method: string, key: string) => Promise<readonly string[]> | readonly string[];
}

export interface PathGrantsOptions {
  now?: () => number;
  platform?: NodeJS.Platform;
  ttlMs?: number;
  /** Plafond d'un accord après le choix (essais). */
  maxMs?: number;
  /** Racines d'essai (e2e sur les sources seulement, jamais en empaqueté) : tenues pour choisies. */
  freeRoots?: readonly string[] | null;
  /** Nombre d'accords gardés au plus (les plus anciens partent d'abord). */
  max?: number;
  /** Chemin d'un autre disque ou d'un serveur (D-490) : jamais touché d'ici, son texte seul le compare. */
  away?: (path: string) => boolean;
}

/** Chemin avec un segment `..` : refusé avant toute lecture. */
export const DOTDOT_REFUSAL =
  'Ce chemin contient « .. » : rien n’a été lu ni écrit. Choisissez le fichier ou le dossier avec le bouton prévu, ou écrivez son chemin complet sans « .. ».';
const hasDotDot = (path: string) => path.split(/[\\/]/).includes('..');

/** Chemin réseau non choisi passé à une méthode qui le toucherait (SAP-02) : refusé sans contacter le serveur. */
export const NETWORK_NOT_CHOSEN_MESSAGE =
  'Chemin réseau : rien n’a été lu sur ce serveur. Choisissez ce dossier avec « Parcourir… » plutôt que de le taper.';

export const PATH_NOT_CHOSEN_MESSAGE =
  'Ce chemin n’a pas été choisi dans une fenêtre du système pendant cette session : rien n’a été lu ni écrit. Choisissez-le avec le bouton prévu.';

const isFileAccess = (a: PathAccess) => a === 'read' || a === 'write';
const wantsWrite = (a: PathAccess) => a === 'write' || a === 'writeDir';

export class PathGrants {
  private readonly grants = new Map<string, Grant>();
  private readonly now: () => number;
  private readonly platform: NodeJS.Platform;
  private readonly ttl: number;
  private readonly maxMs: number;
  private readonly max: number;
  private readonly away: (path: string) => boolean;
  private readonly freeRoots: string[];
  /** Accords d'écriture d'un fichier réservés par un appel en cours (clé : l'objet des paramètres de l'appel). */
  private readonly reserved = new WeakMap<object, Grant[]>();
  /** Fichiers à écrire d'un appel accepté (forme comparable), consommés s'il réussit. */
  private readonly targets = new WeakMap<object, string[]>();

  constructor(opts: PathGrantsOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.platform = opts.platform ?? process.platform;
    this.ttl = opts.ttlMs ?? PATH_GRANT_TTL_MS;
    this.maxMs = opts.maxMs ?? PATH_GRANT_MAX_MS;
    this.max = opts.max ?? 500;
    this.away = opts.away ?? (() => false);
    this.freeRoots = (opts.freeRoots ?? []).filter((r) => isAbsolute(r)).map((r) => this.canon(r));
  }

  /**
   * Forme comparable d'un chemin : chemin réel, casse ignorée sous Windows. Un chemin réseau n'est pas touché (D-425) : sa
   * forme écrite, normalisée, sert à le comparer aux accords.
   */
  private canon(path: string, facts: PathFacts = NO_FACTS): string {
    if (isNetworkPath(path, this.platform) || facts.get(path) === null) return this.textOf(path);
    const real = facts.get(path)?.real ?? realPathOf(path);
    return this.platform === 'win32' ? real.toLowerCase() : real;
  }
  private textOf(path: string): string {
    return this.platform === 'win32' ? win32.normalize(path).toLowerCase() : resolve(path);
  }

  /** Chemin complet : absolu pour le système, ou chemin réseau Windows (absolu aussi sous Windows). */
  private absolute(path: string): boolean {
    return isAbsolute(path) || isNetworkPath(path, this.platform);
  }

  private within(dir: string, target: string): boolean {
    // Règles de chemin de la plate-forme jugée (Windows simulé dans les essais : chemins réseau comparés sur leur texte).
    const p = this.platform === 'win32' ? win32 : posix;
    const rel = p.relative(dir, target);
    return rel === '' || (!p.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${p.sep}`));
  }

  private add(path: string, chosen: Omit<Grant, 'text' | 'unseen' | 'expiresAt' | 'hardExpiresAt'>, facts: PathFacts): void {
    if (typeof path !== 'string' || path === '' || !this.absolute(path)) return;
    const key = this.canon(path, facts);
    const grant = { ...chosen, text: this.textOf(path), unseen: facts.get(path) === null };
    const now = this.now();
    for (const [k, g] of this.grants) if (!this.alive(g, now)) this.grants.delete(k);
    // Même dossier choisi pour un autre geste : les deux usages restent permis (le nouveau choix ne retire pas l'ancien).
    const before = this.grants.get(key);
    const merged =
      before && before.scope === 'dir' && grant.scope === 'dir'
        ? { scope: 'dir' as const, text: grant.text, unseen: grant.unseen, read: before.read || grant.read, write: before.write || grant.write, ...(before.uses && grant.uses ? { uses: [...new Set([...before.uses, ...grant.uses])] } : {}) }
        : grant;
    this.grants.delete(key);
    const hardExpiresAt = now + this.maxMs;
    this.grants.set(key, { ...merged, expiresAt: Math.min(now + this.ttl, hardExpiresAt), hardExpiresAt });
    while (this.grants.size > this.max) this.grants.delete(this.grants.keys().next().value!);
  }

  /**
   * Résultat d'une méthode du processus principal (fenêtre du système) : le chemin rendu devient un accord. Toute autre
   * méthode, une fenêtre annulée (`null`) ou une confirmation refusée ne changent rien.
   */
  noteChoice(method: string, params: unknown, result: unknown, facts: PathFacts = NO_FACTS): void {
    switch (method) {
      case 'shell.chooseFile':
        if (typeof result === 'string') this.add(result, { scope: 'file', read: true, write: false }, facts);
        return;
      case 'shell.chooseFiles': {
        // Chaque fichier choisi a son propre accord, en lecture seule.
        const paths = (result as { paths?: unknown } | null)?.paths;
        if (Array.isArray(paths)) for (const p of paths.slice(0, CHOSEN_FILES_MAX)) if (typeof p === 'string') this.add(p, { scope: 'file', read: true, write: false }, facts);
        return;
      }
      case 'shell.chooseSaveFile':
        if (typeof result === 'string') this.add(result, { scope: 'file', read: true, write: true }, facts);
        return;
      case 'shell.chooseSaveTarget': {
        const path = (result as { path?: unknown } | null)?.path;
        if (typeof path === 'string') this.add(path, { scope: 'file', read: true, write: true }, facts);
        return;
      }
      case 'shell.chooseDirectory': {
        // SAP-03 : l'accord suit le geste annoncé (`purpose`) ; sans geste, lecture du contenu seulement.
        if (typeof result !== 'string') return;
        // Dossier trop large (contient le dossier personnel, racine du disque du système, dossier du système) : aucun accord,
        // même rendu par la fenêtre (le processus principal le refuse déjà ; choix du propriétaire du 21/12/2026).
        try {
          if (broadFolderOf(result, { allowRoot: true, platform: this.platform, ...(facts.has(result) ? { real: facts.get(result)?.real ?? result } : {}) }) !== null) return;
        } catch {
          return;
        }
        const purpose = (params as { purpose?: unknown } | null)?.purpose;
        const known = typeof purpose === 'string' && Object.prototype.hasOwnProperty.call(DIRECTORY_PURPOSES, purpose) ? DIRECTORY_PURPOSES[purpose as keyof typeof DIRECTORY_PURPOSES] : null;
        // Sans geste annoncé (ou inconnu) : aucun accord ; chaque bouton « Parcourir… » de l'écran annonce le sien.
        if (!known) return;
        if (known.access !== null) this.add(result, { scope: 'dir', read: true, write: known.access === 'writeDir', uses: known.uses }, facts);
        else if (purpose === 'workspaceLocation') this.add(result, { scope: 'dir', read: true, write: false, uses: WORKSPACE_LOCATION_PROBE }, facts);
        return;
      }
      case 'shell.confirmPath': {
        const r = result as { confirmed?: unknown; path?: unknown } | null;
        const access = (params as { access?: unknown } | null)?.access;
        if (r?.confirmed !== true || typeof r.path !== 'string') return;
        if (access === 'read') this.add(r.path, { scope: 'file', read: true, write: false }, facts);
        else if (access === 'write') this.add(r.path, { scope: 'file', read: true, write: true }, facts);
        else if (access === 'readDir') this.add(r.path, { scope: 'dir', read: true, write: false }, facts);
        else if (access === 'writeDir') this.add(r.path, { scope: 'dir', read: true, write: true }, facts);
        return;
      }
      default:
        return;
    }
  }

  /** Oublie tous les accords (espace ouvert changé ou fermé). */
  clear(): void {
    this.grants.clear();
  }

  private alive(grant: Grant, now: number): boolean {
    return grant.expiresAt > now && grant.hardExpiresAt > now;
  }

  /**
   * Accord valide qui couvre `target` (forme comparable) pour cet accès, ou `null`. Ne le prolonge pas : la prolongation n'a
   * lieu que si tout l'appel est accepté (`check`).
   */
  private covering(path: string, target: string, access: PathAccess, use: string | null, facts: PathFacts = NO_FACTS): { key: string; grant: Grant } | null {
    const text = this.textOf(path);
    const silent = facts.get(path) === null;
    const now = this.now();
    const write = wantsWrite(access);
    for (const [key, grant] of this.grants) {
      if (!this.alive(grant, now)) continue;
      if (write ? !grant.write : !grant.read) continue;
      if (grant.uses && (use === null || !grant.uses.includes(use))) continue;
      const same = grant.scope === 'file' ? (a: string, b: string) => isFileAccess(access) && a === b : (a: string, b: string) => this.within(a, b);
      if (same(key, target) || ((grant.unseen || silent) && same(grant.text, text))) return { key, grant };
    }
    return null;
  }

  /**
   * Juge les chemins d'un appel de l'écran. Rend `null` (appel permis) ou la réponse de refus à rendre telle quelle ; ne lève
   * jamais. Une valeur qui n'est pas un texte est laissée à la validation du contrat. Synchrone sauf quand un chemin non
   * couvert doit être comparé aux chemins connus (`ctx.known`) : l'ordre des appels de l'écran est ainsi gardé.
   */
  check(method: string, params: unknown, ctx: PathGateContext, facts: PathFacts = NO_FACTS): ApiResponse | null | Promise<ApiResponse | null> {
    if (params === null || typeof params !== 'object' || Array.isArray(params)) return null;
    const pending: { key: string; path: string; access: PathAccess; target: string }[] = [];
    const taken: Grant[] = [];
    const used: Grant[] = [];
    const targets: string[] = [];
    const refuse = (response: ApiResponse): ApiResponse => {
      for (const g of taken) g.write = true;
      return response;
    };
    const accept = (): null => {
      if (taken.length > 0) this.reserved.set(params, taken);
      if (targets.length > 0) this.targets.set(params, targets);
      // Appel accepté : chaque accord qui l'a permis est prolongé (un fichier qu'on remplit ne se redemande pas, D-461), jamais
      // au-delà du plafond compté depuis le choix. Un appel refusé, même pour un autre paramètre, ne prolonge rien.
      const now = this.now();
      for (const g of used) g.expiresAt = Math.min(now + this.ttl, g.hardExpiresAt);
      return null;
    };
    // Paramètres hors de la garde dont un chemin réseau non choisi serait touché (SAP-02) : jugés sur leur seul texte.
    for (const key of Object.prototype.hasOwnProperty.call(NETWORK_GUARDED_PATH_PARAMS, method) ? NETWORK_GUARDED_PATH_PARAMS[method]! : []) {
      const path = (params as Record<string, unknown>)[key];
      if (typeof path !== 'string' || !isNetworkPath(path, this.platform)) continue;
      const target = this.canon(path);
      const inRoot = [ctx.workspaceDir, ctx.documentsDir].some((root) => root && isNetworkPath(root, this.platform) && this.within(this.canon(root), target));
      if (!hasDotDot(path) && (inRoot || this.covering(path, target, 'readDir', `${method}.${key}`))) continue;
      return refuse({ ok: false, error: { code: 'VALIDATION', message: NETWORK_NOT_CHOSEN_MESSAGE, details: { path, network: true } } });
    }
    for (const [key, access] of Object.entries(guardedPathParams(method))) {
      const path = (params as Record<string, unknown>)[key];
      if (typeof path !== 'string' || path === '') continue;
      try {
        const verdict = this.judge(method, key, path, access, ctx, taken, used, facts);
        if (access === 'write') targets.push(this.canon(path, facts));
        if (verdict === 'ok') continue;
        if (typeof verdict === 'string') pending.push({ key, path, access, target: verdict });
        else return refuse(verdict);
      } catch {
        return refuse(this.notChosen(key, path, access));
      }
    }
    if (pending.length === 0) return accept();
    const known = ctx.known;
    if (!known) return refuse(this.notChosen(pending[0]!.key, pending[0]!.path, pending[0]!.access));
    return (async () => {
      for (const p of pending) {
        try {
          const list = await known(method, p.key);
          if (list.some((k) => typeof k === 'string' && this.absolute(k) && (this.textOf(k) === this.textOf(p.path) || (!facts.has(p.path) && !this.away(k) && this.canon(k) === p.target)))) continue;
        } catch {
          /* chemins connus illisibles : refus ci-dessous */
        }
        return refuse(this.notChosen(p.key, p.path, p.access));
      }
      return accept();
    })();
  }

  /** `'ok'` : permis ; une réponse : refus ; sinon la forme comparable du chemin, à chercher parmi les chemins connus. */
  private judge(method: string, key: string, path: string, access: PathAccess, ctx: PathGateContext, taken: Grant[], used: Grant[], facts: PathFacts): 'ok' | ApiResponse | string {
    if (!this.absolute(path)) return this.notChosen(key, path, access);
    if (hasDotDot(path)) return { ok: false, error: { code: 'VALIDATION', message: DOTDOT_REFUSAL, details: { path, dotdot: true } } };
    const target = this.canon(path, facts);
    for (const root of [ctx.workspaceDir, ctx.documentsDir]) {
      if (!root) continue;
      if (this.within(this.canon(root, facts), target)) return 'ok';
      // Le serveur de l'un des deux se tait : leurs textes se comparent seuls.
      if ((facts.get(root) === null || facts.get(path) === null) && this.within(this.textOf(root), this.textOf(path))) return 'ok';
    }
    // Chemin réseau : rien n'est lu sur le serveur avant un accord (pas de recherche de lien).
    if (isFileAccess(access) && !isNetworkPath(path, this.platform) && (facts.has(path) ? facts.get(path)?.link === true : isSymbolicLinkPath(path))) {
      return { ok: false, error: { code: 'VALIDATION', message: LINK_REFUSAL(path), details: { path, link: true } } };
    }
    if (this.freeRoots.some((root) => this.within(root, target))) return 'ok';
    const cover = this.covering(path, target, access, `${method}.${key}`, facts);
    if (cover) {
      used.push(cover.grant);
      // Écriture d'un fichier : l'accord est réservé tout de suite (usage unique, même pour des appels simultanés).
      if (access === 'write' && cover.grant.scope === 'file') {
        cover.grant.write = false;
        taken.push(cover.grant);
      }
      return 'ok';
    }
    return target;
  }

  private notChosen(key: string, path: string, access: PathAccess): ApiResponse {
    const details: PathNotChosenDetails = { reason: PATH_NOT_CHOSEN, key, path, access };
    return { ok: false, error: { code: 'FORBIDDEN', message: PATH_NOT_CHOSEN_MESSAGE, details } };
  }

  /**
   * Après l'appel : réussi, chaque accord d'écriture d'un fichier qui a servi est consommé (usage unique) ; échoué, les
   * accords réservés par cet appel sont rendus.
   */
  settle(params: unknown, ok: boolean): void {
    if (params === null || typeof params !== 'object') return;
    const taken = this.reserved.get(params) ?? [];
    const targets = this.targets.get(params) ?? [];
    this.reserved.delete(params);
    this.targets.delete(params);
    if (!ok) {
      for (const g of taken) g.write = true;
      return;
    }
    for (const target of targets) {
      const grant = this.grants.get(target);
      if (grant?.scope === 'file') grant.write = false;
    }
  }
}
