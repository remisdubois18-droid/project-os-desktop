/** Construction and protocol only on Linux. No synthetic token is an operating-system qualification. */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runExternal } from '../../src/backend/util/external-process';
import { observeToken } from '../fixtures/windows-qualification/observe-token';
import { standardRecipeSchema, type NativeToken } from '../fixtures/windows-qualification/protocol';
vi.mock('../../src/backend/util/external-process', () => ({ runExternal: vi.fn() }));
const token: NativeToken = { pid: 1234, created: '123456789', token: 'a:b', integrity: 8192, restricted: false, elevated: false,
  admin: false, inJob: true, appContainer: false, restrictedSids: 0, dynamicCode: 0, signaturePolicy: 0, childPolicy: 0, cfg: 0 };
const receipt = () => ({ protocol: 'project-os-standard-recipe/1', qualificationOnly: true, recipe: 'Extensions',
  sourceSha: 'a'.repeat(40), lockSha256: 'b'.repeat(64), runtimeSha256: 'c'.repeat(64),
  observedPreparerAdmin: true, provisionedAccountAdministrator: false, launchedPid: 1234, observedChildToken: token,
  identity: { pidMatchesLaunched: true, parentCreationTimeCompared: false }, childExitCode: 2, timedOut: false, jobClosed: true,
  cleanupSucceeded: true, recipeRootRemoved: true, accountRemoved: true, status: 'OBSERVED' });

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.mocked(runExternal).mockReset(); });

describe('standard Windows recipe — closed protocol, not a Windows execution', () => {
  it('distinguishes the administrator preparer, provisioned standard account and observed child token', () => {
    expect(standardRecipeSchema.parse(receipt())).toEqual(receipt());
    const absent = { ...receipt(), observedChildToken: null, identity: { pidMatchesLaunched: false, parentCreationTimeCompared: false }, status: 'INCOMPLETE' };
    expect(standardRecipeSchema.parse(absent)).toEqual(absent);
    expect(standardRecipeSchema.safeParse({ ...absent, status: 'OBSERVED' }).success).toBe(false);
    expect(standardRecipeSchema.safeParse({ ...receipt(), observedPreparerAdmin: false }).success).toBe(false);
    expect(standardRecipeSchema.safeParse({ ...receipt(), provisionedAccountAdministrator: true }).success).toBe(false);
  });
  it('refuses PID substitution, imaginary parent creation-time comparison and standard-account claims without matching observations', () => {
    for (const change of [{ pid: 5678 }, { admin: true }, { elevated: true }, { integrity: 12288 }, { inJob: false }]) {
      expect(standardRecipeSchema.safeParse({ ...receipt(), observedChildToken: { ...token, ...change } }).success).toBe(false);
    }
    expect(standardRecipeSchema.safeParse({ ...receipt(), identity: { pidMatchesLaunched: false, parentCreationTimeCompared: false } }).success).toBe(false);
    expect(standardRecipeSchema.safeParse({ ...receipt(), identity: { pidMatchesLaunched: true, parentCreationTimeCompared: true } }).success).toBe(false);
    expect(standardRecipeSchema.safeParse({ ...receipt(), identity: { pidMatchesLaunched: true, parentCreationTimeCompared: false, parentCreated: '123456789' } }).success).toBe(false);
  });
  it('rejects freely supplied commands, credentials, raw errors and extra observation fields', () => {
    for (const key of ['password', 'environment', 'args', 'executable', 'path', 'stack', 'exception']) {
      expect(standardRecipeSchema.safeParse({ ...receipt(), [key]: 'SYNTHETIC_DO_NOT_PUBLISH' }).success).toBe(false);
    }
    expect(standardRecipeSchema.safeParse({ ...receipt(), observedChildToken: { ...token, credential: 'SYNTHETIC_DO_NOT_PUBLISH' } }).success).toBe(false);
    expect(standardRecipeSchema.safeParse({ ...receipt(), recipe: 'CustomCommand' }).success).toBe(false);
  });
  it('retains an actual observation separately from failed cleanup or child execution', () => {
    const failed = { ...receipt(), childExitCode: 3, timedOut: true, cleanupSucceeded: false, accountRemoved: false, recipeRootRemoved: false };
    expect(standardRecipeSchema.parse(failed)).toEqual(failed); // OBSERVED describes only the token, never complete qualification.
  });
  it('delegates native observation through the unchanged bounded external-process runner and fixed script', async () => {
    vi.stubEnv('SystemRoot', 'C:\\Windows'); vi.stubEnv('TEMP', 'C:\\synthetic\\temp'); vi.stubEnv('TMP', 'C:\\synthetic\\temp');
    vi.mocked(runExternal).mockResolvedValue({ code: 0, stdout: JSON.stringify(token), stderr: '', timedOut: false, outputExceeded: false });
    expect(await observeToken('C:\\synthetic\\input', 1234)).toEqual(token);
    expect(vi.mocked(runExternal)).toHaveBeenCalledOnce();
    const request = vi.mocked(runExternal).mock.calls[0]![0];
    expect(request.executable.replaceAll('\\', '/')).toBe('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe');
    expect(request.args).toEqual(['-NoLogo', '-NoProfile', '-NonInteractive', '-File', expect.stringMatching(/inspect-token\.ps1$/), '-TargetPid', '1234']);
    expect(request.timeoutMs).toBe(12_000); expect(request.maxStdoutBytes).toBe(16_384); expect(request.maxStderrBytes).toBe(1024);
    expect(Object.keys(request.env!)).toEqual(['SystemRoot', 'WINDIR', 'TEMP', 'TMP']);
  });
  it('rejects a failed, truncated or substituted observation instead of inventing a standard token', async () => {
    vi.stubEnv('SystemRoot', 'C:\\Windows');
    const good = { code: 0, stdout: JSON.stringify(token), stderr: '', timedOut: false, outputExceeded: false };
    for (const value of [{ ...good, code: 2 }, { ...good, timedOut: true }, { ...good, outputExceeded: true },
      { ...good, stdout: JSON.stringify({ ...token, pid: 5678 }) }, { ...good, stdout: JSON.stringify({ ...token, stack: 'SYNTHETIC_SECRET' }) }]) {
      vi.mocked(runExternal).mockResolvedValue(value);
      await expect(observeToken('C:\\synthetic\\input', 1234)).rejects.toThrow();
    }
  });
  it('keeps one native launcher, rejects disconnected recipes before provisioning and preserves nominal Job flags', () => {
    const module = readFileSync('scripts/windows/standard-recipe.psm1', 'utf8');
    const facade = readFileSync('scripts/windows/qualify-extensions.ps1', 'utf8');
    expect(facade).not.toMatch(/DllImport|CreateProcessWithLogonW|New-LocalUser/);
    expect(facade).toContain('Invoke-StandardRecipe -Recipe Extensions');
    expect(module.match(/public static class X4DisposableProcess/g)).toHaveLength(1);
    expect(module).toContain("if ($Recipe -cne 'Extensions') { throw 'STANDARD_RECIPE_NOT_CONNECTED' }");
    expect(module.indexOf('STANDARD_RECIPE_NOT_CONNECTED')).toBeLessThan(module.indexOf('Add-Type -TypeDefinition'));
    expect(module).toContain('limits.basic.flags=0x2000; // KILL_ON_JOB_CLOSE only');
    expect(module).not.toMatch(/JobObjectBasicUIRestrictions|VirtualAllocEx|WriteProcessMemory|CreateRemoteThread|SeDebugPrivilege/);
    expect(module).toContain('Export-ModuleMember -Function Invoke-StandardRecipe');
  });
});
