/** Tests des invariants du stockage ONE avec octets fictifs ; ils ne prouvent pas la lecture du format. */
import { mkdirSync, readdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { type PreparedPieceContent } from '../../src/backend/modules/documents/service-support';
import { sha256 } from '../../src/backend/util/hash';
import { noteMethod, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ONE_ENGINE_REVISION, ONE_ENGINE_VERSION, ONE_LIMITS, ONE_PROTOCOL, type OneReadSuccess, type OneComponentManifest } from '../../src/core/documents/one';
import * as processRunner from '../../src/backend/util/external-process';
import * as isolation from '../../src/backend/util/one-isolation';
import { oneStatus, readOne, snapshotOne, type OneReaderVerification } from '../../src/backend/modules/documents/one';
import { existsSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv, app: BackendApp, service: DocumentService, projectId: string, path: string;
let verification: OneReaderVerification | undefined;
const prepared = (sourcePath: string, value: string): PreparedPieceContent => {
  const bytes = Buffer.from(value);
  return { bytes, sha256: sha256(bytes), sourceName: basename(sourcePath), text: `Page 1\n${value}`, note: 'Lecture F1 de test du stockage, aucun parseur utilisé.' };
};
const params = () => ({ projectId, typeKey: 'note', title: 'Pièce fictive', sourcePath: path });
const seed = () => service.importFile(params(), prepared(path, 'premiers octets'));

beforeEach(async () => {
  verification = undefined;
  env = testEnv(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Test stockage ONE' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Documents', methodKey: NOTE_METHOD_KEY })).id;
  service = new DocumentService(app.requireSession());
  path = join(env.root, 'source.one');
  writeFileSync(path, 'source à ne pas relire');
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); env.cleanup(); });

describe('original et index issus des mêmes octets préparés', () => {
  it('conserve les octets préparés et la provenance originale même si le chemin a changé', () => {
    const document = seed(), version = document.versions[0]!;
    expect(readFileSync(version.absolutePath).toString()).toBe('premiers octets');
    expect(readFileSync(path).toString()).toBe('source à ne pas relire');
    expect(version.sha256).toBe(sha256(Buffer.from('premiers octets')));
    expect(service.search(projectId, 'premiers')).toHaveLength(1);
    expect(version.note).toContain('Lecture F1');
  });

  it('refuse le contournement synchrone, y compris avec un simple texte de conversion', () => {
    expect(() => service.importFile(params())).toThrow(/asynchrone/);
    expect(() => service.importFile(params(), { text: '', note: '' })).toThrow(/asynchrone/);
    expect(service.list(projectId)).toEqual([]);
  });

  it('refuse une empreinte ou un nom de source incohérent avant toute écriture', () => {
    const p = prepared(path, 'initial'); p.bytes[0] = 65;
    expect(() => service.importFile(params(), p)).toThrow(/correspondent/);
    expect(() => service.importFile(params(), { ...prepared(path, 'ok'), sourceName: 'autre.one' })).toThrow(/correspondent/);
    expect(service.list(projectId)).toEqual([]);
  });

  it('ne rend pas un aperçu vide depuis l’API synchrone', () => {
    const doc = seed();
    expect(() => service.previewFile(doc.item.id)).toThrow(/asynchrone/);
  });

  it('synchronise une copie modifiée avec son index, puis conserve les anciennes versions', () => {
    const doc = seed(), working = service.pathToOpen(doc.item.id).path;
    writeFileSync(working, 'deuxième version');
    expect(() => service.syncExternal({ documentId: doc.item.id })).toThrow(/Actualisez/);
    const snapshot = service.oneExternalSnapshot(doc.item.id)!;
    const synced = service.syncPreparedOne(snapshot, prepared(working, 'deuxième version'));
    expect(synced.version).toBe(2);
    const versions = service.get(doc.item.id).versions;
    expect(versions.map((v) => readFileSync(v.absolutePath).toString())).toEqual(['premiers octets', 'deuxième version']);
    expect(service.search(projectId, 'premiers')).toHaveLength(0);
    expect(service.search(projectId, 'deuxième')).toHaveLength(1);
    expect(service.oneExternalSnapshot(doc.item.id)).toBeNull();
  });

  it('refuse une copie changée pendant la lecture sans écraser aucun octet', () => {
    const doc = seed(), working = service.pathToOpen(doc.item.id).path;
    writeFileSync(working, 'candidat');
    const snapshot = service.oneExternalSnapshot(doc.item.id)!;
    writeFileSync(working, 'plus récent');
    expect(() => service.syncPreparedOne(snapshot, prepared(working, 'candidat'))).toThrow(/changé/);
    expect(readFileSync(working).toString()).toBe('plus récent');
    expect(service.get(doc.item.id).versions).toHaveLength(1);
    expect(service.get(doc.item.id).workingCopy).toBe('modified');
  });

  it('refuse une version candidate devenue ancienne et un document archivé pendant la lecture', () => {
    const doc = seed(), working = service.pathToOpen(doc.item.id).path;
    writeFileSync(working, 'candidat');
    const snapshot = service.oneExternalSnapshot(doc.item.id)!;
    service.syncPreparedOne(snapshot, prepared(working, 'candidat'));
    expect(() => service.syncPreparedOne(snapshot, prepared(working, 'candidat'))).toThrow(/version.*changé/);
    writeFileSync(working, 'troisième');
    const next = service.oneExternalSnapshot(doc.item.id)!;
    service.setArchived(doc.item.id, true);
    expect(() => service.syncPreparedOne(next, prepared(working, 'troisième'))).toThrow(/archivé/);
    expect(service.get(doc.item.id).versions).toHaveLength(2);
  });

  it('restaure la copie de travail lors d’une panne SQL tardive d’import de version', () => {
    const doc = seed(), working = service.pathToOpen(doc.item.id).path;
    const db = app.requireSession().db, run = db.run.bind(db);
    vi.spyOn(db, 'run').mockImplementation((sql, ...args) => {
      if (sql.includes('INSERT INTO document_versions')) throw new Error('panne SQL fictive');
      return run(sql, ...args);
    });
    expect(() => service.importVersion({ documentId: doc.item.id, sourcePath: path }, prepared(path, 'nouveau'))).toThrow(/panne SQL/);
    expect(readFileSync(working).toString()).toBe('premiers octets');
    expect(service.get(doc.item.id).versions).toHaveLength(1);
    expect(service.search(projectId, 'nouveau')).toHaveLength(0);
    const files = readdirSync(join(app.requireSession().info.directory, 'files', 'documents'), { recursive: true }).map(String);
    expect(files.some((f) => /v2-/.test(f))).toBe(false);
  });

  it('retire les fichiers d’un nouvel import si la transaction échoue après leur écriture', () => {
    const db = app.requireSession().db, run = db.run.bind(db);
    vi.spyOn(db, 'run').mockImplementation((sql, ...args) => {
      if (sql.includes('INSERT INTO document_versions')) throw new Error('panne SQL fictive');
      return run(sql, ...args);
    });
    expect(() => seed()).toThrow(/panne SQL/);
    expect(service.list(projectId)).toEqual([]);
    const root = join(app.requireSession().info.directory, 'files', 'documents');
    const files = existsSync(root) ? readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()) : [];
    expect(files).toEqual([]);
    expect(readFileSync(path).toString()).toBe('source à ne pas relire');
  });
});

function wire(bytes: Buffer, text: string): OneReadSuccess {
  return { protocol: ONE_PROTOCOL, ok: true, pages: [{ index: 0, level: 0, blocks: [{ kind: 'paragraph', text }] }], losses: [], stats: { inputBytes: bytes.length, pages: 1, blocks: 1, textBytes: Buffer.byteLength(text) } };
}

/** Composant textuel non exécutable par l'OS : seul le double du runner le lit. */
function fakeComponent() {
  const root = join(env.root, 'composant-fictif'), probe = Buffer.from('sonde fictive de protocole');
  mkdirSync(join(root, 'licenses'), { recursive: true }); mkdirSync(join(root, 'sources'));
  const expected = wire(probe, 'Sonde fictive');
  const entries: { path: string; role: OneComponentManifest['files'][number]['role']; data: Buffer }[] = [
    { path: 'project-os-one', role: 'binary', data: Buffer.from('Ce fichier n’est jamais exécuté.') },
    { path: 'probe.one', role: 'probe', data: probe },
    { path: 'probe.expected.json', role: 'probe-expected', data: Buffer.from(JSON.stringify(expected)) },
    { path: 'licenses/notice.txt', role: 'license', data: Buffer.from('Notice fictive des essais de wrapper.') },
    { path: 'sources/source.txt', role: 'source', data: Buffer.from('Source fictive des essais de wrapper.') },
  ];
  for (const entry of entries) writeFileSync(join(root, entry.path), entry.data);
  const manifest: OneComponentManifest = {
    schema: 'project-os-one-component/1', protocol: ONE_PROTOCOL,
    engine: { name: 'onenote_parser', version: ONE_ENGINE_VERSION, revision: ONE_ENGINE_REVISION },
    target: { platform: 'linux', arch: 'x64', triple: 'x86_64-unknown-linux-gnu', qualified: true },
    files: entries.map(({ path, role, data }) => ({ path, role, bytes: data.length, sha256: sha256(data) })),
  };
  writeFileSync(join(root, 'manifest.json'), JSON.stringify(manifest)); vi.stubEnv('PROJECT_OS_ONE_DIR', root);
  verification = { expectedManifestSha256: sha256(readFileSync(join(root, 'manifest.json'))) };
  const capabilities = {
    protocol: ONE_PROTOCOL, ok: true, engine: manifest.engine, formats: ['one'], operations: ['read-section'],
    limits: { inputBytes: ONE_LIMITS.inputBytes, outputBytes: ONE_LIMITS.outputBytes, pages: ONE_LIMITS.pages, blocks: ONE_LIMITS.blocks, textBytes: ONE_LIMITS.textBytes, depth: ONE_LIMITS.depth, nodes: ONE_LIMITS.nodes },
    osLimits: { installed: true, kind: 'posix-rlimit', memoryBytes: ONE_LIMITS.memoryBytes, cpuSeconds: ONE_LIMITS.cpuSeconds },
  };
  // Confinement localisé par un double (décision 11A) : la ligne de commande est vérifiée, jamais exécutée ici.
  const sandbox = vi.spyOn(isolation, 'locateOneSandbox').mockReturnValue(FAKE_SANDBOX);
  const run = vi.spyOn(processRunner, 'runExternal').mockImplementation(async (options) => {
    const result = options.args.at(-1) === '--capabilities' ? capabilities : Buffer.from(options.stdinBytes!).equals(probe) ? expected : wire(Buffer.from(options.stdinBytes!), 'Été 漢字 😀 <script>texte</script>');
    return { code: 0, stdout: JSON.stringify(result), stderr: '', timedOut: false, outputExceeded: false };
  });
  return { root, run, sandbox, expected, capabilities, manifest };
}
const FAKE_SANDBOX: isolation.OneSandboxRuntime = {
  bwrapPath: '/usr/bin/bwrap', loaderRealPath: '/usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2',
  libraries: [{ name: 'libc.so.6', sourceRealPath: '/usr/lib/x86_64-linux-gnu/libc.so.6' }, { name: 'libgcc_s.so.1', sourceRealPath: '/usr/lib/x86_64-linux-gnu/libgcc_s.so.1' }],
};

describe.skipIf(process.platform !== 'linux' || process.arch !== 'x64')('wrapper ONE : composant et protocole avec runner doublé', () => {
  it('refuse un manifeste auto-attesté venant du seul aiguillage de développement', async () => {
    const { run } = fakeComponent();
    expect(await oneStatus()).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
    expect(run).not.toHaveBeenCalled();
  });

  it('exige une vraie sonde et utilise stdin borné, environnement réduit et copie exécutable privée', async () => {
    const { root, run } = fakeComponent();
    const source = snapshotOne(path), read = await readOne(source, verification);
    expect(read.content.bytes).toEqual(source.bytes);
    expect(read.content.text).toContain('Été 漢字 😀 <script>texte</script>');
    expect(read.one.pages).toEqual([{ index: 0, level: 0, paragraphStart: 0, paragraphCount: 1 }]);
    expect(run).toHaveBeenCalledTimes(3);
    const options = run.mock.calls[2]![0];
    // Chaque appel passe par Bubblewrap (décision 11A) : environnement vide, copie privée montée en lecture seule.
    expect(options.executable).toBe('/usr/bin/bwrap');
    expect(options.args.slice(-3)).toEqual(['--', '/one/project-os-one', '--read-section']);
    for (const flag of ['--unshare-user', '--unshare-net', '--unshare-pid', '--disable-userns', '--clearenv']) expect(options.args).toContain(flag);
    expect(options.args.slice(options.args.indexOf('--cap-drop'), options.args.indexOf('--cap-drop') + 2)).toEqual(['--cap-drop', 'ALL']);
    const copy = options.args[options.args.indexOf('/one/project-os-one') - 1]!;
    expect(options.args[options.args.indexOf('/one/project-os-one') - 2]).toBe('--ro-bind');
    expect(copy.startsWith(options.cwd! + '/')).toBe(true);
    expect(options.args.join(' ')).not.toContain(root); expect(options.args.join(' ')).not.toContain(path);
    expect(options.stdinBytes).toEqual(source.bytes); expect(options.maxStdinBytes).toBe(ONE_LIMITS.inputBytes);
    expect(options.env).toEqual({});
    expect(existsSync(options.cwd!)).toBe(false);
    expect((await oneStatus(false, verification)).available).toBe(true);
  });

  it.each(['project-os-one', 'licenses/notice.txt', 'sources/source.txt', 'probe.one'])('refuse l’asset altéré %s avant exécution', async (relative) => {
    const { root, run } = fakeComponent(); writeFileSync(join(root, relative), 'altération');
    expect(await oneStatus(false, verification)).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
    expect(run).not.toHaveBeenCalled();
  });

  it('refuse liens et entrées additionnelles du composant', async () => {
    const { root, run } = fakeComponent();
    const notice = join(root, 'licenses', 'notice.txt'); unlinkSync(notice); symlinkSync(path, notice);
    expect(await oneStatus(false, verification)).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
    expect(run).not.toHaveBeenCalled();
  });

  it('ne déclare pas disponible un binaire dont la sonde diverge', async () => {
    const { run, capabilities } = fakeComponent();
    run.mockImplementation(async (options) => ({ code: 0, stdout: JSON.stringify(options.args.at(-1) === '--capabilities' ? capabilities : wire(Buffer.from(options.stdinBytes!), 'Texte faux')), stderr: '', timedOut: false, outputExceeded: false }));
    expect(await oneStatus(false, verification)).toMatchObject({ available: false, reason: 'PROBE_FAILED' });
  });

  it('refuse une installation qui annonce des quotas non installés', async () => {
    const { capabilities } = fakeComponent(); capabilities.osLimits.installed = false;
    expect(await oneStatus(false, verification)).toMatchObject({ available: false, reason: 'CAPABILITIES_INVALID' });
  });

  it.each(['timeout', 'output', 'pipe', 'json', 'counts', 'partial-error'])('refuse atomiquement %s sans reprendre stderr ni texte partiel', async (failure) => {
    const { run, capabilities, expected } = fakeComponent();
    run.mockImplementation(async (options) => {
      if (options.args.at(-1) === '--capabilities') return { code: 0, stdout: JSON.stringify(capabilities), stderr: '', timedOut: false, outputExceeded: false };
      if (Buffer.from(options.stdinBytes!).toString() === 'sonde fictive de protocole') return { code: 0, stdout: JSON.stringify(expected), stderr: '', timedOut: false, outputExceeded: false };
      const result = wire(Buffer.from(options.stdinBytes!), 'fragment confidentiel');
      if (failure === 'counts') result.stats.textBytes += 1;
      const output = failure === 'json' ? '{' : failure === 'partial-error' ? { ...result, ok: false, error: { code: 'INPUT_LIMIT' } } : result;
      return { code: failure === 'partial-error' ? 2 : 0, stdout: typeof output === 'string' ? output : JSON.stringify(output), stderr: 'CHEMIN_CONFIDENTIEL', timedOut: failure === 'timeout', outputExceeded: failure === 'output', stdinFailed: failure === 'pipe' };
    });
    try { await readOne(snapshotOne(path), verification); throw new Error('Lecture acceptée à tort'); }
    catch (e) {
      expect(e).toMatchObject({ code: 'UNSUPPORTED' });
      expect(String(e)).not.toMatch(/CHEMIN_CONFIDENTIEL|fragment confidentiel/);
    }
  });
  it('décision 11A : sans Bubblewrap digne de confiance, indisponible et rien n’est lancé (aucun repli sans confinement)', async () => {
    const { run, sandbox } = fakeComponent();
    sandbox.mockReturnValue(null);
    vi.spyOn(isolation, 'inspectOneSandbox').mockReturnValue({ missing: 'bwrap' }); // indépendant du poste d'essai
    const status = await oneStatus(false, verification);
    expect(status).toMatchObject({ available: false, reason: 'SANDBOX_UNAVAILABLE' });
    expect(status.message).toMatch(/bubblewrap.*Installez-le/is);
    await expect(readOne(snapshotOne(path), verification)).rejects.toMatchObject({ code: 'UNSUPPORTED', details: { one: { reason: 'SANDBOX_UNAVAILABLE' } } });
    expect(run).not.toHaveBeenCalled();
  });

  it('revue du 2026-10-15 : bibliothèque du système manquante nommée, sans demander d’installer Bubblewrap', async () => {
    const { run, sandbox } = fakeComponent();
    sandbox.mockReturnValue(null);
    vi.spyOn(isolation, 'inspectOneSandbox').mockReturnValue({ missing: 'libgcc_s.so.1' });
    const status = await oneStatus(false, verification);
    expect(status).toMatchObject({ available: false, reason: 'SANDBOX_UNAVAILABLE' });
    expect(status.message).toMatch(/libgcc_s\.so\.1/);
    expect(status.message).not.toMatch(/Installez-le/);
    expect(run).not.toHaveBeenCalled();
  });

  it('revue du 2026-10-15 : lecteur impossible à lancer dans le confinement (dossier « noexec ») — pas un refus des espaces de noms', async () => {
    const { run } = fakeComponent();
    run.mockImplementation(async () => ({ code: 1, stdout: '', stderr: 'bwrap: execvp /one/project-os-one: Permission denied\n', timedOut: false, outputExceeded: false }));
    const status = await oneStatus(false, verification);
    expect(status).toMatchObject({ available: false, reason: 'COMPONENT_INVALID' });
    expect(status.message).toMatch(/noexec/);
    expect(status.message).not.toMatch(/espaces de noms/);
  });

  it('décision 11A : confinement refusé par le système (espaces de noms interdits) distingué d’une panne du lecteur', async () => {
    const { run } = fakeComponent();
    run.mockImplementation(async () => ({ code: 1, stdout: '', stderr: 'bwrap: setting up uid map: Permission denied\n', timedOut: false, outputExceeded: false }));
    const status = await oneStatus(false, verification);
    expect(status).toMatchObject({ available: false, reason: 'SANDBOX_UNAVAILABLE' });
    expect(status.message).not.toContain('Permission denied');
    expect(run).toHaveBeenCalledTimes(1);
  });
});
