/**
 * D231-RECEPTION-PLACE (UC-42, UC-26 ; décision du propriétaire du 2026-11-15, D-226 point 8, option (a) ; D-231) — revue I3 de
 * D229-COPIES-SANS-LIEN : la version reçue (document ou modèle, fichier géré à `locate`) n'est jamais posée à travers un lien
 * ni une jonction, et rien n'est lu à travers un lien.
 * - (1) dossier du chemin (ou de ses versions) remplacé par un lien vers un dossier hors de l'espace avant la réception : rien
 *   n'est écrit dans le dossier visé, le fichier est posé à la passe suivante une fois le dossier remis ;
 * - (2) jonction simulée (chemin réel injecté qui rend un autre chemin, plate-forme 'win32') : même refus ; casse différente
 *   sous 'win32' ou forme NFD sous 'darwin' : posé (jamais un faux refus) ; chemin réel qui ne se relève pas : posé ;
 * - (3) fichier déjà présent remplacé par un lien (même sans cible) : jamais lu, signalé comme différent, jamais suivi ;
 * - (4) cas sain : posé, en lecture seule, même empreinte — avec un « Dossier des documents » réglé (racine hors de l'espace)
 *   et sans réglage (dossier de l'espace) ;
 * - (5) Windows réel seulement : jonction vers un chemin de volume (`mountvol` + `mklink /J`).
 * Relance 1 (revue adverse) :
 * - (6) fichier déjà présent dont un DOSSIER du chemin est un lien : jamais lu (ni par la réception, ni par la « reprise de
 *   l'existant » du dépôt de `contents.ts`), refus signalé à l’écran pour la réception (D233-RECEPTION-SIGNAL), silencieux pour la reprise de l’existant du dépôt ; preuve : date d'accès du fichier visé et espion sur `fs` ;
 * - (7) « Dossier des documents » réglé qui est lui-même un lien ou une jonction, chemin réel qui réécrit le début de chaque
 *   chemin (nom court 8.3, lecteur associé) : posé, jamais un faux refus ; dossier créé par la pose puis relu ; chemin hors
 *   de la racine : rien d'écrit ;
 * - (8) lecture seule : jamais un `chmod` par chemin sur la version, remise par descripteur si elle a disparu (attribut commun
 *   aux liens physiques, retiré par libuv sous Windows sur un volume sans suppression POSIX).
 * Relance 2 (seconde revue adverse) :
 * - (9) lien posé pendant la vérification de la version publiée, ou du fichier déjà présent : ouverture unique sans suivi,
 *   identité (dev, ino) recoupée avec le relevé `lstat` ; cible jamais lue, ni protégée (mode et date d'accès inchangés) ;
 * - (10) dépôt d'un contenu inconnu du point, lien ou dossier refusé au chemin : la ligne reste « en attente » (l'opération qui la
 *   porte est retenue), jamais « introuvable » ;
 * - (11) lecture seule : remise par descripteur d'une version de même contenu restée inscriptible, et reprise d'un échec de la remise ;
 * - (12) coût : chaque dossier du chemin est relevé de nouveau à chaque ligne (D233-DISQUE-SANS-LETTRE, étape 2), jamais gardé d'un
 *   cycle à l'autre.
 * Relance 3 (troisième revue adverse) :
 * - (13) dossier remplacé entre deux lignes d'un même appel (lien, ou autre dossier d'une autre identité) : le `lstat` de chaque
 *   niveau est refait à chaque marche ; rien n'est écrit, lu, protégé ni rangé au magasin à travers lui, à la pose, à la lecture
 *   et au dépôt ; verdict de refus gardé pour la seconde version d'un même dossier ;
 * - (14) tampon de la vérification mémorisée avec identité et date de changement d'état : autre fichier ordinaire de même
 *   taille et date, lien physique vers un fichier hors de la racine : relus, jamais pris pour la version ni protégés ;
 * - (15) version déjà vérifiée et en lecture seule : aucune ouverture ; ouverture refusée pour une autre raison qu'un lien
 *   (EBUSY) : comptée « non vérifiée » (signal à l’écran, D233-RECEPTION-SIGNAL), jamais « d’un autre contenu », vérifiée au cycle suivant ;
 * - (16) lecture seule posée par le descripteur seulement : remise échouée sur la version elle-même, ou volume qui refuse chmod :
 *   la version est posée, reprise à un cycle suivant (les deux jouées sur l'inode de la version, jamais sur un autre fichier) ;
 * - (17) dépôt, reprise de l'existant : fichier ouvert sans suivi, copié dans un temporaire privé, rangé depuis lui ; lien posé au
 *   premier accès : cible ni lue ni rangée.
 * Relance 4 (quatrième revue adverse) :
 * - (18) jonction vers un chemin de volume imitée comme libuv (`lstat` qui suit la jonction : le dossier déplacé puis remplacé garde son
 *   identité) entre deux lignes d'un même appel : pose (deux niveaux, et sous-dossier à créer), lecture (mode et date d'accès de la cible
 *   inchangés) et dépôt (rien au magasin) ; témoin : la même jonction posée avant le cycle ; chemin réel illisible : jamais un faux refus ;
 *   coût : chaque ligne relève de nouveau la racine et chaque dossier de son chemin, un `realpath` chacun (D233-DISQUE-SANS-LETTRE,
 *   étape 2 : la marche commune ne garde aucun chemin réel) ;
 * - (19) identités en bigint (numéros de nœud au-delà de 2^53) ; tampon de la vérification mémorisée : version réécrite en place (même
 *   nœud, même taille, même date), puis fichier échangé avec la date de changement d'état figée (l'identité seule le distingue) ;
 * - (20) lien physique de même contenu vers un fichier hors de la racine : jamais rendu en lecture seule (version absente, ou déjà vérifiée) ;
 * - (21) dépôt, reprise de l'existant : une autre taille n'est pas lue, un autre contenu de même taille n'est jamais rangé au magasin ;
 *   le chemin partagé n'est ouvert qu'une fois (par la copie privée), jamais par le magasin.
 * Deux contextes comme les essais D-229 : drapeau de la plate-forme, et Windows simulé (`NO_FOLLOW_OPEN.flag = 0`, plate-forme
 * injectée 'win32'). Les réglages passent par `RECEPTION_PLACE` (jamais une variable d'environnement). Même montage que
 * `collab-doc-sondes.test.ts` (deux postes et un point réel).
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, symlinkSync, truncateSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import type { Server } from 'node:http';
import { createRequire } from 'node:module';
import nodeModule from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { resolveDocumentPath } from '../../src/backend/modules/documents/folder';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RECEPTION_PLACE } from '../../src/backend/modules/sync/contents';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync } from '../../src/backend/util/files';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const REAL_FLAG = NO_FOLLOW_OPEN.flag;
const CONTEXTS = [['drapeau de la plate-forme', REAL_FLAG, undefined], ['Windows simulé (sans O_NOFOLLOW, plate-forme win32)', 0, 'win32']] as const;
/** Deux sondes : lien de fichier (essais du fichier présent ; refusé sous Windows sans droits) et jonction de dossier (essais des dossiers ; possible sans droits). */
function probeLink(kind: 'fichier' | 'dossier'): string | null {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-'));
  try {
    if (kind === 'fichier') {
      writeFileSync(join(dir, 'cible'), 'x');
      symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    } else {
      mkdirSync(join(dir, 'cible'));
      symlinkSync(join(dir, 'cible'), join(dir, 'lien'), 'junction');
    }
    return null;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code ?? 'refus';
  } finally {
    removeTreeSync(dir);
  }
}
const linkRefusal = probeLink('fichier');
const dirLinkRefusal = probeLink('dossier');
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';
const IGNORE_DIR = dirLinkRefusal ? ` — ignoré : ce poste refuse de créer une jonction de dossier (${dirLinkRefusal})` : '';

/**
 * Espion sur `fs` (les modules du produit importent les fonctions nommées de `node:fs` : on les remplace sur le module puis
 * `syncBuiltinESMExports`). Chaque appel est consigné avec son premier argument ; `around` peut agir avant l'appel réel.
 */
const realFs = createRequire(import.meta.url)('node:fs') as Record<string, (...a: unknown[]) => unknown>;
const unspy: Array<() => void> = [];
const realChmod = chmodSync;
const realUnlink = unlinkSync;
function spyFs(names: readonly string[], around?: (name: string, args: unknown[]) => void): Array<{ fn: string; path: string }> {
  const calls: Array<{ fn: string; path: string }> = [];
  for (const name of names) {
    const original = realFs[name]!;
    realFs[name] = (...args: unknown[]) => {
      calls.push({ fn: name, path: String(args[0]) });
      around?.(name, args);
      return original.apply(realFs, args);
    };
    unspy.push(() => {
      realFs[name] = original;
    });
  }
  nodeModule.syncBuiltinESMExports();
  return calls;
}
function stopSpies(): void {
  for (const f of unspy.splice(0).reverse()) f();
  nodeModule.syncBuiltinESMExports();
}
/** Lectures de contenu : jamais le fichier visé par un lien, ni un chemin passant par le lien. */
const READS = ['statSync', 'openSync', 'createReadStream', 'readFileSync'] as const;
const touching = (calls: Array<{ fn: string; path: string }>, ...paths: string[]) => calls.filter((c) => paths.some((p) => c.path === p || c.path.startsWith(p + sep)));

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const apps: BackendApp[] = [];

afterEach(async () => {
  stopSpies();
  locateOutside = null;
  RECEPTION_PLACE.realpath = undefined;
  RECEPTION_PLACE.platform = undefined;
  NO_FOLLOW_OPEN.flag = REAL_FLAG;
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  for (const a of apps.splice(0)) a.dispose();
  env?.cleanup();
});

/**
 * Mode d'un fichier inscriptible posé en 0o644 par l'essai : Windows n'a que l'attribut « lecture seule », que Node rend en
 * 0o666 (inscriptible) ou 0o444 (troisième recette Windows, D-238).
 */
const WRITABLE_MODE = process.platform === 'win32' ? 0o666 : 0o644;
const BYTES = Buffer.from('CONTENU DE LA VERSION REÇUE');
const SHA = createHash('sha256').update(BYTES).digest('hex');
let rel = 'files/documents/probe-doc/versions/v1-note.txt';
/** Essai du chemin hors de la racine : `locate` rend un chemin hors du « Dossier des documents » et de l'espace. */
let locateOutside: string | null = null;

/** Module d'essai : une table répliquée dont les lignes désignent des fichiers sous `files/documents/` (comme `document_versions`). */
const PROBE_MODULE: BackendModule = {
  id: 'probedocs',
  migrations: [
    {
      id: 'probedocs.0001_init',
      description: 'Essai D231-RECEPTION-PLACE : fichiers gérés rangés sous files/documents',
      up(db) {
        db.exec('CREATE TABLE probe_doc_files (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, relative_path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);');
      },
    },
  ],
  replication: {
    replicatedTables: ['probe_doc_files'],
    managedFiles: [{ table: 'probe_doc_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: (session, relativePath) => (locateOutside !== null ? join(locateOutside, 'v1-note.txt') : resolveDocumentPath(session.db, session.info.directory, relativePath)) }],
  },
  tableScopes: { probe_doc_files: { kind: 'project', project: { column: 'project_id' } } },
};

const contexts = new Map<string, ModuleContext>();
function withContexts(modules: readonly BackendModule[]): BackendModule[] {
  return modules.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}
function app(name: string): BackendApp {
  const a = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: withContexts([...BACKEND_MODULES, PROBE_MODULE]) });
  apps.push(a);
  return a;
}
const sync = async (...xs: BackendApp[]) => {
  const out: Array<{ message?: string }> = [];
  for (const x of xs) out.push(await x.call('sync.syncNow'));
  return out;
};

interface Montage {
  a: BackendApp;
  b: BackendApp;
  dirB: string;
  outside: string;
}
/** Point + poste A (inscrit, qui porte la version) + poste B (joint). Le chemin de la version est `rel`. */
async function montage(): Promise<Montage> {
  env = testEnv();
  const dirA = join(env.root, 'espaces', 'A');
  const dirB = join(env.root, 'espaces', 'B');
  const a = app('Camille');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  mkdirSync(join(dirA, ...rel.split('/').slice(0, -1)), { recursive: true });
  writeFileSync(join(dirA, ...rel.split('/')), BYTES);
  a.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f1', projectId, rel, SHA, BYTES.length);
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  await a.call('sync.register');
  const b = app('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  const outside = join(env.root, 'ailleurs');
  mkdirSync(outside);
  return { a, b, dirB, outside };
}

/** Racine de B : son espace, ou un « Dossier des documents » réglé hors de l'espace (la version est alors sous `racine/<reste du chemin>`). */
type Root = 'espace' | 'dossier';
async function rootOfB(m: Montage, kind: Root, linked = false): Promise<{ root: string; file: string }> {
  const sub = rel.split('/');
  if (kind === 'espace') return { root: m.dirB, file: join(m.dirB, ...sub) };
  // `linked` : le « Dossier des documents » réglé est lui-même un lien (jonction) vers un vrai dossier (R1 de la revue).
  const shared = join(env.root, 'partage-B');
  if (linked) {
    const real = join(env.root, 'partage-reel');
    mkdirSync(real, { recursive: true });
    dirLink(real, shared);
  } else mkdirSync(shared, { recursive: true });
  // La version est d'abord posée dans l'espace de B (premier cycle), puis copiée au dossier réglé (P4B) ; les deux sont retirées.
  await sync(m.a, m.b);
  expect(await m.b.call('documents.setFolder', { folderPath: shared })).toMatchObject({ status: 'reachable' });
  const file = join(shared, ...sub.slice(2));
  expect(readFileSync(file)).toEqual(BYTES);
  unlinkSync(file);
  unlinkSync(join(m.dirB, ...sub));
  return { root: shared, file };
}
const dirLink = (target: string, link: string) => symlinkSync(target, link, 'junction');
/** Contenu de la version retiré du magasin de B (la ligne est là, le contenu manque : « reprise de l'existant » du dépôt). */
function dropFromStore(m: Montage, sha256: string): void {
  const stored = join(m.dirB, 'files', '.contents', sha256);
  chmodSync(stored, 0o644);
  unlinkSync(stored);
}
const storeOf = (m: Montage): string[] => readdirSync(join(m.dirB, 'files', '.contents')).sort();
/** Fichier hors de l'espace, de date d'accès ancienne : une lecture la ferait changer (jamais l'unique preuve : voir l'espion). */
function secretFile(path: string, bytes: Buffer): { before: Stats } {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  utimesSync(path, new Date('2001-01-01T00:00:00Z'), new Date('2001-01-01T00:00:00Z'));
  return { before: statSync(path) };
}
const treeOf = (dir: string): string[] => readdirSync(dir, { recursive: true }).map(String).sort();

/** Seconde version (relance 3) : contenu propre, jamais reçu par B avant le cycle ; date ancienne d'une cible hors de la racine. */
const V2 = Buffer.from('SECONDE VERSION, CONTENU PROPRE');
const V2SHA = createHash('sha256').update(V2).digest('hex');
const OLD = new Date('2001-01-01T00:00:00Z');
/** Seconde ligne `v2-note` : déposée au point par A, insérée chez B sans son contenu (B la reçoit par `GET`, au même appel que la première). */
async function secondRow(m: Montage, rel2 = rel.replace('v1-note', 'v2-note')): Promise<void> {
  const dbA = m.a.requireSession().db;
  const pid = dbA.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
  mkdirSync(dirname(join(env.root, 'espaces', 'A', ...rel2.split('/'))), { recursive: true });
  writeFileSync(join(env.root, 'espaces', 'A', ...rel2.split('/')), V2);
  dbA.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, V2SHA, V2.length);
  await sync(m.a);
  m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, V2SHA, V2.length);
}
/**
 * Course simulée entre deux lignes d'un même appel : au début du `GET` de la seconde ligne (premier temporaire privé), la
 * première version est déjà posée ; un membre remplace alors le dossier des versions par un lien vers « ailleurs ».
 */
function swapWhenSecondRowIsReceived(m: Montage, file: string): () => boolean {
  const versions = dirname(file);
  let swapped = false;
  spyFs(['mkdtempSync'], (_n, args) => {
    if (!swapped && String(args[0]).includes('pos-') && existsSync(file)) {
      swapped = true;
      renameSync(versions, join(env.root, 'versions-mises-de-cote'));
      dirLink(m.outside, versions);
    }
  });
  return () => swapped;
}

/**
 * Jonction vers un chemin de volume (« \\?\Volume{…}\… ») imitée sous Linux comme libuv la voit (`src/win/fs.c`) : `lstat` lit le
 * point d'analyse, `fs__readlink_handle` refuse une jonction qui ne commence pas par « \??\X:\ » (ERROR_SYMLINK_NOT_SUPPORTED), et
 * `fs__stat_impl` refait alors le relevé **sans** `do_lstat`, c'est-à-dire en suivant la jonction : `lstat` rend le relevé (`dev`, `ino`,
 * dossier) de la CIBLE. Ici : un vrai lien, et `lstatSync` de ce seul chemin rend `statSync` (il suit), comme libuv. Un dossier déplacé
 * puis remplacé par une telle jonction garde donc son identité.
 */
function volumeJunction(path: string, target: string): void {
  symlinkSync(target, path, 'junction');
  const realLstat = realFs.lstatSync!;
  const realStat = realFs.statSync!;
  realFs.lstatSync = (...args: unknown[]) => (String(args[0]) === path ? realStat.apply(realFs, args) : realLstat.apply(realFs, args));
  unspy.push(() => {
    realFs.lstatSync = realLstat;
  });
  nodeModule.syncBuiltinESMExports();
}
/** Enveloppe de `lstatSync` et `fstatSync` : la date de changement d'état est constante (ChangeTime rétabli sous Windows, que le système règle). */
function freezeChangeTime(): void {
  for (const name of ['lstatSync', 'fstatSync'] as const) {
    const original = realFs[name]!;
    realFs[name] = (...args: unknown[]) => {
      const st = original.apply(realFs, args) as Record<string, unknown> | undefined;
      if (st && typeof st === 'object') {
        for (const key of ['ctimeMs', 'ctimeNs'] as const) if (key in st) st[key] = typeof st[key] === 'bigint' ? 0n : 0;
        try {
          st.ctime = new Date(0);
        } catch {
          /* date en lecture seule : seules les valeurs en nombre comptent */
        }
      }
      return st;
    };
    unspy.push(() => {
      realFs[name] = original;
    });
  }
  nodeModule.syncBuiltinESMExports();
}
/**
 * Enveloppe de `lstatSync` et `fstatSync` : numéros de nœud de 64 bits (FileId NTFS), au-delà de 2^53. Le relevé `bigint` reste exact ;
 * tout relevé sans `bigint` perd ses bits bas (même valeur pour tous les fichiers), comme un double.
 */
function wideInodes(): void {
  // D-232 (revue de la relance 4, ORCH) : chaque numéro réel distinct reçoit un petit rang (0, 1, 2…) ; 2^62 + rang tombe dans le
  // même double (écart de 1024 entre deux doubles voisins à cette hauteur) tant qu'au plus 513 numéros distincts sont relevés
  // pendant l'essai, quels que soient les numéros réels.
  const ranks = new Map<bigint, bigint>();
  const wide = (ino: bigint): bigint => {
    let r = ranks.get(ino);
    if (r === undefined) {
      r = BigInt(ranks.size);
      ranks.set(ino, r);
    }
    return (1n << 62n) + r;
  };
  for (const name of ['lstatSync', 'fstatSync'] as const) {
    const original = realFs[name]!;
    realFs[name] = (...args: unknown[]) => {
      const st = original.apply(realFs, args) as Record<string, unknown> | undefined;
      if (st && typeof st === 'object' && 'ino' in st) st.ino = (args[1] as { bigint?: boolean } | undefined)?.bigint ? wide(st.ino as bigint) : Number(1n << 62n);
      return st;
    };
    unspy.push(() => {
      realFs[name] = original;
    });
  }
  nodeModule.syncBuiltinESMExports();
}

describe.each(CONTEXTS)('D231-RECEPTION-PLACE — %s', (_label, flag, platform) => {
  beforeEach(() => {
    rel = 'files/documents/probe-doc/versions/v1-note.txt';
    NO_FOLLOW_OPEN.flag = flag;
    RECEPTION_PLACE.platform = platform;
  });

  describe.each([['dossier de l’espace', 'espace'], ['« Dossier des documents » réglé hors de l’espace', 'dossier']] as const)('racine : %s', (_r, kind) => {
    /** Dossier du document (premier niveau sous `probe-doc`) et dossier des versions, sous la racine. */
    const levels = (root: string) => {
      const segs = (kind === 'espace' ? rel : rel.split('/').slice(2).join('/')).split('/');
      const at = kind === 'espace' ? 3 : 1;
      return [join(root, ...segs.slice(0, at)), join(root, ...segs.slice(0, at + 1))] as const;
    };

    it('cas sain : posé en lecture seule, même empreinte, dossiers créés', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      expect(existsSync(file)).toBe(false);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(SHA);
      expect(statSync(file).mode & 0o222).toBe(0);
      expect(lstatSync(file).isSymbolicLink()).toBe(false);
    });

    it.skipIf(dirLinkRefusal !== null)(`dossier du document remplacé par un lien vers un dossier hors de l’espace : rien d’écrit dans le dossier visé, posé une fois remis${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir] = levels(root);
      if (existsSync(docDir)) removeTreeSync(docDir);
      mkdirSync(join(docDir, '..'), { recursive: true });
      dirLink(m.outside, docDir);
      await sync(m.b);
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      expect(lstatSync(docDir).isSymbolicLink()).toBe(true);
      unlinkSync(docDir);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it.skipIf(dirLinkRefusal !== null)(`dossier remplacé par un lien alors que le chemin réel ne se relève pas : refusé par le relevé du lien lui-même${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir] = levels(root);
      if (existsSync(docDir)) removeTreeSync(docDir);
      mkdirSync(join(docDir, '..'), { recursive: true });
      dirLink(m.outside, docDir);
      RECEPTION_PLACE.realpath = () => {
        throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      };
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      unlinkSync(docDir);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it.skipIf(dirLinkRefusal !== null)(`dossier des versions remplacé par un lien vers un dossier hors de l’espace : même refus${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir, versions] = levels(root);
      mkdirSync(docDir, { recursive: true });
      if (existsSync(versions)) removeTreeSync(versions);
      dirLink(m.outside, versions);
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      unlinkSync(versions);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('jonction simulée (chemin réel injecté qui rend un autre chemin, plate-forme win32) : même refus, posé une fois remis', async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir] = levels(root);
      mkdirSync(docDir, { recursive: true });
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (p === docDir ? join(m.outside, 'volume') : realpathSync.native(p));
      await sync(m.b);
      expect(existsSync(file)).toBe(false);
      expect(treeOf(m.outside)).toEqual([]);
      RECEPTION_PLACE.realpath = undefined;
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('casse différente sous win32 : posé, jamais un faux refus', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => realpathSync.native(p).toUpperCase();
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('chemin réel qui ne se relève pas : posé, jamais un faux refus', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      RECEPTION_PLACE.realpath = () => {
        throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      };
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it.skipIf(linkRefusal !== null)(`fichier déjà présent remplacé par un lien vers un fichier hors de l’espace : jamais lu, signalé comme différent${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      mkdirSync(join(file, '..'), { recursive: true });
      // Le fichier visé a le BON contenu : lu à travers le lien, la version aurait paru présente (jamais signalée).
      const secret = join(m.outside, 'secret.txt');
      writeFileSync(secret, BYTES);
      utimesSync(secret, new Date('2001-01-01T00:00:00Z'), new Date('2001-01-01T00:00:00Z'));
      const before = statSync(secret);
      symlinkSync(secret, file);
      const calls = spyFs(READS);
      const out = await sync(m.b);
      stopSpies();
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
      const after = statSync(secret);
      // Preuve de non-lecture : ni la réception, ni la « reprise de l'existant » du dépôt (`ManagedFiles.deposit`, qui rangeait le
      // contenu visé au magasin) n'ouvrent la cible, dans les deux racines ; le contenu étant identique, lu il aurait paru présent.
      expect(after.atimeMs).toBe(before.atimeMs);
      expect(touching(calls, file, secret)).toEqual([]);
      expect(after.mode & 0o777).toBe(before.mode & 0o777);
      expect(readFileSync(secret)).toEqual(BYTES);
    });

    it.skipIf(linkRefusal !== null)(`fichier déjà présent remplacé par un lien sans cible : signalé comme différent, jamais suivi ni écrit${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      mkdirSync(join(file, '..'), { recursive: true });
      const target = join(m.outside, 'absent.txt');
      symlinkSync(target, file);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
      expect(existsSync(target)).toBe(false);
    });

    for (const [label, bytes] of [['même contenu', BYTES], ['autre contenu', Buffer.from('AUTRE CONTENU, JAMAIS LU')]] as const) {
      it.skipIf(dirLinkRefusal !== null)(`(relance 1) fichier déjà présent dont un dossier du chemin est un lien (${label}) : jamais lu, refus signalé à l’écran pour la réception, posé une fois remis${IGNORE_DIR}`, async () => {
        const m = await montage();
        const { root, file } = await rootOfB(m, kind);
        await sync(m.a);
        const [docDir] = levels(root);
        // « ailleurs » contient déjà la version (versions/v1-note.txt) : lue à travers le lien, elle paraîtrait présente.
        const target = join(m.outside, 'versions', 'v1-note.txt');
        const { before } = secretFile(target, bytes);
        if (existsSync(docDir)) removeTreeSync(docDir);
        mkdirSync(join(docDir, '..'), { recursive: true });
        dirLink(m.outside, docDir);
        const calls = spyFs(READS);
        const out = await sync(m.b);
        stopSpies();
        expect(statSync(target).atimeMs).toBe(before.atimeMs);
        expect(touching(calls, docDir, m.outside)).toEqual([]);
        expect(out[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
        expect(treeOf(m.outside)).toEqual(['versions', join('versions', 'v1-note.txt')]);
        expect(readFileSync(target)).toEqual(bytes);
        unlinkSync(docDir);
        await sync(m.b);
        expect(readFileSync(file)).toEqual(BYTES);
        expect(statSync(file).mode & 0o222).toBe(0);
      });
    }

    it.skipIf(linkRefusal !== null)(`(relance 1, dépôt) fichier remplacé par un lien alors que le contenu manque au magasin : jamais lu ni rangé au magasin${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      dropFromStore(m, SHA);
      unlinkSync(file);
      const secretBytes = Buffer.from('CONTENU HORS DE L’ESPACE, JAMAIS RANGÉ');
      const secret = join(m.outside, 'secret.txt');
      const { before } = secretFile(secret, secretBytes);
      symlinkSync(secret, file);
      const calls = spyFs(READS);
      await sync(m.b);
      stopSpies();
      expect(statSync(secret).atimeMs).toBe(before.atimeMs);
      expect(touching(calls, file, secret)).toEqual([]);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secretBytes).digest('hex'));
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 1, dépôt) dossier du chemin remplacé par un lien alors que le contenu manque au magasin : jamais lu ni rangé au magasin${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      dropFromStore(m, SHA);
      const [docDir] = levels(root);
      const secretBytes = Buffer.from('CONTENU HORS DE L’ESPACE, JAMAIS RANGÉ');
      const secret = join(m.outside, 'versions', 'v1-note.txt');
      const { before } = secretFile(secret, secretBytes);
      unlinkSync(file);
      removeTreeSync(docDir);
      dirLink(m.outside, docDir);
      const calls = spyFs(READS);
      await sync(m.b);
      stopSpies();
      expect(statSync(secret).atimeMs).toBe(before.atimeMs);
      expect(touching(calls, docDir, m.outside)).toEqual([]);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secretBytes).digest('hex'));
    });

    it('(relance 1) lecture seule : jamais un chmod par chemin sur la version, posée en lecture seule', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const calls = spyFs(['chmodSync']);
      await sync(m.b);
      stopSpies();
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
      expect(calls.filter((c) => c.path === file)).toEqual([]);
    });

    it('(relance 1) lecture seule perdue à la publication (libuv sous Windows : attribut commun aux liens physiques) : remise par descripteur', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      // Simulation de libuv : avant de supprimer le temporaire, il retire la lecture seule de l'inode commun aux deux liens.
      const calls = spyFs(['unlinkSync'], (_n, args) => {
        if (String(args[0]).endsWith('.project-os-tmp')) realChmod(String(args[0]), 0o644);
      });
      await sync(m.b);
      stopSpies();
      expect(calls.some((c) => c.path.endsWith('.project-os-tmp'))).toBe(true);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
    });

    it.skipIf(linkRefusal !== null)(`(relance 1) lien posé à la place de la version entre sa publication et son relevé : jamais lu ni touché${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const secret = join(m.outside, 'secret.txt');
      const { before } = secretFile(secret, Buffer.from('CONTENU HORS DE L’ESPACE, JAMAIS LU'));
      // Course simulée : au retrait du temporaire (juste après la publication), un membre remplace la version par un lien.
      let swapped = false;
      const calls = spyFs(['unlinkSync', ...READS], (name, args) => {
        if (name === 'unlinkSync' && !swapped && String(args[0]).endsWith('.project-os-tmp')) {
          swapped = true;
          realUnlink(file);
          symlinkSync(secret, file);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
      expect(statSync(secret).atimeMs).toBe(before.atimeMs);
      expect(touching(calls.filter((c) => READS.includes(c.fn as (typeof READS)[number])), file, secret)).toEqual([]);
    });

    it('(relance 1) dossier du chemin créé par la pose puis relu : jonction simulée sur un dossier absent avant la pose, rien posé', async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir, versions] = levels(root);
      mkdirSync(docDir, { recursive: true });
      if (existsSync(versions)) removeTreeSync(versions);
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (p === versions ? join(m.outside, 'volume') : realpathSync.native(p));
      await sync(m.b);
      expect(existsSync(file)).toBe(false);
      expect(treeOf(m.outside)).toEqual([]);
      RECEPTION_PLACE.realpath = undefined;
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('(relance 1) chemin réel qui réécrit le début de chaque chemin (nom court 8.3, lecteur associé, /var devenu /private/var) : posé, jamais un faux refus', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const base = realpathSync.native(env.root);
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => realpathSync.native(p).replace(base, join(base, 'NOM-LONG'));
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
    });

    it('(relance 1) chemin hors de la racine (le « Dossier des documents » a changé entre la ligne et la pose) : rien d’écrit', async () => {
      const m = await montage();
      await rootOfB(m, kind);
      await sync(m.a);
      const hors = join(env.root, 'hors-racine');
      locateOutside = hors;
      await sync(m.b);
      expect(existsSync(hors)).toBe(false);
      expect(treeOf(env.root)).not.toContain('hors-racine');
    });

    /** Date fixe (secondes entières) posée sur la version et sur la cible du lien : seule l'identité de l'inode les distingue. */
    const STAMP = new Date('2001-01-01T00:00:00Z');
    const ADMITS_WRITE = (path: string) => (statSync(path).mode & 0o222) !== 0;
    for (const [label, twin] of [['cible d’un autre inode, même taille et même date', false], ['cible : un autre nom du même inode (lien physique)', true]] as const) {
      // Le lien physique n'est refusé que par l'ouverture sans suivi (`O_NOFOLLOW`) : le contexte « Windows simulé » ne le voit pas (limite écrite en D-229).
      it.skipIf(linkRefusal !== null || (twin && flag === 0))(`(relance 2) lien posé pendant la vérification de la version publiée (${label}) : jamais lu, jamais protégé à travers le lien${IGNORE}`, async () => {
        const m = await montage();
        const { file } = await rootOfB(m, kind);
        await sync(m.a);
        const target = join(m.outside, twin ? 'jumeau.txt' : 'secret.txt');
        if (!twin) {
          writeFileSync(target, BYTES);
          chmodSync(target, 0o644);
          utimesSync(target, STAMP, STAMP);
        }
        const before = twin ? null : statSync(target);
        let swapped = false;
        // Simulation de libuv (version laissée inscriptible, de date connue), puis course : au premier accès à la version, un membre la remplace par un lien.
        spyFs(['unlinkSync', 'statSync', 'openSync'], (name, args) => {
          const p = String(args[0]);
          if (name === 'unlinkSync' && p.endsWith('.project-os-tmp')) {
            realChmod(p, 0o644);
            utimesSync(p, STAMP, STAMP);
            if (twin) linkSync(p, target);
          } else if (name !== 'unlinkSync' && p === file && !swapped) {
            swapped = true;
            realUnlink(file);
            symlinkSync(target, file);
          }
        });
        await sync(m.b);
        stopSpies();
        expect(swapped).toBe(true);
        expect(lstatSync(file).isSymbolicLink()).toBe(true);
        expect(ADMITS_WRITE(target)).toBe(true);
        if (before) expect(statSync(target).atimeMs).toBe(before.atimeMs);
      });

      it.skipIf(linkRefusal !== null || (twin && flag === 0))(`(relance 2) fichier présent remplacé par un lien pendant sa vérification (${label}) : jamais lu ni protégé, signalé comme différent${IGNORE}`, async () => {
        const m = await montage();
        const { file } = await rootOfB(m, kind);
        await sync(m.a);
        await sync(m.b);
        expect(readFileSync(file)).toEqual(BYTES);
        const target = join(m.outside, twin ? 'jumeau.txt' : 'secret.txt');
        // Version restée inscriptible et de date connue : la remise de la lecture seule serait tentée, à travers le lien.
        chmodSync(file, 0o644);
        utimesSync(file, STAMP, STAMP);
        if (twin) linkSync(file, target);
        else {
          writeFileSync(target, BYTES);
          chmodSync(target, 0o644);
          utimesSync(target, STAMP, STAMP);
        }
        const before = twin ? null : statSync(target);
        let swapped = false;
        spyFs(['statSync', 'openSync'], (_name, args) => {
          if (String(args[0]) === file && !swapped) {
            swapped = true;
            realUnlink(file);
            symlinkSync(target, file);
          }
        });
        const out = await sync(m.b);
        stopSpies();
        expect(swapped).toBe(true);
        expect(out[0]!.message).toMatch(/d’un autre contenu/);
        expect(lstatSync(file).isSymbolicLink()).toBe(true);
        expect(ADMITS_WRITE(target)).toBe(true);
        if (before) expect(statSync(target).atimeMs).toBe(before.atimeMs);
      });
    }

    for (const shape of ['fichier', 'dossier'] as const) {
      it.skipIf(shape === 'fichier' ? linkRefusal !== null : dirLinkRefusal !== null)(`(relance 2, dépôt) contenu inconnu du point, ${shape} remplacé par un lien à son chemin : la ligne reste en attente, jamais « introuvable »${shape === 'fichier' ? IGNORE : IGNORE_DIR}`, async () => {
        const m = await montage();
        const { root } = await rootOfB(m, kind);
        await sync(m.a);
        await sync(m.b);
        // Une ligne dont le contenu manque au point et au magasin de B (comme la sonde ADV-A6 de la revue).
        const other = Buffer.from('CONTENU INCONNU DU POINT');
        const otherSha = createHash('sha256').update(other).digest('hex');
        const rel2 = shape === 'fichier' ? 'files/documents/probe-doc/versions/v2-note.txt' : 'files/documents/probe-doc2/versions/v2-note.txt';
        const db = m.b.requireSession().db;
        const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
        db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, otherSha, other.length);
        const file2 = kind === 'espace' ? join(m.dirB, ...rel2.split('/')) : join(root, ...rel2.split('/').slice(2));
        if (shape === 'fichier') symlinkSync(join(m.outside, 'absent.txt'), file2);
        else dirLink(m.outside, dirname(dirname(file2)));
        // Une opération de B qui porte la référence : « en attente » la retient, « introuvable » l'enverrait sans le fichier.
        await m.b.call('items.create', { projectId: pid, typeKey: 'action', title: 'Porte la référence', fields: {} });
        const op = db.get<{ id: string; params: string }>(`SELECT id, params FROM sync_ops WHERE method = 'items.create' AND state = 'pending'`)!;
        db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(op.params), fileRef: { sha256: otherSha, size: other.length, fileName: 'v2-note.txt' } }), op.id);
        const out = await sync(m.b);
        expect(out[0]!.message ?? '').not.toMatch(/introuvable/);
        expect(db.get<{ state: string }>('SELECT state FROM sync_ops WHERE id = ?', op.id)!.state).toBe('pending');
        expect(treeOf(m.outside)).toEqual([]);
      });
    }

    it('(relance 2) version de même contenu restée inscriptible : remise en lecture seule par descripteur, jamais par chemin', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      // Un second cycle mémorise la vérification : la remise doit se faire aussi sur un fichier déjà vérifié (date et taille inchangées).
      await sync(m.b);
      chmodSync(file, 0o644);
      expect(ADMITS_WRITE(file)).toBe(true);
      const calls = spyFs(['chmodSync', 'fchmodSync']);
      await sync(m.b);
      stopSpies();
      expect(ADMITS_WRITE(file)).toBe(false);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(calls.some((c) => c.fn === 'fchmodSync')).toBe(true);
      expect(calls.filter((c) => c.fn === 'chmodSync' && c.path === file)).toEqual([]);
    });

    it('(relance 2) lecture seule remise dès la pose, par le descripteur de la vérification : avant toute seconde lecture du fichier', async () => {
      const m = await montage();
      await rootOfB(m, kind);
      await sync(m.a);
      // Empreintes lues depuis un descripteur, comptées à partir de la publication de la version `v1-note` jusqu'à la première remise de la lecture seule.
      let armed = false;
      let hashed = 0;
      let hashedAtFirstFchmod = -1;
      spyFs(['unlinkSync', 'createReadStream', 'fchmodSync'], (name, args) => {
        if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp')) {
          realChmod(String(args[0]), 0o644);
          if (String(args[0]).includes('v1-note')) armed = true;
        }
        if (armed && name === 'createReadStream' && (args[1] as { fd?: number } | undefined)?.fd !== undefined) hashed += 1;
        if (armed && name === 'fchmodSync' && hashedAtFirstFchmod < 0) hashedAtFirstFchmod = hashed;
      });
      await sync(m.b);
      stopSpies();
      // La seule empreinte lue est celle de la pose : la remise se fait à la pose, non à la vérification d'un cycle suivant.
      expect(hashedAtFirstFchmod).toBe(1);
    });

    it('(relance 2) marche des dossiers : relevée de nouveau à chaque ligne, jamais gardée d’un cycle à l’autre', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      let n = 0;
      RECEPTION_PLACE.realpath = (p) => {
        n += 1;
        return realpathSync.native(p);
      };
      await sync(m.b);
      const one = n;
      // Deux autres versions, au même dossier : posées au premier cycle, présentes au suivant.
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f3', pid, rel.replace('v1-note', 'v3-note'), SHA, BYTES.length);
      await sync(m.b);
      expect(existsSync(join(dirname(file), 'v2-note.txt'))).toBe(true);
      expect(existsSync(join(dirname(file), 'v3-note.txt'))).toBe(true);
      n = 0;
      await sync(m.b);
      expect(one).toBeGreaterThan(0);
      // D233-DISQUE-SANS-LETTRE, étape 2 : la marche commune (`walkPlaceSync`) ne garde aucun chemin réel, ni d'une ligne à l'autre ni
      // d'un cycle à l'autre. Chaque ligne d'un même dossier coûte donc autant que la première : un `realpath` de la racine, plus un
      // par dossier de son chemin sous elle. Deux lignes de plus que la première : deux fois ce coût, ni plus ni moins. (`one` compte
      // aussi la version du modèle du montage, relevée de la même façon à chaque cycle.)
      const per = 1 + rel.split('/').length - (kind === 'espace' ? 1 : 3);
      expect(n).toBe(one + 2 * per);
    });

    for (const raced of [false, true]) {
      it.skipIf(raced && linkRefusal !== null)(`(relance 2) contenu posé différent de la référence (magasin altéré) : ${raced ? 'lien posé pendant la vérification, jamais retiré ni suivi' : 'version retirée'}${raced ? IGNORE : ''}`, async () => {
        const m = await montage();
        const { file } = await rootOfB(m, kind);
        await sync(m.a);
        await sync(m.b);
        expect(readFileSync(file)).toEqual(BYTES);
        unlinkSync(file);
        const stored = join(m.dirB, 'files', '.contents', SHA);
        chmodSync(stored, 0o644);
        writeFileSync(stored, Buffer.alloc(BYTES.length, 0x41));
        const secret = join(m.outside, 'secret.txt');
        if (raced) secretFile(secret, BYTES);
        let swapped = false;
        let versionIno: bigint | null = null;
        spyFs(['unlinkSync', 'createReadStream'], (name, args) => {
          // Inode de la version posée, relevé au retrait de son temporaire (même inode que la version publiée).
          if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp') && String(args[0]).includes('v1-note')) versionIno = lstatSync(String(args[0]), { bigint: true }).ino;
          // Le contenu posé est lu depuis le descripteur ouvert sur la version (et non depuis un autre descripteur) : un membre remplace alors la version par un lien.
          const fd = name === 'createReadStream' ? (args[1] as { fd?: number } | undefined)?.fd : undefined;
          if (raced && !swapped && fd !== undefined && versionIno !== null && fstatSync(fd, { bigint: true }).ino === versionIno) {
            swapped = true;
            realUnlink(file);
            symlinkSync(secret, file);
          }
        });
        await sync(m.b);
        stopSpies();
        if (raced) {
          expect(swapped).toBe(true);
          expect(lstatSync(file).isSymbolicLink()).toBe(true);
          expect(readFileSync(secret)).toEqual(BYTES);
        } else expect(existsSync(file)).toBe(false);
      });
    }

    // ===== Relance 3 (troisième revue adverse) =====

    it.skipIf(dirLinkRefusal !== null)(`(relance 3) dossier des versions remplacé par un lien entre deux lignes d’un même appel (pose) : rien n’est écrit hors de la racine${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const swapped = swapWhenSecondRowIsReceived(m, file);
      await sync(m.b);
      stopSpies();
      expect(swapped()).toBe(true);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 3) dossier remplacé par un lien entre deux lignes d’un même appel, fichier de même contenu déjà là hors de la racine : jamais lu ni protégé${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const target = join(m.outside, 'v2-note.txt');
      writeFileSync(target, V2);
      chmodSync(target, 0o644);
      utimesSync(target, OLD, OLD);
      const before = statSync(target);
      const swapped = swapWhenSecondRowIsReceived(m, file);
      await sync(m.b);
      stopSpies();
      expect(swapped()).toBe(true);
      const after = statSync(target);
      expect(after.mode & 0o777).toBe(before.mode & 0o777);
      expect(after.atimeMs).toBe(before.atimeMs);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 3, dépôt) dossier remplacé par un lien après la reprise de la première ligne du même appel : la seconde n’est ni lue hors de la racine ni rangée au magasin${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      const versions = dirname(file);
      const docDir = dirname(versions);
      // Deux lignes dont le contenu manque au magasin de B, fichiers présents au chemin : reprise de l'existant.
      dropFromStore(m, SHA);
      const rel2 = rel.replace('v1-note', 'v2-note');
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, V2SHA, V2.length);
      writeFileSync(join(versions, 'v2-note.txt'), V2);
      const secret = Buffer.from('SECRET HORS RACINE, MEME TAILLE ?');
      const { before } = secretFile(join(m.outside, 'v2-note.txt'), secret);
      let row1Opened = false;
      let swapped = false;
      spyFs(['openSync', 'lstatSync'], (name, args) => {
        const p = String(args[0]);
        if (name === 'openSync' && p === file) row1Opened = true;
        else if (name === 'lstatSync' && row1Opened && !swapped && (p === docDir || p.startsWith(docDir + sep))) {
          swapped = true;
          renameSync(versions, join(env.root, 'versions-mises-de-cote'));
          dirLink(m.outside, versions);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secret).digest('hex'));
      expect(statSync(join(m.outside, 'v2-note.txt')).atimeMs).toBe(before.atimeMs);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 3) deux versions sous un dossier remplacé par un lien dans un même appel : aucune n’est écrite hors de la racine${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const versions = dirname(file);
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      mkdirSync(dirname(versions), { recursive: true });
      if (existsSync(versions)) removeTreeSync(versions);
      dirLink(m.outside, versions);
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it('(relance 3) deux versions sous un dossier refusé (jonction simulée) dans un même appel : le dossier est jugé de nouveau pour la seconde, aucune n’est posée', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const versions = dirname(file);
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      mkdirSync(versions, { recursive: true });
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (p === versions ? join(m.outside, 'volume') : realpathSync.native(p));
      await sync(m.b);
      expect(readdirSync(versions)).toEqual([]);
      expect(treeOf(m.outside)).toEqual([]);
      RECEPTION_PLACE.realpath = undefined;
      await sync(m.b);
      expect(readdirSync(versions).sort()).toEqual(['v1-note.txt', 'v2-note.txt']);
    });

    it('(relance 3) dossier des versions remplacé entre deux lignes par un autre dossier (même chemin, autre identité) : revu, la seconde version n’y est pas posée', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const versions = dirname(file);
      // Le dossier remis à la place est, lui, hors de sa place (jonction simulée par le chemin réel injecté) : seule son identité le distingue de l'ancien.
      let replaced = false;
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (replaced && p === versions ? join(m.outside, 'volume') : realpathSync.native(p));
      spyFs(['mkdtempSync'], (_n, args) => {
        if (!replaced && String(args[0]).includes('pos-') && existsSync(file)) {
          replaced = true;
          renameSync(versions, join(env.root, 'versions-mises-de-cote'));
          mkdirSync(versions);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(replaced).toBe(true);
      expect(readdirSync(versions)).toEqual([]);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it.skipIf(linkRefusal !== null)(`(relance 3, dépôt) lien posé au premier accès du fichier par chemin, contenu absent du magasin : la cible n’est ni lue ni rangée${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      dropFromStore(m, SHA);
      const secret = Buffer.from('SECRET HORS RACINE');
      const target = join(m.outside, 'secret.txt');
      const { before } = secretFile(target, secret);
      let swapped = false;
      spyFs(['openSync'], (_n, args) => {
        if (!swapped && String(args[0]) === file) {
          swapped = true;
          realUnlink(file);
          symlinkSync(target, file);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secret).digest('hex'));
      expect(statSync(target).atimeMs).toBe(before.atimeMs);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
    });

    it('(relance 3, dépôt) reprise de l’existant : le contenu du fichier est rangé au magasin depuis un temporaire privé, puis le temporaire est retiré', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      // Un cycle de plus : la réception a mémorisé la vérification de la version (déjà en lecture seule : plus aucune ouverture de sa part).
      await sync(m.b);
      dropFromStore(m, SHA);
      const staged: string[] = [];
      const store = join(m.dirB, 'files', '.contents');
      // Le magasin ne relit jamais le chemin partagé : ce qu'il range est un temporaire du dossier privé du magasin, et le chemin
      // partagé n'est ouvert qu'une fois pendant la reprise (par la copie privée), jamais par le magasin (relance 4).
      const opened = spyFs(['openSync'], (_n, args) => {
        if (String(args[0]).startsWith(join(store, '.pos-tmp-recv-'))) staged.push(String(args[0]));
      });
      await sync(m.b);
      stopSpies();
      expect(storeOf(m)).toContain(SHA);
      expect(opened.filter((c) => c.path === file)).toHaveLength(1);
      expect(staged.length).toBeGreaterThan(0);
      expect(storeOf(m).filter((n) => n.startsWith('.pos-tmp-'))).toEqual([]);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('(relance 3) version vérifiée remplacée par un autre fichier ordinaire de même taille et de même date de modification : relue, signalée comme d’un autre contenu', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      realUnlink(file);
      writeFileSync(file, Buffer.alloc(BYTES.length, 0x5a));
      chmodSync(file, 0o444);
      utimesSync(file, STAMP, STAMP);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(readFileSync(file)).toEqual(Buffer.alloc(BYTES.length, 0x5a));
    });

    it('(relance 3) version vérifiée remplacée par un lien physique vers un fichier hors de la racine d’un AUTRE contenu (même taille, même date) : jamais prise pour la version, cible jamais mise en lecture seule (même contenu : voir la relance 4)', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      const target = join(m.outside, 'autre.txt');
      writeFileSync(target, Buffer.alloc(BYTES.length, 0x5a));
      chmodSync(target, 0o644);
      utimesSync(target, STAMP, STAMP);
      realUnlink(file);
      linkSync(target, file);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(statSync(target).mode & 0o777).toBe(WRITABLE_MODE);
    });

    it('(relance 3) version déjà vérifiée et en lecture seule : un cycle ne l’ouvre pas, ne la relit pas et ne touche pas à ses droits', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      await sync(m.b);
      await sync(m.b);
      const calls = spyFs(['openSync', 'createReadStream', 'fchmodSync', 'chmodSync']);
      await sync(m.b);
      stopSpies();
      expect(calls.filter((c) => c.fn === 'openSync' && c.path === file)).toEqual([]);
      expect(calls.filter((c) => c.fn === 'createReadStream' && c.path === '')).toEqual([]);
      expect(calls.filter((c) => c.fn === 'fchmodSync' || (c.fn === 'chmodSync' && c.path === file))).toEqual([]);
    });

    it('(relance 3) ouverture refusée pour une autre raison qu’un lien (verrou de partage, EBUSY) : signalée « non vérifiée » à l’écran, jamais « d’un autre contenu », vérifiée au cycle suivant', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      // Version restée inscriptible : elle est ouverte à ce cycle (la vérification mémorisée d'un fichier en lecture seule ne l'ouvre pas).
      chmodSync(file, 0o644);
      let refused = 0;
      spyFs(['openSync'], (_n, args) => {
        if (String(args[0]) === file) {
          refused += 1;
          throw Object.assign(new Error(`EBUSY: resource busy or locked, open '${file}'`), { code: 'EBUSY' });
        }
      });
      const busy = await sync(m.b);
      stopSpies();
      expect(refused).toBeGreaterThan(0);
      expect(busy[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
      expect(ADMITS_WRITE(file)).toBe(true);
      const next = await sync(m.b);
      expect(next[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
      expect(ADMITS_WRITE(file)).toBe(false);
    });

    it('(relance 3) remise de la lecture seule échouée à la pose sur la version elle-même : version posée inscriptible, en lecture seule au cycle suivant', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      let versionIno: bigint | null = null;
      let armed = true;
      let refused = 0;
      spyFs(['unlinkSync', 'fchmodSync'], (name, args) => {
        // libuv sous Windows retire la lecture seule de l'inode commun (relevé ici : celui de la version) ; seule la remise sur cet inode échoue.
        if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp') && String(args[0]).includes('v1-note')) {
          versionIno = lstatSync(String(args[0]), { bigint: true }).ino;
          realChmod(String(args[0]), 0o644);
        }
        if (name === 'fchmodSync' && armed && versionIno !== null && fstatSync(args[0] as number, { bigint: true }).ino === versionIno) {
          refused += 1;
          throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
        }
      });
      await sync(m.b);
      expect(refused).toBeGreaterThan(0);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(ADMITS_WRITE(file)).toBe(true);
      // Refus encore là au cycle suivant : la version reste posée, inscriptible, ni signalée ni cause de l'abandon des lignes suivantes du même appel.
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      const file2 = join(dirname(file), 'v2-note.txt');
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      const again = await sync(m.b);
      expect(again[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
      expect(ADMITS_WRITE(file)).toBe(true);
      expect(readFileSync(file2)).toEqual(BYTES);
      armed = false;
      await sync(m.b);
      stopSpies();
      expect(ADMITS_WRITE(file)).toBe(false);
    });

    it('(relance 3) volume qui refuse chmod (par chemin) et fchmod (sur la version) : la version est posée (inscriptible), vérifiée, puis en lecture seule une fois le refus levé', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      let armed = true;
      let versionIno: bigint | null = null;
      // Le magasin range ses propres contenus par `fchmod` : seule la remise sur la version (inode relevé au retrait de son temporaire) est refusée par descripteur.
      spyFs(['unlinkSync', 'chmodSync', 'fchmodSync'], (name, args) => {
        if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp') && String(args[0]).includes('v1-note')) versionIno = lstatSync(String(args[0]), { bigint: true }).ino;
        if (!armed) return;
        if (name === 'chmodSync' || (name === 'fchmodSync' && versionIno !== null && fstatSync(args[0] as number, { bigint: true }).ino === versionIno)) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      });
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(ADMITS_WRITE(file)).toBe(true);
      armed = false;
      await sync(m.b);
      stopSpies();
      expect(readFileSync(file)).toEqual(BYTES);
      expect(ADMITS_WRITE(file)).toBe(false);
    });

    // ===== Relance 4 (quatrième revue adverse) =====

    // Jonction vers un chemin de volume (consigne I) : le dossier du chemin, déplacé hors de la racine, est remplacé par une jonction qui
    // vise ce même dossier déplacé ; `lstat` de libuv la suit (`volumeJunction`) et rend donc la même identité (`dev`, `ino`) : seule la
    // comparaison des chemins réels la refuse ; la marche commune la refait à chaque ligne (étape 2 de D233 : plus de mémoire de l'appel).
    for (const level of ['versions', 'probe-doc'] as const) {
      it.skipIf(dirLinkRefusal !== null)(`(relance 4) pose : dossier (${level}) déplacé hors de la racine puis jonction de volume vers lui entre deux lignes d’un même appel : rien n’est écrit hors de la racine${IGNORE_DIR}`, async () => {
        const m = await montage();
        const { file } = await rootOfB(m, kind);
        await secondRow(m);
        const swappedDir = level === 'versions' ? dirname(file) : dirname(dirname(file));
        const moved = join(m.outside, 'deplace');
        let swapped = false;
        spyFs(['mkdtempSync'], (_n, args) => {
          if (!swapped && String(args[0]).includes('pos-') && existsSync(file)) {
            swapped = true;
            renameSync(swappedDir, moved);
            volumeJunction(swappedDir, moved);
          }
        });
        await sync(m.b);
        stopSpies();
        expect(swapped).toBe(true);
        expect(treeOf(m.outside).filter((n) => n.includes('v2-note'))).toEqual([]);
      });
    }

    it.skipIf(dirLinkRefusal !== null)(`(relance 4) pose : jonction de volume vers le dossier déplacé, seconde ligne dans un sous-dossier à créer : jamais créé hors de la racine${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m, rel.replace('versions/v1-note', 'versions/sous/v2-note'));
      const versions = dirname(file);
      const moved = join(m.outside, 'deplace');
      let swapped = false;
      spyFs(['mkdtempSync'], (_n, args) => {
        if (!swapped && String(args[0]).includes('pos-') && existsSync(file)) {
          swapped = true;
          renameSync(versions, moved);
          volumeJunction(versions, moved);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(treeOf(m.outside)).toEqual(['deplace', join('deplace', 'v1-note.txt')]);
    });

    // Même règle qu'à la première ligne : chemin réel illisible (du dossier ou de la racine), à sa place, jamais un faux refus.
    for (const unreadable of ['dossier', 'racine'] as const) {
      it(`(relance 4) deux versions d’un même dossier (le dossier est relevé de nouveau pour la seconde), chemin réel illisible (${unreadable}) : les deux sont posées, jamais un faux refus`, async () => {
        const m = await montage();
        const { root, file } = await rootOfB(m, kind);
        await secondRow(m);
        const versions = dirname(file);
        const readable = (p: string) => realpathSync.native(p);
        RECEPTION_PLACE.realpath = (p) => {
          if (unreadable === 'racine' ? p === root : p === versions) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
          return readable(p);
        };
        await sync(m.b);
        expect(readFileSync(file)).toEqual(BYTES);
        expect(readFileSync(join(versions, 'v2-note.txt'))).toEqual(V2);
      });
    }

    // Chemin réel de la racine illisible : chaque niveau est relevé de nouveau à chaque ligne, et un niveau plus bas est comparé au chemin
    // réel du niveau précédent suivi de son nom (`readPlaceSync`, étape 2 de D233 : plus de mémoire par niveau) ; à ne pas affaiblir.
    it('(relance 4) chemin réel de la racine illisible, dossier des versions remplacé entre deux lignes par un autre dossier (autre identité) : revu, la seconde version n’y est pas posée', async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await secondRow(m);
      const versions = dirname(file);
      const rootReal = realpathSync.native(root);
      let replaced = false;
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => {
        if (p === root || p === rootReal) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
        return replaced && p === versions ? join(m.outside, 'volume') : realpathSync.native(p);
      };
      spyFs(['mkdtempSync'], (_n, args) => {
        if (!replaced && String(args[0]).includes('pos-') && existsSync(file)) {
          replaced = true;
          renameSync(versions, join(env.root, 'versions-mises-de-cote'));
          mkdirSync(versions);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(replaced).toBe(true);
      expect(readdirSync(versions)).toEqual([]);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it('(relance 4) chemin réel de la racine illisible, deux versions sous un dossier refusé (jonction simulée) dans un même appel : le dossier est jugé de nouveau pour la seconde, aucune n’est posée', async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const versions = dirname(file);
      const rootReal = realpathSync.native(root);
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      mkdirSync(versions, { recursive: true });
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => {
        if (p === root || p === rootReal) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
        return p === versions ? join(m.outside, 'volume') : realpathSync.native(p);
      };
      await sync(m.b);
      expect(readdirSync(versions)).toEqual([]);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 4) lecture : dossier déplacé hors de la racine puis jonction de volume vers lui entre deux lignes, fichier de même contenu déjà là : jamais lu ni protégé${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const versions = dirname(file);
      const moved = join(m.outside, 'deplace');
      const target = join(moved, 'v2-note.txt');
      let swapped = false;
      let before: Stats | null = null;
      spyFs(['mkdtempSync'], (_n, args) => {
        if (!swapped && String(args[0]).includes('pos-') && existsSync(file)) {
          swapped = true;
          renameSync(versions, moved);
          writeFileSync(target, V2);
          chmodSync(target, 0o644);
          utimesSync(target, OLD, OLD);
          before = statSync(target);
          volumeJunction(versions, moved);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      const after = statSync(target);
      expect(after.mode & 0o777).toBe(before!.mode & 0o777);
      expect(after.atimeMs).toBe(before!.atimeMs);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 4, dépôt) dossier des versions déplacé hors de la racine puis jonction de volume vers lui après la reprise de la première ligne : la seconde n’est ni ouverte ni lue hors de la racine${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      const versions = dirname(file);
      const docDir = dirname(versions);
      dropFromStore(m, SHA);
      const rel2 = rel.replace('v1-note', 'v2-note');
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, V2SHA, V2.length);
      writeFileSync(join(versions, 'v2-note.txt'), V2);
      const moved = join(m.outside, 'deplace');
      let row1Opened = false;
      let swapped = false;
      let atimeBefore = -1;
      const calls = spyFs(['openSync', 'lstatSync'], (name, args) => {
        const p = String(args[0]);
        if (name === 'openSync' && p === file) row1Opened = true;
        else if (name === 'lstatSync' && row1Opened && !swapped && (p === docDir || p.startsWith(docDir + sep))) {
          swapped = true;
          renameSync(versions, moved);
          realUnlink(join(moved, 'v2-note.txt'));
          // Hors de la racine, le fichier de la seconde ligne a le contenu et la taille attendus : seule la marche des dossiers l'écarte
          // (ni la taille ni l'empreinte de la reprise ne le font : la date d'accès prouve qu'il n'est jamais lu).
          atimeBefore = secretFile(join(moved, 'v2-note.txt'), V2).before.atimeMs;
          volumeJunction(versions, moved);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(calls.filter((c) => c.fn === 'openSync' && c.path === join(versions, 'v2-note.txt'))).toEqual([]);
      expect(statSync(join(moved, 'v2-note.txt')).atimeMs).toBe(atimeBefore);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 4) témoin : la même jonction de volume posée avant le cycle (aucune mémoire) est refusée par le chemin réel${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const versions = dirname(file);
      const moved = join(m.outside, 'deplace');
      mkdirSync(versions, { recursive: true });
      renameSync(versions, moved);
      volumeJunction(versions, moved);
      await sync(m.b);
      stopSpies();
      expect(treeOf(m.outside)).toEqual(['deplace']);
    });

    // Version réécrite EN PLACE (même nœud, même taille, même date de modification remise) : seule la date de changement d'état la distingue.
    it('(relance 4) version vérifiée réécrite en place (même nœud, même taille, même date de modification) : relue, signalée comme d’un autre contenu', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      const inoBefore = lstatSync(file).ino;
      chmodSync(file, 0o644);
      writeFileSync(file, Buffer.alloc(BYTES.length, 0x5a));
      chmodSync(file, 0o444);
      utimesSync(file, STAMP, STAMP);
      const out = await sync(m.b);
      expect(lstatSync(file).ino).toBe(inoBefore);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
    });

    // Date de changement d'état figée (ChangeTime rétabli sous Windows) : un fichier échangé n'est distingué que par son identité (`dev`, `ino`).
    it('(relance 4) version vérifiée échangée par un autre fichier de même taille et de même date, date de changement d’état figée : seule l’identité le distingue, signalé', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      freezeChangeTime();
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      // Le nouveau fichier est créé AVANT le retrait de l'ancien : un autre numéro de nœud, quel que soit le système de fichiers.
      const other = join(m.outside, 'autre.txt');
      writeFileSync(other, Buffer.alloc(BYTES.length, 0x5a));
      chmodSync(other, 0o444);
      utimesSync(other, STAMP, STAMP);
      const inoBefore = lstatSync(file).ino;
      // Windows refuse de renommer par-dessus un fichier en lecture seule (EPERM, troisième recette, D-238) : l'attribut est
      // d'abord retiré, comme le ferait quelqu'un qui échange la version ; l'échange reste un renommage (autre nœud).
      if (process.platform === 'win32') realChmod(file, 0o644);
      renameSync(other, file);
      expect(lstatSync(file).ino).not.toBe(inoBefore);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
    });

    // D-232 (ORCH) : même échange, numéros de nœud au-delà de 2^53 (égaux en double, distincts en bigint) : le tampon de la
    // vérification mémorisée doit garder l'identité en bigint (sinon la version échangée, en lecture seule, passe sans être rouverte).
    it('(D-232) version vérifiée échangée, date de changement d’état figée, numéros de nœud au-delà de 2^53 : signalé (tampon en bigint)', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      freezeChangeTime();
      wideInodes();
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      const other = join(m.outside, 'autre.txt');
      writeFileSync(other, Buffer.alloc(BYTES.length, 0x5a));
      chmodSync(other, 0o444);
      utimesSync(other, STAMP, STAMP);
      // Windows refuse de renommer par-dessus un fichier en lecture seule (EPERM, troisième recette, D-238) : l'attribut est
      // d'abord retiré, comme le ferait quelqu'un qui échange la version ; l'échange reste un renommage (autre nœud).
      if (process.platform === 'win32') realChmod(file, 0o644);
      renameSync(other, file);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
    });

    // D-232 (ORCH) : lecture d'une version déjà présente bornée à la taille relevée (un fichier agrandi pendant le cycle, même
    // creux, n'est jamais lu au-delà) ; agrandi : jamais « même contenu ».
    it('(D-232) version déjà présente agrandie à l’ouverture : lecture bornée à la taille relevée, jamais « même contenu »', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      chmodSync(file, 0o644);
      const size = statSync(file).size;
      const ends: unknown[] = [];
      let grown = false;
      spyFs(['createReadStream'], (_n, args) => {
        const opts = args[1] as { fd?: number; end?: number } | undefined;
        if (opts?.fd === undefined) return;
        // Seulement la lecture du fichier de la version (d'autres fichiers gérés sont lus de la même façon).
        try {
          if (fstatSync(opts.fd).ino !== lstatSync(file).ino) return;
        } catch {
          return;
        }
        ends.push(opts.end);
        if (!grown) {
          grown = true;
          truncateSync(file, size + 64 * 1024 * 1024);
        }
      });
      const out = await sync(m.b);
      stopSpies();
      expect(grown).toBe(true);
      expect(ends).toContain(size - 1);
      expect(ends.every((e) => typeof e === 'number' && e <= size - 1)).toBe(true);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
    });

    // Lien physique de même contenu vers un fichier hors de la racine : jamais rendu en lecture seule (attribut commun aux deux noms).
    it('(relance 4) lien physique de même contenu posé au chemin de la version (absente) vers un fichier hors de la racine : la cible reste inscriptible', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const target = join(m.outside, 'jumeau-meme-contenu.txt');
      writeFileSync(target, BYTES);
      chmodSync(target, 0o644);
      mkdirSync(dirname(file), { recursive: true });
      linkSync(target, file);
      const out = await sync(m.b);
      await sync(m.b);
      expect(statSync(target).nlink).toBe(2);
      expect(statSync(target).mode & 0o777).toBe(WRITABLE_MODE);
      expect(out[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
    });

    it('(relance 4) version vérifiée remplacée par un lien physique de même contenu vers un fichier hors de la racine : la cible reste inscriptible', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      await sync(m.b);
      const target = join(m.outside, 'jumeau-meme-contenu.txt');
      writeFileSync(target, BYTES);
      chmodSync(target, 0o644);
      realUnlink(file);
      linkSync(target, file);
      const out = await sync(m.b);
      await sync(m.b);
      expect(statSync(target).nlink).toBe(2);
      expect(statSync(target).mode & 0o777).toBe(WRITABLE_MODE);
      expect(out[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
    });

    // Identités en bigint : un numéro de nœud de 64 bits ne tient pas dans un double (FileId NTFS) ; ici, tout relevé sans `bigint` perd
    // ses bits bas (même valeur pour tous les fichiers), le relevé `bigint` reste exact.
    it('(relance 4) numéros de nœud au-delà de 2^53 : un fichier échangé entre le relevé et l’ouverture est vu (identités comparées en bigint)', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      // Un jumeau de même contenu, de même taille et de même date, mis à la place de la version à son ouverture.
      const twin = join(m.outside, 'jumeau.txt');
      writeFileSync(twin, BYTES);
      utimesSync(twin, STAMP, STAMP);
      chmodSync(file, 0o644);
      wideInodes();
      let swapped = false;
      spyFs(['openSync'], (_n, args) => {
        if (!swapped && String(args[0]) === file) {
          swapped = true;
          renameSync(twin, file);
        }
      });
      const out = await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
    });

    // Dépôt, reprise de l'existant : rien d'étranger n'est rangé au magasin.
    it('(relance 4, dépôt) reprise de l’existant : un fichier de même taille mais d’un autre contenu au chemin n’est jamais rangé au magasin', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      dropFromStore(m, SHA);
      const foreign = Buffer.alloc(BYTES.length, 0x5a);
      chmodSync(file, 0o644);
      writeFileSync(file, foreign);
      await sync(m.b);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(foreign).digest('hex'));
      expect(storeOf(m).filter((n) => n.startsWith('.pos-tmp-'))).toEqual([]);
      expect(readFileSync(file)).toEqual(foreign);
    });

    it('(relance 4, dépôt) reprise de l’existant : un fichier d’une autre taille au chemin n’est pas lu, ni rangé au magasin', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      dropFromStore(m, SHA);
      const foreign = Buffer.alloc(BYTES.length + 7, 0x5a);
      chmodSync(file, 0o644);
      writeFileSync(file, foreign);
      const ino = lstatSync(file).ino;
      let reads = 0;
      spyFs(['readSync'], (_n, args) => {
        if (typeof args[0] === 'number' && fstatSync(args[0]).ino === ino) reads += 1;
      });
      await sync(m.b);
      stopSpies();
      expect(reads).toBe(0);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(foreign).digest('hex'));
      expect(storeOf(m).filter((n) => n.startsWith('.pos-tmp-'))).toEqual([]);
    });

    it.skipIf(linkRefusal !== null)(`(relance 4, dépôt) lien posé au SECOND accès du chemin partagé pendant la reprise : rien d’autre n’est ouvert, la cible n’est ni lue ni rangée${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      await sync(m.b);
      dropFromStore(m, SHA);
      const secret = Buffer.from('SECRET HORS RACINE');
      const target = join(m.outside, 'secret.txt');
      const { before } = secretFile(target, secret);
      let opens = 0;
      let swapped = false;
      spyFs(['openSync'], (_n, args) => {
        if (String(args[0]) !== file) return;
        opens += 1;
        if (opens === 2 && !swapped) {
          swapped = true;
          realUnlink(file);
          symlinkSync(target, file);
        }
      });
      await sync(m.b);
      stopSpies();
      // Sain : une seule ouverture, le lien n'est jamais posé ; sous la reprise par chemin, le magasin ouvre le chemin et suivrait le lien.
      expect(swapped).toBe(false);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secret).digest('hex'));
      expect(statSync(target).atimeMs).toBe(before.atimeMs);
    });
  });

  it.skipIf(dirLinkRefusal !== null)(`(relance 1) « Dossier des documents » réglé qui est lui-même un lien vers un vrai dossier : posé, jamais un faux refus${IGNORE_DIR}`, async () => {
    const m = await montage();
    const { root, file } = await rootOfB(m, 'dossier', true);
    expect(lstatSync(root).isSymbolicLink()).toBe(true);
    await sync(m.a);
    expect(existsSync(file)).toBe(false);
    await sync(m.b);
    expect(readFileSync(file)).toEqual(BYTES);
    expect(statSync(file).mode & 0o222).toBe(0);
    expect(readFileSync(join(env.root, 'partage-reel', ...rel.split('/').slice(2)))).toEqual(BYTES);
  });

  it('forme NFD sous darwin : posé, jamais un faux refus d’un dossier accentué', async () => {
    rel = 'files/documents/résumé-é/versions/v1-note.txt';
    const m = await montage();
    const { file } = await rootOfB(m, 'espace');
    await sync(m.a);
    RECEPTION_PLACE.platform = 'darwin';
    RECEPTION_PLACE.realpath = (p) => realpathSync.native(p).normalize('NFD');
    await sync(m.b);
    expect(readFileSync(file)).toEqual(BYTES);
  });
});

describe('D231-RECEPTION-PLACE — Windows réel', () => {
  // Le chemin du document est remis ici aussi : sans cela, il restait celui de l'essai NFD précédent (« résumé-é ») et la
  // jonction, posée sur « probe-doc », ne visait pas le document (troisième recette Windows, D-238 : l'essai n'éprouvait rien).
  beforeEach(() => {
    rel = 'files/documents/probe-doc/versions/v1-note.txt';
  });
  // Jonction vers un chemin de volume (« \\?\Volume{…}\… », que `lstat` de Node ne voit pas comme un lien). Sans chemin de
  // volume ou sans jonction possible sur ce poste : ignoré avec son motif (sonde), jamais réussi à vide. Non éprouvé hors Windows.
  it.runIf(process.platform === 'win32')('jonction vers un chemin de volume à la place du dossier du document : rien d’écrit dans le dossier visé', async (ctx) => {
    const { spawnSync } = await import('node:child_process');
    const m = await montage();
    const { root, file } = await rootOfB(m, 'espace');
    await sync(m.a);
    const docDir = join(root, 'files', 'documents', 'probe-doc');
    const lettre = m.outside.slice(0, 3);
    const vol = spawnSync('mountvol', [lettre, '/L'], { encoding: 'utf8' }).stdout?.trim() ?? '';
    if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(vol)) ctx.skip(`chemin de volume de ${lettre} introuvable (mountvol : « ${vol.slice(0, 80)} »)`);
    if (existsSync(docDir)) removeTreeSync(docDir);
    mkdirSync(join(docDir, '..'), { recursive: true });
    const mk = spawnSync('cmd', ['/d', '/c', 'mklink', '/J', docDir, vol + m.outside.slice(3)], { encoding: 'utf8' });
    if (mk.status !== 0) ctx.skip(`jonction vers un chemin de volume impossible sur ce poste (mklink : ${`${mk.stdout}${mk.stderr}`.trim().slice(0, 120)})`);
    try {
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      expect(existsSync(file)).toBe(false);
    } finally {
      // `rmdir` retire la jonction elle-même, jamais le contenu de sa cible.
      spawnSync('cmd', ['/d', '/c', 'rmdir', docDir], { encoding: 'utf8' });
    }
  });
});
