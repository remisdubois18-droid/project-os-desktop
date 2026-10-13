/** Linux verifies construction/evidence guards only. The OS qualification is a separate Windows-only assertion. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { PLATFORM_ACTIVATION, windowsChecks } from '../../src/main/extension-host/probe';
import { caseSchema, infraSchema, INFRA_CODES, INFRA_STAGES, missingCase, nativeNotTested, NATIVE_FAILURE_CODES, qualificationVerdict, reportSchema, REQUIRED_CASES, type CaseId, type QualificationReport } from '../fixtures/extensions/windows-qualification/report';

const passing = (id: CaseId) => ({ id, outcome: 'PASS' as const, attempted: true, positiveControl: true, code: 'ASSERTIONS_PASSED', durationMs: 1, evidence: {} });
function report(): QualificationReport {
  return { schemaVersion: 1, qualificationOnly: true, platform: 'win32', arch: 'x64', sourceSha: 'a'.repeat(40), lockSha256: 'b'.repeat(64),
    runtime: { electron: '44.7.0', chrome: '148.0.0.0', node: '24.21.0', os: '10.0.20348' },
    cases: REQUIRED_CASES.map((id) => nativeNotTested().find((x) => x.id === id) ?? passing(id)) };
}

describe('WIN-X4 — guards and evidence protocol (not Windows OS proof)', () => {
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
    const script = readFileSync('scripts/windows/qualify-extensions.ps1', 'utf8');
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
  const result = qualificationVerdict(parsed);
  expect(result.cases.filter((c) => c.outcome !== 'PASS').map((c) => `${c.id}:${c.outcome}:${c.code}`)).toEqual([]);
  expect(result.qualified).toBe(true);
});
