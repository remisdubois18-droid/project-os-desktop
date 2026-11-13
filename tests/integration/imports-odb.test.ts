import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createServer, connect } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readerForTest, realOdbTests } from '../fixtures/imports/odb/runtime';
import { confinedWitness, productionLimits } from '../fixtures/imports/odb/qualification';
import { createOdbReader } from '../../src/backend/modules/imports/odb';
import * as odbReader from '../../src/backend/modules/imports/odb';
import { testEnv, type TestEnv } from '../helpers/backend';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

describe.skipIf(!realOdbTests)('real confined Base/UNO ODB reader', () => {
  it('proves both embedded engines and real read-only connections', async () => {
    const status = await readerForTest().status(true);
    expect(status, status.message).toMatchObject({ state: 'available', code: 'AVAILABLE', component: { protocol: 1, isolationProfile: 'linux-base-v1' } });
    expect(status.component!.engines.map((e) => e.engine)).toEqual(['hsqldb', 'firebird']);
    mkdirSync('test-results', { recursive: true });
    writeFileSync('test-results/odb-qualified-component.json', JSON.stringify(status.component, null, 2));
  }, 60_000);
  it.each(['hsqldb', 'firebird'])('%s: exact typed values and immutable source (formats:odb:preview)', async (engine) => {
    const path = resolve(`resources/odb/probes/${engine}.odb`), source = readFileSync(path);
    const { result } = await readerForTest().read(source, { sheet: 'PEOPLE' });
    expect(result.table).toBe('PEOPLE');
    expect(result.tables.map((t) => t.name)).toEqual(['ITEMS', 'PEOPLE']);
    expect(result.rows.map((r) => r.cells.map((c) => c === null ? null : c.value))).toEqual([
      ['1', 'Élodie fictive', null, '', '123.45', 'true', '2026-10-12T00:00:00'],
      ['2', 'Zoë 测试', 'texte', '', '-7.50', 'false', '2025-02-28T00:00:00'],
    ]);
    expect(result.rows[0]!.cells[2]).toBeNull();
    expect(result.rows[0]!.cells[3]).toEqual({ kind: 'text', value: '' });
    expect(result.rows[0]!.cells[4]).toEqual({ kind: 'decimal', value: '123.45' });
    expect(readFileSync(path)).toEqual(source);
  }, 60_000);
});

// These witnesses use the exact production mount plan and its single process runner.
// Only the bridge is replaced with a test program; no alternative product execution path exists.
describe.skipIf(!realOdbTests)('ODB operating-system confinement qualification', () => {
  it('keeps host paths and input immutable and exposes only the result file to host writes', async () => {
    const result = await confinedWitness(productionLimits + `
from pathlib import Path
for path in ('/workspace', '/home', '/run', '/bin/sh', '/usr/bin/bash'):
    assert not Path(path).exists(), path
for path in ('/input/source.odb', '/input/request.json', '/bridge/project_os_odb.py', '/outside'):
    try:
        open(path, 'wb').write(b'forbidden')
    except OSError:
        pass
    else:
        raise AssertionError('Write permitted: ' + path)
Path('/work/private-profile').write_text('ephemeral')
Path('/work/result.json').write_text('confined')
`);
    expect(result, result.stderr).toMatchObject({ code: 0, timedOut: false, outputExceeded: false, stableOutput: true, hostFiles: ['result.json'] });
    expect(result.output.toString()).toBe('confined');
  });
  it('cannot connect to a live host listener (positive connection outside the namespace)', async () => {
    const server = createServer((socket) => socket.end('ODB-NETWORK-WITNESS'));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing live witness port');
      const port = address.port;
      const positive = await new Promise<string>((done, reject) => {
        const socket = connect(port, '127.0.0.1'); let data = '';
        socket.on('data', (chunk) => { data += chunk; }); socket.on('end', () => done(data)); socket.on('error', reject);
      });
      expect(positive).toBe('ODB-NETWORK-WITNESS');
      const result = await confinedWitness(productionLimits + `
import socket
try:
    socket.create_connection(('127.0.0.1', ${port}), timeout=1)
except OSError:
    open('/work/result.json', 'w').write('network-refused')
else:
    raise AssertionError('Host network reachable')
`);
      expect(result.code, result.stderr).toBe(0);
      expect(result.output.toString()).toBe('network-refused');
    } finally { await new Promise<void>((done, reject) => server.close((e) => e ? reject(e) : done())); }
  });
  it('enforces AS and FSIZE before UNO', async () => {
    const result = await confinedWitness(productionLimits + `
import signal
assert resource.getrlimit(resource.RLIMIT_AS) == (4 * 1024**3,) * 2
assert resource.getrlimit(resource.RLIMIT_CPU) == (20,) * 2
assert resource.getrlimit(resource.RLIMIT_FSIZE) == (64 * 1024**2,) * 2
assert resource.getrlimit(resource.RLIMIT_CORE) == (0, 0)
try:
    bytearray(5 * 1024**3)
except MemoryError:
    pass
else:
    raise AssertionError('AS limit ineffective')
signal.signal(signal.SIGXFSZ, signal.SIG_IGN)
with open('/work/result.json', 'r+b') as output:
    try:
        output.truncate(64 * 1024**2 + 1)
    except OSError:
        pass
    else:
        raise AssertionError('FSIZE limit ineffective')
    output.truncate(0)
    output.write(b'limits-enforced')
`);
    expect(result.code, result.stderr).toBe(0);
    expect(result.output.toString()).toBe('limits-enforced');
  });
  it.each([['/tmp', 128], ['/work', 128], ['/dev/shm', 32]] as const)('bounds aggregate temporary files in %s independently of the per-file cap', async (path, mib) => {
    const result = await confinedWitness(productionLimits + `
from pathlib import Path
area = Path('${path}')
assert os.statvfs(area).f_blocks * os.statvfs(area).f_frsize <= ${mib} * 1024**2
block = b'x' * 1024**2
written = 0
try:
    for number in range(5):
        with (area / ('quota-' + str(number))).open('wb') as output:
            for _ in range(40):
                output.write(block)
                output.flush()
                written += len(block)
except OSError as error:
    assert error.errno == 28, repr(error)
else:
    raise AssertionError('Temporary filesystem unbounded')
assert written >= (${mib} - 2) * 1024**2
for file in area.glob('quota-*'):
    file.unlink()
Path('/work/result.json').write_text('quota-enforced')
`);
    expect(result.code, result.stderr).toBe(0);
    expect(result.output.toString()).toBe('quota-enforced');
    expect(result.hostFiles).toEqual(['result.json']);
  });
  it('kills a CPU-bound process at the production CPU limit before the wall timer', async () => {
    const before = Date.now();
    const result = await confinedWitness(productionLimits + `
print('cpu-witness-started', flush=True)
while True:
    pass
`);
    expect(result.stdout).toContain('cpu-witness-started');
    expect(result.code).not.toBe(0);
    expect(result.timedOut).toBe(false);
    expect(Date.now() - before).toBeLessThan(30_000);
  }, 40_000);
  it('kills a detached descendant at the exact production wall timeout', async () => {
    const result = await confinedWitness(productionLimits + `
child = os.fork()
if child == 0:
    os.setsid()
    with open('/work/result.json', 'w', buffering=1) as output:
        while True:
            output.seek(0)
            output.write(str(time.monotonic_ns()))
            output.flush()
            time.sleep(.05)
else:
    while True:
        time.sleep(.1)
`);
    expect(result.timedOut).toBe(true);
    expect(result.output.toString()).toMatch(/^\d+$/);
    expect(result.stableOutput).toBe(true);
    expect(result.hostFiles).toEqual(['result.json']);
  }, 40_000);
});

describe.skipIf(!realOdbTests)('real ODB hostile and lossy corpus', () => {
  it.each(['macro', 'external'])('rejects the real active %s document before starting any runtime', async (name) => {
    let launched = false;
    const reader = createOdbReader({ platform: 'linux', architecture: 'x64', runtime: async () => { launched = true; throw new Error('Must not run'); } });
    await expect(reader.read(readFileSync(`tests/fixtures/imports/odb/${name}.odb`), {})).rejects.toMatchObject({ details: { reason: name === 'macro' ? 'MACRO_CONTENT' : 'EXTERNAL_CONNECTION' } });
    expect(launched).toBe(false);
  });
  it('refuses an actual Firebird external table before selecting any row', async () => {
    await expect(readerForTest().read(readFileSync('tests/fixtures/imports/odb/linked-firebird.odb'), {})).rejects.toMatchObject({ details: { reason: 'EXTERNAL_TABLE' } });
  }, 60_000);
  it('refuses an actual HSQLDB TEXT table in the engine catalog', async () => {
    const generated = await confinedWitness(productionLimits + "\nMODE='linked-hsqldb'\nENGINE='hsqldb'\n" + readFileSync('tests/fixtures/imports/odb/generate.py', 'utf8'));
    expect(generated.code, generated.stderr).toBe(0);
    await expect(readerForTest().read(Buffer.from(generated.output.toString(), 'base64'), {})).rejects.toMatchObject({ details: { reason: 'EXTERNAL_TABLE' } });
  }, 60_000);
  it.each(['hsqldb', 'firebird'])('%s exposes unsupported/precision losses before mapping, with explicit exclusions', async (engine) => {
    const generated = await confinedWitness(productionLimits + `\nMODE='types'\nENGINE='${engine}'\n` + readFileSync('tests/fixtures/imports/odb/generate.py', 'utf8'));
    expect(generated.code, generated.stderr).toBe(0);
    const content = Buffer.from(generated.output.toString(), 'base64');
    const { result } = await readerForTest().read(content, { sheet: 'TYPES' });
    expect(result.tables).toContainEqual({ name: 'UNSELECTABLE_VIEW', kind: 'view', selectable: false });
    expect(result.rows[0]!.cells.slice(0, 8)).toEqual([
      { kind: 'integer', value: '1' }, { kind: 'text', value: 'Fictive échantillon' },
      { kind: 'integer', value: '9007199254740993' }, { kind: 'decimal', value: '1234567890.12345678' },
      { kind: 'text', value: '  ' }, { kind: 'text', value: '' }, null,
      { kind: 'local-datetime', value: '2026-10-12T13:14:15.1234' },
    ]);
    expect(result.columns[8]!.supported).toBe(false);
    expect(result.rows[0]!.cells[8]).toEqual({ kind: 'unsupported', value: '' });
    if (engine === 'firebird') {
      expect(result.columns[9]).toMatchObject({ calculated: true, supported: false });
      expect(result.rows[0]!.cells[9]).toEqual({ kind: 'unsupported', value: '' });
    }
    const mapping = result.columns.map((c) => c.index === 1 ? 'title' : '');
    const excluded = await readerForTest().read(content, { sheet: 'TYPES', mapping });
    expect(excluded.result.rows[0]!.cells[1]).toEqual({ kind: 'text', value: 'Fictive échantillon' });
    expect(excluded.result.rows[0]!.cells.every((cell, i) => i === 1 || cell?.kind === 'excluded')).toBe(true);
    await expect(readerForTest().read(content, { sheet: 'UNSELECTABLE_VIEW' })).rejects.toMatchObject({ details: { reason: 'EXTERNAL_TABLE' } });
  }, 60_000);
});

describe.skipIf(!realOdbTests)('active ODB positive controls in the product mount profile', () => {
  it.each(['java', 'macro'])('%s witness executes when deliberately permitted and fails with the reader policy', async (kind) => {
    const source = readFileSync(kind === 'macro' ? 'tests/fixtures/imports/odb/macro.odb' : 'resources/odb/probes/hsqldb.odb');
    for (const allowed of [true, false]) {
      const code = productionLimits + `\nKIND='${kind}'\nALLOWED=${allowed ? 'True' : 'False'}\n` + readFileSync('tests/fixtures/imports/odb/active-witness.py', 'utf8');
      const result = await confinedWitness(code, source);
      expect(result.code, result.stderr).toBe(0);
      expect(result.output.toString()).toBe(kind === 'java' ? (allowed ? 'java-sql-executed' : 'java-sql-refused') : (allowed ? 'macro-executed' : 'macro-event-refused'));
    }
  }, 60_000);
});

describe.skipIf(!realOdbTests)('ODB through the guarded import API', () => {
  let env: TestEnv, app: BackendApp, projectId: string;
  const mapping = ['', 'title', 'field:description', '', 'field:montant_odb', 'field:actif_odb', 'field:debut'];
  const params = (engine = 'hsqldb') => ({ target: { projectId }, typeKey: 'action', sourcePath: resolve(`resources/odb/probes/${engine}.odb`), settings: { sheet: 'PEOPLE', mapping } });
  beforeEach(async () => {
    env = testEnv(); app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'odb'), name: 'ODB fictif' });
    const method = pilotageSimpleMethod();
    const fields = method.objectTypes.find((t) => t.key === 'action')!.fields;
    fields.find((f) => f.key === 'description')!.defaultValue = 'Défaut à ne pas injecter pour NULL';
    fields.push({ key: 'montant_odb', label: 'Montant', type: 'number' }, { key: 'actif_odb', label: 'Actif', type: 'boolean' });
    await app.call('methods.importDefinition', { definition: method });
    projectId = (await app.call('projects.create', { name: 'Tables ODB', methodKey: method.key })).id;
    const real = readerForTest();
    vi.spyOn(odbReader, 'readOdb').mockImplementation(real.read);
    vi.spyOn(odbReader, 'odbStatus').mockImplementation(real.status);
  });
  afterEach(() => { vi.restoreAllMocks(); env.cleanup(); });
  it.each(['hsqldb', 'firebird'])('%s: preview remains inert, typed NULL suppresses default, transaction/provenance/revert are complete (formats:odb:import)', async (engine) => {
    const p = params(engine), original = readFileSync(p.sourcePath);
    const preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]);
    expect(preview.source).toMatchObject({ format: 'odb', dataRows: 2, sheet: 'PEOPLE', odb: { fileFormat: 'odb-' + engine, engine: 'libreoffice-' + engine, protocol: 1, isolationProfile: 'linux-base-v1' } });
    expect(preview.rows[0]!.cells.find((c) => c.target === 'field:description')?.sourceKind).toBe('null');
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 2, error: 0 });
    const items = await app.call('items.list', { projectId });
    const elodie = items.find((i) => i.title === 'Élodie fictive')!;
    expect(elodie.fields).toMatchObject({ debut: '2026-10-12', montant_odb: 123.45, actif_odb: true });
    expect(elodie.fields).not.toHaveProperty('description');
    expect(items.find((i) => i.title === 'Zoë 测试')!.fields.description).toBe('texte');
    expect(readFileSync(p.sourcePath)).toEqual(original);
    expect(readFileSync(join(app.requireSession().info.directory, batch.storedPath!))).toEqual(original);
    const history = app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'import' AND entity_id = ?", batch.id);
    expect(JSON.parse(history!.data).odb).toEqual(preview.source.odb);
    await app.call('imports.revert', { id: batch.id, reason: 'Retour arrière ODB fictif' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  }, 60_000);
  it('a mapped empty text blocks all writes until explicit exclusion', async () => {
    const p = params(); p.settings.mapping = ['', 'title', '', 'field:description', '', '', ''];
    const preview = await app.call('imports.preview', p);
    expect(preview.source.odb!.diagnostics.map((d) => d.code)).toContain('EMPTY_TEXT_LOSS');
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    expect(await app.call('imports.list', { projectId })).toEqual([]);
  }, 60_000);
  it('an account change during the real reader invalidates preview and an unauthorized account cannot probe', async () => {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const noRights = await app.call('access.createAccount', { name: 'Sans accès ODB' });
    const real = readerForTest();
    let release!: () => void, enter!: () => void;
    const gate = new Promise<void>((r) => { release = r; }), entered = new Promise<void>((r) => { enter = r; });
    vi.mocked(odbReader.readOdb).mockImplementationOnce(async (...args) => { const result = await real.read(...args); enter(); await gate; return result; });
    const pending = app.call('imports.preview', params());
    await entered;
    await app.call('access.selectAccount', { accountId: noRights.id }); release();
    await expect(pending).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('imports.odbStatus', {})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  }, 60_000);
  it('changed source between preview and execute is rejected without a partial batch', async () => {
    const sourcePath = join(env.root, 'mutable.odb');
    writeFileSync(sourcePath, readFileSync('resources/odb/probes/hsqldb.odb'));
    const p = { ...params(), sourcePath }, preview = await app.call('imports.preview', p);
    writeFileSync(sourcePath, readFileSync('resources/odb/probes/firebird.odb'));
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    expect(await app.call('imports.list', { projectId })).toEqual([]);
  }, 60_000);
  it('a failure after item writes rolls back the source, event and batch', async () => {
    const p = params(), preview = await app.call('imports.preview', p), session = app.requireSession();
    const record = session.record.bind(session);
    vi.spyOn(session, 'record').mockImplementation((event) => { if (event.entityKind === 'import') throw new Error('Fictive late ODB failure'); return record(event); });
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    expect(await app.call('imports.list', { projectId })).toEqual([]);
    const directory = join(session.info.directory, 'files/imports');
    expect(existsSync(directory) ? readdirSync(directory) : []).toEqual([]);
  }, 60_000);
});
