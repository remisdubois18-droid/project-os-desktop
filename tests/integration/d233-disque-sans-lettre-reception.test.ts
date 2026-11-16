/**
 * D233-DISQUE-SANS-LETTRE, étape 2 (UC-42, UC-26) : réception d'une version (document ou modèle, fichier géré à `locate`) quand un
 * dossier de son chemin est un disque monté sans lettre de lecteur (règle à deux signes de `util/place.ts` : autre volume que le
 * dossier parent **et** chemin réel illisible). Décision du propriétaire (D-226, point 13, option (a)) : « un signal à l’écran, sans
 * jamais refuser l’opération reçue ».
 * - Non autorisé sur ce poste : la version n'est pas posée, elle est comptée « non posée » et « disque sans lettre », le refus est noté
 *   pour la rubrique « Disques montés dans un dossier » (endroit « synchronisation ») ; la ligne reçue est appliquée, les autres
 *   versions du cycle sont posées, le cycle va à son terme.
 * - Autorisé sur ce poste (`workspace.allowMount`, même clé que les documents) : la version est posée ; autorisation retirée : le
 *   refus revient, le fichier présent n'est ni ouvert ni lu.
 * - Un lien ou un dossier qui mène ailleurs n'est jamais levé par une autorisation.
 * - Aucun verdict de place n'est gardé d'une ligne à l'autre ; l'autorisation n'est consultée qu'une fois par niveau et par appel.
 * Montage : deux postes et un point réel, sur le modèle de `d231-reception-place.test.ts` (recopié, jamais importé), avec de vrais
 * documents. Chaque cas est joué pour les deux racines : le dossier de l'espace, et un « Dossier des documents » réglé.
 * Le disque monté sans lettre est imité par injection (`RECEPTION_PLACE` et, avec les mêmes fonctions, `COPY_PLACE` : paramètres,
 * jamais une variable d'environnement) : le dossier et ce qu'il contient ont un autre volume, et leur chemin réel ne se relève pas.
 * Limite : non éprouvé sous Windows (le comportement réel de libuv n'est pas joué ici).
 * Ce que l'espion de `fs` surveille : les lectures de contenu et les écritures sous le dossier refusé. La marche commune
 * (`walkPlaceSync`) relève par `lstat` les niveaux présents avant de rendre son verdict : ce relevé n'est pas une lecture de contenu.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { createRequire } from 'node:module';
import nodeModule from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { resolveDocumentPath } from '../../src/backend/modules/documents/folder';
import { COPY_PLACE } from '../../src/backend/modules/documents/service';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RECEPTION_PLACE } from '../../src/backend/modules/sync/contents';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { removeTreeSync } from '../../src/backend/util/files';
import { readPlaceSync, walkPlaceSync, type PlaceReads, type PlaceStat } from '../../src/backend/util/place';
import { attachMountPort, MOUNT_ADVICE, type MountKey, type MountSeenIn } from '../../src/backend/workspace/mount-port';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { SyncFilesSummary } from '../../src/core/contracts/api/sync';
import { describeNotPlaced } from '../../src/core/sync/files-summary';
import { noteBody, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const REAL_COPY_REALPATH = COPY_PLACE.realpath;

/** Phrases attendues à l'écran (fiche, avenant D-234, section 7). */
const SINGULIER = `1 version n’est pas posée : un dossier de son chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. La modification est gardée. ${MOUNT_ADVICE}, puis synchronisez de nouveau.`;
const PLURIEL = `2 versions ne sont pas posées : un dossier de leur chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. Les modifications sont gardées. ${MOUNT_ADVICE}, puis synchronisez de nouveau.`;
const GENERIQUE =
  '1 version (document ou modèle) n’est pas posée à sa place : un dossier de son chemin est un lien ou n’est plus à sa place, ou la pose a échoué (dossier ou disque inaccessible). Si un dossier a été remplacé, remettez-le à sa place ; une nouvelle tentative a lieu à chaque synchronisation. Project OS n’a rien lu, écrit ni retiré à travers un lien, et la modification est gardée : le point fait foi.';

/** Sonde : jonction de dossier (possible sans droits sous Windows) ; sans elle, le cas du vrai lien est sauté. */
const dirLinkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-'));
  try {
    mkdirSync(join(dir, 'cible'));
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'), 'junction');
    return null;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code ?? 'refus';
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE_DIR = dirLinkRefusal ? ` — ignoré : ce poste refuse de créer une jonction de dossier (${dirLinkRefusal})` : '';
/** Sous Windows, « \ » sépare les dossiers : le chemin se découpe en noms ordinaires, il n'y a pas de partie refusée à jouer. */
const NO_REFUSED_PART = process.platform === 'win32';
const IGNORE_PART = NO_REFUSED_PART ? ' — ignoré : sous Windows, « \\ » sépare les dossiers (aucune partie refusée à jouer)' : '';

/** Espion sur `fs` : les modules du produit importent les fonctions nommées de `node:fs`, remplacées sur le module puis `syncBuiltinESMExports`. */
const realFs = createRequire(import.meta.url)('node:fs') as Record<string, (...a: unknown[]) => unknown>;
const unspy: Array<() => void> = [];
function spyFs(names: readonly string[]): Array<{ fn: string; path: string }> {
  const calls: Array<{ fn: string; path: string }> = [];
  for (const name of names) {
    const original = realFs[name]!;
    realFs[name] = (...args: unknown[]) => {
      calls.push({ fn: name, path: String(args[0]) });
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
/** Lectures de contenu et écritures (jamais le relevé `lstat` de la marche commune). */
const CONTENT = ['statSync', 'openSync', 'createReadStream', 'readFileSync', 'mkdirSync', 'writeFileSync', 'renameSync', 'copyFileSync', 'linkSync', 'unlinkSync'] as const;
const OPENS = ['openSync', 'createReadStream', 'readFileSync'] as const;
const under = (calls: Array<{ fn: string; path: string }>, dir: string) => calls.filter((c) => c.path.startsWith(dir + sep));

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const apps: BackendApp[] = [];

afterEach(async () => {
  stopSpies();
  RECEPTION_PLACE.realpath = undefined;
  RECEPTION_PLACE.platform = undefined;
  RECEPTION_PLACE.stat = undefined;
  RECEPTION_PLACE.lstat = undefined;
  COPY_PLACE.realpath = REAL_COPY_REALPATH;
  delete COPY_PLACE.platform;
  delete COPY_PLACE.stat;
  delete COPY_PLACE.lstat;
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

/** Module d'essai : une table répliquée dont les lignes désignent des fichiers sous `files/documents/` (comme `document_versions`). */
const PROBE_MODULE: BackendModule = {
  id: 'probedocs',
  migrations: [
    {
      id: 'probedocs.0001_init',
      description: 'Essai D233-DISQUE-SANS-LETTRE, étape 2 : fichiers gérés rangés sous files/documents',
      up(db) {
        db.exec('CREATE TABLE probe_doc_files (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, relative_path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);');
      },
    },
  ],
  replication: {
    replicatedTables: ['probe_doc_files'],
    managedFiles: [{ table: 'probe_doc_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: (session, relativePath) => resolveDocumentPath(session.db, session.info.directory, relativePath) }],
  },
  tableScopes: { probe_doc_files: { kind: 'project', project: { column: 'project_id' } } },
};

function app(name: string): BackendApp {
  const a = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: [...BACKEND_MODULES, PROBE_MODULE] });
  apps.push(a);
  return a;
}
const sync = async (...xs: BackendApp[]) => {
  const out: Array<{ ok?: boolean; message?: string }> = [];
  for (const x of xs) out.push(await x.call('sync.syncNow'));
  return out;
};
/** Bilan des fichiers du dernier cycle, tel que l'écran le lit. */
const filesOf = async (x: BackendApp): Promise<SyncFilesSummary> => (await x.call('sync.status')).files!;
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const treeOf = (dir: string): string[] => readdirSync(dir, { recursive: true }).map(String).sort();
const readOnly = (path: string) => (statSync(path).mode & 0o222) === 0;

type Root = 'espace' | 'dossier';
interface Montage {
  a: BackendApp;
  b: BackendApp;
  dirA: string;
  dirB: string;
  projectId: string;
  /** Racine des documents de B : `files/documents` de son espace, ou le « Dossier des documents » réglé. */
  docs: string;
  outside: string;
}
/** Point + poste A (inscrit) + poste B (joint) ; `kind` : B range ses documents dans son espace, ou dans un dossier réglé hors de lui. */
async function montage(kind: Root): Promise<Montage> {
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
  let docs = join(dirB, 'files', 'documents');
  if (kind === 'dossier') {
    docs = join(env.root, 'partage-B');
    mkdirSync(docs, { recursive: true });
    expect(await b.call('documents.setFolder', { folderPath: docs })).toMatchObject({ status: 'reachable' });
  }
  const outside = join(env.root, 'ailleurs');
  mkdirSync(outside);
  return { a, b, dirA, dirB, projectId, docs, outside };
}
/** Chemin sur B d'un chemin `files/documents/…` de l'espace. */
const atB = (m: Montage, rel: string) => join(m.docs, ...rel.split('/').slice(2));

interface Doc {
  id: string;
  /** Dossier du document sur B, et sa clé d'autorisation (chemin dans l'espace). */
  dir: string;
  key: string;
  versions: Array<{ file: string; bytes: Buffer; sha256: string }>;
}
/** Document importé sur A (avec `versions` versions), déposé au point. Sur B, rien n'est encore reçu. */
async function documentOnA(m: Montage, title: string, versions = 1): Promise<Doc> {
  const d = await m.a.call('documents.importFile', { projectId: m.projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title}.docx`), noteBody(), title), title });
  for (let v = 2; v <= versions; v += 1) {
    await m.a.call('documents.importVersion', { documentId: d.item.id, sourcePath: writeDocx(join(env.root, `${title}-v${v}.docx`), noteBody(), `${title}, version ${v}`) });
  }
  await sync(m.a);
  const rows = m.a.requireSession().db.all<{ relative_path: string; sha256: string }>('SELECT relative_path, sha256 FROM document_versions WHERE document_id = ? ORDER BY version', d.item.id);
  expect(rows).toHaveLength(versions);
  const key = `files/documents/${d.item.id}`;
  for (const r of rows) expect(r.relative_path.startsWith(`${key}/`)).toBe(true);
  return { id: d.item.id, dir: join(m.docs, d.item.id), key, versions: rows.map((r) => ({ file: atB(m, r.relative_path), bytes: readFileSync(join(m.dirA, ...r.relative_path.split('/'))), sha256: r.sha256 })) };
}
/** Versions de `documentId` appliquées sur B (lignes de `document_versions`). */
const versionRowsOnB = (m: Montage, documentId: string) => m.b.requireSession().db.all<{ id: string }>('SELECT id FROM document_versions WHERE document_id = ?', documentId);
const storeOfB = (m: Montage): string[] => readdirSync(join(m.dirB, 'files', '.contents')).sort();

/**
 * Joue un disque monté sans lettre à chaque `targets` (et dessous), tant que `active()` : autre volume que le dossier parent, chemin
 * réel illisible. La réception (`RECEPTION_PLACE`) et les documents (`COPY_PLACE`, pour `workspace.allowMount`) reçoivent **les
 * mêmes fonctions** : le même dossier est relevé de la même façon, avec la même clé.
 */
function mountAt(targets: string[], active: () => boolean = () => true): void {
  const inside = (p: string) => active() && targets.some((target) => p === target || p.startsWith(target + sep));
  const other = <T extends { dev: bigint }>(st: T): T => Object.assign(Object.create(Object.getPrototypeOf(st) as object) as T, st, { dev: st.dev + 1000n });
  const realpath = (p: string): string => {
    if (inside(p)) throw new Error('chemin réel illisible (disque monté sans lettre de lecteur, imité)');
    return realpathSync.native(p);
  };
  const lstat = (p: string): PlaceStat => {
    const st = lstatSync(p, { bigint: true });
    return inside(p) ? other(st) : st;
  };
  const stat = (p: string): PlaceStat => {
    const st = statSync(p, { bigint: true });
    return inside(p) ? other(st) : st;
  };
  Object.assign(RECEPTION_PLACE, { realpath, lstat, stat });
  Object.assign(COPY_PLACE, { realpath, lstat, stat });
}
/** Port d'essai compté à la place des autorisations du poste de B : chaque consultation est consignée, rien n'est autorisé. */
function countedPort(m: Montage): Array<{ path: string; seenIn: MountSeenIn }> {
  const consulted: Array<{ path: string; seenIn: MountSeenIn }> = [];
  attachMountPort(m.b.requireSession().db, {
    permitted: (key: MountKey, seenIn: MountSeenIn) => {
      consulted.push({ path: key.path, seenIn });
      return false;
    },
  });
  return consulted;
}
/** Autorisation écrite à la main dans `settings.json` de B (jamais par `workspace.allowMount`, qui la refuserait) pour ce dossier tel qu'il est. */
function permitByHand(m: Montage, path: string, dir: string): void {
  const st = lstatSync(dir, { bigint: true });
  const workspaceId = m.b.requireSession().info.id;
  m.b.settings.update((s) => {
    s.mountPermits[workspaceId] = [{ place: 'documents', path, dev: st.dev.toString(), ino: st.ino.toString(), allowedAt: '2026-11-16T10:00:00.000Z', label: 'Écrite à la main' }];
  });
  expect(m.b.settings.get().mountPermits[workspaceId]).toHaveLength(1);
}

describe.each([['dossier de l’espace', 'espace'], ['« Dossier des documents » réglé hors de l’espace', 'dossier']] as const)('D233-DISQUE-SANS-LETTRE, étape 2 (réception) — racine : %s', (_r, kind) => {
  it('(R) non autorisé : la version n’est pas posée, rien n’est lu ni écrit à travers le dossier ; comptée « non posée » et « disque sans lettre » ; phrase exacte ; refus noté (synchronisation)', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note de cadrage');
    mkdirSync(doc.dir, { recursive: true });
    mountAt([doc.dir]);
    const calls = spyFs(CONTENT);
    const out = await sync(m.b);
    stopSpies();
    expect(out[0]).toMatchObject({ ok: true });
    expect(existsSync(doc.versions[0]!.file)).toBe(false);
    expect(treeOf(doc.dir)).toEqual([]);
    expect(under(calls, doc.dir)).toEqual([]);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBe(1);
    // Le bandeau : la phrase du disque seule, jamais la phrase générique.
    expect(describeNotPlaced(files)).toEqual([SINGULIER]);
    // Le message du cycle garde le total (inchangé).
    expect(out[0]!.message).toMatch(/1 version non posée à sa place : modification gardée, détail dans Fichiers/);
    const mounts = await m.b.call('workspace.mounts');
    expect(mounts.allowed).toEqual([]);
    expect(mounts.refused).toHaveLength(1);
    expect(mounts.refused[0]).toMatchObject({ place: 'documents', path: doc.key, label: 'Dossier du document « Note de cadrage »', seenIn: 'synchronisation' });
  });

  it('(R) le refus ne vise que ce dossier : la ligne reçue est appliquée, la version d’un autre document et une version de modèle sont posées dans le même cycle, le cycle va à son terme', async () => {
    const m = await montage(kind);
    const refused = await documentOnA(m, 'Note refusée');
    const other = await documentOnA(m, 'Note voisine');
    const t = await m.a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Compte rendu.docx'), noteBody(), 'Compte rendu'), name: 'Compte rendu', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await sync(m.a);
    const template = m.a.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_template_versions WHERE template_id = ?', t.id)!;
    expect(template.relative_path).toMatch(/^files\/documents\/modeles\//);
    const templateOnB = atB(m, template.relative_path);
    expect(existsSync(templateOnB)).toBe(false);
    mkdirSync(refused.dir, { recursive: true });
    mountAt([refused.dir]);
    const before = (await m.b.call('sync.status')).files?.at ?? null;
    const out = await sync(m.b);
    // Le cycle va à son terme : aucune erreur rendue, bilan écrit.
    expect(out[0]).toMatchObject({ ok: true });
    const files = await filesOf(m.b);
    expect(files.at).not.toBe(before);
    // L'opération reçue n'est jamais refusée : la ligne de version est appliquée ; seule la pose n'a pas lieu.
    expect(versionRowsOnB(m, refused.id)).toHaveLength(1);
    expect(existsSync(refused.versions[0]!.file)).toBe(false);
    expect(treeOf(refused.dir)).toEqual([]);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBe(1);
    // Les autres versions du même cycle sont posées (témoins).
    expect(readFileSync(other.versions[0]!.file)).toEqual(other.versions[0]!.bytes);
    expect(readOnly(other.versions[0]!.file)).toBe(true);
    expect(readFileSync(templateOnB)).toEqual(readFileSync(join(m.dirA, ...template.relative_path.split('/'))));
  });

  it('(R) autorisation, puis retrait : autorisée, la version est posée au cycle suivant (empreinte, lecture seule) ; retirée, le fichier présent n’est ni ouvert ni lu et il est compté', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note à autoriser');
    const version = doc.versions[0]!;
    mkdirSync(doc.dir, { recursive: true });
    mountAt([doc.dir]);
    await sync(m.b);
    expect(existsSync(version.file)).toBe(false);
    expect(await filesOf(m.b)).toMatchObject({ notPlaced: 1, notPlacedUnlettered: 1 });
    const allowed = await m.b.call('workspace.allowMount', { place: 'documents', path: doc.key, acknowledged: true });
    expect(allowed.refused).toEqual([]);
    expect(allowed.allowed).toMatchObject([{ place: 'documents', path: doc.key }]);
    await sync(m.b);
    expect(readFileSync(version.file)).toEqual(version.bytes);
    expect(sha(readFileSync(version.file))).toBe(version.sha256);
    expect(readOnly(version.file)).toBe(true);
    const placed = await filesOf(m.b);
    expect(placed.notPlaced).toBeUndefined();
    expect(placed.notPlacedUnlettered).toBeUndefined();
    expect(describeNotPlaced(placed)).toEqual([]);
    // Autorisation retirée : le refus revient, pour un fichier déjà présent aussi.
    const forgotten = await m.b.call('workspace.forgetMount', { place: 'documents', path: doc.key });
    expect(forgotten.allowed).toEqual([]);
    const calls = spyFs(OPENS);
    await sync(m.b);
    stopSpies();
    expect(calls.filter((c) => c.path === version.file)).toEqual([]);
    expect(under(calls, doc.dir)).toEqual([]);
    const again = await filesOf(m.b);
    expect(again.notPlaced).toBe(1);
    expect(again.notPlacedUnlettered).toBe(1);
    expect(describeNotPlaced(again)).toEqual([SINGULIER]);
    expect(readFileSync(version.file)).toEqual(version.bytes);
    expect((await m.b.call('workspace.mounts')).refused).toMatchObject([{ place: 'documents', path: doc.key, seenIn: 'synchronisation' }]);
  });

  it('(T) autorisé avant le cycle : la version est posée au premier cycle, sans compte ni phrase', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note autorisée d’avance');
    mkdirSync(doc.dir, { recursive: true });
    mountAt([doc.dir]);
    const allowed = await m.b.call('workspace.allowMount', { place: 'documents', path: doc.key, acknowledged: true });
    expect(allowed.allowed).toMatchObject([{ place: 'documents', path: doc.key }]);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(readFileSync(doc.versions[0]!.file)).toEqual(doc.versions[0]!.bytes);
    expect(readOnly(doc.versions[0]!.file)).toBe(true);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBeUndefined();
    expect(files.notPlacedUnlettered).toBeUndefined();
    expect(describeNotPlaced(files)).toEqual([]);
    expect((await m.b.call('workspace.mounts')).refused).toEqual([]);
  });

  it('(R) deux versions sous le même dossier refusé, dans un même appel : les deux sont comptées, la phrase est au pluriel', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note à deux versions', 2);
    mkdirSync(doc.dir, { recursive: true });
    mountAt([doc.dir]);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(versionRowsOnB(m, doc.id)).toHaveLength(2);
    expect(treeOf(doc.dir)).toEqual([]);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(2);
    expect(files.notPlacedUnlettered).toBe(2);
    expect(describeNotPlaced(files)).toEqual([PLURIEL]);
    expect(out[0]!.message).toMatch(/2 versions non posées à leur place : modifications gardées, détail dans Fichiers/);
  });

  it('(R) un seul relevé de l’autorisation par niveau et par appel : une consultation pour deux versions d’un même dossier, et de nouveau au cycle suivant', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note consultée', 2);
    mkdirSync(doc.dir, { recursive: true });
    mountAt([doc.dir]);
    const consulted = countedPort(m);
    await sync(m.b);
    expect(consulted).toEqual([{ path: doc.key, seenIn: 'synchronisation' }]);
    expect((await filesOf(m.b)).notPlacedUnlettered).toBe(2);
    // Jamais gardé d'un cycle à l'autre : le cycle suivant consulte de nouveau, une fois.
    await sync(m.b);
    expect(consulted).toEqual([{ path: doc.key, seenIn: 'synchronisation' }, { path: doc.key, seenIn: 'synchronisation' }]);
  });

  it('(R) disque monté entre deux lignes d’un même appel : la seconde version est refusée (aucun verdict de place gardé)', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note montée en route', 2);
    const [first, second] = [doc.versions[0]!, doc.versions[1]!];
    mkdirSync(doc.dir, { recursive: true });
    // Le disque est monté une fois la première version posée : le dossier, à sa place pour la première ligne, ne l'est plus pour la seconde.
    mountAt([doc.dir], () => existsSync(first.file));
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(readFileSync(first.file)).toEqual(first.bytes);
    expect(existsSync(second.file)).toBe(false);
    expect(treeOf(dirname(first.file))).toHaveLength(1);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBe(1);
  });

  // Relecture de l'étape 2 (mineur m1) : la mémoire de l'admission a pour clé le chemin ET l'identité du dossier, jamais le chemin seul.
  it('disque autorisé remplacé, au même chemin, par un autre disque sans lettre entre deux lignes d’un même appel : l’admission gardée ne vaut pas pour lui, la seconde version n’est pas posée et elle est comptée', async () => {
    const m = await montage(kind);
    const first = (await documentOnA(m, 'Note voisine, hors du disque')).versions[0]!;
    const two = await documentOnA(m, 'Note à deux versions sous un disque remplacé', 2);
    const [v1, v2] = [two.versions[0]!, two.versions[1]!];
    mkdirSync(two.dir, { recursive: true });
    // Disque monté sans lettre au dossier du document ; une fois la première version posée, un AUTRE disque le remplace au même
    // chemin : autre volume encore, donc autre identité (`dev:ino`), chemin réel toujours illisible.
    const inside = (p: string) => p === two.dir || p.startsWith(two.dir + sep);
    const moved = <T extends { dev: bigint }>(st: T): T => Object.assign(Object.create(Object.getPrototypeOf(st) as object) as T, st, { dev: st.dev + (existsSync(v1.file) ? 2000n : 1000n) });
    const reads = {
      realpath: (p: string): string => {
        if (inside(p)) throw new Error('chemin réel illisible (disque monté sans lettre de lecteur, imité)');
        return realpathSync.native(p);
      },
      lstat: (p: string): PlaceStat => (inside(p) ? moved(lstatSync(p, { bigint: true })) : lstatSync(p, { bigint: true })),
      stat: (p: string): PlaceStat => (inside(p) ? moved(statSync(p, { bigint: true })) : statSync(p, { bigint: true })),
    };
    Object.assign(RECEPTION_PLACE, reads);
    Object.assign(COPY_PLACE, reads);
    // Le premier disque est autorisé sur ce poste (pour ce chemin, ce volume et ce numéro).
    const allowed = await m.b.call('workspace.allowMount', { place: 'documents', path: two.key, acknowledged: true });
    expect(allowed.allowed).toMatchObject([{ place: 'documents', path: two.key }]);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    // La première version est posée sous le disque autorisé ; l'autre document, hors du disque, aussi.
    expect(readFileSync(v1.file)).toEqual(v1.bytes);
    expect(readFileSync(first.file)).toEqual(first.bytes);
    // La seconde ne l'est pas : le disque qui a pris la place n'est pas celui que la personne a autorisé.
    expect(existsSync(v2.file)).toBe(false);
    expect(treeOf(dirname(v1.file))).toHaveLength(1);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBe(1);
    expect(describeNotPlaced(files)).toEqual([SINGULIER]);
    expect((await m.b.call('workspace.mounts')).refused).toMatchObject([{ place: 'documents', path: two.key, seenIn: 'synchronisation' }]);
  });

  it('(R) disque monté entre le relevé et la pose d’une même ligne : rien n’est créé dessous, la version est comptée par le second relevé (« non posée » et « disque sans lettre »)', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note montée pendant la pose');
    mkdirSync(doc.dir, { recursive: true });
    // Le dossier est à sa place au premier relevé de la ligne ; le disque est monté avant la marche de la pose (second relevé du dossier).
    let seen = 0;
    mountAt([doc.dir], () => seen >= 2);
    const lstat = RECEPTION_PLACE.lstat!;
    RECEPTION_PLACE.lstat = (p) => {
      if (p === doc.dir) seen += 1;
      return lstat(p);
    };
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(seen).toBeGreaterThanOrEqual(3);
    expect(existsSync(doc.versions[0]!.file)).toBe(false);
    expect(treeOf(doc.dir)).toEqual([]);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBe(1);
    expect(describeNotPlaced(files)).toEqual([SINGULIER]);
  });

  it('(R) reprise de l’existant du dépôt : fichier hérité sous le dossier refusé, contenu absent du magasin : rien n’est lu ni rangé, la ligne reste en attente, aucun nouveau compteur, refus noté', async () => {
    const m = await montage(kind);
    const item = await m.a.call('items.create', { projectId: m.projectId, typeKey: 'note', title: 'Note héritée' });
    await sync(m.a);
    await sync(m.b);
    // Fichier hérité au chemin d'une ligne dont le contenu manque au magasin de B et au point.
    const key = `files/documents/${item.id}`;
    const rel = `${key}/versions/herite.txt`;
    const legacy = Buffer.from('CONTENU HÉRITÉ, JAMAIS RANGÉ À TRAVERS UN DISQUE NON VÉRIFIÉ');
    const file = atB(m, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, legacy);
    m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'h1', m.projectId, rel, sha(legacy), legacy.length);
    const dir = join(m.docs, item.id);
    mountAt([dir]);
    const store = storeOfB(m);
    const calls = spyFs(OPENS);
    const out = await sync(m.b);
    stopSpies();
    expect(out[0]).toMatchObject({ ok: true });
    expect(under(calls, dir)).toEqual([]);
    expect(storeOfB(m)).toEqual(store);
    expect(storeOfB(m)).not.toContain(sha(legacy));
    const files = await filesOf(m.b);
    // La ligne reste en attente (jamais « introuvable », jamais déposée) ; aucun compteur nouveau, comme pour un lien.
    expect(files.pending).toBe(1);
    expect(files.missing).toBe(0);
    expect(files.deposited).toBe(0);
    expect(files.notPlaced).toBeUndefined();
    expect(files.notPlacedUnlettered).toBeUndefined();
    expect(describeNotPlaced(files)).toEqual([]);
    expect((await m.b.call('workspace.mounts')).refused).toMatchObject([{ place: 'documents', path: key, label: 'Dossier du document « Note héritée »', seenIn: 'synchronisation' }]);
    expect(readFileSync(file)).toEqual(legacy);
  });

  it.skipIf(dirLinkRefusal !== null)(`(T) lien : jamais levé, même avec une autorisation écrite à la main pour ce chemin, ce volume et ce numéro ; compté dans la phrase générique seulement${IGNORE_DIR}`, async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note sous un lien');
    mkdirSync(dirname(doc.dir), { recursive: true });
    symlinkSync(m.outside, doc.dir, 'junction');
    permitByHand(m, doc.key, doc.dir);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(treeOf(m.outside)).toEqual([]);
    expect(lstatSync(doc.dir).isSymbolicLink()).toBe(true);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBeUndefined();
    expect(describeNotPlaced(files)).toEqual([GENERIQUE]);
    unlinkSync(doc.dir);
  });

  it('(T) dossier qui mène ailleurs (jonction imitée : chemin réel injecté) : jamais levé, même avec une autorisation écrite à la main ; compté dans la phrase générique seulement', async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note sous une jonction');
    mkdirSync(doc.dir, { recursive: true });
    RECEPTION_PLACE.platform = 'win32';
    RECEPTION_PLACE.realpath = (p) => (p === doc.dir ? join(m.outside, 'volume') : realpathSync.native(p));
    permitByHand(m, doc.key, doc.dir);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(existsSync(doc.versions[0]!.file)).toBe(false);
    expect(treeOf(doc.dir)).toEqual([]);
    expect(treeOf(m.outside)).toEqual([]);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBeUndefined();
    expect(describeNotPlaced(files)).toEqual([GENERIQUE]);
  });

  // Rouge contre la base sous Linux (et non témoin, comme l'écrivait la fiche) : avant l'étape 2, un dossier nommé « a\b » y était créé
  // et la version posée dedans.
  it.skipIf(NO_REFUSED_PART)(`(R) partie refusée par la marche (nom avec « \\ », sous Linux) : la version est comptée non posée (phrase générique), rien n’est créé, le cycle va à son terme${IGNORE_PART}`, async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note ordinaire');
    await sync(m.b);
    const version = doc.versions[0]!;
    expect(readFileSync(version.file)).toEqual(version.bytes);
    // Deux lignes locales de même contenu (déjà au magasin de B) : la première porte une partie refusée, la seconde un chemin ordinaire.
    const db = m.b.requireSession().db;
    const bad = `${doc.key}/a\\b/v1.txt`;
    const good = `${doc.key}/suite/v1.txt`;
    db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'p1', m.projectId, bad, version.sha256, version.bytes.length);
    db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'p2', m.projectId, good, version.sha256, version.bytes.length);
    const before = treeOf(m.docs);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    // La ligne suivante du même appel est posée : une partie refusée n'arrête jamais le cycle.
    expect(readFileSync(atB(m, good))).toEqual(version.bytes);
    expect(treeOf(m.docs).filter((p) => !before.includes(p))).toEqual([join(doc.id, 'suite'), join(doc.id, 'suite', 'v1.txt')]);
    expect(existsSync(atB(m, bad))).toBe(false);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBeUndefined();
    expect(describeNotPlaced(files)).toEqual([GENERIQUE]);
  });

  // Rouge contre la base sous Linux : avant l'étape 2, cette ligne (rien à son chemin, contenu inconnu du point) était dite « introuvable ».
  it.skipIf(NO_REFUSED_PART)(`(R) partie refusée par la marche (nom avec « \\ », sous Linux), au dépôt : la ligne dont le contenu manque reste en attente, sans compteur nouveau, le cycle va à son terme${IGNORE_PART}`, async () => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note ordinaire');
    await sync(m.b);
    const unknown = Buffer.from('CONTENU INCONNU DU POINT ET DU MAGASIN');
    m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'p1', m.projectId, `${doc.key}/a\\b/v1.txt`, sha(unknown), unknown.length);
    const before = treeOf(m.docs);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(treeOf(m.docs)).toEqual(before);
    const files = await filesOf(m.b);
    expect(files.pending).toBe(1);
    expect(files.missing).toBe(0);
    expect(files.notPlaced).toBeUndefined();
    expect(files.notPlacedUnlettered).toBeUndefined();
  });
});

describe('D233-DISQUE-SANS-LETTRE, étape 2 (réception) — niveaux au-dessus de la racine des documents (racine : le dossier de l’espace)', () => {
  it.each([['files'], ['files/documents']] as const)('(T) « %s » imité comme disque sans lettre : la version est posée, sans consultation ni note', async (level) => {
    const m = await montage('espace');
    const doc = await documentOnA(m, 'Note sous la racine');
    mountAt([join(m.dirB, ...level.split('/'))]);
    const consulted = countedPort(m);
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(readFileSync(doc.versions[0]!.file)).toEqual(doc.versions[0]!.bytes);
    expect(readOnly(doc.versions[0]!.file)).toBe(true);
    expect(consulted).toEqual([]);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBeUndefined();
    expect(files.notPlacedUnlettered).toBeUndefined();
  });
});

/**
 * Décision d'ORCH (D-235) sur la limite relevée par l'étape 2 : `readPlaceSync` (`util/place.ts`) s'arrête après un dossier dont le
 * chemin réel mène ailleurs (`elsewhere`, refus dur, jamais levable) : ce niveau est rendu, rien n'est relevé au-delà, ni par `lstat`
 * ni par le chemin réel. Un disque monté sans lettre, lui, peut être admis : le relevé continue sous lui.
 */
describe('D233-DISQUE-SANS-LETTRE, étape 2 — rien n’est relevé sous un dossier qui mène ailleurs', () => {
  /** Jonction imitée à `dir` (son chemin réel rend `target`) ; chaque relevé de la réception et des documents est consigné. */
  function elsewhereAt(dir: string, target: string): { reception: string[]; documents: string[] } {
    const calls = { reception: [] as string[], documents: [] as string[] };
    const reads = (seen: string[]) => ({
      realpath: (p: string): string => {
        seen.push(`realpath ${p}`);
        return p === dir ? target : realpathSync.native(p);
      },
      lstat: (p: string): PlaceStat => {
        seen.push(`lstat ${p}`);
        return lstatSync(p, { bigint: true });
      },
    });
    Object.assign(RECEPTION_PLACE, reads(calls.reception));
    Object.assign(COPY_PLACE, reads(calls.documents));
    return calls;
  }
  const below = (calls: string[], dir: string) => calls.filter((c) => c.includes(dir + sep));

  it.each([['dossier de l’espace', 'espace'], ['« Dossier des documents » réglé hors de l’espace', 'dossier']] as const)('(R) réception, racine : %s — le dossier du document mène ailleurs : il est relevé, aucun niveau sous lui ne l’est ; la version n’est pas posée', async (_r, kind) => {
    const m = await montage(kind);
    const doc = await documentOnA(m, 'Note sous une jonction');
    // Le dossier des versions existe déjà sous la jonction : sans l'arrêt, il serait relevé à travers elle.
    mkdirSync(dirname(doc.versions[0]!.file), { recursive: true });
    const calls = elsewhereAt(doc.dir, join(m.outside, 'volume'));
    const out = await sync(m.b);
    expect(out[0]).toMatchObject({ ok: true });
    expect(calls.reception).toContain(`lstat ${doc.dir}`);
    expect(calls.reception).toContain(`realpath ${doc.dir}`);
    expect(below(calls.reception, doc.dir)).toEqual([]);
    expect(existsSync(doc.versions[0]!.file)).toBe(false);
    expect(treeOf(m.outside)).toEqual([]);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.notPlacedUnlettered).toBeUndefined();
  });

  it('(R) documents (`refusalOf`) — le dossier du document mène ailleurs : le geste est refusé, aucun niveau sous lui n’est relevé', async () => {
    const m = await montage('espace');
    const doc = await documentOnA(m, 'Note relevée');
    const dir = join(m.dirA, 'files', 'documents', doc.id);
    expect(existsSync(join(dir, 'versions'))).toBe(true);
    const calls = elsewhereAt(dir, join(m.outside, 'volume'));
    await expect(m.a.call('documents.importVersion', { documentId: doc.id, sourcePath: writeDocx(join(env.root, 'Suite.docx'), noteBody(), 'Suite') })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(calls.documents).toContain(`lstat ${dir}`);
    expect(calls.documents).toContain(`realpath ${dir}`);
    expect(below(calls.documents, dir)).toEqual([]);
    expect(m.a.requireSession().db.all('SELECT id FROM document_versions WHERE document_id = ?', doc.id)).toHaveLength(1);
  });

  it('(R) `readPlaceSync` et `walkPlaceSync` : arrêt au niveau `elsewhere`, rendu ; (T) sous un disque monté sans lettre, le relevé continue', () => {
    const root = join(tmpdir(), 'racine-imitée');
    const [a, b, c] = [join(root, 'a'), join(root, 'a', 'b'), join(root, 'a', 'b', 'c')];
    const reads = (over: { real?: Record<string, string>; dev?: Record<string, bigint>; unreadable?: string[] }) => {
      const calls: string[] = [];
      const st = (p: string): PlaceStat => ({ dev: over.dev?.[p] ?? 1n, ino: 1n, isDirectory: () => true, isSymbolicLink: () => false });
      const placed: PlaceReads = {
        stat: st,
        lstat: (p) => {
          calls.push(`lstat ${p}`);
          return st(p);
        },
        realpath: (p) => {
          calls.push(`realpath ${p}`);
          if (over.unreadable?.includes(p)) throw new Error('chemin réel illisible');
          return over.real?.[p] ?? p;
        },
        platform: 'linux',
      };
      return { calls, placed };
    };
    // `b` mène ailleurs : `a` et `b` sont rendus, `c` n'est jamais relevé.
    const junction = reads({ real: { [b]: join(tmpdir(), 'ailleurs') } });
    expect(readPlaceSync(root, ['a', 'b', 'c'], junction.placed).map((l) => [l.rel, l.verdict])).toEqual([['a', 'here'], ['a/b', 'elsewhere']]);
    expect(junction.calls.filter((call) => call.endsWith(c))).toEqual([]);
    const created: string[] = [];
    const walked = reads({ real: { [b]: join(tmpdir(), 'ailleurs') } });
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { reads: walked.placed, create: (p) => void created.push(p) })).toMatchObject({ cause: 'elsewhere', level: { rel: 'a/b' } });
    expect(created).toEqual([]);
    expect(walked.calls.filter((call) => call.endsWith(c))).toEqual([]);
    // Témoin : un disque monté sans lettre à `b` (autre volume, chemin réel illisible) peut être admis : `c` est relevé.
    const mount = reads({ dev: { [b]: 2n, [c]: 2n }, unreadable: [b, c] });
    expect(readPlaceSync(root, ['a', 'b', 'c'], mount.placed).map((l) => [l.rel, l.verdict])).toEqual([['a', 'here'], ['a/b', 'unletteredMount'], ['a/b/c', 'here']]);
    expect(mount.calls).toContain(`lstat ${c}`);
  });
});
