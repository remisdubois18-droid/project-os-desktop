'use strict';
// Disposable recipe only. No renderer, network call, business module or token attestation.
const fs = require('node:fs');
const path = require('node:path');
const kind = process.argv[2];
if (process.argv.length !== 3 || !['Node', 'Electron'].includes(kind)) {
  process.stderr.write('WIN_X4_STARTUP_ARGUMENTS_INVALID\n');
  process.exit(3);
}
const work = path.join(path.dirname(__dirname), 'work');
const stem = 'startup-' + kind.toLowerCase();
const destination = path.join(work, stem + '.json');
const temporary = path.join(work, stem + '.tmp');
const version = (v) => typeof v === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v) ? v : null;
const value = { schema: 'project-os-runtime-startup/1', kind, pid: process.pid,
  platform: process.platform === 'win32' ? 'win32' : 'other', arch: process.arch === 'x64' ? 'x64' : 'other',
  stage: 'ENTRY', status: 'ENTERED', code: 'STAGE_ENTERED',
  node: version(process.versions.node), electron: version(process.versions.electron),
  unexpectedEnvironmentCount: null, productWindowsQualified: false };
let app = null, terminal = false, started = false, timer = null;
function marker() {
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  if (bytes.length > 4096) throw new Error('STARTUP_SIZE_INVALID');
  if (!started) {
    fs.writeFileSync(destination, bytes, { flag: 'wx', mode: 0o600 });
    started = true;
  } else {
    fs.writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, destination);
  }
}
function enter(stage) { value.stage = stage; marker(); }
function stop(exitCode) {
  if (timer) clearTimeout(timer);
  if (app) app.exit(exitCode); else process.exit(exitCode);
}
function fail(code) {
  if (terminal) return;
  terminal = true; value.status = 'FAILED'; value.code = code;
  // If the first exclusive write failed, never overwrite a pre-existing receipt.
  if (started) { try { marker(); } catch { /* Missing/old receipt cannot pass parent checks. */ } }
  stop(3);
}
process.prependListener('uncaughtException', () => fail('UNCAUGHT'));
process.prependListener('unhandledRejection', () => fail('UNHANDLED'));
async function start() {
  marker();
  enter('PLATFORM');
  if (value.platform !== 'win32' || value.arch !== 'x64') return fail('PLATFORM_REQUIRED');
  enter('RUNTIME');
  if (!value.node || (kind === 'Node' ? value.electron !== null : value.electron === null)) return fail('UNEXPECTED_RUNTIME');
  enter('ENVIRONMENT');
  // Same thirteen names as the existing closed recipe; no runtime-added exceptions.
  const allowed = new Set(['APPDATA','COMSPEC','LOCALAPPDATA','PATH','PATHEXT','SYSTEMDRIVE','SYSTEMROOT',
    'TEMP','TMP','USERDOMAIN','USERNAME','USERPROFILE','WINDIR']);
  value.unexpectedEnvironmentCount = Math.min(Object.keys(process.env).filter((name) => !allowed.has(name.toUpperCase())).length, 1024);
  marker();
  if (value.unexpectedEnvironmentCount !== 0) return fail('ENVIRONMENT_NOT_CLOSED');
  if (kind === 'Electron') {
    enter('ELECTRON_IMPORT');
    const candidate = require('electron').app;
    if (!candidate || !['exit','setPath','whenReady'].every((name) => typeof candidate[name] === 'function')) throw new Error('APP_API_INVALID');
    app = candidate;
    const userData = path.join(work, stem + '-userData'), logs = path.join(work, stem + '-logs');
    fs.mkdirSync(userData, { recursive: true }); fs.mkdirSync(logs, { recursive: true });
    app.setPath('userData', userData); app.setPath('logs', logs);
    enter('APP_READY');
    timer = setTimeout(() => fail('STARTUP_TIMEOUT'), 10000);
    await app.whenReady();
    if (terminal) return;
  }
  value.stage = 'COMPLETE'; value.status = 'PASSED'; value.code = 'STARTUP_COMPLETE'; marker();
  terminal = true; stop(0);
}
void start().catch(() => fail('STAGE_FAILED'));
