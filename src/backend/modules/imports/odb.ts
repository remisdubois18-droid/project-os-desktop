/** Optional installed Base/UNO reader. All child lifetime belongs to runExternal. */
import { createHash } from 'node:crypto';
import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdtempSync, mkdirSync, openSync, readFileSync, readdirSync, readlinkSync, readSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, posix } from 'node:path';
import { z } from 'zod';
import type { ImportSettings, OdbComponentIdentity, OdbLibreOfficeIdentity, OdbReaderStatus, OdbStatusCode } from '../../../core/contracts/api/imports';
import { IMPORT_MAX_BYTES, ODB_STATUS_CODES } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { attr, decodeXml, parseXml, rawDepthExceeds, rawNodeCount, type XmlElement } from '../../../core/documents/xml';
import { ODB_MAX_OUTPUT_BYTES, parseOdbResult, qualifiedOdbDatabaseVersion, type OdbResult } from '../../../core/imports/odb';
import { appIsPackaged } from '../../app/packaged';
import { runExternal } from '../../util/external-process';
import { readBoundedFile } from '../../util/bounded-file';
import { buildOdbIsolationPlan, ODB_RUNTIME_SLOTS, type OdbOperation, type VerifiedOdbRuntime } from '../../util/odb-isolation';
import { sha256 } from '../../util/hash';
import { ZipReader } from '../../util/zip';
import { integratedOdbStatus, readOdbIntegrated } from './odb-integrated';
import { temporaryFolder } from '../../util/private-dir';

type Engine = 'hsqldb' | 'firebird';
const HASH = z.string().regex(/^[a-f0-9]{64}$/);
const manifestSchema = z.strictObject({ protocol: z.literal(1), profile: z.literal('debian13-amd64-base25.2-v1'), bridgeSha256: HASH, probes: z.strictObject({ hsqldb: HASH, firebird: HASH }) });
const errorSchema = z.strictObject({ protocol: z.literal(1), error: z.strictObject({ code: z.enum(ODB_STATUS_CODES).refine((code) => code !== 'AVAILABLE'), message: z.string().min(1).max(2000) }) });
const probeSchema = z.strictObject({ protocol: z.literal(1), probe: z.literal(true), engine: z.enum(['hsqldb', 'firebird']), libreOfficeVersion: z.string().regex(/^25\.2\.\d+(?:\.\d+)*$/).max(40), databaseVersion: z.string().min(1).max(120), readOnly: z.literal(true) }).refine((p) => qualifiedOdbDatabaseVersion(p.engine, p.databaseVersion));
const DB = 'urn:oasis:names:tc:opendocument:xmlns:database:1.0';
const SCRIPT = 'urn:oasis:names:tc:opendocument:xmlns:script:1.0';
const XLINK = 'http://www.w3.org/1999/xlink';
const MANIFEST = 'urn:oasis:names:tc:opendocument:xmlns:manifest:1.0';
const CONFIG = 'urn:oasis:names:tc:opendocument:xmlns:config:1.0';
const DB_ELEMENTS = new Set(['data-source', 'connection-data', 'connection-resource', 'login', 'driver-settings',
  'application-connection-settings', 'table-filter', 'table-include-filter', 'table-filter-pattern', 'queries', 'forms', 'reports',
  'data-source-settings', 'data-source-setting', 'data-source-setting-value']);
/** Conduite du lecteur LibreOffice hors de son poste qualifié (l'application y emploie son propre lecteur, D-751) : aucune clé technique, même principe que le refus des `.ods`. */
const ODB_CONDUITE = 'Les bases LibreOffice (.odb) ne sont pas lues sur ce poste. Ouvrez la base dans LibreOffice Base, copiez la table dans Calc, enregistrez-la en XLSX ou CSV, puis importez ce fichier.';
const reject = (code: OdbStatusCode, message: string, unsupported = false): never => { throw new PosError(unsupported ? 'UNSUPPORTED' : 'VALIDATION', message, { reason: code }); };
const reasonOf = (error: unknown): string | undefined => {
  const detail = error instanceof PosError ? error.details : undefined;
  return detail !== null && typeof detail === 'object' && 'reason' in detail && typeof detail.reason === 'string' ? detail.reason : undefined;
};

/** Shared bounded FD reader with ODB's explicit no-follow/mtime guarantees. */
const boundedOdbFile = (path: string, max: number): Buffer => readBoundedFile(path, max, 'Le fichier ODB', { noFollow: true, checkMtime: true });

/** Uses the shared ZIP/XML readers. No extraction and no parsing of the embedded SQL script. */
export function preflightOdb(content: Uint8Array): Engine {
  if (content.byteLength > IMPORT_MAX_BYTES) return reject('LIMIT_EXCEEDED', 'La source ODB dépasse 10 Mio.');
  let zip: ZipReader;
  try { zip = ZipReader.fromBytes(content); }
  catch { return reject('CORRUPT_SOURCE', 'Le conteneur ODB est illisible ou chiffré.'); }
  try {
    if (zip.entries.length > 512 || zip.entries.reduce((n, e) => n + e.size, 0) > 32 * 1024 * 1024) return reject('LIMIT_EXCEEDED', 'Le contenu développé ODB dépasse les limites.');
    const names = new Set<string>();
    if (zip.entries.some((e) => /^(?:basic|scripts)\//i.test(e.name))) return reject('MACRO_CONTENT', 'Ce fichier ODB contient des macros ou scripts.');
    let engine: Engine | undefined;
    let connections = 0;
    for (const entry of zip.entries) {
      const name = entry.name;
      if (names.has(name) || name.startsWith('/') || name.includes('\\') || name.includes('\0') || name.split('/').some((s) => s === '..' || s === '.')) return reject('CORRUPT_SOURCE', 'Le conteneur ODB possède un chemin ambigu.');
      names.add(name);
      if ((entry.madeBy >>> 8) === 3 && ((entry.externalAttributes >>> 16) & 0o170000) === 0o120000) return reject('CORRUPT_SOURCE', 'Les liens symboliques ne sont pas admis dans un fichier ODB.');
      if (/^(?:basic|scripts)\//i.test(name)) return reject('MACRO_CONTENT', 'Ce fichier ODB contient des macros ou scripts.');
      if (/^(?:forms|reports)\//i.test(name) && !(entry.size === 0 && /^(?:forms|reports)\/$/i.test(name))) return reject('DRIVER_OPTIONS_UNSUPPORTED', 'Les formulaires et rapports intégrés ne sont pas qualifiés dans ce lecteur ODB.');
      // Validate every CRC, including embedded binary payloads, under the total expansion bound.
      const bytes = zip.read(entry);
      if (!name.toLowerCase().endsWith('.xml')) continue;
      if (bytes.length > 2 * 1024 * 1024) return reject('LIMIT_EXCEEDED', 'Une partie XML ODB dépasse 2 Mio.');
      const xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (rawDepthExceeds(xml, 64) || rawNodeCount(bytes, 100_000) > 100_000) return reject('LIMIT_EXCEEDED', 'Une partie XML ODB est trop complexe.');
      const document = parseXml(xml);
      const walk = (node: XmlElement, parent: Readonly<Record<string, string>>) => {
        const namespaces: Record<string, string> = { ...parent };
        for (const a of node.attrs) {
          if (a.name === 'xmlns') namespaces[''] = attr(node, a.name)!;
          else if (a.name.startsWith('xmlns:')) namespaces[a.name.slice(6)] = attr(node, a.name)!;
        }
        const qualify = (key: string, attribute = false): [string, string] => {
          const at = key.indexOf(':');
          return at < 0 ? [attribute ? '' : (namespaces[''] ?? ''), key] : [namespaces[key.slice(0, at)] ?? '', key.slice(at + 1)];
        };
        const [ns, local] = qualify(node.name);
        if (ns === SCRIPT || /event-listener/i.test(local)) return reject('MACRO_CONTENT', 'Ce fichier ODB contient un événement ou un script actif.');
        if (ns === MANIFEST && /encryption|algorithm|key-derivation/.test(local)) return reject('ENCRYPTED_UNSUPPORTED', 'Les bases ODB chiffrées ne sont pas prises en charge.');
        if (ns === DB && ['database-description', 'file-based-database', 'server-database'].includes(local)) return reject('EXTERNAL_CONNECTION', 'La source ODB référence une connexion externe.');
        if (ns === CONFIG || (ns === DB && !DB_ELEMENTS.has(local))) return reject('DRIVER_OPTIONS_UNSUPPORTED', 'Ce fichier ODB contient une configuration non qualifiée pour ce lecteur.');
        if (ns === DB && ['queries', 'forms', 'reports'].includes(local) && node.children.some((c) => c.type === 'element')) return reject('DRIVER_OPTIONS_UNSUPPORTED', 'Ce fichier ODB contient des réglages ou objets exécutables non qualifiés.');
        if (ns === DB && local === 'data-source-setting') {
          const fields = Object.fromEntries(node.attrs.filter((a) => qualify(a.name, true)[0] === DB).map((a) => [qualify(a.name, true)[1], attr(node, a.name)]));
          const values = node.children.filter((c) => c.type === 'element');
          const value = values[0];
          if (Object.keys(fields).length !== 3 || fields['data-source-setting-is-list'] !== 'false' || fields['data-source-setting-name'] !== 'Type' || fields['data-source-setting-type'] !== 'string' || values.length !== 1 || !value || qualify(value.name)[1] !== 'data-source-setting-value' || value.children.some((c) => c.type === 'element') || value.children.map((c) => c.type === 'text' ? decodeXml(c.raw) : '').join('') !== 'simple') return reject('DRIVER_OPTIONS_UNSUPPORTED', 'Les réglages personnalisés du pilote ODB sont refusés.');
        }
        if (ns === DB && local === 'connection-resource') {
          if (name !== 'content.xml' || ++connections !== 1) return reject('EXTERNAL_CONNECTION', 'La connexion ODB est ambiguë.');
          const href = node.attrs.find((a) => { const [n, l] = qualify(a.name, true); return n === XLINK && l === 'href'; });
          const value = href && attr(node, href.name);
          if (value !== 'sdbc:embedded:hsqldb' && value !== 'sdbc:embedded:firebird') return reject('EXTERNAL_CONNECTION', 'Seules les bases HSQLDB ou Firebird embarquées sont prises en charge.');
          engine = value.endsWith(':hsqldb') ? 'hsqldb' : 'firebird';
        }
        for (const a of node.attrs) {
          const [an, al] = qualify(a.name, true);
          const value = attr(node, a.name)!;
          if (an === SCRIPT) return reject('MACRO_CONTENT', 'Ce fichier ODB contient des liaisons de scripts.');
          if (an === XLINK && al === 'href' && !(ns === DB && local === 'connection-resource')) return reject('EXTERNAL_CONNECTION', 'Ce fichier ODB contient un lien externe non qualifié.');
          if (ns === DB && an === DB && !(['login', 'driver-settings', 'data-source-setting'].includes(local) ||
              (local === 'application-connection-settings' && ((['is-table-name-length-limited', 'append-table-alias-name'].includes(al) && value === 'false') || (al === 'boolean-comparison-mode' && value === 'equal-boolean') || (al === 'max-row-count' && /^\d{1,6}$/.test(value)))))) return reject('DRIVER_OPTIONS_UNSUPPORTED', 'Une option ODB non qualifiée pourrait modifier la connexion ou les données lues.');
          if (ns === DB && local === 'login' && an === DB && !(['is-password-required'].includes(al) && value === 'false')) return reject('DRIVER_OPTIONS_UNSUPPORTED', 'L’authentification sauvegardée ODB n’est pas prise en charge.');
          if (ns === DB && local === 'driver-settings' && an === DB && !((['system-driver-settings', 'base-dn'].includes(al) && value === '') || (al === 'parameter-name-substitution' && value === 'false'))) return reject('DRIVER_OPTIONS_UNSUPPORTED', 'Les réglages personnalisés du pilote ODB sont refusés.');
        }
        for (const child of node.children) if (child.type === 'element') walk(child, namespaces);
      };
      for (const node of document.nodes) if (node.type === 'element') walk(node, {});
    }
    const mime = zip.find('mimetype');
    if (!mime || zip.read(mime).toString('utf8') !== 'application/vnd.oasis.opendocument.base' || !engine || connections !== 1) return reject('CORRUPT_SOURCE', 'Ce fichier n’est pas une base ODB embarquée complète.');
    if (engine === 'firebird' ? !names.has('database/firebird.fbk') : !names.has('database/script')) return reject('CORRUPT_SOURCE', 'Les données embarquées ODB sont absentes.');
    return engine;
  } catch (e) {
    if (reasonOf(e)) throw e;
    return reject('CORRUPT_SOURCE', 'Le conteneur ou le XML ODB est illisible.');
  } finally { zip.close(); }
}

interface Component { manifest: z.infer<typeof manifestSchema>; bridge: Buffer; probes: Record<Engine, Buffer>; }
export interface OdbReaderPort {
  platform?: NodeJS.Platform;
  architecture?: string;
  componentDirectory?: string;
  bridgePath?: string;
  /** Local host capability injection for tests; never exposed by the imports API. */
  runtime?: (configurationDirectory: string) => Promise<VerifiedOdbRuntime>;
  run?: typeof runExternal;
}

function component(port: OdbReaderPort): Component {
  const resourcePath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const directory = port.componentDirectory ?? (appIsPackaged() ? (resourcePath ? join(resourcePath, 'odb') : '') : join(process.cwd(), 'resources/odb'));
  if (!directory || !existsSync(join(directory, 'component.json'))) return reject('ENGINE_MISSING', 'Le composant ODB facultatif n’est pas installé.', true);
  try {
    const manifest = manifestSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(boundedOdbFile(join(directory, 'component.json'), 16_384))));
    const bridgeFile = port.bridgePath ?? (appIsPackaged() ? join(directory, 'project_os_odb.py') : join(process.cwd(), 'scripts/odb/project_os_odb.py'));
    const bridge = boundedOdbFile(bridgeFile, 256 * 1024);
    const probes = { hsqldb: boundedOdbFile(join(directory, 'probes/hsqldb.odb'), 64 * 1024), firebird: boundedOdbFile(join(directory, 'probes/firebird.odb'), 64 * 1024) };
    if (sha256(bridge) !== manifest.bridgeSha256 || (['hsqldb', 'firebird'] as const).some((e) => sha256(probes[e]) !== manifest.probes[e])) return reject('ENGINE_INCOMPLETE', 'L’empreinte du composant ODB ne correspond pas à son manifeste.', true);
    return { manifest, bridge, probes };
  } catch (e) {
    if (e instanceof PosError) throw e;
    return reject('ENGINE_INCOMPLETE', 'Le manifeste ou la passerelle ODB est incomplet.', true);
  }
}

/** Stream hashes of the closed mounted runtime; no allocation proportional to a library/JDK file. */
export function fingerprintOdbRuntime(runtime: VerifiedOdbRuntime): string {
  const hash = createHash('sha256');
  let count = 0, total = 0;
  const chunk = Buffer.alloc(1024 * 1024);
  const visit = (source: string, target: string, depth: number): void => {
    if (++count > 30_000 || depth > 32) return reject('ENGINE_INCOMPLETE', 'L’installation Base dépasse le profil runtime qualifié.', true);
    const st = lstatSync(source);
    const uid = process.getuid?.();
    if ((st.uid !== 0 && st.uid !== uid) || (!st.isSymbolicLink() && (st.mode & 0o022) !== 0)) return reject('ENGINE_INCOMPLETE', 'Un composant Base possède un propriétaire ou des permissions non sûrs.', true);
    // Length and kind prevent a file payload from impersonating the next inventory record.
    const kind = st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'directory' : st.isFile() ? 'file' : 'special';
    hash.update(JSON.stringify([target, kind, st.isFile() ? st.size : null, st.mode & 0o777]) + '\0');
    if (st.isSymbolicLink()) {
      const link = readlinkSync(source);
      const destination = posix.resolve(posix.dirname(target), link);
      if (/^\/(?:work|input|bridge|tmp|proc|dev|home|workspace|run)(?:\/|$)/.test(destination)) return reject('ENGINE_INCOMPLETE', 'Un lien du runtime Base vise une zone non autorisée.', true);
      hash.update('link\0' + link + '\0');
    } else if (st.isDirectory()) {
      for (const name of readdirSync(source).sort()) visit(join(source, name), posix.join(target, name), depth + 1);
    } else if (st.isFile()) {
      if ((total += st.size) > 2 * 1024 ** 3 || st.size > 512 * 1024 * 1024) return reject('ENGINE_INCOMPLETE', 'L’installation Base dépasse le profil runtime qualifié.', true);
      const fd = openSync(source, constants.O_RDONLY | constants.O_NOFOLLOW);
      try {
        const before = fstatSync(fd);
        let used = 0;
        for (;;) { const n = readSync(fd, chunk, 0, chunk.length, null); if (!n) break; used += n; hash.update(chunk.subarray(0, n)); if (used > before.size) return reject('ENGINE_INCOMPLETE', 'Le runtime Base a changé pendant sa vérification.', true); }
        if (used !== before.size || fstatSync(fd).mtimeMs !== before.mtimeMs) return reject('ENGINE_INCOMPLETE', 'Le runtime Base a changé pendant sa vérification.', true);
      } finally { closeSync(fd); }
      hash.update('\0');
    } else return reject('ENGINE_INCOMPLETE', 'Le runtime Base contient un fichier spécial non autorisé.', true);
  };
  hash.update(JSON.stringify([runtime.platform, runtime.architecture, runtime.profile, runtime.bwrapVersion]));
  visit(realpathSync(runtime.bwrapPath), '/bwrap', 0);
  for (const slot of ODB_RUNTIME_SLOTS) {
    const mount = runtime.mounts.find((m) => m.slot === slot.slot);
    if (!mount || mount.kind !== slot.kind || !isAbsolute(mount.sourceRealPath) || realpathSync(mount.sourceRealPath) !== mount.sourceRealPath) return reject('ENGINE_INCOMPLETE', 'L’inventaire Base est incomplet ou non canonique.', true);
    const st = lstatSync(mount.sourceRealPath);
    if ((slot.kind === 'directory' ? !st.isDirectory() : !st.isFile()) || (['pythonExecutable', 'elfLoader'].includes(slot.slot) && (st.mode & 0o111) === 0)) return reject('ENGINE_INCOMPLETE', 'Un composant Base ne possède pas le type ou le mode exécutable attendu.', true);
    visit(mount.sourceRealPath, slot.target, 0);
  }
  return hash.digest('hex');
}

/** Synthesized account/network config contains no values from the host's personal files. */
export function writeOdbPrivateConfiguration(directory: string): Record<string, string> {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const files: Record<string, string> = {
    passwd: 'odb:x:1000:1000:ODB:/work:/nonexistent\n', group: 'odb:x:1000:\n',
    nsswitch: 'passwd: files\ngroup: files\nhosts: files\n', hosts: '127.0.0.1 localhost\n::1 localhost\n', resolv: '',
  };
  const result: Record<string, string> = {};
  for (const [slot, value] of Object.entries(files)) { const path = join(directory, slot); writeFileSync(path, value, { mode: 0o400, flag: 'wx' }); result[slot] = path; }
  const firebird = join(directory, 'firebird'); mkdirSync(firebird, { mode: 0o700 });
  writeFileSync(join(firebird, 'firebird.conf'), 'Providers = Engine13\nExternalFileAccess = None\nUdfAccess = None\nRemoteAccess = false\n', { mode: 0o400 });
  writeFileSync(join(firebird, 'service-port.conf'), 'RemoteServicePort = 3050\n', { mode: 0o400 });
  // Required engine metadata, with no credentials or remote aliases.
  for (const name of ['plugins.conf', 'fbintl.conf']) {
    const source = '/etc/firebird/4.0/' + name;
    if (existsSync(source)) writeFileSync(join(firebird, name), boundedOdbFile(source, 64 * 1024), { mode: 0o400 });
    else writeFileSync(join(firebird, name), '', { mode: 0o400 });
  }
  result.firebirdConfiguration = firebird;
  return result;
}

/** Version strings only: no document content or executable path reaches these fixed probes. */
export function validateOdbInterpreterVersions(python: string, java: string): void {
  if (!/^3\.13\.\d+\n?$/.test(python) || !/^(?:openjdk|java) version "21(?:\.\d+)*(?:[-+][^"\s]+)?"(?:\s|$)/.test(java)) return reject('ENGINE_INCOMPLETE', 'Python 3.13 et Java 21 sont requis par le profil ODB qualifié.', true);
}

async function verifyInterpreters(runtime: VerifiedOdbRuntime, run: typeof runExternal): Promise<void> {
  const python = runtime.mounts.find((m) => m.slot === 'pythonExecutable')!.sourceRealPath;
  const java = realpathSync(join(runtime.mounts.find((m) => m.slot === 'javaRuntime')!.sourceRealPath, 'bin/java'));
  const bounds = { env: {}, timeoutMs: 5000, maxStdoutBytes: 1024, maxStderrBytes: 1024 };
  const py = await run({ ...bounds, executable: python, args: ['-I', '-S', '-B', '-c', 'import sys; print(".".join(map(str, sys.version_info[:3])))'] });
  const jvm = await run({ ...bounds, executable: java, args: ['-version'] });
  if ([py, jvm].some((r) => r.code !== 0 || r.timedOut || r.outputExceeded)) return reject('ENGINE_INCOMPLETE', 'La vérification des interpréteurs ODB a échoué.', true);
  validateOdbInterpreterVersions(py.stdout, jvm.stderr);
}

const isDebian13 = (release: string): boolean => /^ID=debian$/m.test(release) && /^VERSION_ID="?13"?$/m.test(release);

async function installedRuntime(configurationDirectory: string): Promise<VerifiedOdbRuntime> {
  if (!isDebian13(readFileSync('/etc/os-release', 'utf8'))) return reject('PLATFORM_UNSUPPORTED', ODB_CONDUITE, true);
  const config = writeOdbPrivateConfiguration(configurationDirectory);
  const bwrapPath = '/usr/bin/bwrap';
  if (!existsSync(bwrapPath)) return reject('SANDBOX_UNAVAILABLE', 'Bubblewrap 0.12.0 est requis pour lire les bases ODB.', true);
  const version = await runExternal({ executable: bwrapPath, args: ['--version'], env: {}, timeoutMs: 5000, maxStdoutBytes: 1024, maxStderrBytes: 1024 });
  if (version.code !== 0 || version.timedOut || version.outputExceeded || version.stdout.trim() !== 'bubblewrap 0.12.0') return reject('SANDBOX_UNAVAILABLE', 'Cette version de Bubblewrap n’est pas qualifiée pour ODB.', true);
  const mounts = ODB_RUNTIME_SLOTS.map((slot) => {
    let source = config[slot.slot] ?? slot.target;
    if (slot.target.startsWith('/system-libs/')) source = '/usr/lib/x86_64-linux-gnu/' + slot.target.slice('/system-libs/'.length);
    if (slot.slot === 'pythonExecutable') source = '/usr/bin/python3.13';
    try { return { slot: slot.slot, kind: slot.kind, sourceRealPath: realpathSync(source) }; }
    catch { return reject('ENGINE_MISSING', 'LibreOffice Base, pyuno, les pilotes HSQLDB/Firebird et Java 21 doivent être installés séparément sur ce poste.', true); }
  });
  return { platform: 'linux', architecture: 'x64', profile: 'debian13-amd64-base25.2-v1', bwrapPath, bwrapVersion: '0.12.0', runtimeFingerprint: '0'.repeat(64), mounts };
}

const readJson = (path: string, limit: number): unknown => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(boundedOdbFile(path, limit)));
/** État montré à l'écran d'import : la clé technique reste dans `code`, jamais dans la phrase (AUD-4). */
function statusError(e: unknown): OdbReaderStatus {
  const rawReason = reasonOf(e);
  const reason: OdbStatusCode = ODB_STATUS_CODES.includes(rawReason as OdbStatusCode) && rawReason !== 'AVAILABLE' ? rawReason as OdbStatusCode : 'ENGINE_INCOMPLETE';
  return { state: reason === 'PLATFORM_UNSUPPORTED' ? 'unsupported' : reason === 'ENGINE_MISSING' ? 'missing' : 'incomplete', code: reason, message: e instanceof PosError ? e.message.replace(/ \([A-Z][A-Z0-9]*_[A-Z0-9_]+\)$/, '') : 'Le composant ODB est incomplet ou son confinement est indisponible.', component: null };
}

/** Factory for dependency-injected tests. There are no runtime override environment variables in the product. */
export function createOdbReader(port: OdbReaderPort = {}) {
  const run = port.run ?? runExternal;
  const platform = port.platform ?? process.platform, architecture = port.architecture ?? process.arch;
  async function withRuntime<T>(action: (root: string, c: Component, runtime: VerifiedOdbRuntime) => Promise<T>): Promise<T> {
    if (platform !== 'linux' || architecture !== 'x64') return reject('PLATFORM_UNSUPPORTED', ODB_CONDUITE, true);
    const c = component(port);
    const root = temporaryFolder('project-os-odb-');
    try {
      const discovered = await (port.runtime ?? installedRuntime)(join(root, 'configuration'));
      const runtime = { ...discovered, runtimeFingerprint: fingerprintOdbRuntime(discovered) };
      await verifyInterpreters(runtime, run);
      const value = await action(root, c, runtime);
      if (fingerprintOdbRuntime(runtime) !== runtime.runtimeFingerprint || JSON.stringify(component(port).manifest) !== JSON.stringify(c.manifest)) throw new PosError('CONFLICT', 'Le composant ODB a changé pendant la lecture. Relancez l’aperçu.');
      return value;
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
  async function command(root: string, c: Component, runtime: VerifiedOdbRuntime, content: Uint8Array, engine: Engine, operation: OdbOperation, table: string | null = null, excluded: number[] = []): Promise<unknown> {
    const directory = mkdtempSync(join(root, 'operation-'));
    const inputs = join(directory, 'input'), work = join(directory, 'work');
    mkdirSync(inputs, { mode: 0o700 }); mkdirSync(work, { mode: 0o700 });
    const sourcePath = join(inputs, 'source.odb'), requestPath = join(inputs, 'request.json'), bridgePath = join(inputs, 'project_os_odb.py');
    const output = join(work, 'result.json');
    writeFileSync(sourcePath, content, { mode: 0o400, flag: 'wx' });
    writeFileSync(requestPath, JSON.stringify({ protocol: 1, operation, engine, table, excluded }), { mode: 0o400, flag: 'wx' });
    writeFileSync(bridgePath, c.bridge, { mode: 0o400, flag: 'wx' });
    writeFileSync(output, '', { mode: 0o600, flag: 'wx' });
    const plan = buildOdbIsolationPlan({ operation, runtime, sourcePath, requestPath, bridgePath, workDirectory: work });
    const result = await run(plan);
    if (result.timedOut || result.outputExceeded) return reject('LIMIT_EXCEEDED', 'Le lecteur ODB a dépassé son délai ou sa limite de diagnostic. Rien n’est importé.', true);
    if (sha256(boundedOdbFile(sourcePath, IMPORT_MAX_BYTES)) !== sha256(content)) throw new PosError('CONFLICT', 'La copie ODB a changé pendant la lecture. Rien n’est importé.');
    let value: unknown;
    try { value = readJson(output, ODB_MAX_OUTPUT_BYTES); }
    catch { return reject('SANDBOX_UNAVAILABLE', 'Le lecteur ODB n’a pas fourni de résultat complet dans le confinement.', true); }
    const error = errorSchema.safeParse(value);
    if (error.success) throw new PosError('VALIDATION', `${error.data.error.message} (${error.data.error.code})`, { reason: error.data.error.code });
    if (result.code !== 0) return reject('PROTOCOL_INVALID', 'Le lecteur ODB s’est arrêté avec une erreur. Rien n’est importé.', true);
    return value;
  }
  async function identity(root: string, c: Component, runtime: VerifiedOdbRuntime): Promise<OdbLibreOfficeIdentity> {
    const probes: z.infer<typeof probeSchema>[] = [];
    for (const engine of ['hsqldb', 'firebird'] as const) {
      if (preflightOdb(c.probes[engine]) !== engine) return reject('ENGINE_INCOMPLETE', 'Le témoin ODB ne correspond pas à son moteur.', true);
      const value = probeSchema.safeParse(await command(root, c, runtime, c.probes[engine], engine, 'probe'));
      if (!value.success || value.data.engine !== engine) return reject('ENGINE_INCOMPLETE', 'Le témoin ODB n’a pas validé ses valeurs et sa lecture seule.', true);
      probes.push(value.data);
    }
    if (probes[0]!.libreOfficeVersion !== probes[1]!.libreOfficeVersion) return reject('ENGINE_INCOMPLETE', 'Les témoins ODB ont utilisé des versions incompatibles.', true);
    return { protocol: 1, isolationProfile: 'linux-base-v1', bridgeSha256: c.manifest.bridgeSha256, runtimeFingerprint: runtime.runtimeFingerprint, libreOfficeVersion: probes[0]!.libreOfficeVersion, engines: probes.map((p) => ({ engine: p.engine, version: p.databaseVersion })) };
  }
  async function status(_refresh = false): Promise<OdbReaderStatus> {
    try { return await withRuntime(async (root, c, runtime) => ({ state: 'available', code: 'AVAILABLE', message: 'Lecteur ODB disponible : témoins HSQLDB et Firebird relus dans le confinement Linux, en lecture seule.', component: await identity(root, c, runtime) })); }
    catch (e) { return statusError(e); }
  }
  async function read(content: Uint8Array, settings: ImportSettings): Promise<{ result: OdbResult; identity: OdbComponentIdentity }> {
    const snapshot = Uint8Array.from(content);
    const engine = preflightOdb(snapshot);
    return withRuntime(async (root, c, runtime) => {
      const id = await identity(root, c, runtime);
      const list = parseOdbResult(await command(root, c, runtime, snapshot, engine, 'tables'), 'tables');
      const table = settings.sheet ?? list.tables.find((t) => t.selectable)?.name;
      if (!table || !list.tables.some((t) => t.name === table && t.selectable)) return reject('EXTERNAL_TABLE', 'Aucune table locale sélectionnable dans cette base ODB.');
      const excluded = settings.mapping?.flatMap((target, i) => target === '' ? [i] : []) ?? [];
      const result = parseOdbResult(await command(root, c, runtime, snapshot, engine, 'export-table', table, excluded), 'export-table', excluded);
      if (result.table !== table || !('libreOfficeVersion' in result) || result.engine !== 'libreoffice-' + engine || result.libreOfficeVersion !== id.libreOfficeVersion || result.databaseVersion !== id.engines.find((e) => e.engine === engine)?.version || JSON.stringify(result.tables) !== JSON.stringify(list.tables)) return reject('PROTOCOL_INVALID', 'Le moteur ou le schéma ODB a changé pendant la lecture.');
      return { result, identity: id };
    });
  }
  return { status, read };
}

const installed = createOdbReader();
/** Debian 13 avec LibreOffice : le lecteur qualifié avec ce LibreOffice reste en place. Partout ailleurs (Windows) : celui de Project OS (D-751). */
function libreOfficeHost(): boolean {
  if (process.platform !== 'linux' || process.arch !== 'x64' || !existsSync('/usr/lib/libreoffice')) return false;
  try { return isDebian13(readFileSync('/etc/os-release', 'utf8')); } catch { return false; }
}
export const odbStatus = async (refresh = false): Promise<OdbReaderStatus> => (libreOfficeHost() ? installed.status(refresh) : integratedOdbStatus());
export const readOdb = (content: Uint8Array, settings: ImportSettings): Promise<{ result: OdbResult; identity: OdbComponentIdentity }> => (libreOfficeHost() ? installed.read(content, settings) : readOdbIntegrated(content, settings));
