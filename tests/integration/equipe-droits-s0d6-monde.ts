/**
 * Montage de l'étude S0-D6 (chantier EQUIPE-DROITS, D-276) : un point et des postes dont le logiciel n'a pas les mêmes
 * migrations d'un module témoin. Aides **copiées** de `tests/integration/sync-realign.test.ts` (`app`, `listen`, `setup`,
 * `joinPoste`, `craftOp`) et réduites à ce que l'étude mesure ; aucun essai existant n'est importé ni modifié.
 *
 * Le module témoin imite `access_roles` : une table **répliquée**, de portée **espace**
 * (`src/backend/modules/access/index.ts` l. 129 et l. 159), avec une ligne d'identifiant fixe posée par la première
 * migration (comme les rôles système, `access.0003`, `INSERT OR IGNORE`) et une seconde migration qui ajoute une colonne
 * (`reglage`, pour `profile`), remplit la ligne d'identifiant fixe en vidant ses `permissions` (ce que ferait la
 * proposition (e) de la consigne pour la migration de S3a) et crée une ligne d'identifiant fixe nouvelle (comme le rôle
 * système « Suppression » et les exemples livrés).
 *
 * « Logiciel d'avant » : le module **sans** `s0d6.0002` (précédent : `migrations.filter`,
 * `tests/integration/sm14-donner-reprendre.test.ts` l. 106). « Logiciel à jour » : avec.
 */
import { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, initialHlc } from '../../src/core/sync';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

export const TABLE = 's0d6_roles';
export const ID_SYSTEME = 'systeme-temoin';
/** Permissions de la ligne d'identifiant fixe telles que la première migration les pose (rôle système d'avant). */
export const PERMISSIONS_SYSTEME_AVANT = '["lire","ecrire","supprimer"]';
/** Réglage que la seconde migration pose sur la ligne d'identifiant fixe. */
export const REGLAGE_SYSTEME = '{"profil":"systeme"}';
/** Ligne d'identifiant fixe que la seconde migration crée (rôle système nouveau, exemple livré). */
export const ID_EXEMPLE = 'exemple-temoin';
export const REGLAGE_EXEMPLE = '{"profil":"exemple"}';
export const MIGRATION_2 = 's0d6.0002_reglage';

export type Logiciel = 'avant' | 'a-jour';

export function temoinS0d6(logiciel: Logiciel): BackendModule {
  const migrations: BackendModule['migrations'] = [
    {
      id: 's0d6.0001_roles',
      description: 'S0-D6 : table témoin répliquée de portée espace, avec une ligne d’identifiant fixe',
      up: (db) => {
        db.exec(`CREATE TABLE ${TABLE} (id TEXT PRIMARY KEY, name TEXT NOT NULL, permissions TEXT NOT NULL);`);
        db.run(`INSERT OR IGNORE INTO ${TABLE} (id, name, permissions) VALUES (?, 'Système témoin', ?)`, ID_SYSTEME, PERMISSIONS_SYSTEME_AVANT);
      },
    },
    {
      id: MIGRATION_2,
      description: 'S0-D6 : colonne « reglage », remplie pour la ligne d’identifiant fixe dont les permissions sont vidées',
      up: (db) => {
        db.exec(`ALTER TABLE ${TABLE} ADD COLUMN reglage TEXT;`);
        db.run(`UPDATE ${TABLE} SET reglage = ?, permissions = '[]' WHERE id = ?`, REGLAGE_SYSTEME, ID_SYSTEME);
        // Ligne d'identifiant fixe **créée** par la migration (comme le rôle système « Suppression » et les exemples livrés).
        db.run(`INSERT OR IGNORE INTO ${TABLE} (id, name, permissions, reglage) VALUES (?, 'Exemple témoin', '[]', ?)`, ID_EXEMPLE, REGLAGE_EXEMPLE);
      },
    },
  ];
  return {
    id: 's0d6',
    migrations: logiciel === 'a-jour' ? migrations : migrations.filter((m) => m.id !== MIGRATION_2),
    replication: { replicatedTables: [TABLE] },
    tableScopes: { [TABLE]: { kind: 'workspace' } },
  };
}

export const modulesDe = (logiciel: Logiciel): BackendModule[] => [...BACKEND_MODULES, temoinS0d6(logiciel)];

export interface LigneTemoin {
  id: string;
  name: string;
  permissions: string;
  /** Absent : la table n'a pas la colonne (logiciel d'avant). */
  reglage?: string | null;
}

export const lignes = (b: BackendApp): LigneTemoin[] => b.requireSession().db.all<LigneTemoin>(`SELECT * FROM ${TABLE} ORDER BY id`);
export const ligne = (b: BackendApp, id: string): LigneTemoin | undefined => b.requireSession().db.get<LigneTemoin>(`SELECT * FROM ${TABLE} WHERE id = ?`, id);
export const aLaMigration2 = (b: BackendApp): boolean => !!b.requireSession().db.get(`SELECT 1 AS x FROM _migrations WHERE id = ?`, MIGRATION_2);
export const etat = (b: BackendApp, key: string): string | null => b.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, key)?.value ?? null;

export interface Monde {
  env: TestEnv;
  root: string;
  /** Poste d'origine (Camille, administratrice). */
  a: BackendApp;
  /** Application du point (remplacée par `redemarrerLePoint`). */
  point: () => BackendApp;
  url: string;
  alpha: string;
  beta: string;
  camille: { id: string };
  lou: { id: string };
  noor: { id: string };
  assignBeta: { id: string };
  jeton: (accountId: string) => Promise<string>;
  /** Poste neuf : jonction sur le point avec le logiciel donné. */
  joindre: (nom: string, logiciel: Logiciel, token: string) => Promise<{ b: BackendApp; dir: string }>;
  /** Ouvre un espace existant avec le logiciel donné (mise à jour d'un poste : les migrations manquantes passent à l'ouverture). */
  rouvrir: (nom: string, logiciel: Logiciel, dir: string) => Promise<BackendApp>;
  /** Arrête le point et le rouvre, sur le même port et le même dossier, avec le logiciel donné (mise à jour du point). */
  redemarrerLePoint: (logiciel: Logiciel) => Promise<void>;
  fermer: () => Promise<void>;
}

/**
 * Espace d'équipe à deux projets ; Noor collaboratrice sur Alpha et Beta (l'attribution de Beta est retirable : c'est le
 * retrait d'accès qui déclenche le réalignement, comme dans l'essai d'origine) ; Camille administre. Deux lignes
 * « d'avant » dans la table témoin. Le poste d'origine et le point tournent avec les logiciels donnés ; l'archive du
 * point est faite par le logiciel du poste d'origine.
 */
export async function monde(opts: { origine: Logiciel; point: Logiciel; avantArchive?: (a: BackendApp) => void }): Promise<Monde> {
  const env = testEnv();
  const arrets: (() => Promise<void>)[] = [];
  try {
    return await construire(env, opts, arrets);
  } catch (e) {
    // Montage refusé (c'est parfois la mesure) : rien ne reste ouvert.
    for (const f of arrets) await f().catch(() => undefined);
    env.cleanup();
    throw e;
  }
}

async function construire(env: TestEnv, opts: { origine: Logiciel; point: Logiciel; avantArchive?: (a: BackendApp) => void }, arrets: (() => Promise<void>)[]): Promise<Monde> {
  const root = env.root;
  const app = (name: string, logiciel: Logiciel): BackendApp =>
    env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: modulesDe(logiciel) });

  const a = app('Camille', opts.origine);
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const noor = await a.call('access.createAccount', { name: 'Noor' });
  const collab = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } });
  // Lignes « d'avant » (rôles créés avant la mise à jour) : connues du point dès l'état initial.
  a.requireSession().db.run(`INSERT INTO ${TABLE} (id, name, permissions) VALUES ('avant-etroit', 'Rôle d’avant étroit', '["lire"]'), ('avant-large', 'Rôle d’avant large', '["lire","ecrire","supprimer"]')`);
  opts.avantArchive?.(a);
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });

  const pointDir = join(root, 'point');
  let p = app('Point', opts.point);
  let authority: PointAuthority | null = null;
  let server: Server | null = null;
  let port = 0;
  const demarrer = async (archiveInitiale: string | undefined): Promise<void> => {
    await openPointWorkspace(p, pointDir, archiveInitiale);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(port, '127.0.0.1', () => r()));
    port = (server!.address() as AddressInfo).port;
  };
  const arreter = async (): Promise<void> => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((r) => server!.close(() => r()));
    }
    server = null;
    authority?.close();
    authority = null;
  };
  arrets.push(arreter);
  await demarrer(archive);
  const url = `http://127.0.0.1:${port}`;
  const jeton = async (accountId: string): Promise<string> =>
    ((await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json()) as { token: string }).token;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: await jeton(camille.id) });
  await a.call('sync.register');

  let n = 0;
  return {
    env,
    root,
    a,
    point: () => p,
    url,
    alpha,
    beta,
    camille,
    lou,
    noor,
    assignBeta,
    jeton,
    joindre: async (nom, logiciel, token) => {
      const b = app(nom, logiciel);
      const dir = join(root, 'espaces', nom);
      await b.call('sync.join', { url, profile: 'poste', token, directory: dir });
      return { b, dir };
    },
    rouvrir: async (nom, logiciel, dir) => {
      const b = app(nom, logiciel);
      await b.call('workspace.open', { directory: dir });
      return b;
    },
    redemarrerLePoint: async (logiciel) => {
      await arreter();
      await p.call('workspace.close');
      n += 1;
      p = app(`Point-${n}`, logiciel);
      await demarrer(undefined);
    },
    fermer: async () => {
      await arreter();
      env.cleanup();
    },
  };
}

/** Écriture du journal façonnée (modèle : `craftOp`, `tests/integration/sync-realign.test.ts` l. 198), « à envoyer ». */
export function ecritureFaconnee(b: BackendApp, op: { method: string; params: unknown; createdIds?: string[]; accountId: string; accountName: string; node: string }): string {
  const id = newId();
  const now = new Date().toISOString();
  b.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, updated_at) VALUES (?, ?, ?, ?, '{}', ?, ?, ?, ?, ?, 'pending', NULL, 1, ?)`,
    id,
    op.method,
    JSON.stringify(op.params),
    JSON.stringify(op.createdIds ?? []),
    op.accountId,
    op.accountName,
    now,
    formatHlc(initialHlc(op.node)),
    op.node,
    now,
  );
  return id;
}

export const ecriture = (b: BackendApp, id: string): { state: string; reason: string | null; error: string | null } | undefined =>
  b.requireSession().db.get<{ state: string; reason: string | null; error: string | null }>(`SELECT state, reason, error FROM sync_ops WHERE id = ?`, id);
