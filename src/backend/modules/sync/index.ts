/**
 * Module backend « sync » — responsable : Chantier K — Collaboration (UC-42).
 * Migrations : identifiants `sync.NNNN_nom`. Méthodes d'API : `sync.*` (contrat : src/core/contracts/api/sync.ts).
 * Jeton du poste : coffre du poste `ctx.secrets` (clés `sync/<nom>`), lié à son adresse par `bindSecret`
 * (`src/core/providers/secret-binding.ts`, M) ; jamais dans l'espace. Client HTTP : `boundedFetch` (M).
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import type { SyncApi } from '../../../core/contracts/api';
import type { SyncConflict } from '../../../core/contracts/api/sync';
import { clearUnrecordedWrites, POS_PROTOCOL_HEADER, POS_REASON_HEADER, POS_REDUCED_HEADER, SYNC_PROTOCOL_V2, sameValue, type FieldChange } from '../../../core/sync';
import { PosError } from '../../../core/contracts/errors';
import { boundedFetch } from '../../../core/providers/transport';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, CapturePort, CaptureTransaction, Handlers, ModuleContext } from '../types';
import type { Migration } from '../../db/migrations';
import { restoreWithoutStationData, upgradeStationRangesForRealign } from './station';
import { REALIGN_PREPARED_KEY, recoverRealignResidues, realignWorkspace } from './realign';
import { stationCopiesPorts } from './copies';
import { ensureRecoveryTables, RECOVERY_DIR, RecoveryService } from './recovery';
import { checkPointEndpoint, enterableKeys, httpsFetch, passageCheck, HOSTING_PROFILES, isPinMismatch, PIN_MISMATCH_JOIN_MESSAGE, PIN_MISMATCH_MESSAGE, pinOf, pinnedFetch, plainLocalhostFetch, plainLocalhostTarget, stateLabelOf, SyncService, syncBusyResult, syncCycleRunning, syncRunningRefusal, LINK_CHANGES, transportMessage } from './service';
import { checkNewStationFolder } from '../../workspace/station-folder';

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
  {
    id: 'sync.0005_conflicts',
    description: 'Conflits de synchronisation (C4, ADR-K9) : changements de l’auteur par opération, conflits présentés et arbitrés',
    up(db) {
      db.exec(`
        ALTER TABLE sync_ops ADD COLUMN changes TEXT;
        ALTER TABLE sync_ops ADD COLUMN base_seq INTEGER;
        CREATE TABLE sync_conflicts (
          id TEXT PRIMARY KEY,
          op_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          message TEXT NOT NULL,
          entity_kind TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          project_id TEXT,
          fields TEXT NOT NULL,
          account_id TEXT,
          detected_at TEXT NOT NULL,
          state TEXT NOT NULL DEFAULT 'open',
          resolution TEXT,
          resolved_by TEXT,
          resolved_at TEXT,
          UNIQUE (op_id, kind, entity_id)
        );
      `);
    },
  },
  {
    id: 'sync.0006_conflict_memory',
    description: 'Journal du point : objets touchés par chaque opération appliquée et conflit mémorisé (revue MC10-K-1, MC10-K-3)',
    up(db) {
      db.exec(`
        ALTER TABLE sync_authority_log ADD COLUMN entities TEXT;
        ALTER TABLE sync_authority_log ADD COLUMN conflict TEXT;
      `);
    },
  },
  {
    id: 'sync.0007_received_entities',
    description: 'Objets touchés par chaque opération reçue du point et son compte auteur (EC-56, revue EC56-1 : compte emprunté au réalignement)',
    up(db) {
      db.exec(`
        CREATE TABLE sync_received_entities (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          op_id TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          account_id TEXT NOT NULL,
          UNIQUE (op_id, entity_id)
        );
        CREATE INDEX sync_received_entities_entity ON sync_received_entities (entity_id, seq);
      `);
    },
  },
  {
    id: 'sync.0008_station_event_ranges',
    description: 'Relevé des numéros d’historique propres au poste d’origine retirés d’une copie (lot K-14, §9.1 point 8, K14L-2) : nombre et plage, sans contenu',
    up(db) {
      db.exec(`
        CREATE TABLE sync_station_event_ranges (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          first_seq INTEGER NOT NULL,
          last_seq INTEGER NOT NULL,
          count INTEGER NOT NULL CHECK (count >= 1),
          context TEXT NOT NULL CHECK (context IN ('initial-state', 'join')),
          removed_at TEXT NOT NULL,
          CHECK (first_seq <= last_seq)
        );
      `);
    },
  },
  {
    id: 'sync.0009_point_certificate',
    description: 'Empreinte SHA-256 épinglée du certificat du point, gardée avec son adresse (O-3, UC42.epinglage-point)',
    up(db) {
      db.exec('ALTER TABLE sync_point ADD COLUMN certificate_sha256 TEXT');
    },
  },
  {
    id: 'sync.0010_shared_contents',
    description: 'Contenus partagés côté poste (lot K-14) : état du dépôt des contenus publiés, première attente d’une copie, dernier essai et dernier refus d’un élément de file — tenus par K hors des tables des modules',
    up(db) {
      db.exec(`
        -- Valeurs closes de K (tables propres au poste, jamais répliquées : la règle « aucun CHECK » du §9.1 vise les
        -- tables répliquées ; MC37-KD-11).
        CREATE TABLE sync_content_deposits (
          share_id TEXT PRIMARY KEY,
          state TEXT NOT NULL CHECK (state IN ('present', 'refused', 'retry')),
          error TEXT,
          tried_at TEXT NOT NULL
        );
        CREATE TABLE sync_content_copies (
          share_id TEXT NOT NULL,
          account_id TEXT NOT NULL,
          first_seen_at TEXT NOT NULL,
          PRIMARY KEY (share_id, account_id)
        );
        -- Dernier essai et, à part, dernier refus d'un élément de file (MC37-KF-8).
        CREATE TABLE sync_outbox_attempts (
          element_id TEXT PRIMARY KEY,
          method TEXT NOT NULL,
          tried_at TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('done', 'kept')),
          error TEXT,
          refused_at TEXT,
          refusal TEXT
        );
      `);
    },
  },
  {
    id: 'sync.0011_scope_ranges',
    description:
      'Relevé des lignes d’historique retirées par portée (R-48, lot L1) : contexte « scope » admis et projet de chaque plage, sans contenu (extension du contrat C-6, ADR-K11 §B.1)',
    up(db) {
      // Reconstruction : SQLite ne modifie ni un CHECK ni n'ajoute une colonne à un CHECK existant.
      db.exec(`
        CREATE TABLE sync_station_event_ranges_v2 (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          first_seq INTEGER NOT NULL,
          last_seq INTEGER NOT NULL,
          count INTEGER NOT NULL CHECK (count >= 1),
          context TEXT NOT NULL CHECK (context IN ('initial-state', 'join', 'scope')),
          project_id TEXT,
          removed_at TEXT NOT NULL,
          CHECK (first_seq <= last_seq)
        );
        INSERT INTO sync_station_event_ranges_v2 (seq, first_seq, last_seq, count, context, removed_at)
          SELECT seq, first_seq, last_seq, count, context, removed_at FROM sync_station_event_ranges;
        DROP TABLE sync_station_event_ranges;
        ALTER TABLE sync_station_event_ranges_v2 RENAME TO sync_station_event_ranges;
      `);
    },
  },
  {
    id: 'sync.0012_entity_scope',
    description:
      'Dernière portée résolue des objets touchés par une opération du journal du point (R-48, tirage filtré lot L1) : une ligne supprimée franchement (lien retiré, par exemple) ne répond plus aux sondes du tirage ; sa portée apprise pendant le rejeu fait encore foi.',
    up(db) {
      db.exec(`
        CREATE TABLE sync_entity_scope (
          entity_id TEXT PRIMARY KEY,
          scope TEXT NOT NULL,
          resolved_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'sync.0013_realign_ranges',
    description:
      'Relevé des lignes d’historique propres au poste reportées au réalignement de la copie (R-48, lot L2-c ; ADR-K11 §B.1, extension du contrat C-6) : contexte « realign » admis — plage des nouveaux numéros ajoutés en fin d’historique, sans contenu',
    up(db) {
      // Reconstruction comme sync.0011 (SQLite ne modifie pas un CHECK) ; idempotent : la copie préparée par le
      // réalignement reconstruit la table elle-même quand l'archive du point est antérieure à cette migration.
      upgradeStationRangesForRealign(db);
    },
  },
  {
    id: 'sync.0014_copy_documents',
    description:
      'Documents de copie du protocole 2 (R-48, lot L2-f) : copies partielles servies au tirage (réunion, objet, projet) aux comptes qui ne lisent pas leur projet — table propre au poste, lecture seule ; `copyDocument` est gardé ou remplacé entier par (genre, identifiant), `withdraw` le retire',
    up(db) {
      db.exec(`
        CREATE TABLE sync_copy_documents (
          kind TEXT NOT NULL CHECK (kind IN ('meeting', 'item', 'project')),
          id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          document TEXT NOT NULL,
          received_at TEXT NOT NULL,
          PRIMARY KEY (kind, id)
        );
      `);
    },
  },
  {
    id: 'sync.0015_received_account',
    description:
      'Compte auteur des opérations reçues du point (CH-99, fin de la limite documentée du constat B-17) : `account_id` sur `sync_received` — le journal se filtre par identifiant et deux comptes homonymes ne partagent plus leurs lignes. Lignes anciennes remplies quand le compte est déductible : celui de l’opération locale pour les réceptions « own » (et toute ligne dont l’identifiant est une opération du journal), celui relevé par objet touché (EC-56, sync.0007) pour les appliquées ; NULL sinon (auteur non déductible : filtre par nom conservé pour ces seules lignes).',
    up(db) {
      // Idempotent (règle du module, comme sync.0013) : rejouable sans erreur — la colonne est ajoutée seulement
      // si absente, le remplissage ne touche que les lignes encore sans identifiant.
      if (!db.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_received')`).some((c) => c.name === 'account_id')) {
        db.exec('ALTER TABLE sync_received ADD COLUMN account_id TEXT');
      }
      db.exec(`
        -- Compte exact pour une réception dont l'identifiant est une opération du journal de ce poste (« own »,
        -- ou une opération « à appliquer au retour » revenue du point : L2-c).
        UPDATE sync_received SET account_id = (SELECT account_id FROM sync_ops WHERE sync_ops.id = sync_received.id)
          WHERE account_id IS NULL AND EXISTS (SELECT 1 FROM sync_ops WHERE sync_ops.id = sync_received.id);
        -- Compte relevé par objet touché (EC-56) pour les opérations reçues appliquées : toutes les lignes d'une
        -- même opération portent son compte auteur ; « seq » ordonne pour la déterminité.
        UPDATE sync_received SET account_id = (SELECT account_id FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id ORDER BY seq LIMIT 1)
          WHERE account_id IS NULL AND EXISTS (SELECT 1 FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id);
      `);
    },
  },
  {
    id: 'sync.0016_recovery',
    description:
      'Dossier de récupération (tranche T1c de `sync-documents`, décision D-SD-9 A) : table propre au poste `sync_recovery_items` (travail de ce poste jamais accepté par le point, présenté à son compte auteur, exportable et effaçable par lui ; ligne vide gardée après effacement) et marque `sync_ops.effect_absent` (écriture renvoyable dont le réalignement a retiré l’effet, jamais rejouée)',
    up(db) {
      // Idempotent (règle du module, comme sync.0013 et sync.0015) : la copie préparée par le réalignement crée la même
      // table quand l'état servi par un point plus ancien ne l'a pas (`RecoveryPlanner`).
      ensureRecoveryTables(db);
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
  /**
   * Cycles `syncNow` en cours de cette application, par dossier d'espace (R-48, L2-g, arbitrage 1) : partagé par
   * toutes les instances SyncService — la session est remplacée pendant le réalignement, un second appel pendant
   * l'échange tombe sur la même garde. Mémoire seule, jamais un verrou fichier.
   */
  const syncCycles = new Set<string>();
  const serviceOf = (session: WorkspaceSession) =>
    session.service(
      'sync',
      (s) =>
        new SyncService(s, ctx.secrets, undefined, undefined, (op) => ctx.capture.replay(op), ctx.app.modules, (method, params) => {
          // Exécuteur de la file (K14-8) : appel de premier niveau, capté, hors de l'opération en cours ; jamais sur un
          // autre espace que celui de ce service (revue MC37-KF-6).
          if (ctx.app.currentSession !== s) return Promise.reject(new PosError('CONFLICT', 'Espace changé pendant la synchronisation : élément gardé.'));
          return s.outsideOperation(() => ctx.app.call(method as never, params as never));
        }, () => realignWorkspace(ctx, serviceOf, s), syncCycles, ctx.files),
    );
  const svc = () => serviceOf(ctx.requireSession());
  /** Dossier de récupération du compte choisi (T1c) : lectures du nom et du titre sous ses droits, à l'affichage. */
  const recovery = () =>
    new RecoveryService(ctx.requireSession(), {
      projectName: async (id) => (await ctx.app.call('projects.get', { id })).project.name,
      objectTitle: async (id) => (await ctx.app.call('items.get', { id })).title,
    });
  /**
   * Changement du lien du poste au point demandé sans session pendant un cycle (échange du réalignement) : refusé. Un
   * changement du lien seul, sans cycle, n'est pas annoncé comme une synchronisation (`syncCycleRunning`).
   */
  const linkChange = <T>(change: (typeof LINK_CHANGES)[keyof typeof LINK_CHANGES], run: () => T): T => {
    if (!ctx.app.currentSession && syncCycleRunning(syncCycles)) throw syncRunningRefusal(change);
    return run();
  };
  capturePorts.set(ctx.app, ctx.capture);
  // Reprise des reliquats de réalignement (R-48, L2-g, arbitrage 2) — dossiers voisins à nom fixe
  // `.<nom>.preparation-pos` / `.<nom>.realign-ancien`, marqueur de progression externe. Au démarrage : le dernier
  // espace et les récents (la réouverture `reopenLast` appelle `openWorkspace` directement), puis leurs dossiers
  // parents et le dossier d'espaces par défaut, où un reliquat d'un espace sorti des récents est retrouvé par son
  // nom. À l'ouverture, `onSessionOpen` retire les reliquats d'un espace encore présent. La copie cohérente est
  // toujours celle ouverte ; un reliquat jamais servi. `realignDirsInProgress` protège un échange en cours dans ce
  // processus. Limite assumée : un espace absent de tout dossier connu dont le dossier a disparu est refusé
  // proprement à l'ouverture — jamais une copie à moitié servie.
  const recoverAround = (d: string) => {
    try {
      recoverRealignResidues(d);
    } catch {
      /* reliquat verrouillé ou illisible : laissé en place, repris au prochain démarrage ou à l'ouverture */
    }
  };
  try {
    const settings = ctx.app.settings.get();
    const known = new Set<string>([...(settings.lastWorkspace ? [settings.lastWorkspace] : []), ...settings.recent.map((r) => r.directory)]);
    for (const d of known) recoverAround(d);
    const parents = new Set<string>([...known].map((d) => dirname(resolve(d))));
    if (ctx.app.opts.defaultWorkspacesDir) parents.add(resolve(ctx.app.opts.defaultWorkspacesDir));
    for (const parent of parents) {
      let entries: string[];
      try {
        entries = readdirSync(parent);
      } catch {
        continue;
      }
      for (const entry of entries) {
        const m = /^\.(.+)\.(?:preparation-pos|realign-ancien)$/.exec(entry);
        if (!m || !statSync(join(parent, entry), { throwIfNoEntry: false })?.isDirectory()) continue;
        recoverAround(join(parent, m[1]!));
      }
    }
  } catch {
    /* réglages illisibles : `onSessionOpen` fait la reprise à chaque ouverture */
  }
  // Crochet de capture (contrat P3-1) : journal des opérations d'un poste inscrit ; sans effet sinon.
  ctx.capture.setHook({
    onTransaction: (tx) => {
      try {
        if (tx.replayed) authorityJournals.get(ctx.app)?.(tx);
        serviceOf(tx.session).journalTransaction(tx);
      } finally {
        // Écritures sans événement déclarées par la transaction (T6, `noteUnrecordedWrite`) : lues ci-dessus, effacées
        // ici, que la transaction soit validée ou annulée par le point (conflit, saisie identique refusée).
        clearUnrecordedWrites(tx.session);
      }
    },
    onCallEnd: (end) => serviceOf(end.session).journalCallEnd(end),
  });
  return {
    'sync.status': () => svc().status(),
    'sync.profiles': () => HOSTING_PROFILES.map((p) => ({ ...p })),
    'sync.configure': (p) => svc().configure(p.url, p.profile, p.certificateSha256),
    'sync.forget': () => svc().forget(),
    'sync.setToken': (p) => svc().setToken(p.token),
    'sync.clearToken': () => svc().clearToken(),
    'sync.test': () => svc().test(),
    'sync.node': () => (ctx.app.currentSession ? svc().node() : { state: 'individual', node: null, since: null }),
    // Changement du lien du poste au point (inscription, déménagement, sortie) : jamais pendant un cycle — la garde est
    // dans le service (`LINK_CHANGES`) ; ici, la fenêtre où la session est remplacée (échange du réalignement) rend le
    // même refus plutôt que « aucun espace ouvert » (relecture croisée du 2026-10-16).
    'sync.register': (p) => linkChange(LINK_CHANGES.register, () => svc().register({ confirm: p?.confirm === true })),
    'sync.movePoint': (p) => linkChange(LINK_CHANGES.movePoint, () => svc().movePoint(p.url, p.profile, p.certificateSha256)),
    'sync.leave': () => linkChange(LINK_CHANGES.leave, () => svc().leave()),
    'sync.contentDeliveries': (p) => svc().contentDeliveries(p.sha256, p.projectId),
    'sync.conflicts': (p) => svc().conflicts(p?.state ?? 'open', p?.limit ?? 200),
    'sync.resolveConflict': (p) => resolveConflict(ctx, svc(), p.id, p.choice, p.values ?? {}),
    'sync.syncNow': (p) => {
      // Un seul cycle à la fois (L2-g) : la garde est dans `syncNow` ; ici, la fenêtre où la session est
      // momentanément remplacée (échange du réalignement) rend le même refus lisible plutôt que « pas d'espace ».
      if (!ctx.app.currentSession && syncCycleRunning(syncCycles)) return syncBusyResult();
      return svc().syncNow(p?.resend ?? []);
    },
    'sync.journal': (p) => svc().journal(p?.limit),
    'sync.operationState': (p) => ('createdId' in p ? svc().operationStateByCreated(p.createdId) : svc().operationState(p.id)),
    'sync.operationStates': (p) => svc().operationStatesByCreated(p.createdIds),
    'sync.issueAccountToken': (p) => svc().issueAccountToken(p.accountId, p.bootstrapToken),
    'sync.revokeAccountToken': (p) => svc().revokeAccountToken(p.accountId, p.bootstrapToken),
    'sync.remoteHistory': (p) => svc().remoteHistory(p),
    'sync.fetchContent': (p) => svc().fetchContent(p),
    'sync.fetchCopyAttachment': (p) => svc().fetchCopyAttachment(p),
    // Dossier de récupération (T1c, D-SD-9 A) : entrées du compte choisi seulement ; nom du projet et titre en place lus
    // par les méthodes ordinaires (contrôle d'accès du compte choisi), jamais stockés.
    'sync.recoveryList': () => recovery().list(),
    'sync.recoveryOpen': (p) => recovery().open(p.id),
    'sync.recoveryExport': (p) => recovery().export(p.ids, p.destination),
    'sync.recoveryErase': (p) => recovery().erase('all' in p ? { all: true } : { ids: p.ids }),
    'sync.join': async (p) => {
      const check = checkPointEndpoint(p.url);
      if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems[0] ?? 'Adresse invalide.');
      if (p.certificateSha256 === null) {
        throw new PosError('VALIDATION', 'Aucune empreinte à retirer à la jonction : omettez le champ, ou donnez l’empreinte du certificat du point.', [{ path: 'certificateSha256', message: 'empreinte ou champ absent attendu' }]);
      }
      const pin = p.certificateSha256 === undefined ? null : pinOf(p.certificateSha256);
      if (pin && !check.url.startsWith('https:')) throw new PosError('VALIDATION', 'Empreinte de certificat pour une adresse sans HTTPS : l’épinglage ne vaut que pour une adresse https.');
      // Poste neuf (P4C, D-33) : dossier partagé des documents proposé, contrôlé avant tout téléchargement ; réglé par la
      // restauration de l'état reçu si celui-ci range ses documents dans un dossier partagé.
      const documentsFolderPath = p.documentsFolderPath === undefined ? undefined : await checkNewStationFolder(p.documentsFolderPath, resolve(p.directory));
      // État initial réduit à la portée du compte du jeton (R-48, lot L1 ; ADR-K11 §B.1) : demandé à la jonction.
      // Un point ancien ignore le paramètre et sert l'état complet ; l'en-tête `x-pos-reduced` distingue les deux.
      const url = `${check.url}/v1/snapshot`;
      let res: Awaited<ReturnType<typeof boundedFetch>>;
      try {
        // Épinglage (O-3) : le jeton n'est envoyé qu'après la vérification de l'empreinte du certificat.
        const via = plainLocalhostTarget(url) ? plainLocalhostFetch : pin ? pinnedFetch(pin) : check.url.startsWith('https:') ? httpsFetch : (fetch as never);
        // Protocole 2 exigé (R-48, L2-a) : la santé est lue avant la demande d'archive — contrôle de compatibilité
        // gratuit, juste avant le transfert coûteux de l'état initial. Un point « project-os-sync/1 » est refusé ici :
        // rien n'est créé sur ce poste.
        const health = await boundedFetch(via, { method: 'GET', url: `${check.url}/v1/health`, headers: { authorization: `Bearer ${p.token}`, accept: 'application/json' } }, { timeoutMs: 15_000, maxBytes: 16 * 1024 });
        if (health.status === 401 || health.status === 403) {
          // Échéance distinguée du refus ordinaire (CH-97) : la ré-authentification est nommée.
          if (health.headers.get(POS_REASON_HEADER) === 'token_expired') throw new PosError('FORBIDDEN', 'Ce jeton est arrivé à échéance : demandez un nouveau jeton à la personne qui administre le point, puis rejoignez de nouveau.');
          throw new PosError('FORBIDDEN', 'Le point refuse ce jeton : vérifiez son adresse et sa valeur.');
        }
        if (health.status !== 200) throw new PosError('VALIDATION', `Le point ne répond pas comme un point de synchronisation (HTTP ${health.status}).`);
        let announced: unknown = null;
        try {
          announced = (JSON.parse(new TextDecoder().decode(health.body)) as { protocol?: unknown }).protocol;
        } catch {
          announced = null;
        }
        if (announced !== SYNC_PROTOCOL_V2)
          throw new PosError('UNSUPPORTED', `Ce point parle « ${String(announced ?? 'illisible').slice(0, 80)} » ; rejoindre exige « ${SYNC_PROTOCOL_V2} ». Mettez le point à jour, puis rejoignez de nouveau.`);
        const ask = (query: string) => boundedFetch(via, { method: 'GET', url: `${url}${query}`, headers: { authorization: `Bearer ${p.token}`, [POS_PROTOCOL_HEADER]: SYNC_PROTOCOL_V2 } }, { timeoutMs: 300_000, maxBytes: SNAPSHOT_MAX_BYTES });
        res = await ask('?reduced=1');
        // L'état réduit n'est pas servi (réduction refusée par le point — état incohérent ou paramètre qui échoue) :
        // « un échec ne sert rien (le demandeur peut reprendre l'état complet) » (`PointAuthority.snapshot`) — une
        // reprise sans le paramètre rend le comportement d'avant L1 ; la portée enregistrée est alors non réduite.
        // Une réponse d'authentification n'est pas reprise : elle serait identique sans le paramètre.
        if (res.status !== 200 && res.status !== 401 && res.status !== 403) res = await ask('');
      } catch (e) {
        if (isPinMismatch(e)) throw new PosError('FORBIDDEN', PIN_MISMATCH_JOIN_MESSAGE);
        // Erreur déjà formulée (jeton refusé à la santé, protocole 1 refusé) : rendue telle quelle.
        if (PosError.is(e)) throw e;
        throw new PosError('UNSUPPORTED', transportMessage(e, [p.token]));
      }
      if (res.status !== 200) throw new PosError(res.status === 401 || res.status === 403 ? 'FORBIDDEN' : 'VALIDATION', `Le point refuse de fournir son état (HTTP ${res.status}).`);
      const seq = Number(res.headers.get('x-pos-sync-seq'));
      if (!Number.isInteger(seq) || seq < 0) throw new PosError('VALIDATION', 'Réponse du point illisible : numéro d’ordre absent.');
      // `x-pos-reduced` : l'état servi a été réduit à la portée du compte du jeton ; absent chez un point ancien.
      const reduced = res.headers.get(POS_REDUCED_HEADER) === '1';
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
        await restoreWithoutStationData(ctx.app, archive, p.directory, ctx.app.modules, 'join', documentsFolderPath);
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
      // Rejoindre est l'acte explicite : l'inscription est confirmée (LK4-3 : rejoindre de nouveau le même espace). Un
      // échec ici (adresse, jeton — coffre indisponible —, inscription) laisse l'espace rejoint ouvert, non inscrit :
      // c'est dit (LK6-4, P-9).
      try {
        s.configure(p.url, p.profile, pin);
        s.setToken(p.token);
        await s.register({ confirm: true });
      } catch (e) {
        const err = PosError.is(e) ? e : new PosError('INTERNAL', 'Erreur interne inattendue.');
        throw new PosError(err.code, `${err.message} L’espace rejoint a été créé et ouvert (${p.directory}) mais ce poste n’est pas inscrit : inscrivez-le depuis « Point de synchronisation ».`, err.details);
      }
      // Portée servie au compte inscrit (R-48, lot L1) : compte du jeton et projets de la copie reçue, gardés pour le
      // tirage filtré et le réalignement réduit (suites de L1 et L2).
      s.noteServedScope(reduced);
      return { directory: p.directory, workspaceId: info.id, seq, node: s.node().node ?? '' };
    },
  };
}

/**
 * Arbitrage d'un conflit (C4, ADR-K9). « Garder celle du point » : ce poste est réaligné sur les valeurs du point pour
 * toutes les clés du conflit, par écritures locales non envoyées (`realignOnPoint`, revue MC11-K-1). « Garder la mienne » ou « saisir » : écritures ordinaires faites par des appels imbriqués (les
 * contrôles d'accès de l'objet visé s'appliquent), journalisées comme opérations de l'auteur et envoyées à la
 * synchronisation suivante ; les deux valeurs restent dans l'historique.
 */
async function resolveConflict(ctx: ModuleContext, s: SyncService, id: string, choice: 'mine' | 'theirs' | 'manual' | 'acknowledge', values: Record<string, unknown>) {
  const c = s.conflict(id);
  if (c.state !== 'open') throw new PosError('VALIDATION', 'Ce conflit est déjà arbitré.');
  if (!c.choices.includes(choice)) throw new PosError('VALIDATION', `Choix « ${choice} » non offert pour ce conflit (${c.kindLabel}).`);
  if (choice === 'acknowledge') return s.markResolved(id, choice);
  // Entité qui n'est pas un objet (T6) : nouvelle saisie (« même champ ») ou renvoi de l'écriture refusée (« droit
  // retiré »), jamais une réécriture d'objet du noyau.
  if (c.kind === 'same-field' && c.entityKind !== 'item') return resolveByNewEntry(ctx, s, c, values);
  if (c.kind === 'right-removed' && c.entityKind !== 'item' && choice === 'mine') return resendRefusedEntry(ctx, s, c);
  if (choice === 'theirs') {
    await realignOnPoint(ctx, s, c);
    return s.markResolved(id, choice);
  }
  const rev = () => (ctx.requireSession().db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', c.entityId)?.rev ?? 0);
  const write = async (method: 'items.update' | 'items.restore' | 'items.delete' | 'items.transition', params: Record<string, unknown>, changes?: FieldChange[]) => {
    await ctx.app.call(method, params as never);
    s.journalResolution(method, params, c.entityId, changes);
  };
  if (c.kind === 'project-code') {
    const code = values.code;
    if (typeof code !== 'string' || !code.trim()) throw new PosError('VALIDATION', 'Saisissez un nouveau code de projet.', [{ path: 'values.code', message: 'Code exigé.' }]);
    const project = ctx.requireSession().db.get<{ rev: number }>('SELECT rev FROM projects WHERE id = ?', c.entityId);
    if (project) await ctx.app.call('projects.update', { id: c.entityId, rev: project.rev, code: code.trim() });
    s.resendWith(c.opId, { code: code.trim() });
    return s.markResolved(id, choice);
  }
  if (c.kind === 'same-field' || (c.kind === 'deleted-modified' && !c.fields.some((f) => f.key === 'deleted'))) {
    const chosen: Record<string, unknown> = {};
    for (const f of c.fields) {
      if (choice === 'manual' && !(f.key in values)) throw new PosError('VALIDATION', `Valeur à saisir pour « ${f.key} ».`, [{ path: `values.${f.key}`, message: 'Valeur exigée.' }]);
      chosen[f.key] = choice === 'manual' ? values[f.key] : f.mine;
    }
    // Objet supprimé au point (réaligné ici) : restauré d'abord, puis ses valeurs.
    if (ctx.requireSession().db.get<{ d: string | null }>('SELECT deleted_at AS d FROM items WHERE id = ?', c.entityId)?.d) await write('items.restore', { id: c.entityId, rev: rev() });
    const params: Record<string, unknown> = { id: c.entityId, rev: rev() };
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(chosen)) {
      if (k === 'title' || k === 'phase') params[k] = v;
      else if (k.startsWith('fields.')) fields[k.slice('fields.'.length)] = v;
    }
    if (Object.keys(fields).length) params.fields = fields;
    if (Object.keys(params).length > 2) await write('items.update', params, Object.entries(chosen).map(([key, after]) => ({ key, before: c.fields.find((f) => f.key === key)?.theirs ?? null, after })));
    return s.markResolved(id, choice);
  }
  if (c.kind === 'deleted-modified') {
    await write('items.delete', { id: c.entityId, rev: rev() });
    return s.markResolved(id, choice);
  }
  if (c.kind === 'transition-invalid') {
    const to = c.fields.find((f) => f.key === 'state')?.mine;
    if (typeof to !== 'string') throw new PosError('VALIDATION', 'Statut visé inconnu : arbitrez en gardant celui du point.');
    // Ce poste est déjà au statut choisi (MC18-K-3) : rien à écrire ici. Refus du point pour transition bloquée : le point
    // n'admet pas ce passage, le renvoyer échouerait de nouveau ; sinon, le passage est envoyé au point seul.
    const here = ctx.requireSession().db.get<{ state: string }>('SELECT state FROM items WHERE id = ?', c.entityId)?.state;
    if (here === to) {
      const db = ctx.requireSession().db;
      const origin = db.get<{ method: string; params: string | null; error: string | null }>('SELECT method, params, error FROM sync_ops WHERE id = ?', c.opId);
      const pointState = String(c.fields.find((f) => f.key === 'state')?.theirs ?? '');
      // Passage évalué comme au point (MC21-K-3) : transition prévue, ses conditions sur les valeurs actuelles et les règles
      // du type. Non permis : refus des faits, rien renvoyé (jamais « réglé » puis refusé de nouveau à chaque envoi) ; seul
      // un commentaire exigé est joint à l'envoi.
      const passage = passageCheck(ctx.requireSession(), c.entityId, pointState, to);
      if (passage && !passage.allowed) {
        throw new PosError('VALIDATION', `Ce poste est déjà au statut « ${stateLabelOf(ctx.requireSession(), c.entityId, to)} », mais le point n’admet pas ce passage depuis « ${stateLabelOf(ctx.requireSession(), c.entityId, pointState)} » : ${passage.reasons[0] ?? 'passage impossible'} Prenez acte, ou gardez celle du point.`);
      }
      // Commentaire envoyé avec le passage (MC19-K-4) : celui de l'opération d'origine (transition ou acceptation), sinon un
      // texte d'arbitrage ; un workflow qui exige un commentaire l'admet ainsi au point.
      const params = origin?.params ? (JSON.parse(origin.params) as { comment?: unknown; note?: unknown }) : {};
      const comment = typeof params.comment === 'string' && params.comment.trim() ? params.comment : typeof params.note === 'string' && params.note.trim() ? params.note : 'Statut gardé sur ce poste (arbitrage d’un conflit de synchronisation).';
      const theirs = c.fields.find((f) => f.key === 'state')?.theirs ?? null;
      s.journalResolution('items.transition', { id: c.entityId, rev: rev(), to, comment }, c.entityId, [{ key: 'state', before: theirs, after: to }]);
      return s.markResolved(id, choice);
    }
    await write('items.transition', { id: c.entityId, rev: rev(), to });
    return s.markResolved(id, choice);
  }
  throw new PosError('VALIDATION', 'Arbitrage non disponible pour ce conflit.');
}

/**
 * Arbitrage « saisir » d'un conflit « même champ » d'une entité qui n'est pas un objet (T6 : capacité d'une ressource,
 * par exemple) : l'écriture d'origine de ce poste est refaite avec la valeur choisie par un **appel ordinaire** de sa
 * méthode (hors de l'opération d'arbitrage : contrôles d'accès du compte choisi, capture, envoi à la prochaine
 * synchronisation, base causale à jour) — jamais une écriture locale non envoyée, jamais un « garder la mienne » sans
 * effet. Valeur saisie en texte : convertie en nombre (vide → retrait) quand la valeur du champ est un nombre. Clés du
 * contexte (`context.*`, valeur que le point écrirait autrement : unité d'une capacité, par exemple) : jamais saisies ;
 * la nouvelle saisie est faite selon l'état actuel de ce poste (méthode du projet reçue du point).
 *
 * Relecture du tour 2 de T6 :
 * - (sonde R2) tant que ce poste n'a rien reçu du point depuis l'écriture refusée (tirage en échec), la valeur du point
 *   n'y est pas encore : refus des faits, conflit gardé ouvert — jamais un arbitrage clos puis refusé de nouveau ;
 * - (sondes R3, R6) une capacité saisie de nouveau à sa valeur actuelle est captée (`setCapacity` : heure et auteur de
 *   cette saisie) : la saisie part au point même si la valeur présentée « au point » est périmée. Une méthode
 *   qui ne capte rien sur valeur égale (autres entités) : clos si c'est aussi la valeur du point présentée ; sinon refus
 *   des faits, conflit gardé ouvert — jamais une opération fabriquée hors de la méthode.
 */
async function resolveByNewEntry(ctx: ModuleContext, s: SyncService, c: SyncConflict, values: Record<string, unknown>): Promise<SyncConflict> {
  const origin = s.entityOrigin(c);
  if (!origin) throw new PosError('VALIDATION', 'Écriture d’origine introuvable au journal de ce poste : prenez acte, puis saisissez la valeur dans l’écran habituel.');
  if (origin.baseSeq !== null && s.receivedSeq() <= origin.baseSeq) {
    throw new PosError('VALIDATION', 'Ce poste n’a pas encore reçu la valeur du point (tirage incomplet ou en échec depuis votre saisie) : synchronisez d’abord, puis saisissez la vôtre — elle sera alors faite sur la valeur du point.');
  }
  // Clés saisies : paramètres de l'écriture d'origine ; les autres (relues par la méthode, contexte) ne le sont jamais.
  const keys = new Set(enterableKeys(c.fields, origin.params));
  const own = c.fields.filter((f) => keys.has(f.key));
  if (!own.length) throw new PosError('VALIDATION', 'Aucune valeur de ce conflit ne se saisit de nouveau : prenez acte, puis saisissez la valeur dans l’écran habituel.');
  const params: Record<string, unknown> = { ...origin.params };
  for (const f of own) {
    if (!(f.key in values)) throw new PosError('VALIDATION', `Valeur à saisir pour « ${f.key} ».`, [{ path: `values.${f.key}`, message: 'Valeur exigée.' }]);
    params[f.key] = enteredValue(values[f.key], [f.mine, f.theirs, f.base, origin.params[f.key]], f.key);
  }
  const before = s.lastLocalSeq();
  const session = ctx.requireSession();
  await session.outsideOperation(() => ctx.app.call(origin.method as never, params as never));
  if (s.lastLocalSeq() === before && (own.length < c.fields.length || !own.every((f) => sameValue(params[f.key], f.theirs)))) {
    throw new PosError(
      'VALIDATION',
      'Rien n’a été enregistré par cette saisie (valeur déjà celle de ce poste) : rien n’est envoyé, le conflit reste ouvert. Si le point a déjà cette valeur (saisie déjà envoyée depuis l’écran habituel), prenez acte ; sinon, saisissez la valeur voulue dans l’écran habituel.',
    );
  }
  s.carryOpEntity(c.opId, before, false);
  return s.markResolved(c.id, 'manual');
}

/**
 * « Renvoyer ma saisie » d'un refus « droit retiré » d'une entité qui n'est pas un objet (T6, sonde R6 de la relecture du
 * tour 2) : la saisie refusée est restée sur ce poste ; une fois le droit d'écriture rendu, elle est **refaite par un
 * appel ordinaire** de sa méthode, mêmes paramètres (contrôles d'accès du poste, capture, envoi à la prochaine
 * synchronisation, base causale à jour ; une capacité réécrite à sa valeur actuelle est captée, `setCapacity`).
 * Conditions, sinon refus des faits et rien d'envoyé :
 * - la valeur de ce poste est encore celle de la saisie refusée (dernier événement de l'entité = celui de l'écriture
 *   refusée) — jamais une valeur reçue depuis du point, ou saisie de nouveau, écrasée au point par une saisie plus ancienne
 *   que personne n'a revue ;
 * - le compte choisi écrit de nouveau ici (sinon `FORBIDDEN`, conflit gardé ouvert) ;
 * - la méthode capte la saisie (sinon refus des faits : retrait d'une capacité déjà absente ici, par exemple — limite
 *   écrite ; prendre acte, puis saisir dans l'écran habituel).
 * Le point contrôle de nouveau le droit et la concurrence : un nouveau refus est présenté comme le premier.
 */
async function resendRefusedEntry(ctx: ModuleContext, s: SyncService, c: SyncConflict): Promise<SyncConflict> {
  const origin = s.entityOrigin(c);
  const entity = s.conflictEntity(c);
  if (!origin || !entity) throw new PosError('VALIDATION', 'Écriture d’origine introuvable au journal de ce poste : prenez acte, puis saisissez la valeur dans l’écran habituel.');
  if (entity.eventSeq === null || entity.latest?.seq !== entity.eventSeq) {
    throw new PosError(
      'VALIDATION',
      'La valeur de ce poste a changé depuis votre saisie refusée (valeur reçue du point, ou nouvelle saisie) : rien n’est renvoyé, pour ne pas écraser au point une valeur que vous n’avez pas revue. Prenez acte, puis saisissez la valeur voulue dans l’écran habituel.',
    );
  }
  const before = s.lastLocalSeq();
  const session = ctx.requireSession();
  try {
    await session.outsideOperation(() => ctx.app.call(origin.method as never, origin.params as never));
  } catch (e) {
    if (PosError.is(e) && e.code === 'FORBIDDEN') {
      throw new PosError('FORBIDDEN', `Droit d’écriture toujours retiré pour ce compte sur ce poste (${e.message}) : rien n’est renvoyé. Synchronisez une fois le droit rendu, puis renvoyez votre saisie ; ou prenez acte.`);
    }
    throw e;
  }
  if (s.lastLocalSeq() === before) {
    throw new PosError('VALIDATION', 'Rien n’a été enregistré par ce renvoi (la méthode n’écrit rien ici pour cette saisie) : rien n’est envoyé, le conflit reste ouvert. Prenez acte, puis saisissez la valeur voulue dans l’écran habituel.');
  }
  s.carryOpEntity(c.opId, before, true);
  return s.markResolved(c.id, 'mine');
}

/** Valeur saisie convertie au type du champ : nombre attendu si la valeur du champ en est un (vide : `null`). */
function enteredValue(v: unknown, known: readonly unknown[], key: string): unknown {
  if (typeof v !== 'string' || !known.some((k) => typeof k === 'number')) return v;
  const t = v.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n)) throw new PosError('VALIDATION', `Nombre attendu pour « ${key} ».`, [{ path: `values.${key}`, message: 'Nombre attendu (vide : retirer la valeur).' }]);
  return n;
}

/**
 * « Garder celle du point » (revue MC11-K-1) : ce poste est réaligné sur le point par des écritures **locales, non
 * envoyées** (appels imbriqués d'une méthode du poste, jamais captés : le point a déjà ces valeurs). Toutes les clés du
 * conflit sont reprises, pas seulement celles d'une opération reçue. Une clé n'est réécrite que si ce poste a encore sa
 * propre valeur refusée (`mine`) : une valeur changée depuis le constat (reçue du point, ou nouvelle saisie en attente
 * d'envoi) est plus récente et gardée.
 */
async function realignOnPoint(ctx: ModuleContext, s: SyncService, c: SyncConflict): Promise<void> {
  const db = () => ctx.requireSession().db;
  // Écriture locale : au nom du compte choisi ; s'il n'écrit plus dans le projet, rejouée comme la réception (MC12-K-3).
  const localWrite = async (method: 'items.update' | 'items.transition' | 'items.restore' | 'items.delete', params: Record<string, unknown>) => {
    try {
      await ctx.app.call(method, params as never);
    } catch (e) {
      if (!PosError.is(e) || e.code !== 'FORBIDDEN') throw e;
      // Le compte qui arbitre doit au moins lire l'objet (revue MC13-K-3, E15b) ; sinon : prendre acte.
      try {
        await ctx.app.call('items.get', { id: c.entityId });
      } catch {
        throw new PosError('VALIDATION', 'Réalignement de ce poste impossible : ce compte ne lit pas cet objet ; prenez acte (la valeur de ce poste y reste, non synchronisée).');
      }
      const r = await s.realignAsPoint(method, params, c.entityId);
      if (!r.ok) throw new PosError('VALIDATION', `Réalignement de ce poste impossible (${r.error.message}) : prenez acte (la valeur de ce poste y reste, non synchronisée).`);
    }
  };
  const local = () =>
    db().get<{ rev: number; title: string; phase: string | null; state: string; fields: string; deleted_at: string | null }>('SELECT rev, title, phase, state, fields, deleted_at FROM items WHERE id = ?', c.entityId);
  const comment = 'Réalignement sur le point (conflit de synchronisation)';
  const row = local();
  if (!row || c.entityKind !== 'item') return;
  if (c.kind === 'transition-invalid') {
    // Statut différent ici (transition de ce poste appliquée localement, refusée au point) : réaligné si le workflow le permet.
    const theirs = c.fields.find((f) => f.key === 'state')?.theirs;
    if (typeof theirs === 'string' && !row.deleted_at && row.state !== theirs) {
      try {
        await localWrite('items.transition', { id: c.entityId, rev: row.rev, to: theirs, comment });
      } catch (e) {
        // Retour au statut du point interdit par le workflow (MC16-K-4) : limite écrite ; seul « prendre acte » reste.
        if (PosError.is(e) && e.code === 'TRANSITION_BLOCKED') {
          throw new PosError('VALIDATION', `Les statuts du type ne permettent pas de revenir ici au statut du point (« ${stateLabelOf(ctx.requireSession(), c.entityId, theirs)} ») : prenez acte (le statut de ce poste y reste, non synchronisé). ${e.message}`);
        }
        throw e;
      }
    }
    return;
  }
  // Objet présent d'un seul côté (création acceptée ici seulement, MC15-K-2) : « garder celle du point » le retire ici
  // (suppression logique, non envoyée).
  const exists = c.fields.find((f) => f.key === 'exists');
  if (exists) {
    if (exists.theirs === false && !row.deleted_at) await localWrite('items.delete', { id: c.entityId, rev: row.rev });
    return;
  }
  if (c.kind === 'deleted-modified') {
    // Suppression de ce poste refusée (objet modifié au point) : objet restauré ici ; modification de ce poste d'un objet
    // supprimé au point : objet supprimé ici.
    const pointKeeps = c.fields.some((f) => f.key === 'deleted');
    if (pointKeeps && row.deleted_at) await localWrite('items.restore', { id: c.entityId, rev: row.rev });
    if (!pointKeeps && !row.deleted_at) await localWrite('items.delete', { id: c.entityId, rev: row.rev });
    if (!pointKeeps) return;
  }
  const now = local();
  if (!now || now.deleted_at) return;
  const fields = JSON.parse(now.fields) as Record<string, unknown>;
  const valueHere = (key: string): unknown => (key === 'title' ? now.title : key === 'phase' ? now.phase : key.startsWith('fields.') ? (fields[key.slice('fields.'.length)] ?? null) : undefined);
  const params: Record<string, unknown> = { id: c.entityId, rev: now.rev };
  const out: Record<string, unknown> = {};
  for (const f of c.fields) {
    if (f.key !== 'title' && f.key !== 'phase' && !f.key.startsWith('fields.')) continue;
    const here = valueHere(f.key);
    if (sameValue(here, f.theirs) || !sameValue(here, f.mine)) continue;
    if (f.key === 'title' || f.key === 'phase') params[f.key] = f.theirs;
    else out[f.key.slice('fields.'.length)] = f.theirs;
  }
  if (Object.keys(out).length) params.fields = out;
  if (Object.keys(params).length > 2) await localWrite('items.update', params);
}

export const syncModule: BackendModule = {
  id: 'sync',
  migrations: syncMigrations,
  createHandlers: createSyncHandlers,
  onSessionOpen(session) {
    // Reliquats d'un réalignement interrompu (R-48, L2-g, arbitrage 2) : dossiers voisins à nom fixe — copie mise
    // de côté remise en place ou préparation promue/retirée ; la copie ouverte est toujours cohérente.
    try {
      recoverRealignResidues(session.info.directory);
    } catch {
      /* reliquat verrouillé : laissé en place, repris à la prochaine ouverture */
    }
    // Marque de copie préparée (L2-g) encore présente : cet espace est issu d'un échange dont la réapplication n'a
    // pas tourné (arrêt entre l'échange et `reapplyAfterRealign`, ou préparation promue) — ses opérations « à
    // envoyer » passent « à appliquer au retour » : rejouées à leur remise du point, jamais sautées par la règle
    // « connue ». La marque est consommée ; la réapplication d'un réalignement en cours les efface au rejeu.
    try {
      if (session.db.get<{ x: number }>(`SELECT 1 AS x FROM sync_state WHERE key = ?`, REALIGN_PREPARED_KEY)) {
        session.db.run(`UPDATE sync_ops SET reason = 'at-return', updated_at = ? WHERE state = 'pending'`, new Date().toISOString());
        session.db.run(`DELETE FROM sync_state WHERE key = ?`, REALIGN_PREPARED_KEY);
      }
    } catch {
      /* sans tables de synchronisation (espace non équipe) : rien à marquer */
    }
    // Opération restée ouverte (poste arrêté pendant l'appel) : interrompue, jamais envoyée (revue P31-6).
    const s = new SyncService(session, { available: () => false, set: () => undefined, get: () => null, delete: () => false, keys: () => [] });
    s.markStopped();
    s.ensureCopy();
  },
  /**
   * Réplication (mission 3) : l'adresse du point est propre au poste (jamais captée ; `sync.*` sont des méthodes du
   * poste, D3-2).
   */
  replication: {
    stationTables: [
      'sync_point',
      'sync_ops',
      'sync_received',
      'sync_received_entities',
      'sync_state',
      'sync_authority_log',
      // Mémoire des portées d'objets du journal du point (tirage filtré, L1) : propre au point, jamais copiée.
      'sync_entity_scope',
      'sync_divergences',
      'sync_conflicts',
      'sync_content_deposits',
      'sync_content_copies',
      'sync_outbox_attempts',
      // Documents de copie du protocole 2 (L2-f) : gardés à la copie, retirés par `withdraw` servi au tirage.
      'sync_copy_documents',
      // Dossier de récupération (T1c, D-SD-9 A) : jamais dans l'état initial du point ni dans l'archive de `sync.join` ;
      // reporté entier au réalignement (`RecoveryPlanner`), jamais retiré par une sortie d'équipe.
      'sync_recovery_items',
    ],
    // Relevé des numéros retirés (lot K-14, K14L-2) : reproduit comme `events`, cumulatif, ni répliqué ni propre au poste.
    reproducedTables: ['sync_station_event_ranges'],
    // Cache des pièces jointes des copies de réunion (`sync.fetchCopyAttachment`, REP-20261009-2230 §4) : propre
    // au poste, récupérable à la demande — jamais transporté par la synchronisation (état, réalignement). Une
    // sauvegarde ou un export de l'espace le porte comme le reste de `files/` (même règle que `recordings`).
    // Fichiers du dossier de récupération (`files/recovery/<entrée>/`, T1c) : propres au poste, même règle ; aucune ligne
    // ne les rattache à un projet (colonne `origin_project_id`) : toujours reportés entiers au réalignement.
    stationFileDirs: ['.copies', RECOVERY_DIR],
  },
  /** Portée (R-48, lot L0) : relevé cumulatif de tout l'espace, gardé partout (lu par le contrôle d'intégrité). */
  tableScopes: { sync_station_event_ranges: { kind: 'workspace' } },
  /**
   * Port de lecture des copies partielles (lot L5-3, REP-20261009-0930 point 2) : le noyau lit les documents
   * `item`/`project` détenus dans `sync_copy_documents` quand la ligne réelle est absente — lecture seule.
   */
  stationCopies: stationCopiesPorts,
};
