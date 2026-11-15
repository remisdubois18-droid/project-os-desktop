/**
 * Chantier `realign-magasin-sauvegardes` (tranche T1b de la fiche `sync-documents`, R-48 ; R-14, D-18, limite Q-16) —
 * essais unitaires du report du réalignement (`reportStationData`, `src/backend/modules/sync/realign.ts`) sur des
 * dossiers de base façonnés (jamais ouverts comme espaces), sans réseau ni session :
 * - **magasin des contenus** (`files/.contents`) : un contenu de la copie d'origine n'est reporté que s'il est désigné
 *   (a) par une ligne de la copie préparée, (b) par une ligne de la copie d'origine d'un projet gardé (`projectColumn` ;
 *   une table sans colonne de projet ne passe que par (a)), ou (c) par la référence de fichier d'une écriture de ce poste
 *   encore à envoyer dont le projet n'est pas perdu ; tout autre contenu désigné n'est pas reporté et il est compté au
 *   bilan, à part ceux d'une écriture non acceptée par le point (sort définitif : décision D-SD-9 du propriétaire) ;
 * - **sauvegardes automatiques du poste** (`files/backup/auto/`, `AUTO_BACKUP_DIR`) : reportées entières, dossiers
 *   temporaires d'une sauvegarde interrompue compris, dates gardées — aucune purge automatique (R-14) ;
 * - **retraits** : `realign.ts` et `station.ts` n'appellent jamais `rmSync` (retraits par `rmWithRetryAsync`, Windows).
 * Tour 2 (relecture du tour 1) : projet arrivé par tirage après la jonction puis perdu (preuve « perdu ») ; branches sans
 * essai (mutations M11, M14) ; sauvegardes reportées par liens durs, copie à défaut ; pertes antérieures dites au bilan
 * (écritures jamais acceptées dont l'effet disparaît, fichiers hors des emplacements déclarés).
 * Écrits et exécutés d'abord sur le code non corrigé (rouges), puis verts après correction.
 */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTO_BACKUP_DIR } from '../../src/core/backup/format';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { removeTreeSync } from '../../src/backend/util/files';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { reportStationData } from '../../src/backend/modules/sync/realign';
import type { BackendModule } from '../../src/backend/modules/types';

// Lien dur refusé à la demande (volume sans liens durs : FAT, exFAT, certains partages) : `linkSync` lève `EXDEV` tant
// que `liens.refus` est vrai, sinon il passe au vrai `linkSync` — toutes les autres fonctions de `node:fs` sont les vraies.
const liens = vi.hoisted(() => ({ refus: false, appels: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  const linkSync: typeof actual.linkSync = (existing, target) => {
    liens.appels += 1;
    if (liens.refus) throw Object.assign(new Error('EXDEV: cross-device link not permitted (essai)'), { code: 'EXDEV' });
    actual.linkSync(existing, target);
  };
  return { ...actual, default: { ...actual, linkSync }, linkSync };
});

const roots: string[] = [];
// Retraits sans `rmSync` (rejeu de la recette sous le Node d'Electron, Windows : fichiers en lecture seule refusés).
afterEach(() => {
  liens.refus = false;
  liens.appels = 0;
  for (const r of roots.splice(0)) removeTreeSync(r);
});
const tmp = () => {
  const r = mkdtempSync(join(tmpdir(), 'realign-magasin-'));
  roots.push(r);
  return r;
};

/**
 * Module témoin : une table de fichiers gérés **avec** colonne de projet (`temoin_fichiers`) et une **sans**
 * (`temoin_communs`, portée espace) ; une table de cibles par projet (preuves de portée des écritures).
 */
function temoin(): BackendModule {
  return {
    id: 'temoin',
    migrations: [],
    replication: {
      replicatedTables: ['temoin_cibles', 'temoin_fichiers', 'temoin_communs'],
      managedFiles: [
        { table: 'temoin_fichiers', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' },
        { table: 'temoin_communs', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size' },
      ],
    },
    tableScopes: {
      temoin_cibles: { kind: 'project', project: { column: 'project_id' } },
      temoin_fichiers: { kind: 'project', project: { column: 'cible_id', via: [{ table: 'temoin_cibles', key: 'id', column: 'project_id' }] } },
      temoin_communs: { kind: 'workspace' },
    },
  };
}

/** Tables lues par le report (forme minimale, comme `realign-report.test.ts`) et tables du témoin. */
const SCHEMA = `
  CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT);
  CREATE TABLE events (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, at TEXT, actor_id TEXT, actor_name TEXT, project_id TEXT, entity_kind TEXT NOT NULL, entity_id TEXT NOT NULL, action TEXT NOT NULL, changes TEXT NOT NULL DEFAULT '[]', data TEXT, correlation_id TEXT);
  CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE sync_ops (local_seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, method TEXT NOT NULL, params TEXT, created_ids TEXT NOT NULL DEFAULT '[]', base_revs TEXT NOT NULL DEFAULT '{}', account_id TEXT NOT NULL, account_name TEXT NOT NULL, at TEXT NOT NULL, hlc TEXT, node TEXT, state TEXT NOT NULL, reason TEXT, transactions INTEGER NOT NULL DEFAULT 0, error TEXT, point_seq INTEGER, updated_at TEXT NOT NULL);
  CREATE TABLE sync_station_event_ranges (seq INTEGER PRIMARY KEY AUTOINCREMENT, first_seq INTEGER NOT NULL, last_seq INTEGER NOT NULL, count INTEGER NOT NULL CHECK (count >= 1), context TEXT NOT NULL CHECK (context IN ('initial-state', 'join', 'scope', 'realign')), project_id TEXT, removed_at TEXT NOT NULL, CHECK (first_seq <= last_seq));
  CREATE TABLE temoin_cibles (id TEXT PRIMARY KEY, project_id TEXT);
  CREATE TABLE temoin_fichiers (id TEXT PRIMARY KEY, cible_id TEXT, project_id TEXT, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);
  CREATE TABLE temoin_communs (id TEXT PRIMARY KEY, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);
`;

function makeDir(): string {
  const dir = tmp();
  const db = new SqliteDb(workspacePaths(dir).db);
  try {
    db.exec(SCHEMA);
  } finally {
    db.close();
  }
  return dir;
}

function withDb<T>(dir: string, fn: (db: SqliteDb) => T): T {
  const db = new SqliteDb(workspacePaths(dir).db);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

const NOW = '2026-10-17T09:00:00.000Z';
/** Empreinte façonnée (64 caractères hexadécimaux) : `x` répété. */
const sha = (c: string) => c.repeat(64);
const C = {
  alpha: sha('a'), // ligne d'Alpha (projet gardé)
  beta: sha('b'), // ligne de Beta (projet perdu) seulement
  deux: sha('c'), // même contenu joint à Alpha et à Beta
  sansProjet: sha('d'), // ligne d'Alpha… dont la colonne de projet est nulle
  communPerdu: sha('e'), // table sans colonne de projet, ligne absente de la copie servie
  communServi: sha('f'), // table sans colonne de projet, ligne présente dans la copie servie (contenu absent)
  envoiAlpha: sha('1'), // référence d'une écriture encore à envoyer sur Alpha (aucune ligne)
  envoiBeta: sha('2'), // référence d'une écriture encore à envoyer sur Beta (projet perdu)
  envoiLocal: sha('3'), // référence d'une écriture encore à envoyer sur Gamma, créé sur ce poste (création encore à envoyer)
  acceptee: sha('4'), // référence d'une écriture acceptée par le point (aucune ligne)
  horsPortee: sha('5'), // référence d'une écriture déjà « hors de votre portée »
  orphelin: sha('6'), // contenu que rien ne désigne
  perdueAuReport: sha('7'), // référence d'une écriture passée « hors de votre portée » par ce réalignement
  // Relecture du tour 1 (défaut majeur) : Delta, arrivé par tirage après la jonction (absent de `served_scope`, aucune
  // écriture de ce poste ne l'a créé), puis perdu — sa ligne vivante et l'écriture encore à envoyer sur lui.
  deltaVif: sha('8'),
  envoiDelta: sha('9'),
  // Branches sans essai (mutation M11) : écritures sur Alpha (gardé) qui ne sont plus à envoyer, sans ligne qui désigne
  // leur contenu — acceptée par le point (ligne retirée depuis), refusée par le point.
  accepteeAlpha: sha('0'),
  refuseeAlpha: `${sha('a').slice(0, 63)}b`,
};

const fileRef = (h: string) => ({ sha256: h, size: 4, fileName: 'piece.txt' });
/** Nom d'empreinte porté par un dossier du magasin (élément qui n'est pas un fichier). */
const DOSSIER_EMPREINTE = `${sha('e').slice(0, 63)}f`;

/**
 * Copie d'origine : Alpha et Beta servis à la jonction (`served_scope`), Delta arrivé ensuite par tirage (absent de
 * `served_scope`, créé ailleurs), Gamma créé sur ce poste (sa création est encore à envoyer : jamais servi) ; lignes,
 * journal et magasin.
 */
function prepareOld(dir: string): void {
  withDb(dir, (db) => {
    db.exec(`
      INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'), ('beta', 'Beta'), ('gamma', 'Gamma'), ('delta', 'Delta');
      INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', 'alpha'), ('c-b', 'beta'), ('c-g', 'gamma'), ('c-d', 'delta');
      INSERT INTO sync_state (key, value) VALUES
        ('served_scope', '{"accountId":"acc-1","projects":["alpha","beta"],"reduced":true}'),
        ('token_account', '{"id":"acc-1","name":"Noor"}');
    `);
    db.run(
      `INSERT INTO temoin_fichiers (id, cible_id, project_id, path, sha256, size) VALUES
        ('f-a', 'c-a', 'alpha', 'files/x/a', ?, 4), ('f-b', 'c-b', 'beta', 'files/x/b', ?, 4),
        ('f-ca', 'c-a', 'alpha', 'files/x/ca', ?, 4), ('f-cb', 'c-b', 'beta', 'files/x/cb', ?, 4),
        ('f-n', 'c-a', NULL, 'files/x/n', ?, 4), ('f-d', 'c-d', 'delta', 'files/x/d', ?, 4),
        ('f-dossier', 'c-a', 'alpha', 'files/x/dossier', ?, 4)`,
      C.alpha,
      C.beta,
      C.deux,
      C.deux,
      C.sansProjet,
      C.deltaVif,
      DOSSIER_EMPREINTE,
    );
    db.run(`INSERT INTO temoin_communs (id, path, sha256, size) VALUES ('w-perdu', 'files/w/1', ?, 4), ('w-servi', 'files/w/2', ?, 4)`, C.communPerdu, C.communServi);
    const op = (id: string, params: unknown, state: string, reason: string | null, method = 'temoin.joindre', created: string[] = []) =>
      db.run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, node, state, reason, updated_at) VALUES (?, ?, ?, ?, '{}', 'acc-1', 'Noor', 't', 'n1', ?, ?, 't')`,
        id,
        method,
        JSON.stringify(params),
        JSON.stringify(created),
        state,
        reason,
      );
    // Gamma : créé sur ce poste, création encore à envoyer (jamais servi par le point, donc jamais « perdu »).
    op('op-creation-gamma', { name: 'Gamma' }, 'pending', null, 'projects.create', ['gamma', 'c-g']);
    op('op-envoi-alpha', { cibleId: 'c-a', fileRef: fileRef(C.envoiAlpha), projectId: 'alpha' }, 'pending', null);
    op('op-envoi-beta', { cibleId: 'c-b', fileRef: fileRef(C.envoiBeta), projectId: 'beta' }, 'pending', null);
    op('op-envoi-local', { cibleId: 'c-g', fileRef: fileRef(C.envoiLocal), projectId: 'gamma' }, 'pending', null);
    op('op-acceptee', { cibleId: 'c-b', fileRef: fileRef(C.acceptee), projectId: 'beta' }, 'applied', null);
    op('op-hors-portee', { cibleId: 'c-b', fileRef: fileRef(C.horsPortee), projectId: 'beta' }, 'local', 'out-of-scope');
    // Tous ses objets sont de Beta (la liste de références n'est pas un objet) : passée « hors de votre portée » ici.
    op('op-perdue', { cibleId: 'c-b', fileRefs: [fileRef(C.perdueAuReport)] }, 'pending', null);
    op('op-envoi-delta', { cibleId: 'c-d', fileRef: fileRef(C.envoiDelta), projectId: 'delta' }, 'pending', null);
    op('op-acceptee-alpha', { cibleId: 'c-a', fileRef: fileRef(C.accepteeAlpha), projectId: 'alpha' }, 'applied', null);
    op('op-refusee-alpha', { cibleId: 'c-a', fileRef: fileRef(C.refuseeAlpha), projectId: 'alpha' }, 'refused', null);
  });
  const contents = workspacePaths(dir).contents;
  mkdirSync(contents, { recursive: true });
  for (const h of Object.values(C)) writeFileSync(join(contents, h), `contenu ${h.slice(0, 1)}`);
  // Élément du magasin qui n'est pas une empreinte (temporaire) : jamais reporté, jamais compté.
  writeFileSync(join(contents, 'temporaire-en-cours'), 'x');
  // Dossier nommé comme une empreinte, désigné par une ligne d'Alpha (mutation M14) : pas un fichier — jamais reporté,
  // jamais compté, jamais parcouru.
  mkdirSync(join(contents, DOSSIER_EMPREINTE));
  writeFileSync(join(contents, DOSSIER_EMPREINTE, 'dedans.txt'), 'x');
}

/** Copie servie : Alpha seulement, ligne d'Alpha servie, ligne commune servie ; magasin vide (contenus absents du point). */
function prepareServed(dir: string): void {
  withDb(dir, (db) => {
    db.exec(`
      INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha');
      INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', 'alpha');
    `);
    db.run(`INSERT INTO temoin_fichiers (id, cible_id, project_id, path, sha256, size) VALUES ('f-a', 'c-a', 'alpha', 'files/x/a', ?, 4)`, C.alpha);
    db.run(`INSERT INTO temoin_communs (id, path, sha256, size) VALUES ('w-servi', 'files/w/2', ?, 4)`, C.communServi);
  });
}

const present = (dir: string, h: string) => existsSync(join(workspacePaths(dir).contents, h));

describe('T1b : report du magasin des contenus au réalignement', () => {
  it('seuls les contenus d’une ligne servie, d’une ligne d’un projet gardé ou d’une écriture encore à envoyer sont reportés ; les autres sont comptés', () => {
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    expect(report.keptProjects).toEqual(['alpha']);

    // Projets perdus : ligne de Beta seule, écriture encore à envoyer sur Beta, écritures « hors de votre portée » (avant
    // ou par ce report) ; Delta, arrivé par tirage après la jonction puis perdu : sa ligne vivante et l'écriture encore à
    // envoyer sur lui (défaut majeur du tour 1 : Delta, absent de `served_scope`, passait pour un projet local jamais
    // servi). Portée non prouvée : ligne dont le projet est nul, ligne d'une table sans colonne de projet absente de la
    // copie servie. Écriture refusée par le point sur Alpha, sans ligne : plus à envoyer. Rien de cela n'est reporté.
    for (const h of [C.beta, C.envoiBeta, C.horsPortee, C.perdueAuReport, C.deltaVif, C.envoiDelta, C.sansProjet, C.communPerdu, C.refuseeAlpha]) {
      expect(present(prepDir, h), h.slice(0, 1)).toBe(false);
    }
    // (a) ligne de la copie servie ; (b) ligne d'un projet gardé, contenu joint aussi à Beta compris ; (c) écritures encore
    // à envoyer sur Alpha et sur Gamma, projet créé sur ce poste (sa création, encore à envoyer, part au point avant elle).
    for (const h of [C.alpha, C.communServi, C.deux, C.envoiAlpha, C.envoiLocal]) expect(present(prepDir, h), h.slice(0, 1)).toBe(true);
    // Contenu d'une écriture déjà acceptée par le point (sur Beta, et sur Alpha sans ligne qui le désigne encore : M11),
    // contenu orphelin, temporaire, dossier nommé comme une empreinte (M14) : ni reportés ni comptés.
    for (const h of [C.acceptee, C.accepteeAlpha, C.orphelin]) expect(present(prepDir, h), h.slice(0, 1)).toBe(false);
    expect(existsSync(join(workspacePaths(prepDir).contents, 'temporaire-en-cours'))).toBe(false);
    expect(existsSync(join(workspacePaths(prepDir).contents, DOSSIER_EMPREINTE))).toBe(false);

    expect(report.contentsCarried).toBe(5);
    // Bilan : 4 contenus d'une ligne seulement non reportés ; les 5 d'une écriture de ce poste non acceptée par le point —
    // sur Beta (en attente, hors portée avant ou par ce report), sur Delta (en attente) et sur Alpha (refusée) — ne sont
    // plus comptés retirés : copiés au dossier de récupération (tranche T1c, D-SD-9 A, qui remplace le compte provisoire
    // `contentsUnsentDropped` de T1b).
    expect(report.contentsDropped).toBe(4);
    expect(report.recoveredByKind.contents).toBe(5);
    withDb(prepDir, (db) => {
      const trace = JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)!.data) as { summary: string; contentsDropped: number; recoveredByKind: { contents: number } };
      expect(trace).toMatchObject({ contentsDropped: 4, recoveredByKind: { contents: 5 } });
      expect(trace.summary).toContain('4 contenus du magasin');
      expect(trace.summary).toContain('gardés dans le dossier de récupération');
      expect(db.all<{ item_key: string }>(`SELECT item_key FROM sync_recovery_items WHERE kind = 'contents' ORDER BY item_key`).map((r) => r.item_key)).toEqual(
        [C.envoiBeta, C.horsPortee, C.perdueAuReport, C.envoiDelta, C.refuseeAlpha].sort(),
      );
      // L'écriture dont tous les objets sont de Beta est bien passée « hors de votre portée » par ce report.
      expect(db.get<{ state: string; reason: string }>(`SELECT state, reason FROM sync_ops WHERE id = 'op-perdue'`)).toEqual({ state: 'local', reason: 'out-of-scope' });
    });
    // La copie d'origine n'est jamais touchée : ses contenus restent tant qu'elle n'est pas retirée après l'échange.
    for (const h of Object.values(C)) expect(present(oldDir, h)).toBe(true);
  });

  it('projet arrivé par tirage puis perdu : une écriture encore à envoyer dont tous les objets sont de ce projet passe « hors de votre portée »', () => {
    // Même preuve « perdu » pour le journal (§B.1) que pour le magasin : Delta, absent de `served_scope` et créé ailleurs,
    // est un projet servi par le point ; une écriture dont tous les objets sont de Delta n'est jamais envoyée.
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    withDb(oldDir, (db) =>
      db.run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, node, state, reason, updated_at) VALUES ('op-delta-seul', 'temoin.modifier', '{"cibleId":"c-d"}', '[]', '{"c-d":1}', 'acc-1', 'Noor', 't', 'n1', 'pending', NULL, 't')`,
      ),
    );
    prepareServed(prepDir);
    reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    withDb(prepDir, (db) => {
      expect(db.get<{ state: string; reason: string | null }>(`SELECT state, reason FROM sync_ops WHERE id = 'op-delta-seul'`)).toEqual({ state: 'local', reason: 'out-of-scope' });
      // La création de Gamma, encore à envoyer, le reste : Gamma n'a jamais été servi.
      expect(db.get<{ state: string; reason: string | null }>(`SELECT state, reason FROM sync_ops WHERE id = 'op-creation-gamma'`)).toEqual({ state: 'pending', reason: null });
    });
  });

  it('poste d’origine (inscrit, sans `served_scope`) : projet déjà dans l’état du point perdu, projet créé ici non transmis gardé', () => {
    // Le poste d'origine n'a jamais joint : pas de `served_scope`. Epsilon, créé avant l'inscription (écriture close « déjà
    // dans l'état initial du point »), est servi par le point : perdu. Zêta, créé ici sans être transmis (poste non
    // inscrit à l'écriture : locale encore renvoyable), n'a jamais été servi : son travail reste à envoyer.
    const oldDir = makeDir();
    const prepDir = makeDir();
    withDb(oldDir, (db) => {
      db.exec(`
        INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'), ('epsilon', 'Epsilon'), ('zeta', 'Zêta');
        INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', 'alpha'), ('c-e', 'epsilon'), ('c-z', 'zeta');
      `);
      const op = (id: string, method: string, params: unknown, created: string[], state: string, reason: string | null) =>
        db.run(
          `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, node, state, reason, updated_at) VALUES (?, ?, ?, ?, '{}', 'acc-1', 'Noor', 't', 'n1', ?, ?, 't')`,
          id,
          method,
          JSON.stringify(params),
          JSON.stringify(created),
          state,
          reason,
        );
      op('op-creation-epsilon', 'projects.create', { name: 'Epsilon' }, ['epsilon', 'c-e'], 'local', 'in-point-state');
      op('op-creation-zeta', 'projects.create', { name: 'Zêta' }, ['zeta', 'c-z'], 'local', 'not-registered');
      op('op-envoi-epsilon', 'temoin.joindre', { cibleId: 'c-e', fileRef: fileRef(C.envoiBeta), projectId: 'epsilon' }, [], 'pending', null);
      op('op-envoi-zeta', 'temoin.joindre', { cibleId: 'c-z', fileRef: fileRef(C.envoiLocal), projectId: 'zeta' }, [], 'local', 'not-registered');
    });
    mkdirSync(workspacePaths(oldDir).contents, { recursive: true });
    for (const h of [C.envoiBeta, C.envoiLocal]) writeFileSync(join(workspacePaths(oldDir).contents, h), 'x');
    prepareServed(prepDir);
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    expect(present(prepDir, C.envoiBeta)).toBe(false);
    expect(present(prepDir, C.envoiLocal)).toBe(true);
    // T1c (D-SD-9 A) : le contenu de l'écriture non acceptée sur Epsilon, perdu, est gardé au dossier de récupération.
    expect(report).toMatchObject({ contentsCarried: 1, contentsDropped: 0, recoveredByKind: { contents: 1 } });
  });

  it.skipIf(process.platform === 'win32')('lien du magasin nommé comme une empreinte : jamais suivi ni reporté, même désigné par une ligne d’un projet gardé', () => {
    // Mutation M14 : sans le contrôle « fichier », `copyFileSync` suivrait le lien et copierait sa cible dans l'espace.
    // Windows : créer un lien demande un droit que la recette n'a pas ; le dossier nommé comme une empreinte (essai
    // ci-dessus) couvre la même garde sur toutes les plateformes.
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    const outside = join(tmp(), 'hors-espace.txt');
    writeFileSync(outside, 'HORS DE L’ESPACE');
    const linkName = `${sha('c').slice(0, 63)}d`;
    symlinkSync(outside, join(workspacePaths(oldDir).contents, linkName));
    withDb(oldDir, (db) => db.run(`INSERT INTO temoin_fichiers (id, cible_id, project_id, path, sha256, size) VALUES ('f-lien', 'c-a', 'alpha', 'files/x/lien', ?, 4)`, linkName));
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    expect(lstatSync(join(workspacePaths(prepDir).contents, linkName), { throwIfNoEntry: false })).toBeUndefined();
    expect(report.contentsCarried).toBe(5);
  });

  it('contenu déjà présent dans la copie servie : jamais recopié, jamais compté', () => {
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    mkdirSync(workspacePaths(prepDir).contents, { recursive: true });
    writeFileSync(join(workspacePaths(prepDir).contents, C.alpha), 'servi par le point');
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    expect(readFileSync(join(workspacePaths(prepDir).contents, C.alpha), 'utf8')).toBe('servi par le point');
    expect(report.contentsCarried).toBe(4);
    // T1c : les 5 contenus d'une écriture non acceptée vont au dossier de récupération, plus comptés retirés.
    expect(report.contentsDropped).toBe(4);
    expect(report.recoveredByKind.contents).toBe(5);
  });

  it('rien de perdu ni d’écrit au bilan : aucune mention du magasin dans la trace', () => {
    const oldDir = makeDir();
    const prepDir = makeDir();
    withDb(oldDir, (db) => db.exec(`INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'); INSERT INTO sync_state (key, value) VALUES ('served_scope', '{"accountId":"acc-1","projects":["alpha"],"reduced":true}');`));
    prepareServed(prepDir);
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    expect(report).toMatchObject({ contentsCarried: 0, contentsDropped: 0, recovered: 0, autoBackupsCarried: 0 });
    withDb(prepDir, (db) => {
      const trace = JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)!.data) as { summary: string };
      expect(trace.summary).not.toContain('magasin');
      expect(trace.summary).not.toContain('jamais acceptée');
      expect(trace.summary).not.toContain('hors des emplacements déclarés');
    });
    expect(report).toMatchObject({ localWritesLost: 0, unservedFilesLost: 0 });
  });
});

describe('pertes antérieures à ce chantier, dites au bilan (« jamais perdu sans le dire »)', () => {
  it('écriture jamais acceptée et non réappliquée dont l’objet créé disparaît : comptée ; les autres ne le sont pas', () => {
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    withDb(oldDir, (db) => {
      db.exec(`INSERT INTO temoin_cibles (id, project_id) VALUES ('c-loc', 'alpha'), ('c-ref', 'alpha'), ('c-att', 'alpha'), ('c-pt', 'alpha'), ('c-int', 'alpha')`);
      const op = (id: string, state: string, reason: string | null, created: string[]) =>
        db.run(
          `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, node, state, reason, updated_at) VALUES (?, 'temoin.creer', '{}', ?, '{}', 'acc-1', 'Noor', 't', 'n1', ?, ?, 't')`,
          id,
          JSON.stringify(created),
          state,
          reason,
        );
      // Comptées : « chemin local » (document importé sur ce poste en équipe), refusée par le point, interrompue — leur
      // objet créé est dans la copie d'origine et absent de la copie servie.
      op('op-chemin-local', 'local', 'local-path', ['c-loc']);
      op('op-refusee', 'refused', null, ['c-ref']);
      op('op-interrompue', 'interrupted', 'interrupted', ['c-int']);
      // Non comptées : objet présent dans la copie servie ; objet déjà retiré avant le réalignement ; écriture en attente
      // (réappliquée après l'échange) ; déjà dans l'état du point ; « hors de votre portée » (dite à part) ; acceptée.
      op('op-servie', 'local', 'declared', ['c-a']);
      op('op-deja-retiree', 'local', 'local-path', ['c-retiree']);
      op('op-en-attente', 'pending', null, ['c-att']);
      op('op-etat-du-point', 'local', 'in-point-state', ['c-pt']);
      op('op-hors', 'local', 'out-of-scope', ['c-b']);
      op('op-acceptee-creation', 'applied', null, ['c-b']);
    });
    prepareServed(prepDir);
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    expect(report.localWritesLost).toBe(3);
    withDb(prepDir, (db) => {
      const trace = JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)!.data) as { summary: string; localWritesLost: number };
      expect(trace.localWritesLost).toBe(3);
      expect(trace.summary).toContain('3 écritures de ce poste jamais acceptées par le point dont l’effet n’est plus dans la copie');
      // La ligne du journal reste, inchangée.
      expect(db.get(`SELECT state, reason FROM sync_ops WHERE id = 'op-chemin-local'`)).toEqual({ state: 'local', reason: 'local-path' });
    });
  });

  it('fichier de `files/` hors des emplacements déclarés absent de l’état du point : compté ; servi, déclaré, sauvegarde, temporaire : non', () => {
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    const write = (dir: string, rel: string, text = 'x') => {
      const p = join(dir, ...rel.split('/'));
      mkdirSync(join(p, '..'), { recursive: true });
      writeFileSync(p, text);
    };
    // Comptés : paquet d'une extension installée sur ce poste, fichier déposé à la main (dossier et premier niveau).
    write(oldDir, 'files/extensions/exemple.suivi/1.0.0-0123456789ab.posext');
    write(oldDir, 'files/notes/a-la-main.txt');
    write(oldDir, 'files/lisez-moi.txt');
    // Non comptés : fichier que le point sert aussi ; dossier propre au poste déclaré (reporté par sa règle) ; sauvegarde
    // automatique (reportée) ; temporaire d'une écriture interrompue ; autre fichier sous `files/backup/` servi.
    write(oldDir, 'files/partage/servi.txt');
    write(prepDir, 'files/partage/servi.txt');
    write(oldDir, 'files/temoin-station/entree/note.txt');
    write(oldDir, 'files/backup/auto/avant-migration-2026-10-01T08-00-00-000Z.posbackup');
    write(oldDir, 'files/notes/b.txt.0a1b2c.project-os-tmp');
    // Double du texte d'un relevé interrompu (D229-COPIES-SANS-LIEN, relance 2, décision (9) : `.releve-<aléa>.project-os-tmp.<ext>`,
    // reconnu par son préfixe comme dans `documents/folder.ts`) : temporaire, non compté.
    write(oldDir, 'files/notes/.releve-0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d.project-os-tmp.docx');
    const modules = [temoin(), { id: 'temoin-poste', migrations: [], replication: { stationFileDirs: ['temoin-station'] } } satisfies BackendModule];
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules, accountId: 'acc-1', seq: 5, now: NOW });
    expect(report.unservedFilesLost).toBe(3);
    // Rien n'est reporté par ce compte : ces fichiers restent absents de la copie préparée (portée inconnue).
    expect(existsSync(join(prepDir, 'files', 'extensions'))).toBe(false);
    expect(existsSync(join(prepDir, 'files', 'notes'))).toBe(false);
    withDb(prepDir, (db) => {
      const trace = JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)!.data) as { summary: string; unservedFilesLost: number };
      expect(trace.unservedFilesLost).toBe(3);
      expect(trace.summary).toContain('3 fichiers de ce poste hors des emplacements déclarés');
    });
  });
});

describe('R-14 : sauvegardes automatiques du poste au réalignement', () => {
  it('`files/backup/auto/` reporté entier (temporaire d’une sauvegarde interrompue compris), contenu et date gardés', () => {
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    const auto = join(oldDir, ...AUTO_BACKUP_DIR.split('/'));
    const tempDir = join(auto, '.posbackup-en-cours-abc123');
    mkdirSync(tempDir, { recursive: true });
    const archive = 'avant-migration-2026-10-01T08-00-00-000Z.posbackup';
    writeFileSync(join(auto, archive), 'archive automatique');
    writeFileSync(join(tempDir, '.operation-project-os.json'), '{"pid":1,"host":"h","startedAt":"t","kind":"sauvegarde"}');
    writeFileSync(join(tempDir, 'workspace.sqlite'), 'instantané');
    const past = new Date('2026-10-01T08:00:00.000Z');
    utimesSync(join(auto, archive), past, past);

    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    const copied = join(prepDir, ...AUTO_BACKUP_DIR.split('/'));
    expect(readFileSync(join(copied, archive), 'utf8')).toBe('archive automatique');
    expect(statSync(join(copied, archive)).mtime.toISOString()).toBe(past.toISOString());
    expect(readFileSync(join(copied, '.posbackup-en-cours-abc123', 'workspace.sqlite'), 'utf8')).toBe('instantané');
    expect(existsSync(join(copied, '.posbackup-en-cours-abc123', '.operation-project-os.json'))).toBe(true);
    expect(report.autoBackupsCarried).toBe(2);
    withDb(prepDir, (db) => {
      const trace = JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)!.data) as { autoBackupsCarried: number };
      expect(trace.autoBackupsCarried).toBe(2);
    });
    // La copie d'origine garde les siennes (copie, jamais déplacement) : un échange qui échoue la remet intacte.
    expect(readFileSync(join(auto, archive), 'utf8')).toBe('archive automatique');
  });

  it.skipIf(process.platform === 'win32')('même volume : sauvegardes reportées par liens durs (aucune place ni copie de plus), copie d’origine intacte', () => {
    // Relecture du tour 1 (coût disque) : chaque archive est l'espace entier et elles s'accumulent (R-14) ; la copie
    // préparée, voisine, est sur le même volume. Windows : liens durs NTFS, non exécuté ici (essai de forme seulement).
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    const auto = join(oldDir, ...AUTO_BACKUP_DIR.split('/'));
    mkdirSync(join(auto, '.posbackup-en-cours-lien', 'files'), { recursive: true });
    writeFileSync(join(auto, 'avant-migration.posbackup'), 'archive');
    writeFileSync(join(auto, '.posbackup-en-cours-lien', 'files', 'profond.txt'), 'profond');
    reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    const copied = join(prepDir, ...AUTO_BACKUP_DIR.split('/'));
    for (const rel of ['avant-migration.posbackup', '.posbackup-en-cours-lien/files/profond.txt']) {
      const a = statSync(join(auto, ...rel.split('/')));
      const b = statSync(join(copied, ...rel.split('/')));
      expect(b.ino, rel).toBe(a.ino);
      expect(a.nlink, rel).toBe(2);
    }
    expect(liens.appels).toBe(2);
  });

  it('lien dur refusé (volume sans liens durs) : copie, contenu et date gardés, copie d’origine intacte', () => {
    liens.refus = true;
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    const auto = join(oldDir, ...AUTO_BACKUP_DIR.split('/'));
    mkdirSync(join(auto, '.posbackup-en-cours-repli'), { recursive: true });
    writeFileSync(join(auto, 'avant-migration.posbackup'), 'archive');
    writeFileSync(join(auto, '.posbackup-en-cours-repli', 'workspace.sqlite'), 'instantané');
    const past = new Date('2026-09-01T08:00:00.000Z');
    utimesSync(join(auto, 'avant-migration.posbackup'), past, past);
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    const copied = join(prepDir, ...AUTO_BACKUP_DIR.split('/'));
    expect(liens.appels).toBe(2);
    expect(report.autoBackupsCarried).toBe(2);
    expect(readFileSync(join(copied, 'avant-migration.posbackup'), 'utf8')).toBe('archive');
    expect(statSync(join(copied, 'avant-migration.posbackup')).mtime.toISOString()).toBe(past.toISOString());
    expect(readFileSync(join(copied, '.posbackup-en-cours-repli', 'workspace.sqlite'), 'utf8')).toBe('instantané');
    expect(statSync(join(auto, 'avant-migration.posbackup')).nlink).toBe(1);
    expect(readFileSync(join(auto, 'avant-migration.posbackup'), 'utf8')).toBe('archive');
  });

  it('aucune sauvegarde automatique : rien de créé dans la copie préparée', () => {
    const oldDir = makeDir();
    const prepDir = makeDir();
    prepareOld(oldDir);
    prepareServed(prepDir);
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 5, now: NOW });
    expect(report.autoBackupsCarried).toBe(0);
    expect(existsSync(join(prepDir, 'files', 'backup'))).toBe(false);
  });
});

describe('Windows : retraits du réalignement par `rmWithRetryAsync`, jamais `rmSync`', () => {
  it('`realign.ts` et `station.ts` n’appellent pas `rmSync` (fichiers en lecture seule, verrous passagers)', () => {
    for (const f of ['realign.ts', 'station.ts']) {
      const text = readFileSync(fileURLToPath(new URL(`../../src/backend/modules/sync/${f}`, import.meta.url)), 'utf8');
      // Lignes fautives seules dans le message (le fichier entier serait illisible).
      expect(text.split('\n').filter((l) => /\brmSync\s*\(/.test(l)), f).toEqual([]);
      expect(/import\s*\{[^}]*\brmSync\b[^}]*\}\s*from\s*'node:fs'/.test(text), f).toBe(false);
    }
  });
});
