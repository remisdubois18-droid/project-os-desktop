/**
 * Chantier `realign-copie-chaque-cycle` (constat CS-1 des relectures de la fiche `uc08-visibilite` ; UC42 point de
 * synchronisation, R-48, ADR-K11 §B.1, règle B du lot L5-3) : la portée « courante » que le poste compare à la
 * portée servie ne compte que les projets que le point sert **comme projets réels** (lecture entière du projet),
 * jamais les copies partielles (gouvernées par leurs documents servis et retirés au tirage), et elle est décidée
 * sans inscrire de refus au Journal.
 *
 * Avant le correctif (tête `e034ecd4`), prouvé par les sondes B1 et S10 de la fiche :
 * - (a) un poste qui détient une copie partielle (titulaire qui lit le type « action », la règle « @moi » ou un objet
 *   seul) se réaligne à **chaque** synchronisation : la comparaison locale comptait les copies (lues par la permission
 *   dérivée « copie ») alors que la portée servie n'en contient jamais ;
 * - (b) la réception des contenus partagés jugeait « lu » un projet listé en résumé projeté ou détenu en copie, par
 *   un appel `projects.get` contrôlé : refus inscrit sous le nom du titulaire, ou contenu demandé au point qui le
 *   refuse (il ne le sert qu'au lecteur du projet entier) ;
 * - (c) la comparaison locale inscrivait un refus `projects.get` sous le nom du titulaire, puis réalignait encore au
 *   cycle suivant.
 *
 * Couvert ici, avec un point réel (et un relais qui retire `scopeChanged` pour la comparaison locale seule) :
 * - copie partielle stable : trois synchronisations, aucun `sync.scope_changed`, `sync.realigned` ni refus, aucun état
 *   réduit redemandé, sauvegarde automatique témoin intacte ; titulaire qui lit des projets entiers sans « Lister » ;
 * - restriction au point d'un poste à lignes réelles, avec et sans signal du point, avec un partage actif : **un**
 *   réalignement, aucun refus, aucun contenu demandé ; stable ensuite ;
 * - réalignement légitime toujours détecté : perte réelle (avec et sans signal), gain d'un projet jamais servi, gain
 *   de la lecture entière d'un projet détenu en copie ;
 * - même décision des deux côtés : réception `entire` ⇔ `accountReadsProject` du point ;
 * - mode individuel inchangé.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { accessService } from '../../src/backend/modules/access';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SHA = 'a'.repeat(64);
let env: TestEnv;
let root: string;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
const relays: Server[] = [];
afterEach(async () => {
  for (const s of relays.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: [...BACKEND_MODULES, temoin()] });
}

/**
 * Module témoin des contenus partagés (même forme que celui de `sync-realign.test.ts`, réduit aux partages) :
 * partages répliqués de portée « projet », contenus et file propres au poste.
 */
function temoin(): BackendModule {
  return {
    id: 'temoin',
    migrations: [
      {
        id: 'temoin.0001_partages',
        description: 'partages de test des contenus partagés (CS-1)',
        up: (db) =>
          db.exec(`
            CREATE TABLE temoin_shares (id TEXT PRIMARY KEY, project_id TEXT, kind TEXT, author_account_id TEXT, sha256 TEXT, size INTEGER, state TEXT, state_at TEXT, state_by_account_id TEXT, retention_due_at TEXT, retention_auto INTEGER);
            CREATE TABLE temoin_contenus (share_id TEXT NOT NULL, direction TEXT NOT NULL, account_id TEXT NOT NULL, project_id TEXT, kind TEXT, sha256 TEXT, size INTEGER, content BLOB, state TEXT NOT NULL, received_at TEXT, notice TEXT, PRIMARY KEY (share_id, direction, account_id));
            CREATE TABLE temoin_file (id TEXT PRIMARY KEY, method TEXT, params TEXT, created_at TEXT, account_id TEXT, account_name TEXT);
          `),
      },
    ],
    replication: {
      replicatedTables: ['temoin_shares'],
      stationTables: ['temoin_contenus', 'temoin_file'],
      sharedContent: {
        sharesTable: 'temoin_shares',
        methods: { publish: ['temoin.sharePublish'], stop: ['temoin.shareStop'], purge: ['temoin.sharePurge'] },
        contentTable: 'temoin_contenus',
        outboxTable: 'temoin_file',
        outboxMethods: [],
      },
    },
    tableScopes: { temoin_shares: { kind: 'project', project: { column: 'project_id' } } },
  };
}

type Who = 'noor' | 'tia' | 'carla' | 'obi' | 'ocap' | 'pia';

/**
 * Espace d'équipe à deux projets, point réel démarré sur l'archive, poste d'origine (Camille) inscrit. Comptes :
 * Noor (collaboration sur Alpha, projet entier) ; Tia (lecture du type « action » sur l'espace) ; Carla (lecture de
 * l'espace sous la règle « responsable = @moi ») ; Obi (lecture d'un seul objet d'Alpha) ; Ocap (capacité
 * `items.get` sur le type « action », sans lecture de projet ni liste) ; Pia (capacité « Lire un projet » seule sur
 * l'espace : projets entiers, sans « Lister les projets »). `pre` : écritures faites avant l'archive.
 */
async function setup(pre?: (a: BackendApp, alpha: string) => void) {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action de Carla', fields: { responsable: 'Carla' } });
  await a.call('items.create', { projectId: alpha, typeKey: 'decision', title: 'Décision du projet' });
  const obiItem = (await a.call('items.create', { projectId: alpha, typeKey: 'decision', title: 'Décision d’Obi' })).id;
  await a.call('items.create', { projectId: beta, typeKey: 'decision', title: 'Décision de Beta' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const accounts = {} as Record<Who, { id: string; name: string }>;
  for (const [who, name] of [['noor', 'Noor'], ['tia', 'Tia'], ['carla', 'Carla'], ['obi', 'Obi'], ['ocap', 'Ocap'], ['pia', 'Pia']] as const) {
    accounts[who] = await a.call('access.createAccount', { name });
  }
  const READ = { kind: 'nature', nature: 'read' } as const;
  const collab = await a.call('access.createRole', { name: 'Collaboration', permissions: [{ grant: READ, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
  const typeRead = await a.call('access.createRole', { name: 'Lire les actions', permissions: [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }] });
  const mine = await a.call('access.createRole', { name: 'Mes objets', permissions: [{ grant: READ, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }] });
  const objRead = await a.call('access.createRole', { name: 'Lire un objet', permissions: [{ grant: READ, scope: { kind: 'object', objectId: obiItem } }] });
  const capRead = await a.call('access.createRole', { name: 'Lire une action', permissions: [{ grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'type', typeKey: 'action' } }] });
  const projGet = await a.call('access.createRole', { name: 'Lire les projets', permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: accounts.noor.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  await a.call('access.assign', { accountId: accounts.tia.id, roleId: typeRead.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: accounts.carla.id, roleId: mine.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: accounts.obi.id, roleId: objRead.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: accounts.ocap.id, roleId: capRead.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: accounts.pia.id, roleId: projGet.id, scope: { kind: 'workspace' } });
  if (pre) pre(a, alpha);
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  // Demandes reçues par le point (méthode et chemin), relais compris : état réduit, contenus.
  const seen: string[] = [];
  const original = server.listeners('request')[0] as (req: never, res: never) => void;
  server.removeAllListeners('request');
  server.on('request', (req, res) => {
    seen.push(`${req.method} ${req.url}`);
    original(req as never, res as never);
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    ((await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json()) as { token: string }).token;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: await token(camille.id) });
  await a.call('sync.register');
  return { a, p, url, seen, alpha, beta, accounts, roles: { collab }, token };
}
type Setup = Awaited<ReturnType<typeof setup>>;

/** Relais qui retire le signal `scopeChanged` des réponses de tirage : point qui n'envoie pas de signal. */
async function relayWithoutSignal(upstream: string): Promise<string> {
  const up = new URL(upstream);
  const forward = (req: import('node:http').IncomingMessage, onResponse: (r: import('node:http').IncomingMessage) => void) => {
    const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, onResponse);
    req.pipe(u);
  };
  const relay = createServer((req, res) => {
    if (!((req.url ?? '').startsWith('/v1/ops') && req.method === 'GET')) {
      return forward(req, (r) => {
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
    }
    forward(req, (r) => {
      const chunks: Buffer[] = [];
      r.on('data', (c) => chunks.push(c as Buffer));
      r.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { scopeChanged?: unknown };
          delete body.scopeChanged;
          const out = Buffer.from(JSON.stringify(body), 'utf8');
          const headers = { ...r.headers, 'content-length': String(out.length) };
          delete headers['transfer-encoding'];
          res.writeHead(r.statusCode ?? 500, headers);
          res.end(out);
        } catch {
          res.writeHead(500);
          res.end();
        }
      });
    });
  });
  relays.push(relay);
  await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
  return `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;
}

/** Poste B qui rejoint sous le jeton du compte (par le point ou un relais) ; compte choisi ; sauvegarde témoin posée. */
async function joinPoste(s: Setup, who: Who, via?: string): Promise<{ b: BackendApp; dir: string }> {
  const name = `B-${who}`;
  const b = app(name);
  const dir = join(root, 'espaces', name);
  await b.call('sync.join', { url: via ?? s.url, profile: 'poste', token: await s.token(s.accounts[who].id), directory: dir });
  await b.call('access.selectAccount', { accountId: s.accounts[who].id });
  mkdirSync(join(dir, 'files', 'backup', 'auto'), { recursive: true });
  writeFileSync(join(dir, 'files', 'backup', 'auto', 'temoin.posbackup'), 'x');
  return { b, dir };
}

/** Relevé d'un poste : événements de portée, refus inscrits, projets réels, copies de projet détenues. */
function stateOf(b: BackendApp) {
  const db = b.requireSession().db;
  return {
    scopeEvents: db.all<{ action: string }>(`SELECT action FROM events WHERE action IN ('sync.scope_changed', 'sync.realigned', 'sync.scope_restored') ORDER BY seq`).map((e) => e.action),
    denials: db.all<{ entity_id: string }>(`SELECT entity_id FROM events WHERE entity_kind = 'access_denial' ORDER BY seq`).map((d) => d.entity_id),
    real: db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id),
    projectCopies: db.all<{ id: string }>(`SELECT id FROM sync_copy_documents WHERE kind = 'project' ORDER BY id`).map((r) => r.id),
    needsRealign: db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'needs_realign'`)?.value ?? null,
    scopeRecord: JSON.parse(db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'scope_changed'`)?.value ?? 'null') as { source: string; resolvedAt: string | null } | null,
  };
}

const snapshots = (seen: string[], from: number) => seen.slice(from).filter((r) => r.startsWith('GET /v1/snapshot')).length;
const contents = (seen: string[], from: number) => seen.slice(from).filter((r) => r.includes('/v1/contents/')).length;

describe('CS-1 (a) : poste à copie partielle — aucune dérive de portée d’une synchronisation à l’autre', () => {
  for (const who of ['tia', 'carla', 'obi'] as const) {
    it(`titulaire ${who === 'tia' ? 'du type « action »' : who === 'carla' ? '« @moi »' : 'd’un objet seul'} : trois synchronisations sans réalignement ni refus`, async () => {
      const s = await setup();
      const { b, dir } = await joinPoste(s, who);
      const from = s.seen.length;
      for (let i = 1; i <= 3; i++) {
        const run = await b.call('sync.syncNow');
        expect(run.ok, run.message).toBe(true);
        expect(run.realigned).toBeUndefined();
        expect(run.needsRealign).toBeUndefined();
        const st = stateOf(b);
        // La copie partielle d'Alpha est bien détenue (document `project`), jamais une ligne réelle.
        expect(st.projectCopies).toEqual([s.alpha]);
        expect(st.real).toEqual([]);
        expect(st.scopeEvents).toEqual([]);
        expect(st.denials).toEqual([]);
        expect(st.needsRealign).toBeNull();
        expect(st.scopeRecord).toBeNull();
      }
      // Coût évité : aucun état réduit redemandé au point (un réalignement complet par cycle avant le correctif).
      expect(snapshots(s.seen, from)).toBe(0);
      // Sauvegarde automatique du poste intacte (le réalignement de chaque cycle l'effaçait, sonde B1).
      expect(existsSync(join(dir, 'files', 'backup', 'auto', 'temoin.posbackup'))).toBe(true);
    });
  }

  it('titulaire sans aucune lecture de projet (capacité `items.get` seule) : inchangé — aucune dérive', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'ocap');
    const from = s.seen.length;
    for (let i = 1; i <= 2; i++) {
      const run = await b.call('sync.syncNow');
      expect(run.ok, run.message).toBe(true);
      expect(run.realigned).toBeUndefined();
      const st = stateOf(b);
      expect(st.scopeEvents).toEqual([]);
      expect(st.denials).toEqual([]);
    }
    expect(snapshots(s.seen, from)).toBe(0);
  });

  it('titulaire qui lit des projets entiers sans « Lister les projets » : la portée servie (réelle) est la portée courante', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'pia');
    expect(stateOf(b).real).toEqual([s.alpha, s.beta].sort());
    const from = s.seen.length;
    for (let i = 1; i <= 2; i++) {
      const run = await b.call('sync.syncNow');
      expect(run.ok, run.message).toBe(true);
      expect(run.realigned).toBeUndefined();
      const st = stateOf(b);
      expect(st.real).toEqual([s.alpha, s.beta].sort());
      expect(st.scopeEvents).toEqual([]);
      expect(st.denials).toEqual([]);
    }
    expect(snapshots(s.seen, from)).toBe(0);
  });
});

describe('CS-1 (b) et (c) : restriction au point d’un poste à lignes réelles — un réalignement, aucun refus inscrit', () => {
  for (const who of ['tia', 'carla'] as const) {
    it(`${who}, sans signal du point (comparaison locale) : un réalignement au premier cycle, aucun refus, stable ensuite`, async () => {
      const s = await setup();
      const relay = await relayWithoutSignal(s.url);
      const asg = await s.a.call('access.assign', { accountId: s.accounts[who].id, roleId: s.roles.collab.id, scope: { kind: 'project', projectId: s.alpha } });
      await s.a.call('sync.syncNow');
      const { b } = await joinPoste(s, who, relay);
      expect(stateOf(b).real).toEqual([s.alpha]);
      await s.a.call('access.unassign', { id: asg.id });
      await s.a.call('sync.syncNow');

      const first = await b.call('sync.syncNow');
      expect(first.ok, first.message).toBe(true);
      expect(first.realigned).toBe(true);
      let st = stateOf(b);
      expect(st.scopeEvents).toEqual(['sync.scope_changed', 'sync.realigned']);
      expect(st.scopeRecord).toMatchObject({ source: 'poste' });
      expect(st.real).toEqual([]);
      // Aucune lecture interne contrôlée : aucun refus `projects.get` inscrit sous le nom du titulaire (sonde S10).
      expect(st.denials).toEqual([]);

      const from = s.seen.length;
      for (let i = 2; i <= 3; i++) {
        const run = await b.call('sync.syncNow');
        expect(run.ok, run.message).toBe(true);
        expect(run.realigned).toBeUndefined();
        st = stateOf(b);
        expect(st.scopeEvents).toEqual(['sync.scope_changed', 'sync.realigned']);
        expect(st.denials).toEqual([]);
        expect(st.projectCopies).toEqual([s.alpha]);
      }
      expect(snapshots(s.seen, from)).toBe(0);
    });

    it(`${who}, partage actif d’Alpha, signal du point : aucun refus, aucun contenu demandé ; un réalignement, stable ensuite`, async () => {
      const s = await setup((a, alpha) => {
        a.requireSession().db.run(`INSERT INTO temoin_shares (id, project_id, kind, author_account_id, sha256, size, state) VALUES ('sh-1', ?, 'texte', 'x', ?, 3, 'active')`, alpha, SHA);
      });
      const asg = await s.a.call('access.assign', { accountId: s.accounts[who].id, roleId: s.roles.collab.id, scope: { kind: 'project', projectId: s.alpha } });
      await s.a.call('sync.syncNow');
      const { b } = await joinPoste(s, who);
      expect(b.requireSession().db.all('SELECT id FROM temoin_shares')).toHaveLength(1);
      await s.a.call('access.unassign', { id: asg.id });
      await s.a.call('sync.syncNow');

      const from = s.seen.length;
      const first = await b.call('sync.syncNow');
      expect(first.ok, first.message).toBe(true);
      expect(first.realigned).toBe(true);
      let st = stateOf(b);
      expect(st.scopeRecord).toMatchObject({ source: 'point' });
      expect(st.denials).toEqual([]);
      // Le point ne sert le contenu qu'au lecteur du projet entier : jamais demandé pour ce compte.
      expect(contents(s.seen, from)).toBe(0);
      for (let i = 2; i <= 3; i++) {
        const run = await b.call('sync.syncNow');
        expect(run.ok, run.message).toBe(true);
        expect(run.realigned).toBeUndefined();
        st = stateOf(b);
        expect(st.scopeEvents).toEqual(['sync.scope_changed', 'sync.realigned']);
        expect(st.denials).toEqual([]);
      }
      expect(snapshots(s.seen, from)).toBe(1);
    });
  }

  it('copie partielle seule d’un projet dont une ligne de partage est présente : aucun contenu demandé au point, aucune copie attendue', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'tia');
    expect((await b.call('sync.syncNow')).ok).toBe(true);
    expect(stateOf(b).projectCopies).toEqual([s.alpha]);
    // Ligne de partage du projet détenu en copie, posée ici pour l'essai (le point ne la sert pas à ce compte) :
    // le projet n'est pas lu en entier — la permission dérivée « copie » n'ouvre pas les contenus partagés.
    b.requireSession().db.run(`INSERT INTO temoin_shares (id, project_id, kind, author_account_id, sha256, size, state) VALUES ('sh-copie', ?, 'texte', 'x', ?, 3, 'active')`, s.alpha, SHA);
    const from = s.seen.length;
    const run = await b.call('sync.syncNow');
    expect(run.ok, run.message).toBe(true);
    expect(contents(s.seen, from)).toBe(0);
    expect(b.requireSession().db.all(`SELECT share_id FROM temoin_contenus WHERE direction = 'received'`)).toEqual([]);
    expect(stateOf(b).denials).toEqual([]);
  });
});

describe('réalignement légitime toujours détecté', () => {
  it('perte réelle d’un projet lu en entier (signal du point) : réalignement, puis stable', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'noor');
    expect((await b.call('sync.syncNow')).realigned).toBeUndefined();
    const asg = (await s.a.call('access.assignments', {})).find((x: { accountId: string }) => x.accountId === s.accounts.noor.id)!;
    await s.a.call('access.unassign', { id: asg.id });
    await s.a.call('sync.syncNow');
    const run = await b.call('sync.syncNow');
    expect(run.ok, run.message).toBe(true);
    expect(run.realigned).toBe(true);
    expect(stateOf(b).real).toEqual([]);
    expect(stateOf(b).scopeRecord).toMatchObject({ source: 'point' });
    const again = await b.call('sync.syncNow');
    expect(again.realigned).toBeUndefined();
    expect(stateOf(b).scopeEvents).toEqual(['sync.scope_changed', 'sync.realigned']);
    expect(stateOf(b).denials).toEqual([]);
  });

  it('perte réelle sans signal du point : la comparaison locale la détecte, sans refus inscrit', async () => {
    const s = await setup();
    const relay = await relayWithoutSignal(s.url);
    const { b } = await joinPoste(s, 'noor', relay);
    const asg = (await s.a.call('access.assignments', {})).find((x: { accountId: string }) => x.accountId === s.accounts.noor.id)!;
    await s.a.call('access.unassign', { id: asg.id });
    await s.a.call('sync.syncNow');
    const run = await b.call('sync.syncNow');
    expect(run.ok, run.message).toBe(true);
    expect(run.realigned).toBe(true);
    const st = stateOf(b);
    expect(st.scopeRecord).toMatchObject({ source: 'poste' });
    expect(st.real).toEqual([]);
    expect(st.denials).toEqual([]);
  });

  it('gain d’un projet jamais servi (Beta attribuée au point) : réalignement, Beta réelle, puis stable', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'noor');
    expect(stateOf(b).real).toEqual([s.alpha]);
    await s.a.call('access.assign', { accountId: s.accounts.noor.id, roleId: s.roles.collab.id, scope: { kind: 'project', projectId: s.beta } });
    await s.a.call('sync.syncNow');
    const run = await b.call('sync.syncNow');
    expect(run.ok, run.message).toBe(true);
    expect(run.realigned).toBe(true);
    expect(stateOf(b).real).toEqual([s.alpha, s.beta].sort());
    const again = await b.call('sync.syncNow');
    expect(again.realigned).toBeUndefined();
    expect(stateOf(b).scopeEvents).toEqual(['sync.scope_changed', 'sync.realigned']);
  });

  it('gain de la lecture entière d’un projet détenu en copie : réalignement, projet réel, puis stable', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'tia');
    expect((await b.call('sync.syncNow')).ok).toBe(true);
    expect(stateOf(b).projectCopies).toEqual([s.alpha]);
    await s.a.call('access.assign', { accountId: s.accounts.tia.id, roleId: s.roles.collab.id, scope: { kind: 'project', projectId: s.alpha } });
    await s.a.call('sync.syncNow');
    const run = await b.call('sync.syncNow');
    expect(run.ok, run.message).toBe(true);
    expect(run.realigned).toBe(true);
    expect(stateOf(b).real).toEqual([s.alpha]);
    for (let i = 0; i < 2; i++) {
      const again = await b.call('sync.syncNow');
      expect(again.ok, again.message).toBe(true);
      expect(again.realigned).toBeUndefined();
    }
    const st = stateOf(b);
    expect(st.real).toEqual([s.alpha]);
    expect(st.scopeEvents).toEqual(['sync.scope_changed', 'sync.realigned']);
    expect(st.denials).toEqual([]);
  });
});

describe('même décision des deux côtés', () => {
  it('réception `entire` (aperçu du poste) ⇔ `accountReadsProject` (portée servie réelle du point), pour chaque compte et projet', async () => {
    const s = await setup();
    // Compte désactivé qui avait la collaboration sur tout l'espace : ni lu en entier, ni reçu.
    const ina = await s.a.call('access.createAccount', { name: 'Ina' });
    await s.a.call('access.assign', { accountId: ina.id, roleId: s.roles.collab.id, scope: { kind: 'workspace' } });
    await s.a.call('access.updateAccount', { id: ina.id, rev: ina.rev, active: false });
    expect((await s.a.call('sync.syncNow')).ok).toBe(true);
    const access = accessService(s.p.requireSession());
    // Le compte est bien connu du point, désactivé (sans quoi l'égalité serait acquise d'avance).
    expect(access.accounts().find((x) => x.id === ina.id)).toMatchObject({ active: false });
    const cells: string[] = [];
    for (const [who, id] of [...(Object.keys(s.accounts) as Who[]).map((w) => [w, s.accounts[w].id] as const), ['ina', ina.id] as const]) {
      for (const projectId of [s.alpha, s.beta]) {
        const entire = access.accountReach(id, projectId, s.p.modules) === 'entire';
        const reads = access.accountReadsProject(id, projectId);
        cells.push(`${who}:${projectId === s.alpha ? 'alpha' : 'beta'}:${entire}:${reads}`);
        expect(entire, `${who} / ${projectId}`).toBe(reads);
      }
    }
    // Au moins un cas de chaque sens : lecteurs entiers (Noor sur Alpha, Pia sur les deux) et lecteurs partiels.
    expect(cells).toContain('noor:alpha:true:true');
    expect(cells).toContain('noor:beta:false:false');
    expect(cells).toContain('pia:beta:true:true');
    expect(cells).toContain('tia:alpha:false:false');
    expect(cells).toContain('ina:alpha:false:false');
  });
});

describe('mode individuel', () => {
  it('inchangé : la synchronisation reste refusée hors équipe, aucune trace de portée ni de refus', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Solo');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'Solo'), name: 'Solo' });
    await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await expect(a.call('sync.syncNow')).rejects.toMatchObject({ code: 'VALIDATION' });
    const db = a.requireSession().db;
    expect(db.all(`SELECT action FROM events WHERE action LIKE 'sync.%' OR entity_kind = 'access_denial'`)).toEqual([]);
  });
});
