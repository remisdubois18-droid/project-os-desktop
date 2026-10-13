/** Entry point for the disposable Windows recipe. Never imported by the application. */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { release } from 'node:os';
import type { App } from 'electron';
import type { BootCode, BootEvidence, BootStage, CaseResult } from './report';

// The parent supplies this fixed entry under input/. No document/argument chooses the evidence destination.
const input = __dirname;
const root = dirname(input);
const work = join(root, 'work');
let app: App | null = null;
let stage: BootStage = 'ENTRY';
let environment: BootEvidence['environment'];
let terminal = false;
function marker(status: BootEvidence['status'], code: BootCode): void {
  const value: BootEvidence = { schemaVersion: 1, qualificationOnly: true, stage, status, code,
    ...(environment ? { environment } : {}) };
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  assert(bytes.byteLength <= 4096);
  writeFileSync(join(work, 'boot.tmp'), bytes, { mode: 0o600 });
  renameSync(join(work, 'boot.tmp'), join(work, 'boot.json'));
}
function enter(next: BootStage): void { stage = next; marker('ENTERED', 'STAGE_ENTERED'); }
function failed(code: BootCode): void {
  if (terminal) return;
  terminal = true;
  try { marker('FAILED', code); } catch { /* Absence remains visible to the parent; no permissive fallback. */ }
  // Do not let Electron display or serialize the exception, its stack, path, or environment.
  if (app) app.exit(3);
  else process.exit(3);
}
process.prependListener('uncaughtException', () => failed('BOOT_UNCAUGHT_EXCEPTION'));
process.prependListener('unhandledRejection', () => failed('BOOT_UNHANDLED_REJECTION'));

async function bootstrap(): Promise<void> {
  enter('ENTRY');
  enter('PLATFORM');
  assert.equal(process.platform, 'win32'); assert.equal(process.arch, 'x64');
  enter('ARGUMENTS');
  const configPath = resolve(process.argv[2] ?? '');
  assert.equal(configPath, join(input, 'config.json'));
  enter('CONFIG_READ');
  const configBytes = readFileSync(configPath); assert(configBytes.byteLength <= 4096);
  enter('CONFIG_SCHEMA');
  const { BOOT_ALLOWED_ENVIRONMENT, bootConfigSchema, caseSchema, missingCase, nativeNotTested,
    qualificationVerdict, reportSchema, REQUIRED_CASES } = await import('./report');
  const config = bootConfigSchema.parse(JSON.parse(configBytes.toString('utf8')));
  enter('RUNTIME_VERSION');
  assert.equal(process.versions.electron, config.electron);
  enter('ENVIRONMENT');
  const names = Object.keys(process.env).map((name) => name.toUpperCase());
  const allowed = new Set<string>(BOOT_ALLOWED_ENVIRONMENT);
  const unexpected = names.filter((name) => !allowed.has(name));
  environment = { unexpectedCount: Math.min(unexpected.length, 1024),
    crashpadPipePresent: names.includes('CHROME_CRASHPAD_PIPE_NAME'), compatLayerPresent: names.includes('__COMPAT_LAYER'),
    ciCredentialNamePresent: names.some((name) => name.startsWith('GITHUB_') || name.startsWith('ACTIONS_') || name === 'GH_TOKEN') };
  marker('ENTERED', 'STAGE_ENTERED');
  // The same thirteen names remain allowed. Runtime flags are diagnostic, never exceptions to this assertion.
  assert.equal(unexpected.length, 0, 'ENVIRONMENT_NOT_CLOSED');
  enter('PROFILE_DIRECTORIES');
  mkdirSync(join(work, 'userData'), { recursive: true });
  mkdirSync(join(work, 'logs'), { recursive: true });
  enter('APP_PATHS');
  app = (require('electron') as typeof import('electron')).app;
  app.setPath('userData', join(work, 'userData'));
  app.setPath('logs', join(work, 'logs'));
  app.on('window-all-closed', () => undefined);
  enter('APP_READY');
  await app.whenReady();
  enter('CASES_IMPORT');
  // Backend/native dependencies now load under the closed fatal envelope, after the preconditions.
  const { runCases } = await import('./cases');
  const cases = new Map<string, CaseResult>();
  for (const c of nativeNotTested()) cases.set(c.id, c);
  const record = (c: CaseResult) => { cases.set(c.id, caseSchema.parse(c)); };
  enter('CASES_RUN');
  try { await runCases(root, input, record); }
  catch {
    if (!cases.has('runtime_probe')) record({ ...missingCase('runtime_probe', 'HARNESS_SETUP_FAILED'), outcome: 'INFRA_ERROR' });
    // Scenario failures remain in the functional report, without emitting any exception content.
  }
  enter('REPORT_WRITE');
  const report = reportSchema.parse({ schemaVersion: 1, qualificationOnly: true, platform: 'win32', arch: 'x64',
    sourceSha: config.sourceSha, lockSha256: config.lockSha256,
    runtime: { electron: process.versions.electron!, chrome: process.versions.chrome!, node: process.versions.node, os: release() },
    cases: REQUIRED_CASES.map((id) => cases.get(id) ?? missingCase(id)) });
  writeFileSync(join(work, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  stage = 'COMPLETE'; marker('COMPLETE', 'BOOT_COMPLETE');
  terminal = true;
  // Bootstrap completion is not OS qualification; native operations remain NOT_TESTED.
  app.exit(qualificationVerdict(report).qualified ? 0 : 2);
}
void bootstrap().catch(() => {
  const codes: Partial<Record<BootStage, BootCode>> = { CONFIG_SCHEMA: 'BOOT_CONFIG_INVALID', RUNTIME_VERSION: 'BOOT_RUNTIME_MISMATCH',
    ENVIRONMENT: 'BOOT_ENVIRONMENT_NOT_CLOSED', REPORT_WRITE: 'BOOT_REPORT_WRITE_FAILED' };
  failed(codes[stage] ?? 'BOOT_STAGE_FAILED');
});
