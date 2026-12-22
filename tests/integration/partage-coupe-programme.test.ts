/**
 * Le vrai programme des dossiers partagés, lancé à part. Un appel au disque qui ne revient pas est joué en gelant le programme (`SIGSTOP`) :
 * comme sur un serveur muet, il ne répond plus et l'ordre de s'arrêter ne le finit pas.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
  it('petit fichier entier : posé, relu, remplacé seulement s’il est resté tel qu’il a été vu', async () => {
    const path = join(partage(), 'cle.json');
    const pose = (content: string, over: string | null) => dossiers.ask('A', partage(), 'writeSmallFile', { folder: partage(), path, content, over });
    const lit = async (max = 1_024) => {
      const lu = await dossiers.ask('A', partage(), 'readSmallFile', { path, max });
      return lu instanceof Uint8Array ? Buffer.from(lu).toString('utf8') : lu;
    };
    const empreinte = (texte: string) => createHash('sha256').update(texte).digest('hex');
    expect(await lit()).toBeNull();
    expect(await pose('un « é »', null)).toBe('written');
    expect(await lit()).toBe('un « é »');
    expect(await lit(3)).toBe('unfit');
    expect(await pose('deux', null)).toBe('changed');
    expect(await pose('deux', empreinte('autre'))).toBe('changed');
    expect(await lit()).toBe('un « é »');
    expect(await pose('deux', empreinte('un « é »'))).toBe('written');
    expect(await lit()).toBe('deux');
    expect(readdirSync(join(partage(), '.project-os'))).toEqual([]);
    rmSync(path);
    expect(await pose('trois', empreinte('deux'))).toBe('changed');
    writeFileSync(join(racine, 'ailleurs'), 'à quelqu’un');
    symlinkSync(join(racine, 'ailleurs'), path);
    expect(await lit()).toBe('unfit');
    expect(await pose('trois', null)).toBe('changed');
    expect(readFileSync(join(racine, 'ailleurs'), 'utf8')).toBe('à quelqu’un');
    symlinkSync(racine, join(partage(), 'detour'));
    expect(await dossiers.ask('A', partage(), 'readSmallFile', { path: join(partage(), 'detour', 'ailleurs'), max: 1_024 })).toBe('notAFolder');
  });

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
