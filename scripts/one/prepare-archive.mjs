// CI-only archive preparation. Never imported by the product.
// Keep Windows/standard-account qualification separate from this preparation.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { request as httpsRequest } from 'node:https';
import { spawn } from 'node:child_process';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const METADATA_SHA256 = 'f3fe16a55693ca794aef9c90dfb52c7a887765f6b430ee1745c12c0c026517d4';
export const ARCHIVES = Object.freeze(['rustc', 'cargo', 'rust-std']);
export const STAGES = Object.freeze(['PRECHECK', 'DOWNLOAD', 'VERIFY', 'LIST', 'PATHS', 'EXTRACT', 'COPY']);
const CODES = new Set(['INVALID_ARGUMENTS', 'WINDOWS_X64_REQUIRED', 'METADATA_INVALID', 'PATH_INVALID',
  'EXISTING_ARCHIVE', 'HTTP_STATUS', 'HTTP_ENCODING', 'HTTP_LENGTH', 'NETWORK_FAILED',
  'SIZE_MISMATCH', 'HASH_MISMATCH', 'TOOL_START_FAILED', 'TOOL_FAILED', 'TOOL_OUTPUT_LIMIT',
  'TIMEOUT', 'ARCHIVE_PATH_INVALID', 'COPY_LINK_REFUSED', 'COPY_COLLISION', 'COPY_LIMIT', 'IO_FAILED']);
const MAX_LIST = 8 * 1024 * 1024;
const MAX_STDERR = 64 * 1024;
const MAX_FILES = 100_000;
const MAX_EXPANDED = 2 * 1024 * 1024 * 1024;
export class PreparationError extends Error {
  constructor(code) { super(CODES.has(code) ? code : 'IO_FAILED'); this.code = this.message; }
}
const fail = (code) => { throw new PreparationError(code); };
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function parseArguments(args) {
  if (!Array.isArray(args) || args.length !== 4) fail('INVALID_ARGUMENTS');
  const result = Object.create(null);
  for (let i = 0; i < args.length; i += 2) {
    if (!['--name', '--work'].includes(args[i]) || Object.hasOwn(result, args[i]) ||
        typeof args[i + 1] !== 'string' || !args[i + 1] || /[\x00-\x1f]/.test(args[i + 1])) fail('INVALID_ARGUMENTS');
    result[args[i]] = args[i + 1];
  }
  if (!ARCHIVES.includes(result['--name']) || !result['--work']) fail('INVALID_ARGUMENTS');
  return { name: result['--name'], work: result['--work'] };
}
export function parseMetadata(bytes) {
  // Exact reviewed bytes, not a second permissive copy of the Zod validator.
  if (!Buffer.isBuffer(bytes) || bytes.length > 32 * 1024 || hash(bytes) !== METADATA_SHA256) fail('METADATA_INVALID');
  return JSON.parse(bytes.toString('utf8'));
}
export function progress(name, stage, state, elapsedMs = 0, code = null) {
  if (!ARCHIVES.includes(name) || !STAGES.includes(stage) || !['START', 'PASS', 'FAIL'].includes(state) ||
      !Number.isSafeInteger(elapsedMs) || elapsedMs < 0 || elapsedMs > 3_600_000 ||
      (state === 'FAIL' ? !CODES.has(code) : code !== null)) fail('INVALID_ARGUMENTS');
  return { schema: 'project-os-one-archive-step/1', archive: name, stage, state, elapsedMs, code,
    toolchainManifestSha256: METADATA_SHA256, productWindowsQualified: false };
}
export async function runStage(name, stage, milliseconds, action, emit = (r) => {
  process.stdout.write('ONE_WINDOWS_ARCHIVE_STEP ' + JSON.stringify(r) + '\n');
}, parentSignal) {
  const controller = new AbortController();
  const signal = parentSignal ? AbortSignal.any([parentSignal, controller.signal]) : controller.signal;
  const started = performance.now();
  emit(progress(name, stage, 'START'));
  const timer = setTimeout(() => controller.abort(), milliseconds);
  try {
    signal.throwIfAborted();
    const result = await action(signal);
    signal.throwIfAborted();
    emit(progress(name, stage, 'PASS', Math.min(3_600_000, Math.round(performance.now() - started))));
    return result;
  } catch (error) {
    const code = signal.aborted ? 'TIMEOUT' : error instanceof PreparationError ? error.code : 'IO_FAILED';
    emit(progress(name, stage, 'FAIL', Math.min(3_600_000, Math.round(performance.now() - started)), code));
    throw new PreparationError(code);
  } finally { clearTimeout(timer); }
}
async function directory(path) {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) fail('PATH_INVALID');
}
export async function assertDirectories(work) {
  if (!isAbsolute(work)) fail('PATH_INVALID');
  // Reject links/junctions in every ancestor, not only the final directory.
  for (let p = resolve(work); ; p = dirname(p)) {
    await directory(p); if (p === dirname(p)) break;
  }
  for (const name of ['archives', 'unpacked', 'toolchain']) await directory(join(work, name));
}
export async function saveResponse(response, destination, entry, signal) {
  try {
    signal.throwIfAborted();
    if (response.statusCode !== 200) fail('HTTP_STATUS');
    if (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity') fail('HTTP_ENCODING');
    const length = response.headers['content-length'];
    if (length !== undefined && (!/^[0-9]+$/.test(length) || Number(length) !== entry.bytes)) fail('HTTP_LENGTH');
    let count = 0;
    const limiter = new Transform({ transform(chunk, _encoding, callback) {
      count += chunk.length;
      callback(count > entry.bytes ? new PreparationError('SIZE_MISMATCH') : null, count > entry.bytes ? undefined : chunk);
    } });
    // wx prevents reusing/truncating any previous file or symbolic link.
    await pipeline(response, limiter, createWriteStream(destination, { flags: 'wx', mode: 0o600 }), { signal });
    if (count !== entry.bytes) fail('SIZE_MISMATCH');
  } finally { response.destroy(); }
}
export async function download(entry, destination, signal, request = httpsRequest) {
  // request is an internal test seam, not an environment variable or CLI option.
  const expected = `https://static.rust-lang.org/dist/2025-09-18/${entry.name}-1.90.0-x86_64-pc-windows-msvc.tar.xz`;
  if (!ARCHIVES.includes(entry.name) || entry.url !== expected || !Number.isSafeInteger(entry.bytes) ||
      entry.bytes <= 0 || entry.bytes > 100 * 1024 * 1024) fail('METADATA_INVALID');
  try {
    const response = await new Promise((resolveResponse, reject) => {
      const req = request(entry.url, { method: 'GET', signal, agent: false, rejectUnauthorized: true,
        headers: { 'Accept-Encoding': 'identity' } }, resolveResponse);
      req.on('error', reject); req.end();
    });
    await saveResponse(response, destination, entry, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof PreparationError) throw error;
    if (error?.code === 'EEXIST') fail('EXISTING_ARCHIVE');
    if (['EACCES', 'EPERM', 'ENOSPC', 'ENOENT', 'EISDIR', 'EROFS'].includes(error?.code)) fail('IO_FAILED');
    fail('NETWORK_FAILED');
  }
}
export async function verifyArchive(path, entry, signal) {
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.size !== entry.bytes) fail('SIZE_MISMATCH');
  let bytes = 0; const digest = createHash('sha256');
  for await (const chunk of createReadStream(path, { signal })) {
    bytes += chunk.length; if (bytes > entry.bytes) fail('SIZE_MISMATCH'); digest.update(chunk);
  }
  const after = await lstat(path);
  if (bytes !== entry.bytes || before.ino !== after.ino || before.dev !== after.dev ||
      before.size !== after.size || before.mtimeMs !== after.mtimeMs || after.isSymbolicLink()) fail('SIZE_MISMATCH');
  if (digest.digest('hex') !== entry.sha256) fail('HASH_MISMATCH');
}
export async function runTool(executable, args, signal, stdoutLimit = MAX_LIST, launch = spawn) {
  signal.throwIfAborted();
  return new Promise((accept, reject) => {
    let child, terminal = false, problem = null, bytes = 0, errors = 0;
    const chunks = [];
    const closePipes = () => { child.stdout.destroy(); child.stderr.destroy(); };
    function stop(code) {
      problem ??= code;
      // Never search for, reopen or kill a numerical PID. Stop only our live child object.
      // Descendants are NOT claimed to be covered; this helper launches only the system tar.
      if (child && !terminal && child.exitCode === null && child.signalCode === null) {
        try { child.kill('SIGKILL'); } catch { problem = 'TOOL_FAILED'; }
      } else if (child && terminal) {
        // A terminated child can leave inherited pipes open in another process.
        // Close our read ends; never signal that departed child's former PID.
        closePipes();
      }
    }
    const abort = () => stop('TIMEOUT');
    try { child = launch(executable, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch { reject(new PreparationError('TOOL_START_FAILED')); return; }
    child.once('error', () => { problem ??= 'TOOL_START_FAILED'; });
    child.once('exit', () => { terminal = true; if (problem) closePipes(); });
    child.stdout.on('error', () => stop('TOOL_FAILED'));
    child.stderr.on('error', () => stop('TOOL_FAILED'));
    child.stdout.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > stdoutLimit) stop('TOOL_OUTPUT_LIMIT'); else chunks.push(chunk);
    });
    child.stderr.on('data', (chunk) => { errors += chunk.length; if (errors > MAX_STDERR) stop('TOOL_OUTPUT_LIMIT'); });
    child.once('close', (code) => {
      terminal = true; signal.removeEventListener('abort', abort);
      if (signal.aborted) problem ??= 'TIMEOUT';
      if (problem || code !== 0) reject(new PreparationError(problem ?? 'TOOL_FAILED'));
      else accept(Buffer.concat(chunks));
    });
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}
export function validateMembers(bytes, root) {
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_LIST || !/^(rustc|cargo|rust-std)-1\.90\.0-x86_64-pc-windows-msvc$/.test(root)) fail('ARCHIVE_PATH_INVALID');
  let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { fail('ARCHIVE_PATH_INVALID'); }
  const members = text.replaceAll('\r\n', '\n').split('\n');
  if (members.at(-1) === '') members.pop();
  if (!members.length || members.length > MAX_FILES) fail('ARCHIVE_PATH_INVALID');
  for (const raw of members) {
    const name = raw.endsWith('/') ? raw.slice(0, -1) : raw;
    if (!name || name.length > 2048 || /[\x00-\x1f\x7f:\\]/.test(name) ||
        (name !== root && !name.startsWith(root + '/')) ||
        name.split('/').some((part) => ['', '.', '..'].includes(part))) fail('ARCHIVE_PATH_INVALID');
  }
  return members.length;
}
export async function copyComponent(source, destination, signal) {
  let files = 0, bytes = 0, nodes = 0;
  async function walk(src, dst, depth) {
    signal.throwIfAborted();
    if (depth > 32 || ++nodes > MAX_FILES) fail('COPY_LIMIT');
    const info = await lstat(src);
    if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) fail('COPY_LINK_REFUSED');
    if (info.isDirectory()) {
      try { await mkdir(dst); } catch (e) { if (e.code !== 'EEXIST') throw e; }
      await directory(dst);
      const entries = await readdir(src);
      if (entries.length > MAX_FILES) fail('COPY_LIMIT');
      for (const entry of entries.sort()) {
        if (depth === 0 && entry === 'manifest.in') continue;
        await walk(join(src, entry), join(dst, entry), depth + 1);
      }
    } else {
      files += 1; bytes += info.size;
      if (files > MAX_FILES || bytes > MAX_EXPANDED) fail('COPY_LIMIT');
      // No overwrite: a shared destination is reusable only for byte-identical ordinary files.
      let existing;
      try { existing = await lstat(dst); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      if (existing) {
        if (!existing.isFile() || existing.isSymbolicLink() || existing.size !== info.size) fail('COPY_COLLISION');
        async function digestFile(path) {
          const digest = createHash('sha256');
          for await (const chunk of createReadStream(path, { signal })) digest.update(chunk);
          return digest.digest('hex');
        }
        if (await digestFile(src) !== await digestFile(dst)) fail('COPY_COLLISION');
      } else {
        await pipeline(createReadStream(src, { signal }), createWriteStream(dst, { flags: 'wx', mode: 0o600 }), { signal });
      }
    }
    signal.throwIfAborted();
  }
  await walk(source, destination, 0);
  return { files, bytes };
}
export async function prepareEntry(entry, work, tar, emit, ports = {}) {
  // Ports are import-only synthetic-test seams. The CLI cannot override transport, tools or pins.
  const stage = (name, ms, action) => runStage(entry.name, name, ms, action, emit, overall.signal);
  const overall = new AbortController(), timer = setTimeout(() => overall.abort(), 180_000);
  try {
    await stage('PRECHECK', 5000, () => assertDirectories(work));
    const archive = join(work, 'archives', entry.archiveRoot + '.tar.xz');
    const unpacked = join(work, 'unpacked');
    await stage('DOWNLOAD', 120_000, (signal) => (ports.download ?? download)(entry, archive, signal));
    await stage('VERIFY', 30_000, (signal) => verifyArchive(archive, entry, signal));
    const listing = await stage('LIST', 45_000, (signal) => runTool(tar, ['-tf', archive], signal));
    await stage('PATHS', 5000, async () => validateMembers(listing, entry.archiveRoot));
    await stage('EXTRACT', 90_000, (signal) => runTool(tar, ['-xf', archive, '-C', unpacked], signal, MAX_STDERR));
    await stage('COPY', 60_000, (signal) => copyComponent(join(unpacked, entry.archiveRoot, entry.component), join(work, 'toolchain'), signal));
  } finally { clearTimeout(timer); }
}
export async function main(args) {
  try {
    const { name, work } = parseArguments(args);
    if (process.platform !== 'win32' || process.arch !== 'x64') fail('WINDOWS_X64_REQUIRED');
    if (!/^[A-Za-z]:\\[A-Za-z0-9_.\\-]+$/.test(work) || work.split('\\').includes('..')) fail('PATH_INVALID');
    const metadata = parseMetadata(await readFile(join(dirname(fileURLToPath(import.meta.url)), 'windows-toolchain.json')));
    const windows = process.env.SystemRoot;
    if (!windows || !/^[A-Za-z]:\\[A-Za-z0-9_.\\-]+$/.test(windows)) fail('PATH_INVALID');
    await prepareEntry(metadata.archives.find((e) => e.name === name), resolve(work), join(windows, 'System32', 'tar.exe'));
    return 0;
  } catch (error) {
    process.stderr.write('ONE_WINDOWS_ARCHIVE_FAILED:' + (error instanceof PreparationError ? error.code : 'IO_FAILED') + '\n');
    return 1;
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main(process.argv.slice(2));
}
