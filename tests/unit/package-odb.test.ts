/** Product ODB resources are inspected independently of the optional installed Base runtime. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inspectOdbComponent, inspectUnpacked, testFingerprints } from '../../scripts/check-package.mjs';

const root = resolve(__dirname, '../..');
const product = join(root, 'resources/odb');
const bridge = join(root, 'scripts/odb/project_os_odb.py');
const dirs: string[] = [];
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const prints = testFingerprints(join(root, 'tests'));
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function temporary(): string { const dir = mkdtempSync(join(tmpdir(), 'odb-package-')); dirs.push(dir); return dir; }
function copyComponent(): string {
  const dir = join(temporary(), 'odb'); cpSync(product, dir, { recursive: true });
  cpSync(bridge, join(dir, 'project_os_odb.py')); return dir;
}
function changeManifest(dir: string, change: (manifest: Record<string, any>) => void) {
  const path = join(dir, 'component.json'), manifest = JSON.parse(readFileSync(path, 'utf8'));
  change(manifest); writeFileSync(path, JSON.stringify(manifest));
}
function asar(): Buffer {
  const json = Buffer.from(JSON.stringify({ files: { dist: { files: { 'main.js': { size: 4, offset: '0' } } }, 'package.json': { size: 4, offset: '4' } } }));
  const header = Buffer.alloc(8 + Math.ceil(json.length / 4) * 4);
  header.writeUInt32LE(header.length - 4, 0); header.writeUInt32LE(json.length, 4); json.copy(header, 8);
  const size = Buffer.alloc(8); size.writeUInt32LE(4, 0); size.writeUInt32LE(header.length, 4);
  return Buffer.concat([size, header, Buffer.alloc(8, 1)]);
}
function packageWithOdb(): string {
  const dir = temporary(); mkdirSync(join(dir, 'resources'));
  writeFileSync(join(dir, 'resources/app.asar'), asar());
  cpSync(copyComponent(), join(dir, 'resources/odb'), { recursive: true }); return dir;
}

describe('closed ODB product packaging', () => {
  it('uses exactly the two closed resource sources in the effective builder configuration', async () => {
    const { getConfig } = await import('app-builder-lib/out/util/config/config');
    const config = await getConfig(root, null, null);
    const odb = (config.extraResources as { from: string; to: string; filter?: string[] }[]).filter((r) => r.to === 'odb' || r.to.startsWith('odb/'));
    expect(odb).toEqual([
      { from: 'resources/odb', to: 'odb', filter: ['component.json', 'probes/hsqldb.odb', 'probes/firebird.odb'] },
      { from: 'scripts/odb/project_os_odb.py', to: 'odb/project_os_odb.py' },
    ]);
    expect(config.files).toEqual([{ filter: ['dist/**/*', '!dist/**/*.map', 'package.json'] }]);
  });
  it('accepts the real product resources in development and a copied unpacked package', () => {
    expect(inspectOdbComponent(product, { source: true, required: true })).toEqual([]);
    expect(inspectOdbComponent(copyComponent(), { required: true })).toEqual([]);
    expect(inspectUnpacked(packageWithOdb(), prints)).toEqual([]);
  });
  it('distinguishes absent optional resources from an explicitly required component', () => {
    const absent = join(temporary(), 'absent');
    expect(inspectOdbComponent(absent)).toEqual([]);
    expect(inspectOdbComponent(absent, { required: true })).toEqual(['odb : composant absent ou illisible.']);
  });
  it.each(['component.json', 'project_os_odb.py', 'probes/hsqldb.odb', 'probes/firebird.odb'])('rejects a missing %s', (file) => {
    const dir = copyComponent(); rmSync(join(dir, file)); expect(inspectOdbComponent(dir)).not.toEqual([]);
  });
  it.each(['runtime.jar', 'libnative.so', 'cache', 'probes/corpus.odb', 'probes/empty-directory'])('rejects the unexpected entry %s, including empty directories', (file) => {
    const dir = copyComponent();
    if (file === 'cache' || file.endsWith('directory')) mkdirSync(join(dir, file));
    else writeFileSync(join(dir, file), 'not a product resource');
    expect(inspectOdbComponent(dir)).toContain(`odb/${file} : entrée inattendue.`);
  });
  it.each(['component.json', 'project_os_odb.py', 'probes/hsqldb.odb', 'probes'])('rejects a link in %s without following it', (file) => {
    const dir = copyComponent(), path = join(dir, file); rmSync(path, { recursive: true });
    symlinkSync(file === 'probes' ? join(product, 'probes') : bridge, path);
    expect(inspectOdbComponent(dir)).not.toEqual([]);
  });
  it('rejects a linked component root, including a dangling link', () => {
    const link = join(temporary(), 'odb'); symlinkSync(product, link);
    expect(inspectOdbComponent(link)).toEqual(['odb : dossier ordinaire attendu.']);
    rmSync(link); symlinkSync(join(temporary(), 'missing'), link);
    expect(inspectOdbComponent(link)).toEqual(['odb : dossier ordinaire attendu.']);
  });
  it.runIf(process.platform === 'linux')('rejects a FIFO without blocking on an open', () => {
    const dir = copyComponent(), path = join(dir, 'project_os_odb.py'); rmSync(path);
    expect(spawnSync('mkfifo', [path]).status).toBe(0);
    expect(inspectOdbComponent(dir)).toContainEqual(expect.stringMatching(/fichier ordinaire absent/));
  });
  it.each([
    ['component.json', 16_385], ['project_os_odb.py', 256 * 1024 + 1], ['probes/hsqldb.odb', 64 * 1024 + 1], ['probes/firebird.odb', 0],
  ] as const)('rejects %s outside its allocation bound', (file, size) => {
    const dir = copyComponent(); truncateSync(join(dir, file), size);
    expect(inspectOdbComponent(dir)).toContainEqual(expect.stringMatching(/taille hors limite/));
  });
  it.each([
    ['protocol', 2], ['profile', 'unqualified'], ['extraExecutable', '/tmp/command'], ['bridgeSha256', 'not-a-hash'],
  ])('rejects an incompatible manifest property %s', (key, value) => {
    const dir = copyComponent(); changeManifest(dir, (m) => { m[String(key)] = value; });
    expect(inspectOdbComponent(dir)).toContain('odb/component.json : manifeste UTF-8 illisible ou identité/clé incompatible.');
  });
  it('rejects unknown nested probe keys and invalid UTF-8', () => {
    const dir = copyComponent(); changeManifest(dir, (m) => { m.probes.extra = 'a'.repeat(64); });
    expect(inspectOdbComponent(dir)).not.toEqual([]);
    writeFileSync(join(dir, 'component.json'), Buffer.from([0xff, 0xfe]));
    expect(inspectOdbComponent(dir)).toContain('odb/component.json : manifeste UTF-8 illisible ou identité/clé incompatible.');
  });
  it.each(['project_os_odb.py', 'probes/hsqldb.odb', 'probes/firebird.odb'])('rejects substituted bytes in %s', (file) => {
    const dir = copyComponent(), path = join(dir, file), bytes = readFileSync(path); bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1; writeFileSync(path, bytes);
    expect(inspectOdbComponent(dir)).toContain(`odb/${file} : empreinte incorrecte.`);
  });
  it('rejects replacement source even when the shipped manifest is recomputed to attest to it', () => {
    const dir = copyComponent(), bytes = Buffer.from('print("replaced")\n'); writeFileSync(join(dir, 'project_os_odb.py'), bytes);
    changeManifest(dir, (m) => { m.bridgeSha256 = hash(bytes); });
    expect(inspectOdbComponent(dir)).toContain('odb/component.json : identité différente du manifeste produit canonique.');
  });
  it('rejects a probe MIME mutation even with a matching rewritten hash', () => {
    const dir = copyComponent(), path = join(dir, 'probes/hsqldb.odb'), bytes = readFileSync(path);
    bytes[38] = 0x78; writeFileSync(path, bytes); changeManifest(dir, (m) => { m.probes.hsqldb = hash(bytes); });
    expect(inspectOdbComponent(dir)).toEqual(expect.arrayContaining([
      'odb/component.json : identité différente du manifeste produit canonique.',
      'odb/probes/hsqldb.odb : signature ZIP/MIME ODB incorrecte.',
    ]));
  });
  it('checks the same fixture fingerprints for valid ODB resources and disguised test files', () => {
    for (const file of ['hsqldb.odb', 'firebird.odb']) expect(prints.has(hash(readFileSync(join(product, 'probes', file))))).toBe(false);
    const dir = packageWithOdb(), path = join(dir, 'resources/renamed.odb');
    cpSync(join(root, 'tests/fixtures/formats/tiers/libvisio/COPYING.MPL'), path);
    expect(inspectUnpacked(dir, prints)).toContain('resources/renamed.odb a le contenu de tests/fixtures/formats/tiers/libvisio/COPYING.MPL.');
    const odb = join(dir, 'resources/odb'); cpSync(path, join(odb, 'probes/firebird.odb'));
    expect(inspectOdbComponent(odb)).toContain('odb/probes/firebird.odb : empreinte incorrecte.');
  });
});
