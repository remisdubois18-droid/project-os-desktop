import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseOdbResult } from '../../src/core/imports/odb';
import { preflightOdb, createOdbReader, fingerprintOdbRuntime, validateOdbInterpreterVersions } from '../../src/backend/modules/imports/odb';
import { ODB_RUNTIME_SLOTS, type VerifiedOdbRuntime } from '../../src/backend/util/odb-isolation';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';

const source = readFileSync(resolve('resources/odb/probes/hsqldb.odb'));
function altered(edit: (name: string, bytes: Buffer) => Buffer | null, extra?: [string, string]): Buffer {
  const before = ZipReader.fromBytes(source), after = ZipWriter.inMemory();
  for (const entry of before.entries) {
    const bytes = edit(entry.name, before.read(entry));
    if (bytes) after.add(entry.name, bytes, new Date(0), { store: entry.name === 'mimetype' });
  }
  if (extra) after.add(extra[0], Buffer.from(extra[1]));
  after.finish(); before.close(); return after.bytes();
}
function replaceXml(find: string, replace: string): Buffer {
  return altered((name, bytes) => name === 'content.xml' ? Buffer.from(bytes.toString('utf8').replace(find, replace)) : bytes);
}
const valid = () => ({
  protocol: 1, engine: 'libreoffice-hsqldb', fileFormat: 'odb-hsqldb', libreOfficeVersion: '25.2.3.2', databaseVersion: '1.8.0',
  tables: [{ name: 'Valeurs', kind: 'local', selectable: true }], table: 'Valeurs',
  columns: [{ index: 0, name: 'Texte', dataType: 'VARCHAR', nullable: true, calculated: false, hyperlink: false, supported: true }],
  rows: [{ index: 0, cells: [null] }, { index: 1, cells: [{ kind: 'text', value: '' }] }, { index: 2, cells: [{ kind: 'text', value: '  ' }] }], diagnostics: [],
});
function syntheticRuntime(root: string): VerifiedOdbRuntime {
  const executable = join(root, 'exe'); writeFileSync(executable, 'synthetic', { mode: 0o700 });
  const mounts = ODB_RUNTIME_SLOTS.map((slot, i) => {
    const path = join(root, String(i));
    if (slot.kind === 'directory') mkdirSync(path, { mode: 0o700 });
    else { writeFileSync(path, 'synthetic', { mode: 0o700 }); chmodSync(path, 0o700); }
    return { slot: slot.slot, kind: slot.kind, sourceRealPath: path };
  });
  const java = join(mounts.find((m) => m.slot === 'javaRuntime')!.sourceRealPath, 'bin');
  mkdirSync(java); writeFileSync(join(java, 'java'), 'synthetic', { mode: 0o700 });
  return { platform: 'linux', architecture: 'x64', profile: 'debian13-amd64-base25.2-v1', bwrapPath: executable, bwrapVersion: '0.12.0', runtimeFingerprint: '0'.repeat(64), mounts };
}

describe('ODB preinspection before starting Office', () => {
  it.each(['hsqldb', 'firebird'])('admits the real %s fixture and namespace aliases', (engine) => {
    expect(preflightOdb(readFileSync(resolve(`resources/odb/probes/${engine}.odb`)))).toBe(engine);
    const renamed = altered((n, b) => n === 'content.xml' ? Buffer.from(b.toString().replaceAll('xmlns:db=', 'xmlns:database=').replaceAll('db:', 'database:')) : b);
    expect(preflightOdb(renamed)).toBe('hsqldb');
  });
  it('rejects an external JDBC connection even when its host looks local', () => {
    expect(() => preflightOdb(replaceXml('sdbc:embedded:hsqldb', 'jdbc:hsqldb:file:/tmp/linked'))).toThrow(expect.objectContaining({ details: { reason: 'EXTERNAL_CONNECTION' } }));
  });
  it.each(['Basic/Standard/Module1.xml', 'Scripts/python/auto.py', 'basic/a'])('rejects executable content %s before engine creation', (path) => {
    expect(() => preflightOdb(altered((_n, b) => b, [path, 'fictive executable witness']))).toThrow(expect.objectContaining({ details: { reason: 'MACRO_CONTENT' } }));
  });
  it('rejects active events despite alternate XML namespace prefixes', () => {
    const event = '<active:event-listener xmlns:active="urn:oasis:names:tc:opendocument:xmlns:script:1.0"/>';
    expect(() => preflightOdb(replaceXml('<office:scripts/>', event))).toThrow(expect.objectContaining({ details: { reason: 'MACRO_CONTENT' } }));
  });
  it('rejects driver paths/options and authentication before connection', () => {
    expect(() => preflightOdb(replaceXml('db:system-driver-settings=""', 'db:system-driver-settings="arbitrary-driver"'))).toThrow(expect.objectContaining({ details: { reason: 'DRIVER_OPTIONS_UNSUPPORTED' } }));
    expect(() => preflightOdb(replaceXml('db:is-password-required="false"', 'db:is-password-required="true"'))).toThrow(expect.objectContaining({ details: { reason: 'DRIVER_OPTIONS_UNSUPPORTED' } }));
    expect(() => preflightOdb(replaceXml('<db:data-source>', '<db:data-source><db:java-driver-class>unqualified.Driver</db:java-driver-class>'))).toThrow(expect.objectContaining({ details: { reason: 'DRIVER_OPTIONS_UNSUPPORTED' } }));
    expect(() => preflightOdb(replaceXml('<db:data-source>', '<db:data-source db:connection-resource="jdbc:arbitrary">'))).toThrow(expect.objectContaining({ details: { reason: 'DRIVER_OPTIONS_UNSUPPORTED' } }));
    expect(() => preflightOdb(altered((n, b) => n === 'settings.xml' ? Buffer.from('<c:config-item xmlns:c="urn:oasis:names:tc:opendocument:xmlns:config:1.0" c:name="JavaDriverClass">unqualified.Driver</c:config-item>') : b))).toThrow(expect.objectContaining({ details: { reason: 'DRIVER_OPTIONS_UNSUPPORTED' } }));
  });
  it('rejects DTD, malformed XML, missing engine payload and truncated archives', () => {
    expect(() => preflightOdb(replaceXml('<office:document-content ', '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><office:document-content '))).toThrow(expect.objectContaining({ details: { reason: 'CORRUPT_SOURCE' } }));
    expect(() => preflightOdb(replaceXml('</office:document-content>', ''))).toThrow(expect.objectContaining({ details: { reason: 'CORRUPT_SOURCE' } }));
    expect(() => preflightOdb(altered((n, b) => n === 'database/script' ? null : b))).toThrow(expect.objectContaining({ details: { reason: 'CORRUPT_SOURCE' } }));
    expect(() => preflightOdb(source.subarray(0, 100))).toThrow(expect.objectContaining({ details: { reason: 'CORRUPT_SOURCE' } }));
  });
  it.each(['../outside', '/absolute', 'database\\other'])('rejects ZIP path %s', (path) => {
    expect(() => preflightOdb(altered((_n, b) => b, [path, 'fictive']))).toThrow(expect.objectContaining({ details: { reason: 'CORRUPT_SOURCE' } }));
  });
  it('rejects duplicate ZIP members and symlink metadata', () => {
    expect(() => preflightOdb(altered((_n, b) => b, ['mimetype', 'duplicate']))).toThrow(expect.objectContaining({ details: { reason: 'CORRUPT_SOURCE' } }));
    const linked = altered((_n, b) => b);
    const central = linked.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    linked.writeUInt16LE((3 << 8) | 20, central + 4);
    linked.writeUInt32LE((0o120777 << 16) >>> 0, central + 38);
    expect(() => preflightOdb(linked)).toThrow(expect.objectContaining({ details: { reason: 'CORRUPT_SOURCE' } }));
  });
  it('bounds XML expansion and total source bytes', () => {
    expect(() => preflightOdb(altered((n, b) => n === 'content.xml' ? Buffer.alloc(2 * 1024 * 1024 + 1, 65) : b))).toThrow(expect.objectContaining({ details: { reason: 'LIMIT_EXCEEDED' } }));
    expect(() => preflightOdb(new Uint8Array(10 * 1024 * 1024 + 1))).toThrow(expect.objectContaining({ details: { reason: 'LIMIT_EXCEEDED' } }));
  });
});

describe('strict ODB envelope with common typed cells', () => {
  it.each(['2.7.4', '1.8', '1.8.0 arbitrary', '', '5.0.0'])('rejects synthetic unqualified HSQLDB version %s', (databaseVersion) => {
    expect(() => parseOdbResult({ ...valid(), databaseVersion }, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
  });
  it.each(['5.0.0', '4.1.0', '4.0', 'LI-V4.0.5', '4.0.5 trailing'])('rejects synthetic unqualified Firebird version %s', (databaseVersion) => {
    expect(() => parseOdbResult({ ...valid(), engine: 'libreoffice-firebird', fileFormat: 'odb-firebird', databaseVersion }, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
  });
  it('preserves NULL, empty text and spaces as three different values', () => {
    const value = parseOdbResult(valid(), 'export-table');
    expect(value.rows.map((r) => r.cells[0])).toEqual([null, { kind: 'text', value: '' }, { kind: 'text', value: '  ' }]);
  });
  it.each([
    ['engine', 'jackcess'], ['fileFormat', 'V2010'], ['libreOfficeVersion', '26.1.0'], ['engineVersion', '5.0.3'],
  ])('does not accept Access or an unqualified envelope %s', (key, value) => {
    expect(() => parseOdbResult({ ...valid(), [key]: value }, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
  });
  it('rejects inconsistent nullability, physical cell kind, index and table selection', () => {
    const nullable = valid(); nullable.columns[0]!.nullable = false;
    expect(() => parseOdbResult(nullable, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
    const wrongType = valid(); wrongType.columns[0]!.dataType = 'INTEGER';
    expect(() => parseOdbResult(wrongType, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
    const index = valid(); index.rows[0]!.index = 2;
    expect(() => parseOdbResult(index, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
    const view = valid(); view.tables[0]!.kind = 'view';
    expect(() => parseOdbResult(view, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
  });
  it('requires explicit markers for excluded or unsupported columns, never substitutes NULL', () => {
    expect(() => parseOdbResult(valid(), 'export-table', [0])).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
    const unsupported = valid(); unsupported.columns[0]!.dataType = 'SDBC_2004'; unsupported.columns[0]!.supported = false;
    expect(() => parseOdbResult(unsupported, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
    const excluded = { ...valid(), rows: [{ index: 0, cells: [{ kind: 'excluded', value: '' }] }] };
    expect(parseOdbResult(excluded, 'export-table', [0]).rows).toEqual(excluded.rows);
  });
  it('rejects rows/columns during table discovery', () => {
    expect(() => parseOdbResult(valid(), 'tables')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
  });
});

describe('optional ODB capability', () => {
  it.each([['3.12.9\n', 'openjdk version "21.0.12.1"'], ['3.13.5\n', 'openjdk version "22.0.1"'], ['3.13.x', 'openjdk version "21.0.12.1"']])('rejects synthetic unknown/malformed interpreter versions', (python, java) => {
    expect(() => validateOdbInterpreterVersions(python, java)).toThrow(expect.objectContaining({ details: { reason: 'ENGINE_INCOMPLETE' } }));
  });
  it.each(['win32', 'darwin'] as const)('never activates %s even with a reader path present', async (platform) => {
    const reader = createOdbReader({ platform, architecture: 'x64', runtime: async () => { throw new Error('Must not inspect or start runtime'); } });
    expect(await reader.status()).toMatchObject({ state: 'unsupported', code: 'PLATFORM_UNSUPPORTED', component: null });
  });
  it.each(['win32', 'darwin'] as const)('tells the person what to do on %s: Calc then XLSX or CSV, no technical key', async (platform) => {
    const reader = createOdbReader({ platform, architecture: 'x64', runtime: async () => { throw new Error('Must not inspect or start runtime'); } });
    const { message } = await reader.status();
    expect(message).toMatch(/^Les bases LibreOffice \(\.odb\) ne sont pas lues sur ce poste/);
    expect(message).toContain('LibreOffice Base');
    expect(message).toContain('Calc');
    expect(message).toContain('XLSX ou CSV');
    expect(message).not.toMatch(/[A-Z]{2,}_[A-Z_]+|amd64|Debian 13|Bubblewrap/);
    await expect(reader.read(readFileSync('resources/odb/probes/hsqldb.odb'), {})).rejects.toMatchObject({ message: expect.stringContaining('XLSX ou CSV') });
  });
  it('reports absent own resources without launching an engine', async () => {
    const reader = createOdbReader({ platform: 'linux', architecture: 'x64', componentDirectory: '/nonexistent-project-os-odb', runtime: async () => { throw new Error('Must not start'); } });
    expect(await reader.status()).toMatchObject({ state: 'missing', code: 'ENGINE_MISSING', component: null });
  });
});

// Runtime synthétique Linux : `fingerprintOdbRuntime` (src/backend/modules/imports/odb.ts) refuse tout fichier inscriptible par le
// groupe ou les autres (`mode & 0o022`). Constat de la recette Windows hébergée du 2026-10-15 : ces trois essais y échouent en
// ENGINE_INCOMPLETE avant toute sonde. Explication (documentée, non instrumentée sous Windows) : NTFS ne porte pas les modes POSIX
// que l'essai pose (0o700) et Node y rapporte des modes inscriptibles. Le produit n'active jamais le lecteur ODB sous Windows
// (PLATFORM_UNSUPPORTED, essai « never activates win32 » ci-dessus) : ces essais s'y ignorent avec motif ; la garde de odb.ts reste
// entière, et ils restent exigés partout ailleurs.
describe('optional ODB capability: synthetic Linux runtime (POSIX modes)', () => {
  beforeEach((context) => context.skip(process.platform === 'win32', 'Runtime ODB synthétique en modes POSIX (0o700), que NTFS ne représente pas ; lecteur ODB jamais actif sous Windows (PLATFORM_UNSUPPORTED)'));
  it.each(['hsqldb', 'firebird'])('never reports available for a synthetic %s probe claiming an unqualified major', async (engine) => {
    const root = mkdtempSync(join(tmpdir(), 'odb-version-fake-'));
    try {
      const runtime = syntheticRuntime(root);
      const probed: string[] = [];
      const reader = createOdbReader({ platform: 'linux', architecture: 'x64', runtime: async () => runtime, run: async (plan) => {
        if (plan.args.includes('-version')) return { code: 0, timedOut: false, outputExceeded: false, stdout: '', stderr: 'openjdk version "21.0.12.1"\n' };
        if (plan.args.includes('-c')) return { code: 0, timedOut: false, outputExceeded: false, stdout: '3.13.5\n', stderr: '' };
        const request = JSON.parse(readFileSync(plan.args[plan.args.indexOf('/input/request.json') - 1]!, 'utf8')) as { engine: string };
        probed.push(request.engine);
        const databaseVersion = request.engine === engine ? (engine === 'hsqldb' ? '2.7.4' : '5.0.0') : (request.engine === 'hsqldb' ? '1.8.0' : '4.0.5');
        writeFileSync(plan.args[plan.args.indexOf('/work/result.json') - 1]!, JSON.stringify({ protocol: 1, probe: true, engine: request.engine, databaseVersion, libreOfficeVersion: '25.2.3.2', readOnly: true }));
        return { code: 0, timedOut: false, outputExceeded: false, stdout: '', stderr: '' };
      } });
      expect(await reader.status()).toMatchObject({ state: 'incomplete', code: 'ENGINE_INCOMPLETE', component: null });
      expect(probed).toEqual(engine === 'hsqldb' ? ['hsqldb'] : ['hsqldb', 'firebird']);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  it('frames runtime records so file contents cannot impersonate another file in the fingerprint', () => {
    const root = mkdtempSync(join(tmpdir(), 'odb-hash-framing-'));
    try {
      const runtime = syntheticRuntime(root);
      const office = runtime.mounts.find((m) => m.slot === 'office')!.sourceRealPath;
      writeFileSync(join(office, 'a'), 'A'); writeFileSync(join(office, 'b'), 'B');
      const before = fingerprintOdbRuntime(runtime);
      // This was byte-identical to two records in an unframed target-NUL/data-NUL stream.
      writeFileSync(join(office, 'a'), 'A\0/usr/lib/libreoffice/b\0B'); unlinkSync(join(office, 'b'));
      expect(fingerprintOdbRuntime(runtime)).not.toBe(before);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});
