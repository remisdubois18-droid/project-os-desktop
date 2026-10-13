/** Linux verifies construction/evidence guards only. The OS qualification is a separate Windows-only assertion. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLATFORM_ACTIVATION, windowsChecks } from '../../src/main/extension-host/probe';
import { bootSchema, BOOT_ALLOWED_ENVIRONMENT, type BootEvidence, caseSchema, infraSchema, INFRA_CODES, INFRA_STAGES, missingCase, nativeNotTested, NATIVE_FAILURE_CODES, qualificationVerdict, reportSchema, REQUIRED_CASES, type CaseId, type QualificationReport } from '../fixtures/extensions/windows-qualification/report';

import { standardRecipeSchema } from '../fixtures/windows-qualification/protocol';

const passing = (id: CaseId) => ({ id, outcome: 'PASS' as const, attempted: true, positiveControl: true, code: 'ASSERTIONS_PASSED', durationMs: 1, evidence: {} });
function report(): QualificationReport {
  return { schemaVersion: 1, qualificationOnly: true, platform: 'win32', arch: 'x64', sourceSha: 'a'.repeat(40), lockSha256: 'b'.repeat(64),
    runtime: { electron: '44.7.0', chrome: '148.0.0.0', node: '24.21.0', os: '10.0.20348' },
    cases: REQUIRED_CASES.map((id) => nativeNotTested().find((x) => x.id === id) ?? passing(id)) };
}

describe('WIN-X4 — actual bootstrap bundle under simulated OS/app ports, not Windows execution', () => {
  let bundled: string;
  beforeAll(async () => {
    const result = await build({ entryPoints: ['tests/fixtures/extensions/windows-qualification/main.ts'], bundle: true,
      platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], write: false, logLevel: 'silent' });
    bundled = result.outputFiles[0]!.text;
  });
  async function exercise(options: { argument?: string; config?: unknown; electron?: string; extraEnvironment?: Record<string, string>; setPathFailure?: boolean; fatalEvent?: 'uncaughtException' | 'unhandledRejection' }, check: (boot: BootEvidence, exits: number[]) => void): Promise<void> {
    const dir = mkdtempSync(join(tmpdir(), 'x4-bootstrap-'));
    const input = join(dir, 'input'), work = join(dir, 'work');
    mkdirSync(input); mkdirSync(work);
    const fakeProcess = Object.assign(new EventEmitter(), { platform: 'win32', arch: 'x64',
      argv: ['synthetic-electron', join(input, 'main.cjs'), options.argument ?? join(input, 'config.json')],
      versions: { electron: options.electron ?? '44.7.0', chrome: '148.0.0.0', node: '24.21.0' },
      env: { ...Object.fromEntries(BOOT_ALLOWED_ENVIRONMENT.map((name) => [name, 'SYNTHETIC_ALLOWED_VALUE'])), ...options.extraEnvironment },
      exit: (code: number) => { exits.push(code); } });
    const exits: number[] = [], required: string[] = [];
    const realRequire = createRequire(import.meta.url);
    const fakeApp = { setPath: () => { if (options.setPathFailure) throw new Error('SYNTHETIC_EXCEPTION_SECRET'); }, on: () => undefined,
      whenReady: () => new Promise<void>(() => undefined), exit: fakeProcess.exit };
    writeFileSync(join(input, 'config.json'), JSON.stringify(options.config ?? { schemaVersion: 1, sourceSha: 'a'.repeat(40), lockSha256: 'b'.repeat(64), electron: '44.7.0' }));
    try {
      runInNewContext(bundled, { __dirname: input, __filename: join(input, 'main.cjs'), module: { exports: {} }, exports: {},
        Buffer, process: fakeProcess, setTimeout, clearTimeout, setImmediate, clearImmediate,
        require: (name: string) => { required.push(name); return name === 'electron' ? { app: fakeApp } : realRequire(name); } }, { timeout: 2000 });
      const path = join(work, 'boot.json');
      await expect.poll(() => exits.length > 0 || (existsSync(path) && JSON.parse(readFileSync(path, 'utf8')).stage === 'APP_READY'), { timeout: 3000 }).toBe(true);
      if (options.fatalEvent) fakeProcess.emit(options.fatalEvent, new Error('SYNTHETIC_FATAL_SECRET'));
      const bytes = readFileSync(path, 'utf8');
      expect(Buffer.byteLength(bytes)).toBeLessThanOrEqual(4096);
      expect(bytes).not.toMatch(/SYNTHETIC_|\\synthetic|CHROME_CRASHPAD_PIPE_NAME|GITHUB_TOKEN|stack|message/);
      expect(required).not.toContain('node:sqlite'); // Real backend dependency must not initialize before app readiness.
      check(bootSchema.parse(JSON.parse(bytes)), exits);
    } finally { fakeProcess.removeAllListeners(); rmSync(dir, { recursive: true, force: true }); }
  }
  it('reaches APP_READY with precisely the original thirteen names and without loading the backend', async () => {
    expect(BOOT_ALLOWED_ENVIRONMENT).toHaveLength(13);
    await exercise({}, (boot, exits) => {
      expect(boot.stage).toBe('APP_READY'); expect(boot.status).toBe('ENTERED'); expect(exits).toEqual([]);
      expect(boot.environment).toEqual({ unexpectedCount: 0, crashpadPipePresent: false, compatLayerPresent: false, ciCredentialNamePresent: false });
    });
  });
  it('reports a wrong argument and invalid config before initializing Electron', async () => {
    await exercise({ argument: '/synthetic/incorrect.json' }, (boot, exits) => { expect(boot.stage).toBe('ARGUMENTS'); expect(boot.code).toBe('BOOT_STAGE_FAILED'); expect(exits).toEqual([3]); });
    await exercise({ config: { schemaVersion: 1, password: 'SYNTHETIC_CONFIG_SECRET' } }, (boot, exits) => { expect(boot.stage).toBe('CONFIG_SCHEMA'); expect(boot.code).toBe('BOOT_CONFIG_INVALID'); expect(exits).toEqual([3]); });
  });
  it('fails closed for an Electron version mismatch', async () => {
    await exercise({ electron: '1.2.3' }, (boot, exits) => { expect(boot.stage).toBe('RUNTIME_VERSION'); expect(boot.code).toBe('BOOT_RUNTIME_MISMATCH'); expect(exits).toEqual([3]); });
  });
  it('does not admit runtime-added or CI names, and serializes only constant flags', async () => {
    await exercise({ extraEnvironment: { CHROME_CRASHPAD_PIPE_NAME: 'SYNTHETIC_PIPE_SECRET', __COMPAT_LAYER: 'SYNTHETIC_COMPAT_SECRET', GITHUB_TOKEN: 'SYNTHETIC_CREDENTIAL', UNKNOWN_NAME: 'SYNTHETIC_UNKNOWN' } }, (boot, exits) => {
      expect(boot.stage).toBe('ENVIRONMENT'); expect(boot.code).toBe('BOOT_ENVIRONMENT_NOT_CLOSED'); expect(exits).toEqual([3]);
      expect(boot.environment).toEqual({ unexpectedCount: 4, crashpadPipePresent: true, compatLayerPresent: true, ciCredentialNamePresent: true });
    });
  });
  it('localizes app path initialization failure without publishing exception content', async () => {
    await exercise({ setPathFailure: true }, (boot, exits) => { expect(boot.stage).toBe('APP_PATHS'); expect(boot.code).toBe('BOOT_STAGE_FAILED'); expect(exits).toEqual([3]); });
  });
  it('terminates on either fatal event without publishing its reason', async () => {
    for (const fatalEvent of ['uncaughtException', 'unhandledRejection'] as const) await exercise({ fatalEvent }, (boot, exits) => {
      expect(boot.stage).toBe('APP_READY'); expect(boot.status).toBe('FAILED'); expect(exits).toEqual([3]);
      expect(boot.code).toBe(fatalEvent === 'uncaughtException' ? 'BOOT_UNCAUGHT_EXCEPTION' : 'BOOT_UNHANDLED_REJECTION');
    });
  });
});

describe('WIN-X4 — guards and evidence protocol (not Windows OS proof)', () => {
  it('accepts only bounded closed bootstrap markers, never qualification from bootstrap completion', () => {
    const base = { schemaVersion: 1, qualificationOnly: true, stage: 'ENVIRONMENT', status: 'FAILED', code: 'BOOT_ENVIRONMENT_NOT_CLOSED' };
    expect(bootSchema.parse(base)).toEqual(base);
    const complete = { ...base, stage: 'COMPLETE', status: 'COMPLETE', code: 'BOOT_COMPLETE' };
    expect(bootSchema.safeParse(complete).success).toBe(true); expect(reportSchema.safeParse(complete).success).toBe(false);
    for (const value of [{ ...base, stage: 'UNKNOWN' }, { ...base, status: 'ENTERED' }, { ...base, code: 'BOOT_COMPLETE' },
      { ...complete, stage: 'APP_READY' }, { ...base, stack: 'SYNTHETIC_SECRET' },
      { ...base, environment: { unexpectedCount: 1025, crashpadPipePresent: false, compatLayerPresent: false, ciCredentialNamePresent: false } },
      { ...base, environment: { unexpectedCount: 0, crashpadPipePresent: false, compatLayerPresent: false, ciCredentialNamePresent: false, raw: 'SYNTHETIC_SECRET' } }]) {
      expect(bootSchema.safeParse(value).success).toBe(false);
    }
  });
  it('accepts closed infrastructure diagnostics while keeping them distinct from qualification evidence', () => {
    const base = { schemaVersion: 1, status: 'INFRA_ERROR', nativeOperations: 'NOT_TESTED', stage: 'SOURCE', code: 'PREPARATION_FAILED' };
    for (const stage of INFRA_STAGES) expect(infraSchema.safeParse({ ...base, stage }).success).toBe(true);
    for (const code of INFRA_CODES) expect(infraSchema.safeParse({ ...base, code }).success).toBe(true);
    for (const code of NATIVE_FAILURE_CODES) expect(infraSchema.safeParse({ ...base, stage: 'LAUNCH', code, win32Error: 5 }).success).toBe(true);
    const first = { ...base, stage: 'LAUNCH', code: 'JOB_ASSIGN_FAILED', win32Error: 5, cleanupFailed: true };
    expect(infraSchema.parse(first)).toEqual(first); // A secondary cleanup failure preserves the primary stage/code.
    expect(reportSchema.safeParse(first).success).toBe(false);
    expect(Buffer.byteLength(JSON.stringify(first))).toBeLessThan(4096);
  });
  it('rejects free text, unknown stages and unowned or malformed numeric errors', () => {
    const base = { schemaVersion: 1, status: 'INFRA_ERROR', nativeOperations: 'NOT_TESTED', stage: 'LAUNCH', code: 'JOB_ASSIGN_FAILED' };
    for (const field of ['message', 'stack', 'environment', 'password', 'path', 'invocationInfo', 'exception']) {
      expect(infraSchema.safeParse({ ...base, [field]: 'SYNTHETIC_SECRET_DO_NOT_EMIT' }).success).toBe(false);
    }
    for (const stage of ['launch', 'UNKNOWN', 'C:\\synthetic\\profile']) expect(infraSchema.safeParse({ ...base, stage }).success).toBe(false);
    for (const code of ['unknown', 'SYNTHETIC_SECRET_DO_NOT_EMIT']) expect(infraSchema.safeParse({ ...base, code }).success).toBe(false);
    for (const win32Error of [-1, 1.5, 2147483648, '5', NaN, Infinity]) expect(infraSchema.safeParse({ ...base, win32Error }).success).toBe(false);
    expect(infraSchema.safeParse({ ...base, stage: 'ACCOUNT', win32Error: 5 }).success).toBe(false);
    expect(infraSchema.safeParse({ ...base, code: 'PREPARATION_FAILED', win32Error: 5 }).success).toBe(false);
    expect(infraSchema.safeParse({ ...base, cleanupFailed: 'false' }).success).toBe(false);
  });
  it('never qualifies when all functional cases pass but native calls are unattempted', () => {
    const r = report(); expect(reportSchema.safeParse(r).success).toBe(true);
    const verdict = qualificationVerdict(r); expect(verdict.qualified).toBe(false);
    expect(verdict.cases.filter((c) => c.outcome === 'NOT_TESTED')).toHaveLength(10);
    expect(nativeNotTested().every((c) => !c.attempted && !c.positiveControl)).toBe(true);
  });
  it('rejects a fabricated native PASS while native instrumentation is not implemented', () => {
    const r = report(); r.cases = r.cases.map((c) => c.id === 'native_network' ? passing(c.id) : c);
    expect(reportSchema.safeParse(r).success).toBe(false);
  });
  it('rejects PASS without an attempted call or a successful positive control', () => {
    expect(caseSchema.safeParse({ ...passing('worker_files'), attempted: false }).success).toBe(false);
    expect(caseSchema.safeParse({ ...passing('broker_network'), positiveControl: false }).success).toBe(false);
    expect(caseSchema.parse(missingCase('runtime_probe')).outcome).toBe('NOT_TESTED');
  });
  it('marks missing cases untested and rejects duplicate case evidence', () => {
    const r = report(); r.cases = r.cases.filter((c) => c.id !== 'revocation_replay');
    expect(qualificationVerdict(r).cases.find((c) => c.id === 'revocation_replay')).toEqual(missingCase('revocation_replay'));
    r.cases.push(r.cases[0]!); expect(reportSchema.safeParse(r).success).toBe(false);
  });
  it('refuses raw stack, environment, paths, tokens and extra evidence fields', () => {
    for (const field of ['stack', 'environment', 'path', 'token']) expect(reportSchema.safeParse({ ...report(), [field]: 'synthetic value' }).success).toBe(false);
    expect(caseSchema.safeParse({ ...passing('chosen_file'), evidence: { secret: 'synthetic value' } }).success).toBe(false);
    expect(caseSchema.safeParse({ ...passing('chosen_file'), code: 'Error: C:\\synthetic\\secret' }).success).toBe(false);
  });
  it('keeps the unmodified production Windows gate closed and rejects incomplete metrics', () => {
    expect(PLATFORM_ACTIVATION.win32!.active).toBe(false);
    expect(windowsChecks(undefined).every((x) => x.ok)).toBe(false);
    expect(windowsChecks({ sandboxed: true, integrityLevel: 'medium' }).every((x) => x.ok)).toBe(false);
    // This is a protocol unit test with synthetic metrics, not a claim about the operating system.
    expect(windowsChecks({ sandboxed: true, integrityLevel: 'low' }).every((x) => x.ok)).toBe(true);
  });
  it('constructs the real backend/host/probe/broker bundle with no fake host or injected probe', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'x4-build-'));
    try {
      const result = await build({ entryPoints: ['tests/fixtures/extensions/windows-qualification/main.ts'], bundle: true,
        platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], outfile: join(dir, 'main.cjs'), metafile: true, logLevel: 'silent' });
      const inputs = Object.keys(result.metafile!.inputs);
      for (const path of ['src/backend/app/backend-app.ts', 'src/backend/modules/extensions/broker.ts', 'src/main/extension-host/host.ts', 'src/main/extension-host/probe.ts', 'src/main/extension-host/sandbox-page.ts']) expect(inputs).toContain(path);
      expect(inputs.some((p) => p.includes('fake-host'))).toBe(false);
      expect(readFileSync('tests/fixtures/extensions/windows-qualification/qualification-host.ts', 'utf8')).not.toMatch(/probe\s*:/);
      expect(readFileSync(join(dir, 'main.cjs')).byteLength).toBeGreaterThan(10_000);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('uses only manual CI, one bounded job, a closed child environment and read-only observation', () => {
    const workflow = readFileSync('.github/workflows/qualification-extensions-windows.yml', 'utf8');
    expect(workflow).toContain('workflow_dispatch:'); expect(workflow).toContain('timeout-minutes: 30');
    expect(workflow).not.toMatch(/^\s+(push|pull_request|schedule|workflow_run|matrix):/m);
    expect(workflow).not.toMatch(/continue-on-error|secrets\.|id-token|contents:\s*write/);
    expect(workflow).toContain('persist-credentials: false'); expect(workflow).toContain('contents: read');
    expect(workflow).toMatch(/cost_authorized:\s*\n(?:[^\n]*\n){0,3}\s*default: false/);
    expect(workflow).toContain('inputs.cost_authorized && inputs.source_sha == github.sha');
    const script = readFileSync('scripts/windows/standard-recipe.psm1', 'utf8');
    expect(readFileSync('scripts/windows/qualify-extensions.ps1', 'utf8')).toContain('Invoke-StandardRecipe -Recipe Extensions');
    expect(script).toContain('Dictionary[string,string]'); expect(script).toContain('900000');
    expect(script).not.toMatch(/Get-ChildItem\s+Env:|GetEnvironmentVariables\(|no-sandbox|SeDebugPrivilege|VirtualAllocEx|WriteProcessMemory|CreateRemoteThread/);
    const observer = readFileSync('tests/fixtures/extensions/windows-qualification/native/inspect-token.ps1', 'utf8');
    expect(observer).toContain('OpenProcess(0x1400,false,pid)');
    expect(observer).not.toMatch(/WriteProcessMemory|VirtualAllocEx|CreateRemoteThread|AdjustTokenPrivileges|SetProcessMitigationPolicy/);
  });
});

it.skipIf(process.platform !== 'win32' || !process.env.POS_WIN_X4_REPORT_PATH)('WIN-X4 — real Windows report must qualify every required operation (NOT_TESTED blocks)', () => {
  const path = process.env.POS_WIN_X4_REPORT_PATH;
  expect(path, 'Run scripts/windows/qualify-extensions.ps1; no fabricated or absent report can qualify Windows.').toBeTruthy();
  const bytes = readFileSync(resolve(path!)); expect(bytes.byteLength).toBeLessThanOrEqual(131072);
  const parsed = reportSchema.parse(JSON.parse(bytes.toString('utf8')));
  expect(parsed.sourceSha).toBe(execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
  expect(parsed.lockSha256).toBe(createHash('sha256').update(readFileSync('package-lock.json')).digest('hex'));
  expect(parsed.runtime.electron).toBe((JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: { electron: string } }).devDependencies.electron);
  const receiptBytes = readFileSync(join(dirname(resolve(path!)), 'standard-recipe.json')); expect(receiptBytes.byteLength).toBeLessThanOrEqual(16384);
  const standard = standardRecipeSchema.parse(JSON.parse(receiptBytes.toString('utf8')));
  expect(standard.sourceSha).toBe(parsed.sourceSha); expect(standard.lockSha256).toBe(parsed.lockSha256);
  expect(standard.recipe).toBe('Extensions'); expect(standard.status).toBe('OBSERVED');
  expect(standard.identity).toEqual({ pidMatchesLaunched: true, parentCreationTimeCompared: false });
  expect(standard.launchedPid).toBe(parsed.cases.find(c => c.id === 'account_standard')?.evidence.pid);
  expect(standard.jobClosed && standard.cleanupSucceeded && standard.accountRemoved && standard.recipeRootRemoved).toBe(true);
  expect(standard.timedOut).toBe(false);
  const result = qualificationVerdict(parsed);
  expect(result.cases.filter((c) => c.outcome !== 'PASS').map((c) => `${c.id}:${c.outcome}:${c.code}`)).toEqual([]);
  expect(result.qualified).toBe(true);
});
