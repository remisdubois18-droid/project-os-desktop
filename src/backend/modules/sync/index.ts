/**
 * Module backend « sync » — responsable : Chantier K — Collaboration (UC-42).
 * Migrations : identifiants `sync.NNNN_nom`. Méthodes d'API : `sync.*` (contrat : src/core/contracts/api/sync.ts).
 * Jeton du poste : coffre du poste `ctx.secrets` (clés `sync/<nom>`), lié à son adresse par `bindSecret`
 * (`src/core/providers/secret-binding.ts`, M) ; jamais dans l'espace. Client HTTP : `boundedFetch` (M).
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SyncApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { boundedFetch } from '../../../core/providers/transport';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, CapturePort, CaptureTransaction, Handlers, ModuleContext } from '../types';
import type { Migration } from '../../db/migrations';
import { restoreWithoutStationData } from './station';
import { checkPointEndpoint, HOSTING_PROFILES, plainLocalhostFetch, plainLocalhostTarget, SyncService, transportMessage } from './service';

export const syncMigrations: Migration[] = [
  {
    id: 'sync.0001_point',
    description: 'Point de synchronisation de l’équipe : adresse et profil d’hébergement (jamais le jeton, gardé dans le coffre du poste)',
    up(db) {
      db.exec(`
        CREATE TABLE sync_point (
          id TEXT PRIMARY KEY CHECK (id = 'point'),
          url TEXT NOT NULL,
          profile TEXT NOT NULL CHECK (profile IN ('poste', 'serveur-local', 'cloud')),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'sync.0002_journal',
    description: 'Journal des opérations de ce poste, opérations reçues et journal de l’autorité du point (tables propres au poste, jamais répliquées)',
    up(db) {
      db.exec(`
        CREATE TABLE sync_ops (
          local_seq INTEGER PRIMARY KEY AUTOINCREMENT,
          id TEXT NOT NULL UNIQUE,
          method TEXT NOT NULL,
          params TEXT,
          created_ids TEXT NOT NULL DEFAULT '[]',
          base_revs TEXT NOT NULL DEFAULT '{}',
          account_id TEXT NOT NULL,
          account_name TEXT NOT NULL,
          at TEXT NOT NULL,
          hlc TEXT,
          node TEXT,
          state TEXT NOT NULL CHECK (state IN ('open', 'pending', 'applied', 'refused', 'local', 'interrupted')),
          reason TEXT,
          transactions INTEGER NOT NULL DEFAULT 0,
          error TEXT,
          point_seq INTEGER,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX sync_ops_state ON sync_ops (state, local_seq);
        CREATE TABLE sync_received (
          id TEXT PRIMARY KEY,
          point_seq INTEGER NOT NULL,
          method TEXT NOT NULL,
          account_name TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('applied', 'failed', 'own')),
          error TEXT,
          received_at TEXT NOT NULL
        );
        CREATE TABLE sync_state (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE sync_authority_log (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          id TEXT NOT NULL UNIQUE,
          node TEXT NOT NULL,
          op TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('applied', 'refused')),
          code TEXT,
          message TEXT,
          received_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'sync.0003_references',
    description: 'Références lisibles attribuées par le point et écarts de références présentés (revue M3-K-1)',
    up(db) {
      db.exec(`
        ALTER TABLE sync_authority_log ADD COLUMN refs TEXT;
        CREATE TABLE sync_divergences (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          op_id TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          local_ref TEXT,
          point_ref TEXT NOT NULL,
          detected_at TEXT NOT NULL,
          UNIQUE (op_id, entity_id)
        );
      `);
    },
  },
  {
    id: 'sync.0004_origin_at',
    description: 'Heure d’origine d’une opération dont l’heure a été ramenée après correction de l’horloge (revue LK4-7)',
    up(db) {
      db.exec('ALTER TABLE sync_ops ADD COLUMN origin_at TEXT');
    },
  },
];

/**
 * Port de rejeu du module `sync` d'une application, pour l'autorité du point (`src/backend/sync-server/authority.ts`,
 * même responsable) : le point embarque le même backend et rejoue par le même dispatcher (ADR-K6, K-11 (a)).
 */
const capturePorts = new WeakMap<object, CapturePort>();
export function syncCapturePort(app: object): CapturePort | undefined {
  return capturePorts.get(app);
}

/**
 * Journal de l'autorité écrit **dans la transaction du rejeu** (revue M3-K-2) : l'autorité du point installe ici la
 * fonction appelée pour chaque transaction rejouée de son application (même responsable).
 */
const authorityJournals = new WeakMap<object, (tx: CaptureTransaction) => void>();
export function setAuthorityJournal(app: object, fn: ((tx: CaptureTransaction) => void) | null): void {
  if (fn) authorityJournals.set(app, fn);
  else authorityJournals.delete(app);
}

/** Taille maximale d'une archive de l'état du point reçue par `sync.join`. */
const SNAPSHOT_MAX_BYTES = 1024 * 1024 * 1024;

function createSyncHandlers(ctx: ModuleContext): Handlers<keyof SyncApi & string> {
  const serviceOf = (session: WorkspaceSession) =>
    session.service('sync', (s) => new SyncService(s, ctx.secrets, undefined, undefined, (op) => ctx.capture.replay(op), ctx.app.modules));
  const svc = () => serviceOf(ctx.requireSession());
  capturePorts.set(ctx.app, ctx.capture);
  // Crochet de capture (contrat P3-1) : journal des opérations d'un poste inscrit ; sans effet sinon.
  ctx.capture.setHook({
    onTransaction: (tx) => {
      if (tx.replayed) authorityJournals.get(ctx.app)?.(tx);
      serviceOf(tx.session).journalTransaction(tx);
    },
    onCallEnd: (end) => serviceOf(end.session).journalCallEnd(end),
  });
  return {
    'sync.status': () => svc().status(),
    'sync.profiles': () => HOSTING_PROFILES.map((p) => ({ ...p })),
    'sync.configure': (p) => {
      if (p.certificateSha256) throw new PosError('UNSUPPORTED', CERTIFICATE_PINNING_UNAVAILABLE);
      return svc().configure(p.url, p.profile);
    },
    'sync.forget': () => svc().forget(),
    'sync.setToken': (p) => svc().setToken(p.token),
    'sync.clearToken': () => svc().clearToken(),
    'sync.test': () => svc().test(),
    'sync.node': () => (ctx.app.currentSession ? svc().node() : { state: 'individual', node: null, since: null }),
    'sync.register': (p) => svc().register({ confirm: p?.confirm === true }),
    'sync.conflicts': (p) => svc().conflicts(p?.state ?? 'open', p?.limit ?? 200),
    'sync.resolveConflict': (p) => svc().resolveConflict(p.id, p.choice, p.values ?? {}),
    'sync.syncNow': (p) => svc().syncNow(p?.resend ?? []),
    'sync.journal': (p) => svc().journal(p?.limit),
    'sync.issueAccountToken': (p) => svc().issueAccountToken(p.accountId, p.bootstrapToken),
    'sync.revokeAccountToken': (p) => svc().revokeAccountToken(p.accountId, p.bootstrapToken),
    'sync.join': async (p) => {
      if (p.certificateSha256) throw new PosError('UNSUPPORTED', CERTIFICATE_PINNING_UNAVAILABLE);
      const check = checkPointEndpoint(p.url);
      if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems[0] ?? 'Adresse invalide.');
      const url = `${check.url}/v1/snapshot`;
      let res: Awaited<ReturnType<typeof boundedFetch>>;
      try {
        res = await boundedFetch(plainLocalhostTarget(url) ? plainLocalhostFetch : (fetch as never), { method: 'GET', url, headers: { authorization: `Bearer ${p.token}` } }, { timeoutMs: 300_000, maxBytes: SNAPSHOT_MAX_BYTES });
      } catch (e) {
        throw new PosError('UNSUPPORTED', transportMessage(e, [p.token]));
      }
      if (res.status !== 200) throw new PosError(res.status === 401 || res.status === 403 ? 'FORBIDDEN' : 'VALIDATION', `Le point refuse de fournir son état (HTTP ${res.status}).`);
      const seq = Number(res.headers.get('x-pos-sync-seq'));
      if (!Number.isInteger(seq) || seq < 0) throw new PosError('VALIDATION', 'Réponse du point illisible : numéro d’ordre absent.');
      // Revue M3-K-9 : le dossier cible est vérifié avant de fermer l'espace ouvert (une restauration impossible ne
      // laisse pas la personne sans espace).
      if (existsSync(p.directory) && readdirSync(p.directory).length > 0) {
        throw new PosError('VALIDATION', 'Le dossier choisi pour l’espace rejoint existe déjà et n’est pas vide : choisissez un dossier nouveau ou vide.');
      }
      const tmp = mkdtempSync(join(tmpdir(), 'pos-sync-join-'));
      const previous = ctx.app.currentSession?.info.directory ?? null;
      /** Espace précédent rouvert après un échec ; un échec de la réouverture est dit (revues LK5-2, LK6-4). */
      const reopen = async (e: unknown, where: string): Promise<never> => {
        let reopened = '';
        if (previous && !ctx.app.currentSession) {
          reopened = await ctx.app.call('workspace.open', { directory: previous }).then(
            () => ` L’espace ouvert auparavant a été rouvert.`,
            () => ` L’espace ouvert auparavant (${previous}) n’a pas pu être rouvert : ouvrez-le de nouveau.`,
          );
        }
        const err = PosError.is(e) ? e : new PosError('INTERNAL', 'Erreur interne inattendue.');
        throw new PosError(err.code, `${err.message}${where}${reopened}`, err.details);
      };
      try {
        const archive = join(tmp, 'etat-du-point.zip');
        writeFileSync(archive, res.body);
        if (ctx.app.currentSession) await ctx.app.call('workspace.close');
        // Données propres au poste (EC-52, K-12) : jamais reprises de l'état du point, quel que soit le module ; retrait
        // fait dans un dossier de préparation avant le renommage en `directory` (LK4-1).
        await restoreWithoutStationData(ctx.app, archive, p.directory, ctx.app.modules);
      } catch (e) {
        await reopen(e, '');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
      // Ouverture de l'espace rejoint : un échec rouvre aussi l'espace précédent et dit où est l'espace rejoint (LK6-b1).
      let info: Awaited<ReturnType<typeof ctx.app.call<'workspace.open'>>>;
      try {
        info = await ctx.app.call('workspace.open', { directory: p.directory });
      } catch (e) {
        return reopen(e, ` L’espace rejoint a été créé dans ${p.directory} mais n’a pas pu être ouvert.`);
      }
      const s = svc();
      s.prepareJoined(seq);
      s.configure(p.url, p.profile);
      s.setToken(p.token);
      // Rejoindre est l'acte explicite : l'inscription est confirmée (LK4-3 : rejoindre de nouveau le même espace). Un
      // échec ici laisse l'espace rejoint ouvert, non inscrit : c'est dit (LK6-4).
      try {
        await s.register({ confirm: true });
      } catch (e) {
        const err = PosError.is(e) ? e : new PosError('INTERNAL', 'Erreur interne inattendue.');
        throw new PosError(err.code, `${err.message} L’espace rejoint a été créé et ouvert (${p.directory}) mais ce poste n’est pas inscrit : inscrivez-le depuis « Point de synchronisation ».`, err.details);
      }
      return { directory: p.directory, workspaceId: info.id, seq, node: s.node().node ?? '' };
    },
  };
}

/** Épinglage du certificat du point (C6 (d)) : contrat publié, fonction non livrée ; jamais ignoré en silence. */
const CERTIFICATE_PINNING_UNAVAILABLE = 'Épinglage du certificat du point pas encore disponible dans cette version : l’empreinte fournie ne peut pas être vérifiée, adresse non enregistrée.';

export const syncModule: BackendModule = {
  id: 'sync',
  migrations: syncMigrations,
  createHandlers: createSyncHandlers,
  onSessionOpen(session) {
    // Opération restée ouverte (poste arrêté pendant l'appel) : interrompue, jamais envoyée (revue P31-6).
    const s = new SyncService(session, { available: () => false, set: () => undefined, get: () => null, delete: () => false, keys: () => [] });
    s.markStopped();
    s.ensureCopy();
  },
  /**
   * Réplication (mission 3) : l'adresse du point est propre au poste (jamais captée ; `sync.*` sont des méthodes du
   * poste, D3-2).
   */
  replication: { stationTables: ['sync_point', 'sync_ops', 'sync_received', 'sync_state', 'sync_authority_log', 'sync_divergences'] },
};
