/** Test-only mapping to a separately prepared official runtime. Never imported by the product. */
import { existsSync, realpathSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { VerifiedOdbRuntime } from '../../../../src/backend/util/odb-isolation';
import { ODB_RUNTIME_SLOTS } from '../../../../src/backend/util/odb-isolation';
import { createOdbReader, writeOdbPrivateConfiguration } from '../../../../src/backend/modules/imports/odb';
import { runExternal } from '../../../../src/backend/util/external-process';

export const preparedRuntime = process.env.PROJECT_OS_ODB_TEST_RUNTIME;
export const realOdbTests = process.platform === 'linux' && !!preparedRuntime;

/** Data-only checks keep the prepared fonts; visual desktop recipes explicitly use host fonts.
 * This option is test-only and does not change the product's runtime verification or mount plan.
 */
export type OdbTestFontProfile = 'data' | 'desktop';
export async function runtimeForTest(configuration: string, fontProfile: OdbTestFontProfile = 'data'): Promise<VerifiedOdbRuntime> {
  if (fontProfile !== 'data' && fontProfile !== 'desktop') throw new Error('Unsupported ODB fixture font profile');
  if (!preparedRuntime || !existsSync(preparedRuntime)) throw new Error('The explicitly selected test runtime is missing');
  const privateFiles = writeOdbPrivateConfiguration(configuration);
  // The public engine configuration has no credential data; install metadata lives in this private runtime.
  for (const name of ['plugins.conf', 'fbintl.conf']) {
    const file = join(preparedRuntime, 'etc/firebird/4.0', name);
    if (existsSync(file)) {
      const target = join(privateFiles.firebirdConfiguration!, name);
      unlinkSync(target);
      writeFileSync(target, readFileSync(file), { mode: 0o400 });
    }
  }
  const mounts = ODB_RUNTIME_SLOTS.map((slot) => {
    let source = privateFiles[slot.slot];
    if (!source) {
      const extracted = join(preparedRuntime, slot.target);
      if (slot.target.startsWith('/system-libs/')) source = '/usr/lib/x86_64-linux-gnu/' + slot.target.slice('/system-libs/'.length);
      else if (slot.slot === 'pythonExecutable') source = '/usr/bin/python3.13';
      else if (slot.slot === 'elfLoader') source = '/usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2';
      else if (slot.slot === 'fonts' && fontProfile === 'desktop') source = slot.target;
      else if (['pythonStdlib', 'javaRuntime', 'javaConfiguration', 'fontConfiguration'].includes(slot.slot)) source = slot.target;
      else source = existsSync(extracted) ? extracted : slot.target;
    }
    return { slot: slot.slot, kind: slot.kind, sourceRealPath: realpathSync(source) };
  });
  return { platform: 'linux', architecture: 'x64', profile: 'debian13-amd64-base25.2-v1',
    bwrapPath: '/usr/bin/bwrap', bwrapVersion: '0.12.0', runtimeFingerprint: '0'.repeat(64), mounts };
}

export function readerForTest() {
  return createOdbReader({ platform: 'linux', architecture: 'x64', runtime: runtimeForTest,
    componentDirectory: resolve('resources/odb'), bridgePath: resolve('scripts/odb/project_os_odb.py'),
    run: async (plan) => {
      const result = await runExternal(plan);
      if (result.code !== 0) console.warn('ODB synthetic fixture process:', result);
      return result;
    } });
}
