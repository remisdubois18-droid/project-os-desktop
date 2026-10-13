/** Entry point for the disposable Windows recipe. Never imported by the application. */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { release } from 'node:os';
import { app } from 'electron';
import { z } from 'zod';
import { runCases } from './cases';
import { caseSchema, missingCase, nativeNotTested, qualificationVerdict, reportSchema, REQUIRED_CASES, type CaseResult } from './report';

const configSchema = z.object({ schemaVersion: z.literal(1), sourceSha: z.string().regex(/^[a-f0-9]{40}$/),
  lockSha256: z.string().regex(/^[a-f0-9]{64}$/), electron: z.string().regex(/^\d+\.\d+\.\d+$/) }).strict();
const configPath = resolve(process.argv[2] ?? '');
assert.equal(process.platform, 'win32'); assert.equal(process.arch, 'x64');
assert.equal(configPath, join(dirname(configPath), 'config.json'));
const input = dirname(configPath); const root = dirname(input); const work = join(root, 'work');
const configBytes = readFileSync(configPath); assert(configBytes.byteLength <= 4096);
const config = configSchema.parse(JSON.parse(configBytes.toString('utf8')));
assert.equal(process.versions.electron, config.electron);
const allowedEnvironment = new Set(['SYSTEMROOT', 'WINDIR', 'SYSTEMDRIVE', 'COMSPEC', 'PATH', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'USERNAME', 'USERDOMAIN', 'PATHEXT']);
// No environment value is printed, including on failure.
assert(Object.keys(process.env).every((name) => allowedEnvironment.has(name.toUpperCase())), 'ENVIRONMENT_NOT_CLOSED');
mkdirSync(join(work, 'userData'), { recursive: true });
mkdirSync(join(work, 'logs'), { recursive: true });
app.setPath('userData', join(work, 'userData'));
app.setPath('logs', join(work, 'logs'));
app.on('window-all-closed', () => undefined);
const cases = new Map<string, CaseResult>();
for (const c of nativeNotTested()) cases.set(c.id, c);
const record = (c: CaseResult) => { cases.set(c.id, caseSchema.parse(c)); };
app.whenReady().then(async () => {
  try { await runCases(root, input, record); }
  catch {
    if (!cases.has('runtime_probe')) record({ ...missingCase('runtime_probe', 'HARNESS_SETUP_FAILED'), outcome: 'INFRA_ERROR' });
    // No stack, path, token or data is emitted; remaining unvisited cases stay NOT_TESTED.
  }
  finally {
    const report = reportSchema.parse({ schemaVersion: 1, qualificationOnly: true, platform: 'win32', arch: 'x64',
      sourceSha: config.sourceSha, lockSha256: config.lockSha256,
      runtime: { electron: process.versions.electron!, chrome: process.versions.chrome!, node: process.versions.node, os: release() },
      cases: REQUIRED_CASES.map((id) => cases.get(id) ?? missingCase(id)) });
    writeFileSync(join(work, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    // This restricted implementation necessarily exits nonzero: native renderer operations remain NOT_TESTED.
    app.exit(qualificationVerdict(report).qualified ? 0 : 2);
  }
}).catch(() => { app.exit(3); });
