'use strict';
// Parent-side diagnostic only. A runtime starting is never OS isolation qualification.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { TextDecoder } = require('node:util');
const MAX = 4096;
const stableVersion = (v) => typeof v === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v);
const uint = (v) => Number.isSafeInteger(v) && v >= 0 && v <= 0xffffffff;
function demand(condition) { if (!condition) throw new Error('STARTUP_CONTRACT_INVALID'); }
function keys(value, expected) {
  demand(value !== null && typeof value === 'object' && !Array.isArray(value));
  const actual = Object.keys(value);
  demand(actual.length === expected.length && expected.every((key) => Object.hasOwn(value, key)));
}
function parseLaunch(value) {
  keys(value, ['schema','kind','sourceSha','runtimeSha256','expectedVersion','pid','exitCode','timedOut','jobClosed']);
  demand(value.schema === 'project-os-startup-launch/1' && ['Node','Electron'].includes(value.kind));
  demand(typeof value.sourceSha === 'string' && /^[a-f0-9]{40}$/.test(value.sourceSha));
  demand(typeof value.runtimeSha256 === 'string' && /^[a-f0-9]{64}$/.test(value.runtimeSha256));
  demand(stableVersion(value.expectedVersion) && uint(value.pid) && value.pid > 0 && uint(value.exitCode));
  demand(typeof value.timedOut === 'boolean' && typeof value.jobClosed === 'boolean');
  return value;
}
function parseMarker(value) {
  keys(value, ['schema','kind','pid','platform','arch','stage','status','code','node','electron','unexpectedEnvironmentCount','productWindowsQualified']);
  demand(value.schema === 'project-os-runtime-startup/1' && ['Node','Electron'].includes(value.kind));
  demand(uint(value.pid) && value.pid > 0 && ['win32','other'].includes(value.platform) && ['x64','other'].includes(value.arch));
  demand(['ENTRY','PLATFORM','RUNTIME','ENVIRONMENT','ELECTRON_IMPORT','APP_READY','COMPLETE'].includes(value.stage));
  demand(['ENTERED','FAILED','PASSED'].includes(value.status) && value.productWindowsQualified === false);
  demand(value.node === null || stableVersion(value.node)); demand(value.electron === null || stableVersion(value.electron));
  demand(value.unexpectedEnvironmentCount === null || (Number.isInteger(value.unexpectedEnvironmentCount) && value.unexpectedEnvironmentCount >= 0 && value.unexpectedEnvironmentCount <= 1024));
  if (value.kind === 'Node') demand(!['ELECTRON_IMPORT','APP_READY'].includes(value.stage));
  if (value.status === 'ENTERED') demand(value.code === 'STAGE_ENTERED' && value.stage !== 'COMPLETE');
  if (value.status === 'PASSED') {
    demand(value.stage === 'COMPLETE' && value.code === 'STARTUP_COMPLETE');
    demand(value.platform === 'win32' && value.arch === 'x64' && value.node !== null && value.unexpectedEnvironmentCount === 0);
    demand(value.kind === 'Node' ? value.electron === null : value.electron !== null);
  }
  if (value.status === 'FAILED') {
    const at = { PLATFORM_REQUIRED:'PLATFORM', UNEXPECTED_RUNTIME:'RUNTIME', ENVIRONMENT_NOT_CLOSED:'ENVIRONMENT', STARTUP_TIMEOUT:'APP_READY' };
    demand(Object.hasOwn(at,value.code) || ['UNCAUGHT','UNHANDLED','STAGE_FAILED'].includes(value.code));
    if (Object.hasOwn(at,value.code)) demand(value.stage === at[value.code]);
    if (value.code === 'ENVIRONMENT_NOT_CLOSED') demand(value.unexpectedEnvironmentCount > 0);
    if (value.code === 'PLATFORM_REQUIRED') demand(value.platform !== 'win32' || value.arch !== 'x64');
    if (value.code === 'UNEXPECTED_RUNTIME') demand(value.node === null || (value.kind === 'Node' ? value.electron !== null : value.electron === null));
  }
  return value;
}
function readMarker(file) {
  let first;
  try { first = fs.lstatSync(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  demand(first.isFile() && !first.isSymbolicLink() && first.nlink === 1 && first.size <= MAX);
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  try {
    const before = fs.fstatSync(descriptor);
    demand(before.isFile() && before.nlink === 1 && before.size <= MAX && before.ino === first.ino && before.dev === first.dev);
    const buffer = Buffer.alloc(MAX + 1); let length = 0, count;
    while (length < buffer.length && (count = fs.readSync(descriptor, buffer, length, buffer.length - length, null)) > 0) length += count;
    const after = fs.fstatSync(descriptor), current = fs.lstatSync(file);
    demand(length <= MAX && length === before.size && after.size === before.size && after.mtimeMs === before.mtimeMs && after.ctimeMs === before.ctimeMs);
    demand(current.isFile() && !current.isSymbolicLink() && current.nlink === 1 && current.ino === before.ino && current.dev === before.dev && current.size === after.size && current.mtimeMs === after.mtimeMs && current.ctimeMs === after.ctimeMs);
    const text = new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(buffer.subarray(0,length));
    const value = JSON.parse(text);
    // The probe emits canonical one-line JSON. This also refuses duplicate keys/alternative encodings.
    demand(text === JSON.stringify(value) + '\n');
    return parseMarker(value);
  } finally { fs.closeSync(descriptor); }
}
function inspect(work, rawLaunch) {
  const launch = parseLaunch(rawLaunch);
  let marker = null, problem = null;
  try { marker = readMarker(path.join(work,'startup-' + launch.kind.toLowerCase() + '.json')); }
  catch { problem = 'INVALID_MARKER'; }
  if (!problem && !marker) problem = 'NO_MARKER';
  if (!problem && (marker.kind !== launch.kind || marker.pid !== launch.pid)) problem = 'IDENTITY_MISMATCH';
  if (!problem && (launch.kind === 'Node' ? marker.node : marker.electron) !== launch.expectedVersion) problem = 'VERSION_MISMATCH';
  if (!problem && !launch.jobClosed) problem = 'JOB_NOT_CLOSED';
  if (!problem && launch.timedOut) problem = 'TIMED_OUT';
  if (!problem && launch.exitCode !== 0) problem = 'NONZERO_EXIT';
  if (!problem && marker.status !== 'PASSED') problem = 'STARTUP_INCOMPLETE';
  return { schema:'project-os-startup-diagnostic/1', sourceSha:launch.sourceSha, kind:launch.kind,
    runtimeSha256:launch.runtimeSha256, expectedVersion:launch.expectedVersion, launchedPid:launch.pid,
    exitCode:launch.exitCode, timedOut:launch.timedOut, jobClosed:launch.jobClosed,
    marker, status:problem ? 'FAILED' : 'STARTED_UNQUALIFIED', reason:problem || 'STARTED_ONLY',
    standardAccountQualified:false, productWindowsQualified:false };
}
async function main() {
  if (process.argv.length !== 3 || !process.argv[2] || process.argv[2].startsWith('-')) throw new Error();
  let length = 0; const chunks = [];
  for await (const chunk of process.stdin) { length += chunk.length; if (length > MAX) throw new Error(); chunks.push(chunk); }
  const text = new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(Buffer.concat(chunks));
  const result = inspect(process.argv[2], JSON.parse(text));
  const json = JSON.stringify(result);
  if (Buffer.byteLength(json) > MAX) throw new Error();
  const digest = crypto.createHash('sha256').update(json).digest('hex');
  process.stdout.write('WIN_X4_STARTUP sha256=' + digest + ' ' + json + '\n');
  process.exitCode = result.status === 'STARTED_UNQUALIFIED' ? 0 : 2;
}
module.exports = { parseLaunch, parseMarker, readMarker, inspect };
if (require.main === module) {
  const timeout = setTimeout(() => { process.stderr.write('WIN_X4_STARTUP_COLLECTION_FAILED\n'); process.exit(3); }, 5000);
  void main().catch(() => { process.stderr.write('WIN_X4_STARTUP_COLLECTION_FAILED\n'); process.exitCode = 3; process.stdin.destroy(); }).finally(() => clearTimeout(timeout));
}
