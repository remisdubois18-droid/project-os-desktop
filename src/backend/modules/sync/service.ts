/**
 * Service du module « sync » (chantier K, mission 2, UC-42) : adresse et profil du point de synchronisation de
 * l'équipe (tables du module dans l'espace), jeton du poste (coffre du poste, lié à l'adresse), essai de connexion.
 * Rien n'est activé pour un espace individuel. Aucune donnée métier n'est envoyée ; le jeton n'est jamais écrit dans
 * l'espace, l'historique, la sauvegarde ou l'export.
 */
import { request as httpRequest } from 'node:http';
import { Readable } from 'node:stream';
import type { SyncHostingProfile, SyncHostingProfileFacts, SyncStatus, SyncTestResult } from '../../../core/contracts/api/sync';
import { PosError } from '../../../core/contracts/errors';
import { checkEndpoint, destinationLabel, isLoopbackHost, originOf } from '../../../core/providers/endpoint';
import { bindSecret, readBoundSecret, SECRET_OTHER_ADDRESS } from '../../../core/providers/secret-binding';
import { PROVIDER_STATUS_LABELS } from '../../../core/providers/status';
import { boundedFetch, scrubSecrets, TransportError } from '../../../core/providers/transport';
import { SYNC_PROTOCOL } from '../../../core/sync';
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
  ) {}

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
      status: 'designed',
      statusLabel: `${PROVIDER_STATUS_LABELS.designed} : aucune donnée n’est synchronisée dans cette version ; seul un essai de connexion est possible`,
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
}
