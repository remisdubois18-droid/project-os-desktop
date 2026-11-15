/**
 * Dossiers de fichiers qui suivent les lignes d'une table à portée (`BackendModule.objectFileDirs` ; tranche T1 de la
 * fiche `sync-documents`, chantier `sync-fichiers-hors-portee`, R-48 b) — essais unitaires sur dossiers façonnés,
 * jamais ouverts comme espaces, sans réseau :
 * - déclarations des modules réels : tables et colonnes présentes dans le schéma migré, tables à portée, aucun dossier
 *   propre au poste ; contrôle des déclarations incohérentes (refus interne, jamais un service partiel) ;
 * - recherche des entrées sans ligne (`objectFileStrays`) : correspondance exacte des noms gardés, dossier plus
 *   profond déclaré épargné, comparaison étroite des dossiers déclarés, élément qui n'est pas un dossier ;
 *   retrait asynchrone, fichiers en lecture seule compris ;
 * - retrait à la jonction seulement (`removeStationData`, contexte `join`), jamais au premier démarrage du point ;
 * - audit de portée du réalignement (`reportStationData`) : une entrée sans ligne refuse l'échange.
 * L'essai de bout en bout (deux applications, un point réel) est `tests/integration/sync-etat-reduit-fichiers-objets.test.ts`.
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { reportStationData } from '../../src/backend/modules/sync/realign';
import { objectFileDirsOf } from '../../src/backend/modules/sync/scopes';
import { objectFileOwners, objectFileStrays, pruneObjectFileStrays, pruneServedCopyFiles, removeStationData, stationDataOf } from '../../src/backend/modules/sync/station';
import type { BackendModule, ObjectFileDirDeclaration } from '../../src/backend/modules/types';
import { removeTreeSync } from '../../src/backend/util/files';
import { workspacePaths } from '../../src/backend/workspace/layout';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) removeTreeSync(r);
});
const tmp = () => {
  const r = mkdtempSync(join(tmpdir(), 'fichiers-objets-'));
  roots.push(r);
  return r;
};

/** Module témoin : objets à portée projet, modèles à portée espace, dossier propre au poste. */
function temoin(dirs: ObjectFileDirDeclaration[] = [
  { table: 'temoin_objets', idColumn: 'id', dir: 'temoin' },
  { table: 'temoin_modeles', idColumn: 'id', dir: 'temoin/modeles' },
]): BackendModule {
  return {
    id: 'temoin',
    migrations: [],
    replication: { stationTables: ['temoin_poste'], stationFileDirs: ['temoin-poste'], uncapturedMethods: ['temoin.*'] },
    tableScopes: {
      temoin_objets: { kind: 'project', project: { column: 'project_id' } },
      temoin_modeles: { kind: 'workspace' },
    },
    objectFileDirs: dirs,
  };
}

const SCHEMA = `
  CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT);
  CREATE TABLE events (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, at TEXT, actor_id TEXT, actor_name TEXT, project_id TEXT, entity_kind TEXT NOT NULL, entity_id TEXT NOT NULL, action TEXT NOT NULL, changes TEXT NOT NULL DEFAULT '[]', data TEXT, correlation_id TEXT);
  CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE sync_ops (local_seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, method TEXT NOT NULL, params TEXT, created_ids TEXT NOT NULL DEFAULT '[]', base_revs TEXT NOT NULL DEFAULT '{}', account_id TEXT NOT NULL, account_name TEXT NOT NULL, at TEXT NOT NULL, hlc TEXT, node TEXT, state TEXT NOT NULL, reason TEXT, transactions INTEGER NOT NULL DEFAULT 0, error TEXT, point_seq INTEGER, updated_at TEXT NOT NULL);
  CREATE TABLE sync_station_event_ranges (seq INTEGER PRIMARY KEY AUTOINCREMENT, first_seq INTEGER NOT NULL, last_seq INTEGER NOT NULL, count INTEGER NOT NULL CHECK (count >= 1), context TEXT NOT NULL CHECK (context IN ('initial-state', 'join', 'scope', 'realign')), project_id TEXT, removed_at TEXT NOT NULL, CHECK (first_seq <= last_seq));
  CREATE TABLE temoin_objets (id TEXT PRIMARY KEY, project_id TEXT);
  CREATE TABLE temoin_modeles (id TEXT PRIMARY KEY);
  CREATE TABLE temoin_poste (id TEXT PRIMARY KEY, project_id TEXT);
  CREATE TABLE autre_poste (id TEXT PRIMARY KEY, project_id TEXT);
`;

/** Second module témoin : une table propre au poste, aucun dossier (sa ligne ne résout jamais une entrée d'un autre module). */
const autre: BackendModule = { id: 'autre', migrations: [], replication: { stationTables: ['autre_poste'], uncapturedMethods: ['autre.*'] } };

/** Copie façonnée : base au nom attendu, une ligne d'objet et de modèle gardées, dossiers et fichiers posés. */
function copy(rows = `INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'); INSERT INTO temoin_objets (id, project_id) VALUES ('obj-a', 'alpha'); INSERT INTO temoin_modeles (id) VALUES ('mod-a');`): string {
  const dir = tmp();
  const db = new SqliteDb(workspacePaths(dir).db);
  try {
    db.exec(SCHEMA);
    db.exec(rows);
  } finally {
    db.close();
  }
  const put = (rel: string, text = 'x', readOnly = false) => {
    const p = join(dir, 'files', ...rel.split('/'));
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, text);
    if (readOnly) chmodSync(p, 0o444);
  };
  put('temoin/obj-a/copie.txt');
  put('temoin/obj-a/versions/v1-copie.txt', 'v1', true);
  put('temoin/obj-b/versions/v1-secret.txt', 'SECRET', true);
  put('temoin/orphelin.txt');
  put('temoin/modeles/mod-a/v1-modele.odt');
  put('temoin/modeles/mod-b/v1-modele.odt', 'modele perdu', true);
  put('Temoin/obj-c/fichier.txt');
  put('temoin-poste/donnee.txt');
  put('autre/garde.txt');
  return dir;
}

function strays(dir: string, modules: readonly BackendModule[]) {
  const db = new SqliteDb(workspacePaths(dir).db, { readOnly: true });
  try {
    const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
    return objectFileStrays(dir, objectFileOwners(db, objectFileDirsOf(modules), present));
  } finally {
    db.close();
  }
}

describe('déclarations des dossiers de fichiers d’objets', () => {
  it('modules réels : réunions, documents, modèles déclarés sur des tables à portée, colonnes présentes, aucun dossier propre au poste', () => {
    const dirs = objectFileDirsOf(BACKEND_MODULES);
    expect(dirs.map((d) => [d.module, d.dir, d.table, d.idColumn])).toEqual([
      // Pièces jointes de réunion sous `files/meetings/<réunion>/` (`meetings/service.ts`, `addAttachment`) : second tour.
      ['meetings', 'meetings', 'meeting_details', 'meeting_id'],
      ['documents', 'documents', 'document_details', 'document_id'],
      ['documents', 'documents/modeles', 'document_templates', 'id'],
      // Pièces jointes d'une carte sous `files/cards/<carte>/` (D2B, `cardfiles/service.ts`) : dossier qui suit la carte (`items`).
      ['cardfiles', 'cards', 'items', 'id'],
    ].sort((a, b) => BACKEND_MODULES.findIndex((m) => m.id === a[0]) - BACKEND_MODULES.findIndex((m) => m.id === b[0])));
    expect([...dirs.find((d) => d.dir === 'documents')!.nested]).toEqual(['modeles']);
    // Colonnes contrôlées contre le schéma réellement migré (toutes les migrations des modules).
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
      const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
      for (const d of dirs) expect(present.has(d.table), d.table).toBe(true);
      expect(() => objectFileOwners(db, dirs, present)).not.toThrow();
    } finally {
      db.close();
    }
    // Copies d'échange des connecteurs : propres au poste (constat voisin de la fiche, §2.15).
    expect(stationDataOf(BACKEND_MODULES).fileDirs).toEqual(expect.arrayContaining(['connectors', 'recordings', '.copies']));
    // Depuis DOC-1a (et DOC-2 pour les modèles), les documents déclarent leur réplication (lignes de détails, de versions, de modèles, fichiers de versions gérés par
    // empreinte, copie de travail propre au poste) ; l'import (REP-IMP) déclare seulement sa capture, sans table répliquée
    // (la concordance ne peut pas porter sur `stored_path`).
    expect(BACKEND_MODULES.find((m) => m.id === 'documents')!.replication).toMatchObject({
      replicatedTables: ['document_details', 'document_versions', 'document_templates', 'document_template_versions'],
      stationTables: ['document_working_copies', 'document_template_links'],
    });
    // REP-IMP-4 (I) : le fichier source d'un lot ne suit plus sa ligne (plus de `objectFileDirs`) : dossier propre au poste,
    // `stored_path` remis à NULL.
    expect(BACKEND_MODULES.find((m) => m.id === 'imports')!.replication).toEqual({
      uncapturedMethods: ['imports.mappings.*', 'imports.recordDocuments'],
      stationFileDirs: ['imports'],
      stationColumns: [{ table: 'import_batches', column: 'stored_path' }],
    });
    expect(stationDataOf(BACKEND_MODULES).fileDirs).toContain('imports');
    expect(dirs.some((d) => d.dir === 'imports')).toBe(false);
  });

  it.each([
    ['Temoin', 'segments en minuscules'],
    ['temoin/../x', 'segments en minuscules'],
    ['.contents', 'segments en minuscules'],
    ['temoin~1', 'segments en minuscules'],
    ['', 'segments en minuscules'],
    ['temoin/', 'segments en minuscules'],
    ['temoin-poste', 'dossier propre au poste'],
  ])('dossier « %s » refusé (%s)', (dir, why) => {
    expect(() => objectFileDirsOf([temoin([{ table: 'temoin_objets', idColumn: 'id', dir }])])).toThrow(new RegExp(why));
  });

  it('table propre au poste, table sans portée, nom invalide, double déclaration : refus interne', () => {
    expect(() => objectFileDirsOf([temoin([{ table: 'temoin_poste', idColumn: 'id', dir: 'x' }])])).toThrow(/propre au poste/);
    expect(() => objectFileDirsOf([temoin([{ table: 'inconnue', idColumn: 'id', dir: 'x' }])])).toThrow(/sans portée déclarée/);
    expect(() => objectFileDirsOf([temoin([{ table: 'temoin_objets', idColumn: 'id" OR 1', dir: 'x' }])])).toThrow(/nom de table ou de colonne invalide/);
    expect(() =>
      objectFileDirsOf([
        temoin([
          { table: 'temoin_objets', idColumn: 'id', dir: 'x' },
          { table: 'temoin_modeles', idColumn: 'id', dir: 'x' },
        ]),
      ]),
    ).toThrow(/déjà déclaré/);
    // Colonne déclarée absente de la copie : refus à l'emploi (état non servi).
    const dir = copy();
    expect(() => strays(dir, [temoin([{ table: 'temoin_objets', idColumn: 'absente', dir: 'temoin' }])])).toThrow(/colonne « temoin_objets\.absente » absente/);
  });
});

describe('entrées sans ligne des dossiers d’objets', () => {
  it('seules les entrées désignées par une ligne présente restent ; dossier plus profond épargné ; comparaison étroite ; lecture seule retirée', async () => {
    const dir = copy();
    const found = strays(dir, [temoin()]).map((s) => s.rel).sort();
    // Recette Windows (convention RW2-K-1, tests/integration/sync-historique-poste.test.ts) : sur un disque insensible à la
    // casse (NTFS), `put('Temoin/obj-c/…')` réutilise le dossier `temoin` déjà créé, aucune entrée « Temoin » n'existe.
    // Attente stricte là où le disque distingue les deux noms (Linux) ; la fusion n'est admise que si le disque réel ignore
    // la casse (sonde : « TEMOIN » ouvre l'entrée `temoin`). La comparaison étroite n'est alors pas exercée par ce cas.
    const fused = !readdirSync(join(dir, 'files')).includes('Temoin');
    if (fused) expect(existsSync(join(dir, 'files', 'TEMOIN')), 'fusion de « Temoin » admise seulement sur un disque insensible à la casse').toBe(true);
    const objC = `files/${fused ? 'temoin' : 'Temoin'}/obj-c`;
    expect(found).toEqual([objC, 'files/temoin/modeles/mod-b', 'files/temoin/obj-b', 'files/temoin/orphelin.txt'].sort());
    expect(await pruneObjectFileStrays(strays(dir, [temoin()]))).toBe(4);
    const files = join(dir, 'files');
    expect(readdirSync(join(files, 'temoin')).sort()).toEqual(['modeles', 'obj-a']);
    expect(readdirSync(join(files, 'temoin', 'modeles'))).toEqual(['mod-a']);
    expect(existsSync(join(files, 'temoin', 'obj-a', 'versions', 'v1-copie.txt'))).toBe(true);
    expect(existsSync(join(files, 'Temoin', 'obj-c'))).toBe(false);
    // Hors des dossiers déclarés : rien n'est touché.
    expect(existsSync(join(files, 'autre', 'garde.txt'))).toBe(true);
    expect(existsSync(join(files, 'temoin-poste', 'donnee.txt'))).toBe(true);
    expect(strays(dir, [temoin()])).toEqual([]);
  });

  it('table absente de la copie : aucune entrée gardée ; un fichier au nom du dossier déclaré est lui-même retiré', async () => {
    const dir = copy();
    const db = new SqliteDb(workspacePaths(dir).db);
    try {
      db.exec('DROP TABLE temoin_modeles');
    } finally {
      db.close();
    }
    expect(strays(dir, [temoin()]).map((s) => s.rel)).toEqual(expect.arrayContaining(['files/temoin/modeles/mod-a', 'files/temoin/modeles/mod-b']));
    const dir2 = copy();
    removeTreeSync(join(dir2, 'files', 'temoin', 'modeles'));
    writeFileSync(join(dir2, 'files', 'temoin', 'modeles'), 'pas un dossier');
    expect(strays(dir2, [temoin()]).map((s) => s.rel)).toContain('files/temoin/modeles');
    await pruneObjectFileStrays(strays(dir2, [temoin()]));
    expect(existsSync(join(dir2, 'files', 'temoin', 'modeles'))).toBe(false);
  });

  it('copie servie au réalignement : dossiers propres au poste et entrées sans ligne retirés ; tables intactes', async () => {
    const dir = copy();
    expect(await pruneServedCopyFiles(dir, [temoin()])).toBe(5);
    expect(existsSync(join(dir, 'files', 'temoin-poste'))).toBe(false);
    expect(existsSync(join(dir, 'files', 'temoin', 'obj-b'))).toBe(false);
    expect(existsSync(join(dir, 'files', 'temoin', 'obj-a'))).toBe(true);
    const db = new SqliteDb(workspacePaths(dir).db, { readOnly: true });
    try {
      expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM temoin_objets')!.n).toBe(1);
    } finally {
      db.close();
    }
  });
});

describe('retrait à la jonction et audit du réalignement', () => {
  it('jonction : entrées sans ligne retirées ; premier démarrage du point : fichiers d’objets intacts', async () => {
    const joined = copy();
    const r = await removeStationData(joined, [temoin()], 'join');
    expect(r.objectFiles).toBe(4);
    expect(r.fileDirs).toEqual(['temoin-poste']);
    expect(existsSync(join(joined, 'files', 'temoin', 'obj-b'))).toBe(false);
    expect(existsSync(join(joined, 'files', 'temoin', 'obj-a', 'copie.txt'))).toBe(true);
    const point = copy();
    const r2 = await removeStationData(point, [temoin()], 'initial-state');
    expect(r2.objectFiles).toBe(0);
    expect(existsSync(join(point, 'files', 'temoin', 'obj-b', 'versions', 'v1-secret.txt'))).toBe(true);
    expect(existsSync(join(point, 'files', 'temoin', 'orphelin.txt'))).toBe(true);
  });

  it('réalignement : une entrée sans ligne remise refuse l’échange ; nettoyée d’abord, le report passe', async () => {
    const ancienne = copy();
    const servie = copy();
    const run = () => reportStationData({ oldDirectory: ancienne, prepDirectory: servie, modules: [temoin()], accountId: 'acc-1', seq: 4, now: '2026-10-16T12:00:00.000Z' });
    expect(run).toThrow(/Copie préparée hors de la portée du compte \(fichiers sans ligne remise : .*files\/temoin\/obj-b/);
    const dropped = await pruneServedCopyFiles(servie, [temoin()]);
    const report = reportStationData({ oldDirectory: ancienne, prepDirectory: servie, modules: [temoin()], accountId: 'acc-1', seq: 4, now: '2026-10-16T12:00:00.000Z', servedFilesDropped: dropped });
    expect(report.servedFilesDropped).toBe(5);
    // Dossier propre au poste reporté depuis l'ancienne copie (les données de ce poste), jamais celui de la copie servie.
    expect(existsSync(join(servie, 'files', 'temoin-poste', 'donnee.txt'))).toBe(true);
    expect(existsSync(join(servie, 'files', 'temoin', 'obj-b'))).toBe(false);
  });

  it('réalignement : entrée d’un dossier propre au poste nommée par une ligne de sa table propre au poste (id, project_id) — projet perdu : non reportée ; projet gardé, portée espace ou non résolue : reportée', async () => {
    // Second tour (relecture du chantier) : `files/connectors/<connexion>/` d'une connexion sur un projet perdu était
    // reporté alors que la ligne de la connexion ne l'était pas (son `file_path` est un chemin externe, rien ne le
    // résolvait). Résolution par la table propre au poste **du module déclarant** seulement : une ligne d'un autre
    // module au même nom ne décide jamais (`autre-b`).
    const base = `INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'); INSERT INTO temoin_objets (id, project_id) VALUES ('obj-a', 'alpha'); INSERT INTO temoin_modeles (id) VALUES ('mod-a');`;
    const ancienne = copy(
      `${base} INSERT INTO projects (id, name) VALUES ('beta', 'Beta');
       INSERT INTO temoin_poste (id, project_id) VALUES ('poste-a', 'alpha'), ('poste-b', 'beta'), ('poste-e', NULL);
       INSERT INTO autre_poste (id, project_id) VALUES ('autre-b', 'beta');`,
    );
    for (const name of ['poste-a', 'poste-b', 'poste-e', 'autre-b', 'inconnu']) {
      mkdirSync(join(ancienne, 'files', 'temoin-poste', name, 'sync-1'), { recursive: true });
      writeFileSync(join(ancienne, 'files', 'temoin-poste', name, 'sync-1', 'avant-suivi.csv'), name === 'poste-b' ? 'MARQUEUR BETA' : name);
    }
    const servie = copy();
    const modules = [temoin(), autre];
    const dropped = await pruneServedCopyFiles(servie, modules);
    const report = reportStationData({ oldDirectory: ancienne, prepDirectory: servie, modules, accountId: 'acc-1', seq: 5, now: '2026-10-17T12:00:00.000Z', servedFilesDropped: dropped });
    expect(report.removedProjects).toEqual(['beta']);
    expect(report.stationTables.temoin_poste).toEqual({ copied: 2, dropped: 1 });
    // `poste-b` (ligne du projet perdu) n'est pas reporté ; tout le reste l'est, `donnee.txt` (non résolu) compris.
    expect(report.stationFiles).toEqual({ copied: 5, dropped: 1 });
    expect(readdirSync(join(servie, 'files', 'temoin-poste')).sort()).toEqual(['autre-b', 'donnee.txt', 'inconnu', 'poste-a', 'poste-e']);
    expect(existsSync(join(servie, 'files', 'temoin-poste', 'poste-a', 'sync-1', 'avant-suivi.csv'))).toBe(true);
  });
});
