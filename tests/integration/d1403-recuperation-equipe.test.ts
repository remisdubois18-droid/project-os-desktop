/** D-1403 : un Espace de travail d'équipe récupéré ne fait plus partie de l'équipe, qui n'en reçoit rien ; ses données se lisent toutes. */
import { closeSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ana, env, equipeAssemblee, projetPartage, tour } from '../helpers/equipe-assemblee';
import { openWorkspaceDb } from '../helpers/backend';

equipeAssemblee();

it('l’espace récupéré quitte l’équipe : rien n’y est perdu, et rien n’en part vers les collègues', async () => {
  const { bo, projet } = await projetPartage();
  await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
  await tour(bo, ana, bo);
  const fiches = await ana.fiches(projet);
  bo.app.dispose();
  const db = openWorkspaceDb(bo.espace, join(env.root, bo.nom), { readOnly: true });
  const root = db.get<{ rootpage: number }>("SELECT rootpage FROM sqlite_master WHERE name = 'team_rows'")!.rootpage;
  db.close();
  const fd = openSync(join(bo.espace, 'workspace.sqlite'), 'r+');
  writeSync(fd, Buffer.alloc(200, 0xa5), 0, 200, (root - 1) * 4096 + 500);
  closeSync(fd);

  const app = env.makeApp({ secrets: bo.coffre, settingsDir: join(env.root, bo.nom), defaultUserName: bo.nom });
  const result = await app.call('backup.salvage', { path: bo.espace, directory: join(env.root, 'rendu') });
  expect(result).toMatchObject({ team: true, lost: { count: 0 }, others: [], unplaced: 0 });
  await app.call('workspace.open', { directory: result.directory });
  expect((await app.call('team.overview')).kind).toBe('none');
  expect((await app.call('items.list', { projectId: projet } as never) as unknown as { title: string }[]).map((x) => x.title).sort()).toEqual(fiches);
  // Il s'y écrit encore, seul ; l'équipe n'en voit rien.
  await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Seul' });
  expect((await app.call('backup.auditIntegrity')).ok).toBe(true);
  await tour(ana);
  expect(await ana.fiches(projet)).toEqual(fiches);
});
