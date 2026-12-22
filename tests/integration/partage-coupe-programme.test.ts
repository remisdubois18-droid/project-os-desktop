/**
 * Le vrai programme des dossiers partagés, lancé à part. Un appel au disque qui ne revient pas est joué en gelant le programme (`SIGSTOP`) :
 * comme sur un serveur muet, il ne répond plus et l'ordre de s'arrêter ne le finit pas.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { programLauncher } from '../../src/backend/shared/runner';
import { childProcessHost, registerNodeProcessHost, type NodeChild } from '../../src/backend/util/node-process';

const rules = { ...SHARED_FOLDER_RULES };
const lances: NodeChild[] = [];
let racine: string;
let dossiers: SharedFolders;

beforeAll(async () => {
  racine = mkdtempSync(join(tmpdir(), 'pos-programme-'));
  mkdirSync(join(racine, 'partage'));
  const programme = join(racine, 'shared-program.cjs');
  await build({ entryPoints: ['src/backend/shared/program.ts'], outfile: programme, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error' });
  registerNodeProcessHost({
    fork: (...a) => {
      const child = childProcessHost.fork(...a);
      lances.push(child);
      return child;
    },
  });
  dossiers = new SharedFolders(programLauncher(programme));
});
afterEach(() => void Object.assign(SHARED_FOLDER_RULES, rules));
afterAll(() => {
  dossiers.stopAll();
  registerNodeProcessHost(null);
  for (const c of lances) {
    try {
      process.kill(c.pid!, 'SIGKILL');
    } catch {
      /* déjà fini */
    }
  }
  rmSync(racine, { recursive: true, force: true });
});

const partage = () => join(racine, 'partage');
const depose = (nom: string, source: string) => dossiers.ask('A', partage(), 'depositNew', { source, dir: partage(), name: nom, mode: 0o640, create: false });

describe('programme à part', () => {
  it('dates, grands nombres et refus du système traversent intacts', async () => {
    const source = join(racine, 'source.bin');
    writeFileSync(source, 'bonjour');
    expect(await depose('a.bin', source)).toBe('written');
    expect(await depose('a.bin', source)).toBe('taken');
    expect(readFileSync(join(partage(), 'a.bin'), 'utf8')).toBe('bonjour');
    const lu = await dossiers.ask('A', partage(), 'content', { root: partage(), name: 'a.bin' });
    expect(lu).toMatchObject({ size: 7, mtime: expect.any(Date) });
    const reserve = await dossiers.ask('A', partage(), 'reserved', { folder: racine });
    expect(reserve).toEqual({ kind: 'absent' });
    await expect(dossiers.ask('A', partage(), 'realPaths', { paths: [join(partage(), 'absent')] })).rejects.toMatchObject({ code: 'ENOENT' });
    expect(lances).toHaveLength(1);
  });

  it.skipIf(process.platform === 'win32')('programme figé : réponse au terme du silence, relève pendant que l’ancien ne finit pas, reste retiré', async () => {
    Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
    const source = join(racine, 'gros.bin');
    writeFileSync(source, Buffer.alloc(8_000_000, 1));
    const fige = lances.at(-1)!;
    process.kill(fige.pid!, 'SIGSTOP');
    const debut = Date.now();
    expect(await dossiers.run('A', partage(), 'content', { root: partage(), name: 'a.bin' }, { silenceMs: 300 })).toEqual({ silent: 'noAnswer' });
    expect(Date.now() - debut).toBeLessThan(1_000);
    expect(await depose('gros.bin', source)).toBe('written');
    expect(readFileSync(join(partage(), 'gros.bin')).length).toBe(8_000_000);
    expect(lances).toHaveLength(2);
    expect(() => process.kill(fige.pid!, 0)).not.toThrow(); // toujours là, sans gêner
    const fini = new Promise((done) => fige.on('exit', done));
    process.kill(fige.pid!, 'SIGCONT');
    await fini;
  });
});
