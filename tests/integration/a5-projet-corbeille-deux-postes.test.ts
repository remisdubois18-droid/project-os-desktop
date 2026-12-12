/**
 * A5, étape 3 — projet supprimé et fichier du projet (UC-42) : un projet supprimé ne se donne pas par fichier, un fichier
 * ne porte pas de date de suppression, et un projet supprimé ne se dépose pas dans le dossier partagé. (Les essais à deux
 * postes et un point ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HOSTILE_CANARY, forge as forgeFile, hostileKit, setCell, table, type Kit, type TestEnv as KitEnv } from './f1a-montage';
import { depositKit, type DepositKit } from './f2-montage';

describe('A5 : fichier du projet (F1A, F2) — un projet supprimé ne se donne pas, un fichier ne porte pas de date de suppression', () => {
  let kit: Kit;
  let env: KitEnv;
  let good: Buffer;
  beforeAll(async () => {
    kit = await hostileKit();
    ({ env, good } = kit);
  }, 180_000);
  afterAll(() => env?.cleanup());

  it('un fichier bien formé qui porte deleted_at sur le projet est refusé (hostile) : rien d’écrit chez le receveur', async () => {
    const forged = forgeFile(good, (body) => setCell(table(body, 'projects'), 0, 'deleted_at', '2026-10-01T10:00:00.000Z'));
    await kit.refused(kit.put(forged), 'hostile');
    void HOSTILE_CANARY;
  });

  it('le fichier intact reste accepté (contrôle positif)', async () => {
    const r = await kit.inspectOk(kit.goodPath);
    expect(r.canApply).toBe(true);
  });
});

describe('A5 : dépôt dans le dossier partagé (F2)', () => {
  let kit: DepositKit;
  afterEach(() => kit?.env.cleanup());

  it('un projet supprimé ne se dépose pas ni ne se fabrique : phrase claire, rien d’écrit ; restauré, il se dépose', async () => {
    kit = await depositKit();
    const call = (m: string, p?: unknown): Promise<any> => (kit.paul.app.call as (m: string, p?: unknown) => Promise<any>).call(kit.paul.app, m, p);
    const id = kit.seed.projectId;
    const state = (await call('projects.get', { id })).project;
    const del = await call('projects.delete', { id, rev: state.rev });
    const before = kit.state();
    await expect(kit.deposit()).rejects.toMatchObject({ message: expect.stringContaining('Ce projet est supprimé') });
    await expect(call('projectfile.build', { projectId: id, filePath: join(kit.env.root, 'refuse.posprojet'), plain: true })).rejects.toMatchObject({ message: expect.stringContaining('Ce projet est supprimé') });
    expect(kit.state()).toBe(before);
    await call('projects.restore', { id, rev: del.rev });
    const ok = await kit.deposit();
    expect(ok.unchanged).toBe(false);
  });
});
