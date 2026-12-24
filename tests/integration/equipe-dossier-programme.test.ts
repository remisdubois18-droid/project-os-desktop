/** Dossier d'équipe avec le vrai programme à part (D-534), puis avec ce programme gelé, comme sur un serveur qui ne répond plus. */
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { SharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { programLauncher } from '../../src/backend/shared/runner';
import { childProcessHost, registerNodeProcessHost, type NodeChild } from '../../src/backend/util/node-process';
import { DossierEquipe, jamais, lots, textes } from '../helpers/equipe-dossier';

const rules = { ...SHARED_FOLDER_RULES };
const lances: NodeChild[] = [];
const equipe = new DossierEquipe();
let dossiers: SharedFolders;

beforeAll(async () => {
  const programme = join(equipe.racine, 'shared-program.cjs');
  await build({ entryPoints: ['src/backend/shared/program.ts'], outfile: programme, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error' });
  registerNodeProcessHost({
    fork: (...a) => {
      const child = childProcessHost.fork(...a);
      lances.push(child);
      return child;
    },
  });
  dossiers = new SharedFolders(programLauncher(programme));
  await dossiers.ask('E', equipe.partage, 'openTeamFolder', { folder: equipe.partage, create: equipe.teamId });
});
afterAll(() => {
  Object.assign(SHARED_FOLDER_RULES, rules);
  dossiers.stopAll();
  registerNodeProcessHost(null);
  for (const c of lances) {
    try {
      process.kill(c.pid!, 'SIGKILL');
    } catch {
      /* déjà fini */
    }
  }
  equipe.retire();
});

it('dépôt, lecture, contenus et ménage passent par le programme à part', async () => {
  const [a, b] = [equipe.poste(undefined, dossiers), equipe.poste(undefined, dossiers)];
  const envoyes = lots(1, 40, 'a', 20_000);
  await a.transport.append('admins', 1, envoyes.slice(0, 20), jamais);
  await a.transport.append('admins', 21, envoyes.slice(20), jamais);
  expect(await b.transport.heads(jamais)).toMatchObject([{ scope: 'admins', deviceId: a.deviceId, first: 1, seq: 40 }]);
  expect(textes(await b.transport.read({ scope: 'admins', deviceId: a.deviceId, from: 1, to: 40 }, jamais))).toEqual(textes(envoyes));
  const contenu = { scope: 'admins', kind: 'file', name: 'c1' } as const;
  await a.transport.putBlob(contenu, Buffer.alloc(3_000_000, 7), jamais);
  expect(Buffer.from((await b.transport.getBlob(contenu, jamais))!).equals(Buffer.alloc(3_000_000, 7))).toBe(true);
  await b.transport.acknowledge({ admins: { [a.deviceId]: 40 } }, jamais);
  expect(await a.transport.signs(jamais)).toMatchObject([{ deviceId: b.deviceId, received: { admins: { [a.deviceId]: 40 } } }]);
  await a.transport.retire('admins', 20, jamais);
  await expect(b.transport.read({ scope: 'admins', deviceId: a.deviceId, from: 1, to: 40 }, jamais)).rejects.toMatchObject({ reason: 'retired' });
  await a.transport.removeBlob(contenu, jamais);
  expect(await b.transport.getBlob(contenu, jamais)).toBeNull();
});

// Windows ne gèle pas un programme par un signal.
it.skipIf(process.platform === 'win32')('programme gelé : « injoignable », puis les échanges reprennent', async () => {
  Object.assign(SHARED_FOLDER_RULES, { gestureMs: 400, chunkMs: 400, unreachableForMs: 50 });
  const a = equipe.poste(undefined, dossiers);
  process.kill(lances.at(-1)!.pid!, 'SIGSTOP');
  await expect(a.transport.heads(jamais)).rejects.toMatchObject({ reason: 'away', why: 'noAnswer' });
  Object.assign(SHARED_FOLDER_RULES, rules, { unreachableForMs: 50 });
  await expect.poll(() => a.transport.append('team', 1, lots(1, 1), jamais).then(() => 'fait', () => 'attend'), { timeout: 15_000 }).toBe('fait');
});
