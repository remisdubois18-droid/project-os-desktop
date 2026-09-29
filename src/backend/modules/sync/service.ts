/**
 * Service du module « sync » (chantier K, mission 2, UC-42) : adresse et profil du point de synchronisation de
 * l'équipe (tables du module dans l'espace), jeton du poste (coffre du poste, lié à l'adresse), essai de connexion.
 * Rien n'est activé pour un espace individuel. Aucune donnée métier n'est envoyée ; le jeton n'est jamais écrit dans
 * l'espace, l'historique, la sauvegarde ou l'export.
 */
import { request as httpRequest } from 'node:http';
import { Readable } from 'node:stream';
import type { SyncHostingProfile, SyncHostingProfileFacts, SyncJournal, SyncJournalEntry, SyncNode, SyncRunResult, SyncStatus, SyncTestResult } from '../../../core/contracts/api/sync';
import type { ApiResponse } from '../../../core/contracts/api';
import { matchesMethodPattern, STATION_METHOD_PATTERNS } from '../../../core/contracts/capture';
import { PosError } from '../../../core/contracts/errors';
import { checkEndpoint, destinationLabel, originOf } from '../../../core/providers/endpoint';
import { bindSecret, readBoundSecret, SECRET_OTHER_ADDRESS } from '../../../core/providers/secret-binding';
import { PROVIDER_STATUS_LABELS } from '../../../core/providers/status';
import { boundedFetch, scrubSecrets, TransportError } from '../../../core/providers/transport';
import {
  baseRevsOf,
  finalState,
  formatHlc,
  initialHlc,
  JOURNAL_REASON_LABELS,
  JOURNAL_STATE_LABELS,
  parseHlc,
  pullResponseSchema,
  pushResponseSchema,
  receive,
  registerResponseSchema,
  SYNC_PROTOCOL,
  tick,
  tokenResponseSchema,
  type JournalReason,
  type JournalState,
  type SyncOperation,
} from '../../../core/sync';
import type { CaptureCallEnd, CaptureTransaction, ReplayRequest } from '../types';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';


/** Profils décrits par leurs faits (R-22 ; `COLLABORATION.md` §3.1) ; tous « conçus » dans cette version. */
export const HOSTING_PROFILES: SyncHostingProfileFacts[] = [
  {
    key: 'poste',
    label: 'Sur un poste de l’équipe',
    location: 'Les données restent sur ce poste et sur celui qui héberge le point.',
    operator: 'L’équipe (la personne qui héberge le point).',
    security: 'Le poste hôte doit rester allumé et protégé ; hors de ce poste, liaison HTTPS exigée.',
    retention: 'Selon les sauvegardes du poste hôte.',
    status: 'designed',
  },
  {
    key: 'serveur-local',
    label: 'Serveur du réseau local de l’équipe',
    location: 'Les données restent dans les locaux de l’équipe.',
    operator: 'L’équipe ou son service informatique.',
    security: 'Liaison HTTPS exigée ; accès limité au réseau de l’équipe selon sa configuration.',
    retention: 'Selon les sauvegardes du serveur.',
    status: 'designed',
  },
  {
    key: 'cloud',
    label: 'Hébergement en ligne choisi par l’équipe',
    location: 'Les données sont chez l’hébergeur choisi, dans le pays qu’il indique.',
    operator: 'L’hébergeur et l’exploitant choisis par l’équipe (aucun n’est imposé ni fourni par l’éditeur).',
    security: 'Liaison HTTPS exigée ; sécurité et accès selon l’hébergeur et l’exploitant.',
    retention: 'Selon le contrat et les sauvegardes de l’hébergeur.',
    status: 'designed',
  },
];

interface PointRow {
  url: string;
  profile: SyncHostingProfile;
  updated_at: string;
  updated_by: string;
}

type FetchFn = Parameters<typeof boundedFetch>[0];

export const POINT_HTTPS_REQUIRED = 'HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (http seulement vers localhost, 127.x.x.x ou [::1]).';

/**
 * Contrôle de l'adresse du point (M2-K-2, M2R1-K-2, M2R1-K-3) : règles communes de `checkEndpoint` (M, lecture seule),
 * puis http seulement vers « ce poste », avec un message propre au point. « Ce poste » = règle unique `isLoopbackHost`
 * de M (décision M2R2-K-5, registre) : `localhost`, `127.x.x.x`, `[::1]` ; jamais un nom `*.localhost`.
 */
export function checkPointEndpoint(url: string): ReturnType<typeof checkEndpoint> {
  const c = checkEndpoint(url, true);
  const problems = [...c.problems];
  if (c.url && c.insecure && !c.loopback) problems.push(POINT_HTTPS_REQUIRED);
  return { ...c, ok: problems.length === 0, problems };
}

/**
 * Liaison en clair vers le nom `localhost` (décision M2R2-K-2) : aucune résolution de nom, la connexion va à
 * `127.0.0.1` ; l'en-tête `Host` reste celui de l'adresse saisie. `null` si l'adresse n'est pas dans ce cas.
 */
export function plainLocalhostTarget(url: string): { host: string; port: number; path: string; hostHeader: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' || u.hostname.toLowerCase() !== 'localhost') return null;
  return { host: '127.0.0.1', port: u.port ? Number(u.port) : 80, path: `${u.pathname}${u.search}`, hostHeader: u.host };
}

/**
 * Requête en clair vers `localhost` par `127.0.0.1` (le `fetch` du poste ne permet pas de garder l'en-tête `Host`) ;
 * même forme que `fetch` pour que `boundedFetch` (M) borne l'échange (délai, taille, aucune redirection suivie).
 */
export const plainLocalhostFetch: FetchFn = (url, init) =>
  new Promise((resolve, reject) => {
    const t = plainLocalhostTarget(url);
    if (!t) {
      reject(new TypeError('Adresse hors du cas « localhost en clair ».'));
      return;
    }
    const req = httpRequest({ host: t.host, port: t.port, path: t.path, method: init.method, headers: { ...init.headers, host: t.hostHeader }, signal: init.signal }, (res) => {
      resolve({
        status: res.statusCode ?? 0,
        headers: {
          get: (name: string) => {
            const v = res.headers[name.toLowerCase()];
            return v === undefined ? null : Array.isArray(v) ? v.join(', ') : String(v);
          },
        },
        body: Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>,
      });
    });
    req.on('error', (e) => reject(Object.assign(new TypeError('fetch failed'), { cause: e })));
    if (init.body !== undefined) req.write(init.body);
    req.end();
  });

export class SyncService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly fetchFn: FetchFn = fetch as unknown as FetchFn,
    private readonly localhostFetch: FetchFn = plainLocalhostFetch,
    /** Rejeu d'une opération reçue (port `ctx.capture.replay`, réservé au module `sync`). */
    private readonly replay: ((op: ReplayRequest) => Promise<ApiResponse>) | null = null,
  ) {}

  /** Nœud de ce poste lu dans le coffre (cache par session, invalidé à chaque changement). */
  private nodeCache: SyncNode | null = null;
  private nodeCacheKey = '';

  private get nodeKey(): string {
    return `sync/node-${this.s.info.id}`;
  }

  /** Clé du jeton de ce poste pour cet espace (coffre du poste, vue `sync/…`). */
  private get secretKey(): string {
    return `sync/point-${this.s.info.id}`;
  }

  /** Espace d'équipe : lu dans les réglages du module `access` (même responsable) ; sinon rien n'est activé. */
  private isTeam(): boolean {
    try {
      return this.s.db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
    } catch {
      return false;
    }
  }

  private point(): PointRow | null {
    return this.s.db.get<PointRow>(`SELECT url, profile, updated_at, updated_by FROM sync_point WHERE id = 'point'`) ?? null;
  }

  private requireTeam(): void {
    if (!this.isTeam()) {
      throw new PosError('VALIDATION', 'Le point de synchronisation de l’équipe ne concerne qu’un espace d’équipe : rien n’est activé pour un espace individuel.');
    }
  }

  status(): SyncStatus {
    const team = this.isTeam();
    const p = this.point();
    let token: SyncStatus['token'] = 'absent';
    if (!this.secrets.available()) token = 'unavailable';
    else if (p) token = readBoundSecret(this.secrets.get(this.secretKey), originOf(p.url)).state;
    return {
      available: team,
      reason: team ? null : 'Espace individuel : rien n’est activé (aucun point de synchronisation ; passage en équipe dans « Membres et rôles »).',
      point: p
        ? {
            url: p.url,
            profile: p.profile,
            destination: destinationLabel(checkPointEndpoint(p.url)),
            updatedAt: p.updated_at,
            updatedBy: p.updated_by,
          }
        : null,
      token,
      node: this.node(),
      status: 'simulated',
      statusLabel: `${PROVIDER_STATUS_LABELS.simulated} : entités du noyau et droits de l’équipe (C3) ; conflits, créations concurrentes et fichiers non synchronisés (C4, C5)`,
    };
  }

  configure(url: string, profile: SyncHostingProfile): SyncStatus {
    this.requireTeam();
    // HTTPS toujours exigé hors de la boucle locale (M2-K-2, M2R1-K-2) : aucun accord « liaison non chiffrée ».
    const check = checkPointEndpoint(url);
    if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems[0] ?? 'Adresse invalide.', check.problems.map((message) => ({ path: 'url', message })));
    const before = this.point();
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO sync_point (id, url, profile, updated_at, updated_by) VALUES ('point', ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET url = excluded.url, profile = excluded.profile, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        check.url,
        profile,
        this.s.now(),
        this.s.actor.name,
      );
      this.s.record({
        projectId: null,
        entityKind: 'sync_point',
        entityId: 'point',
        action: 'sync.point_configured',
        changes: [
          { field: 'url', before: before?.url ?? null, after: check.url },
          { field: 'profile', before: before?.profile ?? null, after: profile },
        ],
        data: { summary: `Point de synchronisation de l’équipe : ${destinationLabel(check)} (profil « ${HOSTING_PROFILES.find((x) => x.key === profile)!.label} »)` },
      });
    });
    this.nodeCache = null;
    return this.status();
  }

  forget(): SyncStatus {
    const before = this.point();
    if (before) {
      this.s.tx(() => {
        this.s.db.run(`DELETE FROM sync_point WHERE id = 'point'`);
        this.s.record({ projectId: null, entityKind: 'sync_point', entityId: 'point', action: 'sync.point_forgotten', changes: [{ field: 'url', before: before.url, after: null }], data: { summary: 'Adresse du point de synchronisation oubliée' } });
      });
    }
    this.secrets.delete(this.secretKey);
    // Le nœud est effacé aussi (retour à « non inscrit ») ; la file d'envoi n'est jamais effacée (ADR-K6, K-11 (b)).
    this.secrets.delete(this.nodeKey);
    this.nodeCache = null;
    return this.status();
  }

  setToken(token: string): SyncStatus {
    this.requireTeam();
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Indiquez d’abord l’adresse du point : le jeton est lié à cette adresse.');
    const origin = originOf(p.url);
    if (!origin) throw new PosError('VALIDATION', 'Adresse du point illisible.');
    // Coffre du poste seulement (refus explicite si le poste ne sait pas chiffrer) ; l'historique ne dit rien du jeton.
    this.secrets.set(this.secretKey, bindSecret(token, origin));
    return this.status();
  }

  clearToken(): SyncStatus {
    this.secrets.delete(this.secretKey);
    return this.status();
  }

  /** Essai de connexion : protocole et heure du point, rien d'autre. Le jeton n'apparaît jamais dans un message. */
  async test(): Promise<SyncTestResult> {
    this.requireTeam();
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Aucune adresse de point configurée.');
    const check = checkPointEndpoint(p.url);
    if (!check.ok || !check.url) return { ok: false, message: check.problems.join(' '), protocol: null, clockOffsetMs: null };
    const bound = readBoundSecret(this.secrets.get(this.secretKey), originOf(check.url));
    if (bound.state === 'other-address') return { ok: false, message: SECRET_OTHER_ADDRESS, protocol: null, clockOffsetMs: null };
    if (bound.state === 'absent') return { ok: false, message: 'Aucun jeton sur ce poste pour ce point : saisissez-le.', protocol: null, clockOffsetMs: null };
    const scrub = (t: string) => scrubSecrets(t, [bound.secret]);
    const sentAt = Date.now();
    try {
      const target = `${check.url}/v1/health`;
      const via = plainLocalhostTarget(target) ? this.localhostFetch : this.fetchFn;
      const res = await boundedFetch(via, { method: 'GET', url: target, headers: { authorization: `Bearer ${bound.secret}`, accept: 'application/json' } }, { timeoutMs: 10_000, maxBytes: 16 * 1024 });
      if (res.status === 401 || res.status === 403) return { ok: false, message: 'Le point refuse ce jeton : vérifiez-le auprès de la personne qui l’administre.', protocol: null, clockOffsetMs: null };
      if (res.status === 429) return { ok: false, message: 'Trop d’essais refusés : le point bloque temporairement ce poste.', protocol: null, clockOffsetMs: null };
      if (res.status !== 200) return { ok: false, message: scrub(`Réponse inattendue du point (HTTP ${res.status}).`), protocol: null, clockOffsetMs: null };
      let body: { protocol?: unknown; time?: unknown };
      try {
        body = JSON.parse(new TextDecoder().decode(res.body)) as typeof body;
      } catch {
        return { ok: false, message: 'Réponse illisible : ce n’est pas un point de synchronisation Project OS.', protocol: null, clockOffsetMs: null };
      }
      if (body.protocol !== SYNC_PROTOCOL) return { ok: false, message: `Protocole inconnu : « ${scrub(String(body.protocol))} » (attendu : ${SYNC_PROTOCOL}).`, protocol: null, clockOffsetMs: null };
      const offset = typeof body.time === 'number' ? Math.round(body.time - (sentAt + Date.now()) / 2) : null;
      return { ok: true, message: `Point joint (${destinationLabel(check)}) ; protocole ${SYNC_PROTOCOL}. Aucune donnée n’est synchronisée dans cette version.`, protocol: SYNC_PROTOCOL, clockOffsetMs: offset };
    } catch (e) {
      const message = e instanceof TransportError ? e.message : 'Erreur de connexion.';
      return { ok: false, message: scrub(message), protocol: null, clockOffsetMs: null };
    }
  }

  /* ------------------------------------------------------------ Mission 3 : nœud, journal, réplication (C3) */

  /** Nœud de ce poste et état d'inscription (A3L-3) : lu dans le coffre seulement, jamais déduit de l'espace (A3L-2). */
  node(): SyncNode {
    // Cache valable pour un même état d'équipe et une même adresse (le coffre n'est relu qu'à leur changement).
    const key = `${this.isTeam()}|${this.point()?.url ?? ''}`;
    if (this.nodeCache && this.nodeCacheKey === key) return this.nodeCache;
    this.nodeCacheKey = key;
    const none = (state: SyncNode['state']): SyncNode => ({ state, node: null, since: null });
    let result: SyncNode;
    if (!this.isTeam()) result = none('individual');
    else if (!this.secrets.available()) result = none('unavailable');
    else {
      const p = this.point();
      let stored: string | null = null;
      let unreadable = false;
      try {
        stored = this.secrets.get(this.nodeKey);
      } catch {
        unreadable = true;
      }
      if (unreadable) result = none('unreadable');
      else if (!p) result = none('not-registered');
      else {
        const bound = readBoundSecret(stored, originOf(p.url));
        if (bound.state !== 'ok') result = none('not-registered');
        else {
          try {
            const v = JSON.parse(bound.secret) as { node?: unknown; since?: unknown };
            result = typeof v.node === 'string' ? { state: 'registered', node: v.node, since: typeof v.since === 'string' ? v.since : null } : none('unreadable');
          } catch {
            result = none('unreadable');
          }
        }
      }
    }
    this.nodeCache = result;
    return result;
  }

  private stateGet(key: string): string | null {
    return this.s.db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', key)?.value ?? null;
  }

  private stateSet(key: string, value: string): void {
    this.s.db.run('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
  }

  /** Horodatage logique suivant de ce poste (nœud du coffre). */
  private nextHlc(node: string): string {
    const raw = this.stateGet('hlc');
    let last = initialHlc(node);
    if (raw) {
      try {
        const h = parseHlc(raw);
        if (h.node === node) last = h;
        else last = { ...h, node };
      } catch {
        /* horodatage illisible : repart de l'état initial */
      }
    }
    const next = tick(last, Date.now());
    this.stateSet('hlc', formatHlc(next));
    return formatHlc(next);
  }

  /** Méthodes déclarées non captées qui ne concernent que ce poste : jamais présentées (choix du compte). */
  private static readonly SILENT_METHODS = new Set(['access.selectAccount', 'access.leaveAccount']);

  /**
   * Crochet de capture, transaction (contrat P3-1) : ouvre ou complète l'opération dans le journal, **dans la
   * transaction** (annulée avec elle). Seulement pour un poste inscrit ; jamais pour un rejeu ni hors d'un appel.
   * Identifiants du journal : ceux de l'opération (jamais `newEntityId`, consigne de la levée).
   */
  journalTransaction(tx: CaptureTransaction): void {
    if (tx.replayed || !tx.operationId || !tx.method) return;
    if (this.node().state !== 'registered') return;
    const row = this.s.db.get<{ created_ids: string; transactions: number }>('SELECT created_ids, transactions FROM sync_ops WHERE id = ?', tx.operationId);
    if (row) {
      const ids = [...(JSON.parse(row.created_ids) as string[]), ...tx.createdIds];
      this.s.db.run('UPDATE sync_ops SET created_ids = ?, transactions = ?, updated_at = ? WHERE id = ?', JSON.stringify(ids), row.transactions + 1, new Date().toISOString(), tx.operationId);
      return;
    }
    this.s.db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, state, transactions, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?)`,
      tx.operationId,
      tx.method,
      tx.params === null || tx.params === undefined ? null : JSON.stringify(tx.params),
      JSON.stringify(tx.createdIds),
      JSON.stringify(baseRevsOf(tx.params)),
      tx.actor.id,
      tx.actor.name,
      tx.at,
      new Date().toISOString(),
    );
  }

  /**
   * Crochet de capture, fin d'appel (hors de tout appel) : état final décidé sur la fin d'appel (raison finale, erreur ;
   * P31-6 : une transaction seulement ; appel interrompu gardé, jamais envoyé ni rejoué en silence).
   */
  journalCallEnd(end: CaptureCallEnd): void {
    if (end.replayed) return;
    const row = this.s.db.get<{ id: string }>('SELECT id FROM sync_ops WHERE id = ?', end.operationId);
    if (!row) return;
    const fs = finalState(end);
    const node = this.node();
    this.s.tx(() => {
      // Méthodes du poste (règle commune du contrat) : jamais présentées, même quand une autre raison les a classées
      // avant (un jeton en paramètre : « secret »).
      if (!fs || SyncService.SILENT_METHODS.has(end.method) || matchesMethodPattern(end.method, STATION_METHOD_PATTERNS)) {
        this.s.db.run('DELETE FROM sync_ops WHERE id = ?', end.operationId);
        return;
      }
      const hlc = fs.state === 'pending' && node.node ? this.nextHlc(node.node) : null;
      this.s.db.run(
        `UPDATE sync_ops SET state = ?, reason = ?, error = ?, created_ids = ?, base_revs = ?, account_id = ?, account_name = ?,
           transactions = ?, hlc = ?, node = ?, updated_at = ? WHERE id = ?`,
        fs.state,
        fs.reason,
        end.error ? JSON.stringify({ code: end.error.code, message: end.error.message }) : null,
        JSON.stringify(end.createdIds),
        JSON.stringify(baseRevsOf(end.params)),
        end.actor.id,
        end.actor.name,
        end.transactions,
        hlc,
        node.node,
        new Date().toISOString(),
        end.operationId,
      );
    });
  }

  /** À l'ouverture de l'espace : une opération restée ouverte (poste arrêté) est interrompue (revue P31-6). */
  markStopped(): void {
    try {
      this.s.db.run(`UPDATE sync_ops SET state = 'interrupted', reason = 'stopped', updated_at = ? WHERE state = 'open'`, new Date().toISOString());
    } catch {
      /* espace en lecture seule : rien à marquer */
    }
  }

  /** Requête au point (JSON ou octets), bornée ; jamais le jeton dans un message. */
  private async pointRequest(method: 'GET' | 'POST', path: string, token: string, body: unknown, limits = { timeoutMs: 30_000, maxBytes: 16 * 1024 * 1024 }) {
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Aucune adresse de point configurée.');
    const check = checkPointEndpoint(p.url);
    if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems.join(' '));
    const url = `${check.url}${path}`;
    const via = plainLocalhostTarget(url) ? this.localhostFetch : this.fetchFn;
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      return await boundedFetch(via, { method, url, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }, limits);
    } catch (e) {
      const message = e instanceof TransportError ? e.message : 'Erreur de connexion.';
      throw new PosError('UNSUPPORTED', `Point injoignable : ${scrubSecrets(message, [token])}`);
    }
  }

  private pointError(status: number, body: Uint8Array): PosError {
    let message = `Réponse du point (HTTP ${status}).`;
    try {
      const j = JSON.parse(new TextDecoder().decode(body)) as { message?: unknown };
      if (typeof j.message === 'string') message = j.message;
    } catch {
      /* corps illisible */
    }
    const code = status === 401 || status === 403 ? 'FORBIDDEN' : status === 409 ? 'CONFLICT' : status === 429 ? 'CONFLICT' : 'VALIDATION';
    return new PosError(code, message);
  }

  private tokenFor(): string {
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Aucune adresse de point configurée.');
    const bound = readBoundSecret(this.secrets.get(this.secretKey), originOf(p.url));
    if (bound.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    if (bound.state !== 'ok') throw new PosError('VALIDATION', 'Aucun jeton de compte sur ce poste pour ce point : saisissez-le.');
    return bound.secret;
  }

  /**
   * Inscription de ce poste (D3-1) : le point attribue le nœud, gardé dans le coffre du poste, lié à l'adresse. Permise
   * au poste d'origine (point vide) ou à un espace obtenu par `sync.join` (même numéro d'ordre), ou à un poste déjà
   * synchronisé (réinscription : nouveau nœud ; les opérations en attente de l'ancien nœud ne sont jamais renvoyées en
   * silence).
   */
  async register(): Promise<SyncStatus> {
    this.requireTeam();
    if (!this.secrets.available()) throw new PosError('UNSUPPORTED', 'Coffre du poste indisponible : le nœud de ce poste ne peut pas être gardé ; inscription impossible.');
    const token = this.tokenFor();
    const res = await this.pointRequest('POST', '/v1/register', token, {});
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    const r = registerResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body)));
    const lastSeq = this.stateGet('last_seq');
    if (lastSeq === null && r.seq > 0) {
      throw new PosError(
        'VALIDATION',
        `Le point a déjà reçu ${r.seq} opération(s) : cet espace ne correspond plus à son état. Rejoignez l’espace d’équipe depuis le point (« Rejoindre ») au lieu d’inscrire cet espace.`,
      );
    }
    const p = this.point()!;
    const since = new Date().toISOString();
    this.secrets.set(this.nodeKey, bindSecret(JSON.stringify({ node: r.node, since }), originOf(p.url)!));
    this.nodeCache = null;
    this.s.tx(() => {
      if (lastSeq === null) this.stateSet('last_seq', String(r.seq));
      this.stateSet('token_account', JSON.stringify({ id: r.accountId, name: r.accountName }));
      this.s.db.run(`UPDATE sync_ops SET state = 'local', reason = 'old-node', updated_at = ? WHERE state = 'pending' AND node IS NOT ? `, since, r.node);
    });
    return this.status();
  }

  /** Après une restauration par `sync.join` : tables propres au poste remises à zéro, numéro d'ordre de l'état reçu. */
  prepareJoined(seq: number): void {
    this.s.tx(() => {
      for (const t of ['sync_ops', 'sync_received', 'sync_state', 'sync_authority_log']) this.s.db.run(`DELETE FROM ${t}`);
      this.stateSet('last_seq', String(seq));
      this.stateSet('joined_seq', String(seq));
    });
  }

  /**
   * Synchronisation : envoie les opérations en attente de ce nœud (compte du jeton), puis reçoit et rejoue les
   * opérations du point sous leur compte auteur (revalidées par l'autorité). Idempotence (revue P31-10) : une
   * opération déjà appliquée n'est jamais rejouée ; un doublon reçu par le point est signalé, pas rejoué.
   */
  async syncNow(): Promise<SyncRunResult> {
    this.requireTeam();
    const node = this.node();
    if (node.state !== 'registered' || !node.node) {
      return { ok: false, message: node.state === 'unreadable' ? 'Coffre du poste illisible : le poste est traité comme non inscrit (file conservée, non envoyée). Réinscrivez ce poste.' : 'Poste non inscrit au point.', sent: 0, refused: 0, received: 0, receivedFailed: 0, lastSeq: null };
    }
    const token = this.tokenFor();
    const tokenAccount = JSON.parse(this.stateGet('token_account') ?? 'null') as { id: string; name: string } | null;
    let sent = 0;
    let refused = 0;
    let received = 0;
    let receivedFailed = 0;
    try {
      // 1. Envoi.
      const rows = this.s.db.all<OpRow>(`SELECT * FROM sync_ops WHERE state = 'pending' AND node = ? ORDER BY local_seq LIMIT 500`, node.node);
      const mine = rows.filter((r) => !tokenAccount || r.account_id === tokenAccount.id);
      if (mine.length) {
        const ops: SyncOperation[] = mine.map((r) => ({
          id: r.id,
          method: r.method,
          params: r.params === null ? null : JSON.parse(r.params),
          createdIds: JSON.parse(r.created_ids) as string[],
          baseRevs: JSON.parse(r.base_revs) as Record<string, number>,
          accountId: r.account_id,
          accountName: r.account_name,
          hlc: r.hlc ?? formatHlc(initialHlc(node.node!)),
          at: r.at,
          node: node.node!,
        }));
        const res = await this.pointRequest('POST', '/v1/ops', token, { node: node.node, ops });
        if (res.status !== 200) throw this.pointError(res.status, res.body);
        const out = pushResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body)));
        const now = new Date().toISOString();
        this.s.tx(() => {
          for (const r of out.results) {
            const op = mine.find((m) => m.id === r.id);
            if (!op) continue;
            if (r.status === 'applied' || (r.status === 'duplicate' && r.original === 'applied')) {
              sent += 1;
              this.s.db.run(`UPDATE sync_ops SET state = 'applied', point_seq = ?, error = NULL, updated_at = ? WHERE id = ?`, r.seq, now, r.id);
              if (r.seq !== null) {
                this.s.db.run(
                  `INSERT INTO sync_received (id, point_seq, method, account_name, outcome, received_at) VALUES (?, ?, ?, ?, 'own', ?) ON CONFLICT (id) DO NOTHING`,
                  r.id,
                  r.seq,
                  op.method,
                  op.account_name,
                  now,
                );
              }
            } else {
              refused += 1;
              const error = r.status === 'refused' ? { code: r.code, message: r.message } : { code: 'CONFLICT', message: 'Opération déjà refusée par le point.' };
              this.s.db.run(`UPDATE sync_ops SET state = 'refused', error = ?, updated_at = ? WHERE id = ?`, JSON.stringify(error), now, r.id);
            }
          }
        });
      }
      // 2. Réception.
      for (let guard = 0; guard < 1000; guard++) {
        const after = Number(this.stateGet('last_seq') ?? '0');
        const res = await this.pointRequest('GET', `/v1/ops?after=${after}`, token, undefined);
        if (res.status !== 200) throw this.pointError(res.status, res.body);
        const pull = pullResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body)));
        if (!pull.ops.length) break;
        for (const op of pull.ops) {
          const known = this.s.db.get<{ x: number }>('SELECT 1 AS x FROM sync_received WHERE id = ? UNION SELECT 1 FROM sync_ops WHERE id = ?', op.id, op.id);
          if (!known) {
            const r = this.replay
              ? await this.replay({ id: op.id, method: op.method, params: op.params, createdIds: op.createdIds, accountId: op.accountId, accountName: op.accountName, at: op.at })
              : ({ ok: false, error: { code: 'UNSUPPORTED', message: 'Rejeu indisponible.' } } as ApiResponse);
            const now = new Date().toISOString();
            this.s.tx(() => {
              this.s.db.run(
                `INSERT INTO sync_received (id, point_seq, method, account_name, outcome, error, received_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                op.id,
                op.seq,
                op.method,
                op.accountName,
                r.ok ? 'applied' : 'failed',
                r.ok ? null : JSON.stringify({ code: r.error.code, message: r.error.message }),
                now,
              );
            });
            if (r.ok) received += 1;
            else receivedFailed += 1;
          }
          this.s.tx(() => {
            this.stateSet('last_seq', String(op.seq));
            // Horodatage logique : l'heure du point avance celle de ce poste (ADR-K3).
            try {
              const last = parseHlc(this.stateGet('hlc') ?? formatHlc(initialHlc(node.node!)));
              this.stateSet('hlc', formatHlc(receive(last, parseHlc(op.hlc), Date.now())));
            } catch {
              /* horodatage distant illisible : l'horloge locale est gardée */
            }
          });
        }
        if (after >= pull.last) break;
      }
    } catch (e) {
      const message = PosError.is(e) ? e.message : 'Synchronisation interrompue.';
      return { ok: false, message, sent, refused, received, receivedFailed, lastSeq: Number(this.stateGet('last_seq') ?? '0') };
    }
    const pendingOther = this.s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)?.n ?? 0;
    const parts = [`${sent} opération(s) envoyée(s)`, `${refused} refusée(s) par le point`, `${received} reçue(s) et appliquée(s)`];
    if (receivedFailed) parts.push(`${receivedFailed} reçue(s) non appliquée(s) ici`);
    if (pendingOther) parts.push(`${pendingOther} en attente (autre compte ou ancien nœud)`);
    return { ok: true, message: `${parts.join(', ')}.`, sent, refused, received, receivedFailed, lastSeq: Number(this.stateGet('last_seq') ?? '0') };
  }

  /** Journal de ce poste, pour la présentation (« écrit localement, non synchronisé », refus, interruptions). */
  journal(limit = 200): SyncJournal {
    const counts = { open: 0, pending: 0, applied: 0, refused: 0, local: 0, interrupted: 0 } as SyncJournal['counts'];
    for (const r of this.s.db.all<{ state: JournalState; n: number }>('SELECT state, COUNT(*) AS n FROM sync_ops GROUP BY state')) counts[r.state] = r.n;
    const rows = this.s.db.all<OpRow>(`SELECT * FROM sync_ops WHERE state <> 'applied' ORDER BY local_seq DESC LIMIT ?`, limit);
    const entries: SyncJournalEntry[] = rows.map((r) => {
      const reason = r.reason as JournalReason;
      return {
        id: r.id,
        method: r.method,
        state: r.state,
        stateLabel: JOURNAL_STATE_LABELS[r.state],
        reason,
        reasonLabel: reason ? JOURNAL_REASON_LABELS[reason] : null,
        accountName: r.account_name,
        at: r.at,
        transactions: r.transactions,
        error: r.error ? (JSON.parse(r.error) as { code: string; message: string }) : null,
        pointSeq: r.point_seq,
      };
    });
    const failed = this.s.db
      .all<{ id: string; method: string; account_name: string; point_seq: number; error: string }>(`SELECT id, method, account_name, point_seq, error FROM sync_received WHERE outcome = 'failed' ORDER BY point_seq`)
      .map((r) => ({ id: r.id, method: r.method, accountName: r.account_name, pointSeq: r.point_seq, error: JSON.parse(r.error) as { code: string; message: string } }));
    const applied = this.s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_received WHERE outcome = 'applied'`)?.n ?? 0;
    const last = this.stateGet('last_seq');
    return { counts, entries, received: { applied, failed }, lastSeq: last === null ? null : Number(last) };
  }

  /** Jeton d'un compte émis par le point (jeton d'amorçage du premier administrateur, jamais conservé). */
  async issueAccountToken(accountId: string, bootstrapToken: string): Promise<{ accountId: string; accountName: string; token: string }> {
    this.requireTeam();
    const res = await this.pointRequest('POST', '/v1/tokens', bootstrapToken, { accountId });
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    return tokenResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body)));
  }

  async revokeAccountToken(accountId: string, bootstrapToken: string): Promise<{ accountId: string; revoked: boolean }> {
    this.requireTeam();
    const res = await this.pointRequest('POST', '/v1/tokens/revoke', bootstrapToken, { accountId });
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    return { accountId, revoked: true };
  }

}

interface OpRow {
  local_seq: number;
  id: string;
  method: string;
  params: string | null;
  created_ids: string;
  base_revs: string;
  account_id: string;
  account_name: string;
  at: string;
  hlc: string | null;
  node: string | null;
  state: JournalState;
  reason: string | null;
  transactions: number;
  error: string | null;
  point_seq: number | null;
}
