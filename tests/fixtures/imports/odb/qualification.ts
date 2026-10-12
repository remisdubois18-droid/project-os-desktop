/** Qualification-only bridge injection; absent from shipped resources and product API. */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOdbIsolationPlan } from '../../../../src/backend/util/odb-isolation';
import { runExternal } from '../../../../src/backend/util/external-process';
import { runtimeForTest } from './runtime';

export const productionLimits = readFileSync('scripts/odb/project_os_odb.py', 'utf8').split('MAX_OUTPUT =')[0]!;
export async function confinedWitness(code: string, source = readFileSync('resources/odb/probes/hsqldb.odb'), timeoutMs?: number) {
  const root = mkdtempSync(join(tmpdir(), 'odb-qualification-'));
  try {
    const input = join(root, 'input'), work = join(root, 'work');
    mkdirSync(input, { mode: 0o700 }); mkdirSync(work, { mode: 0o700 });
    const sourcePath = join(input, 'source.odb'), requestPath = join(input, 'request.json'), bridgePath = join(input, 'bridge.py');
    writeFileSync(sourcePath, source, { mode: 0o400 });
    writeFileSync(requestPath, '{}', { mode: 0o400 });
    writeFileSync(bridgePath, code, { mode: 0o400 });
    writeFileSync(join(work, 'result.json'), '', { mode: 0o600 });
    const runtime = await runtimeForTest(join(root, 'config'));
    const plan = buildOdbIsolationPlan({ operation: 'probe', runtime, sourcePath, requestPath, bridgePath, workDirectory: work });
    const result = await runExternal(timeoutMs === undefined ? plan : { ...plan, timeoutMs });
    const output = readFileSync(join(work, 'result.json'));
    await new Promise((done) => setTimeout(done, 200));
    const stableOutput = readFileSync(join(work, 'result.json')).equals(output);
    return { ...result, output, stableOutput, hostFiles: readdirSync(work) };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
