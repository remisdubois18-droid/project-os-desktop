import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  METADATA_SHA256, ARCHIVES, PreparationError, parseArguments, parseMetadata, progress,
  runStage, saveResponse, download, verifyArchive, runTool, validateMembers, assertDirectories,
  copyComponent, prepareEntry,
} from '../../scripts/one/prepare-archive.mjs';
const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const signal = () => new AbortController().signal;
const archiveRoot = 'rustc-1.90.0-x86_64-pc-windows-msvc';
const content = Buffer.from('synthetic archive bytes\n');
const entry = { name: 'rustc', bytes: content.length, sha256: sha(content), archiveRoot, component: 'rustc',
  url: `https://static.rust-lang.org/dist/2025-09-18/${archiveRoot}.tar.xz` };
const code = (c) => (error) => error instanceof PreparationError && error.code === c;
async function temp(t) {
  const path = await mkdtemp(join(tmpdir(), 'one-archive-'));
  t.after(() => rm(path, { recursive: true, force: true })); return path;
}
function response(data = content, statusCode = 200, headers = {}) {
  const r = Readable.from(Array.isArray(data) ? data : [data]);
  r.statusCode = statusCode; r.headers = headers; return r;
}
async function work(t) {
  const path = await temp(t);
  for (const name of ['archives', 'unpacked', 'toolchain']) await mkdir(join(path, name));
  return path;
}

test('parse: two explicit options, either order', () => {
  assert.deepEqual(parseArguments(['--name', 'rustc', '--work', 'C:\\w']), { name: 'rustc', work: 'C:\\w' });
  assert.equal(parseArguments(['--work', 'C:\\w', '--name', 'cargo']).name, 'cargo');
});
for (const [label, args] of [
  ['duplicate', ['--name', 'rustc', '--name', 'cargo']],
  ['unknown', ['--secret', 'TOKEN-SYNTHETIC', '--work', 'C:\\w']],
  ['missing', ['--name', 'rustc']],
  ['extra', ['--name', 'rustc', '--work', 'C:\\w', '--timeout', '1']],
  ['bad archive', ['--name', '../foo', '--work', 'C:\\w']],
  ['control', ['--name', 'rustc', '--work', 'C:\\w\nSECRET']],
]) test(`parse refuses ${label}`, () => assert.throws(() => parseArguments(args), code('INVALID_ARGUMENTS')));

test('reviewed toolchain pin is exactly the original file', async () => {
  const bytes = await readFile(join(root, 'scripts/one/windows-toolchain.json'));
  assert.equal(sha(bytes), METADATA_SHA256);
  assert.deepEqual(parseMetadata(bytes).archives.map((x) => x.name), ARCHIVES);
});
test('metadata mutation, trailing data or CRLF never changes a trusted source silently', async () => {
  const b = await readFile(join(root, 'scripts/one/windows-toolchain.json'));
  for (const altered of [Buffer.concat([b, Buffer.from(' ')]), Buffer.from(b.toString().replace('https:', 'http:')),
    Buffer.from(b.toString().replaceAll('\n', '\r\n')), Buffer.alloc(40_000)]) {
    assert.throws(() => parseMetadata(altered), code('METADATA_INVALID'));
  }
});
test('closed markers expose neither inputs nor a positive qualification', () => {
  const value = progress('cargo', 'DOWNLOAD', 'FAIL', 21, 'TIMEOUT');
  assert.equal(value.productWindowsQualified, false);
  assert.deepEqual(Object.keys(value), ['schema', 'archive', 'stage', 'state', 'elapsedMs', 'code', 'toolchainManifestSha256', 'productWindowsQualified']);
  assert.throws(() => progress('cargo', 'SECRET', 'PASS'), code('INVALID_ARGUMENTS'));
  assert.throws(() => progress('cargo', 'COPY', 'FAIL', 1, '/private/token'), code('INVALID_ARGUMENTS'));
  assert.throws(() => progress('cargo', 'COPY', 'PASS', 0, 'TIMEOUT'), code('INVALID_ARGUMENTS'));
});
test('stage success gives START/PASS in order', async () => {
  const rows = []; const result = await runStage('cargo', 'VERIFY', 1000, async () => 9, (r) => rows.push(r));
  assert.equal(result, 9); assert.deepEqual(rows.map((r) => r.state), ['START', 'PASS']);
});
test('stage errors are closed, with the exact failing stage', async () => {
  const rows = [];
  await assert.rejects(runStage('cargo', 'COPY', 1000, async () => { throw new Error('secret PATH'); }, (r) => rows.push(r)), code('IO_FAILED'));
  assert.deepEqual(rows.map((r) => [r.stage, r.state]), [['COPY', 'START'], ['COPY', 'FAIL']]);
  assert.doesNotMatch(JSON.stringify(rows), /secret|PATH/);
});
test('operation deadline cancels an active stream rather than waiting for idle time', async () => {
  const rows = [];
  await assert.rejects(runStage('rustc', 'DOWNLOAD', 30, async (s) => {
    while (true) await delay(5, undefined, { signal: s });
  }, (r) => rows.push(r)), code('TIMEOUT'));
  assert.equal(rows.at(-1).code, 'TIMEOUT');
});
test('parent deadline blocks operation before any side effect', async () => {
  const c = new AbortController(); c.abort(); let called = false;
  await assert.rejects(runStage('rustc', 'COPY', 1000, () => { called = true; }, () => {}, c.signal), code('TIMEOUT'));
  assert.equal(called, false);
});
test('workspace directories must be ordinary and precreated', async (t) => {
  const w = await work(t); await assertDirectories(w);
  await assert.rejects(assertDirectories('relative'), code('PATH_INVALID'));
  await rm(join(w, 'archives'), { recursive: true });
  await writeFile(join(w, 'archives'), 'not a directory');
  await assert.rejects(assertDirectories(w), code('PATH_INVALID'));
});
test('workspace ancestor symlink is refused', async (t) => {
  const p = await temp(t), w = await work(t);
  await symlink(w, join(p, 'link'));
  await assert.rejects(assertDirectories(join(p, 'link')), code('PATH_INVALID'));
});
test('200 exact stream writes its bytes once', async (t) => {
  const path = join(await temp(t), 'a');
  await saveResponse(response(content, 200, { 'content-length': String(content.length) }), path, entry, signal());
  assert.deepEqual(await readFile(path), content);
});
for (const status of [301, 302, 307, 308, 404, 500]) test(`HTTP ${status} never follows or stores response`, async (t) => {
  const path = join(await temp(t), 'a');
  await assert.rejects(saveResponse(response(content, status), path, entry, signal()), code('HTTP_STATUS'));
  assert.equal(existsSync(path), false);
});
test('unexpected HTTP content encoding is refused', async (t) => {
  await assert.rejects(saveResponse(response(content, 200, { 'content-encoding': 'gzip' }), join(await temp(t), 'a'), entry, signal()), code('HTTP_ENCODING'));
});
test('invalid advertised length is refused before file creation', async (t) => {
  const path = join(await temp(t), 'a');
  await assert.rejects(saveResponse(response(content, 200, { 'content-length': '1e3' }), path, entry, signal()), code('HTTP_LENGTH'));
  assert.equal(existsSync(path), false);
});
test('excess chunk is not written to the archive', async (t) => {
  const path = join(await temp(t), 'a');
  await assert.rejects(saveResponse(response([content, Buffer.from('TOO MUCH')]), path, entry, signal()), code('SIZE_MISMATCH'));
  assert.ok((await readFile(path)).length <= content.length);
});
test('truncated response cannot reach verification', async (t) => {
  await assert.rejects(saveResponse(response(content.subarray(1)), join(await temp(t), 'a'), entry, signal()), code('SIZE_MISMATCH'));
});
test('previous file is never overwritten', async (t) => {
  const path = join(await temp(t), 'a'); await writeFile(path, 'PRESERVE');
  await assert.rejects(saveResponse(response(), path, entry, signal()));
  assert.equal(await readFile(path, 'utf8'), 'PRESERVE');
});
test('network adapter receives pinned URL and no redirect-following layer', async (t) => {
  let requested, options, calls = 0;
  const request = (url, opts, callback) => {
    calls++; requested = url; options = opts;
    const emitter = new EventEmitter(); emitter.end = () => queueMicrotask(() => callback(response())); return emitter;
  };
  await download(entry, join(await temp(t), 'a'), signal(), request);
  assert.equal(calls, 1); assert.equal(requested, entry.url); assert.equal(options.agent, false);
  assert.equal(options.headers['Accept-Encoding'], 'identity'); assert.equal(options.rejectUnauthorized, true);
});
test('unknown download host rejected before request', async (t) => {
  let calls = 0;
  await assert.rejects(download({ ...entry, url: 'https://evil.invalid/' }, join(await temp(t), 'a'), signal(), () => { calls++; }), code('METADATA_INVALID'));
  assert.equal(calls, 0);
});
test('TLS/network exception does not expose its message', async (t) => {
  const request = () => { const emitter = new EventEmitter(); emitter.end = () => queueMicrotask(() => emitter.emit('error', new Error('secret'))); return emitter; };
  await assert.rejects(download(entry, join(await temp(t), 'a'), signal(), request), code('NETWORK_FAILED'));
});
test('SHA and size are verified from stored bytes', async (t) => {
  const path = join(await temp(t), 'a'); await writeFile(path, content);
  await verifyArchive(path, entry, signal());
  await assert.rejects(verifyArchive(path, { ...entry, sha256: '0'.repeat(64) }, signal()), code('HASH_MISMATCH'));
  await assert.rejects(verifyArchive(path, { ...entry, bytes: 1 }, signal()), code('SIZE_MISMATCH'));
});
test('archive symlink rejected before hashing', async (t) => {
  const p = await temp(t); await writeFile(join(p, 'a'), content); await symlink(join(p, 'a'), join(p, 'b'));
  await assert.rejects(verifyArchive(join(p, 'b'), entry, signal()), code('SIZE_MISMATCH'));
});
test('valid tar members retain directory roots and CRLF compatibility', () => {
  assert.equal(validateMembers(Buffer.from(`${archiveRoot}/\r\n${archiveRoot}/rustc/bin/rustc.exe\r\n`), archiveRoot), 2);
});
for (const [name, member] of [
  ['traversal', `${archiveRoot}/../outside`], ['absolute', '/absolute/path'],
  ['alternate stream', `${archiveRoot}/file:secret`], ['backslash', `${archiveRoot}/file\\evil`],
  ['nul', `${archiveRoot}/a\0b`], ['empty segment', `${archiveRoot}//a`],
  ['wrong prefix', `${archiveRoot}-other/file`], ['dot', `${archiveRoot}/./a`],
]) test(`tar member refuses ${name}`, () => assert.throws(() => validateMembers(Buffer.from(member + '\n'), archiveRoot), code('ARCHIVE_PATH_INVALID')));
test('invalid UTF8 and empty listings refused', () => {
  for (const b of [Buffer.alloc(0), Buffer.from([0xff])]) assert.throws(() => validateMembers(b, archiveRoot), code('ARCHIVE_PATH_INVALID'));
});
test('tool receives argument array without a shell; real subprocess output returned', async () => {
  const b = await runTool(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', 'literal;not-a-command'], signal());
  assert.equal(b.toString(), 'literal;not-a-command');
});
test('missing tool is closed TOOL_START_FAILED', async () => {
  await assert.rejects(runTool('/definitely/missing/tool', [], signal()), code('TOOL_START_FAILED'));
});
test('tool stderr is not reported on a nonzero exit', async () => {
  await assert.rejects(runTool(process.execPath, ['-e', 'process.stderr.write("private token");process.exit(8)'], signal()), code('TOOL_FAILED'));
});
test('actual running tool is stopped on deadline and fully closed', async () => {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 120);
  const started = performance.now();
  try { await assert.rejects(runTool(process.execPath, ['-e', 'setInterval(()=>{},1000)'], c.signal), code('TIMEOUT')); }
  finally { clearTimeout(timer); }
  assert.ok(performance.now() - started < 5000);
});
test('stdout overflow stops real tool', async () => {
  await assert.rejects(runTool(process.execPath, ['-e', 'process.stdout.write("x".repeat(16384));setInterval(()=>{},1000)'], signal(), 32), code('TOOL_OUTPUT_LIMIT'));
});
test('late abort after normal completion never calls child.kill again', async () => {
  let kills = 0;
  const c = new AbortController();
  const launch = () => {
    const child = new EventEmitter(); child.exitCode = null; child.signalCode = null;
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.kill = () => { kills++; };
    queueMicrotask(() => { child.exitCode = 0; child.emit('exit', 0); child.emit('close', 0); }); return child;
  };
  await runTool('synthetic', [], c.signal, 1024, launch); c.abort();
  assert.equal(kills, 0);
});
test('copy preserves bytes, skips manifest.in and accepts only identical collisions', async (t) => {
  const p = await temp(t), src = join(p, 'src'), dst = join(p, 'dst');
  await mkdir(join(src, 'bin'), { recursive: true }); await writeFile(join(src, 'bin', 'rustc.exe'), content);
  await writeFile(join(src, 'manifest.in'), 'internal installer manifest');
  const result = await copyComponent(src, dst, signal());
  assert.equal(result.files, 1); assert.deepEqual(await readFile(join(dst, 'bin', 'rustc.exe')), content);
  assert.equal(existsSync(join(dst, 'manifest.in')), false);
  await copyComponent(src, dst, signal());
  await writeFile(join(dst, 'bin', 'rustc.exe'), Buffer.alloc(content.length));
  await assert.rejects(copyComponent(src, dst, signal()), code('COPY_COLLISION'));
});
test('copy refuses a source link', async (t) => {
  const p = await temp(t); await mkdir(join(p, 'src')); await writeFile(join(p, 'sensitive'), 'PRESERVE');
  await symlink(join(p, 'sensitive'), join(p, 'src', 'link'));
  await assert.rejects(copyComponent(join(p, 'src'), join(p, 'dst'), signal()), code('COPY_LINK_REFUSED'));
});
test('copy cannot overwrite through a destination link', async (t) => {
  const p = await temp(t); await mkdir(join(p, 'src')); await mkdir(join(p, 'dst'));
  await writeFile(join(p, 'src', 'f'), 'abc'); await writeFile(join(p, 'sensitive'), 'xyz');
  await symlink(join(p, 'sensitive'), join(p, 'dst', 'f'));
  await assert.rejects(copyComponent(join(p, 'src'), join(p, 'dst'), signal()), code('COPY_COLLISION'));
  assert.equal(await readFile(join(p, 'sensitive'), 'utf8'), 'xyz');
});
async function fixture(t) {
  const p = await temp(t), w = await work(t), tree = join(p, 'tree');
  await mkdir(join(tree, archiveRoot, 'rustc', 'bin'), { recursive: true });
  await writeFile(join(tree, archiveRoot, 'rustc', 'bin', 'rustc.exe'), 'not an executable: synthetic fixture');
  await writeFile(join(tree, archiveRoot, 'rustc', 'manifest.in'), 'omitted');
  const archive = join(p, 'fixture.tar.xz');
  const tar = spawnSync('tar', ['-cJf', archive, '-C', tree, archiveRoot]);
  assert.equal(tar.status, 0, 'system tar fixture generation failed');
  const bytes = await readFile(archive);
  return { w, entry: { ...entry, bytes: bytes.length, sha256: sha(bytes) }, archive };
}
test('all seven stages execute with real tar list/extract and disk copy', async (t) => {
  const f = await fixture(t), rows = [];
  await prepareEntry(f.entry, f.w, '/usr/bin/tar', (r) => rows.push(r), { download: async (_e, dest) => copyFile(f.archive, dest) });
  assert.equal(rows.length, 14);
  assert.deepEqual(rows.filter((r) => r.state === 'PASS').map((r) => r.stage), ['PRECHECK', 'DOWNLOAD', 'VERIFY', 'LIST', 'PATHS', 'EXTRACT', 'COPY']);
  assert.equal(await readFile(join(f.w, 'toolchain', 'bin', 'rustc.exe'), 'utf8'), 'not an executable: synthetic fixture');
  assert.ok(rows.every((r) => r.productWindowsQualified === false));
});
test('bad hash prevents any tar extraction or destination copy', async (t) => {
  const f = await fixture(t), rows = [];
  await assert.rejects(prepareEntry({ ...f.entry, sha256: '0'.repeat(64) }, f.w, '/usr/bin/tar', (r) => rows.push(r),
    { download: async (_e, dest) => copyFile(f.archive, dest) }), code('HASH_MISMATCH'));
  assert.equal(rows.at(-1).stage, 'VERIFY'); assert.equal(rows.at(-1).state, 'FAIL');
  assert.deepEqual(await readdir(join(f.w, 'unpacked')), []); assert.deepEqual(await readdir(join(f.w, 'toolchain')), []);
});
test('CLI refuses invalid arguments and platform/path before archive work', () => {
  const path = join(root, 'scripts/one/prepare-archive.mjs');
  const invalid = spawnSync(process.execPath, [path, '--SECRET', 'private'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1); assert.equal(invalid.stderr, 'ONE_WINDOWS_ARCHIVE_FAILED:INVALID_ARGUMENTS\n');
  const linux = spawnSync(process.execPath, [path, '--name', 'rustc', '--work', '__relative_path_refused__'], { encoding: 'utf8' });
  assert.equal(linux.status, 1); assert.equal(linux.stderr, 'ONE_WINDOWS_ARCHIVE_FAILED:' + (process.platform === 'win32' && process.arch === 'x64' ? 'PATH_INVALID' : 'WINDOWS_X64_REQUIRED') + '\n');
  assert.equal(linux.stdout, '');
});
test('PowerShell integration keeps all original non-archive checks byte-identical', async () => {
  const after = await readFile(join(root, 'scripts/one/prepare-windows.ps1'), 'utf8');
  // Baseline segments from Git blob a27ed9d853bd220e14a24faf62dd2f62223be999.
  assert.equal(sha(Buffer.from(after.slice(0, after.indexOf('    # The helper')))), '9666e24321fac1456c2f720c48ae03d28e280aacc1f29314b8528fa3f93fc434');
  assert.equal(sha(Buffer.from(after.slice(after.indexOf('\n  $rustc = ')))), 'c0cb3fb41e3b0e2377bc6d05870bbee7691d842beb76653c0ea89a0742033262');
  assert.ok(after.includes("--name $entry.name --work $work"));
  assert.ok(after.includes("if ($LASTEXITCODE -ne 0) { throw 'OFFICIAL_ARCHIVE_PREPARATION_FAILED' }"));
});
test('pre-aborted response does not even create an empty file', async (t) => {
  const path = join(await temp(t), 'a'), c = new AbortController(); c.abort();
  await assert.rejects(saveResponse(response(), path, entry, c.signal));
  await delay(15); assert.equal(existsSync(path), false);
});
test('exited child with an inherited open pipe cannot defeat the operation deadline', async () => {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 120);
  const started = performance.now();
  // The synthetic descendant expires by itself, avoiding any PID-based test cleanup.
  const program = `const {spawn}=require('node:child_process'); const c=spawn(process.execPath,['-e','setTimeout(()=>{},1100)'],{stdio:['ignore',process.stdout,process.stderr]});c.unref();`;
  try { await assert.rejects(runTool(process.execPath, ['-e', program], c.signal), code('TIMEOUT')); }
  finally { clearTimeout(timer); }
  assert.ok(performance.now() - started < 800, 'deadline waited for an inherited pipe');
});
