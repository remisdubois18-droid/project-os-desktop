/** Read-only native observation through the existing external-process runner. Test fixtures only. */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { runExternal } from '../../../src/backend/util/external-process';
import { tokenSchema, type NativeToken } from './protocol';

export async function observeToken(input: string, pid: number): Promise<NativeToken> {
  const systemRoot = process.env.SystemRoot;
  assert(systemRoot && /^[a-zA-Z]:\\/.test(systemRoot));
  const r = await runExternal({ executable: join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-File', join(input, 'inspect-token.ps1'), '-TargetPid', String(pid)],
    env: { SystemRoot: systemRoot, WINDIR: systemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP },
    timeoutMs: 12_000, maxStdoutBytes: 16_384, maxStderrBytes: 1024 });
  assert.equal(r.code, 0); assert(!r.timedOut && !r.outputExceeded);
  const result = tokenSchema.parse(JSON.parse(r.stdout.replace(/^\uFEFF/, '')));
  assert.equal(result.pid, pid);
  return result;
}
