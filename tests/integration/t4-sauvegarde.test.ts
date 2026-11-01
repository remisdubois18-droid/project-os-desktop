/**
 * T4a, étape 1 (e) : l'archive d'une carte dans la sauvegarde, la restauration (et la restauration comme copie), le fichier du projet
 * (F1A : un projet donné garde ses archives ; un fichier fabriqué à la main avec une ligne d'archive forgée est refusé **en entier**),
 * et le projet supprimé puis restauré (A5). Modèles : `tl1-securite-sauvegarde`, `f1a-montage`, `f1a-identifiants-forges`.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { HOSTILE_CANARY, cell, forge, hostileKit, poste, setCell, sha, seedTableauLibre, sql, table, testEnv, type Kit, type TestEnv } from './f1a-montage';

let env: TestEnv | undefined;
let kit: Kit | undefined;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = undefined;
  kit = undefined;
});

const PW = 'mot-de-passe-de-test';
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const ARCH = (a: BackendApp) => JSON.stringify(sql(a, 'SELECT * FROM board_archived_cards ORDER BY item_id'));
const archived = async (a: BackendApp, projectId: string) => (await call(a, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards.map((c: { itemId: string }) => c.itemId);

async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const second = await call(a, 'items.create', { projectId: board.projectId, typeKey: 'carte', title: 'Seconde carte' });
  await call(a, 'board.archiveCards', { projectId: board.projectId, viewKey: 'kanban', itemIds: [board.cardId, second.id] });
  return { ...board, secondId: second.id as string };
}

describe('sauvegarde et restauration', () => {
  it('chiffrée, sur une nouvelle installation : la table de l’archive est identique ; la restauration comme copie aussi ; l’archive se lit', async () => {
    env = testEnv();
    const app1 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste1') });
    await app1.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Espace à sauvegarder' });
    const board = await populate(app1);
    const before = ARCH(app1);
    expect(JSON.parse(before)).toHaveLength(2);
    const archive = join(env.root, 'archive.posbackup');
    await app1.call('backup.create', { destination: archive, password: PW });
    app1.dispose();

    const app2 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste2'), defaultUserName: 'Dominique' });
    expect(await app2.call('backup.inspect', { path: archive, password: PW })).toMatchObject({ valid: true, migrationsToApply: [] });
    const target = join(env.root, 'restauration', 'espace');
    await app2.call('backup.restore', { path: archive, directory: target, password: PW });
    await app2.call('workspace.open', { directory: target });
    expect(ARCH(app2)).toBe(before);
    expect((await archived(app2, board.projectId)).sort()).toEqual([board.cardId, board.secondId].sort());
    // Restaurée, la carte revient sur le tableau restauré.
    await call(app2, 'board.restoreCards', { projectId: board.projectId, viewKey: 'kanban', cards: [{ itemId: board.cardId, columnId: null }] });
    expect(await archived(app2, board.projectId)).toEqual([board.secondId]);

    const copie = join(env.root, 'copies', 'c1');
    const res = await app2.call('backup.restore', { path: archive, directory: copie, copy: {}, password: PW });
    await app2.call('workspace.open', { directory: res.directory });
    expect(ARCH(app2)).toBe(before);
  }, 120_000);
});

describe('fichier du projet (F1A) et projet supprimé (A5)', () => {
  it('un projet donné garde ses archives : le fichier les contient, le receveur les retrouve ; une ligne d’archive forgée refuse le fichier entier', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await populate(a);
    const out = join(kit.env.root, 'recus', 'tableau.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const { readFileSync } = await import('node:fs');
    const good = readFileSync(out);
    const goodTable = table(JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8')), 'board_archived_cards');
    expect(goodTable.rows).toHaveLength(2);
    // Receveur : la ligne arrive, sous la carte reçue.
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect((await archived(b, board.projectId)).sort()).toEqual([board.cardId, board.secondId].sort());
    // Fichier forgé : une ligne dont la carte est celle d'un autre projet du receveur, ou n'est pas un identifiant, ou dont le projet est un autre.
    const withRow = (mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, 'board_archived_cards'))));
    await kit.refused(withRow((t) => setCell(t, 0, 'item_id', kit!.bOther.itemId)), 'hostile');
    for (const bad of ['../x', '..\\x', '', 'pas-un-uuid', HOSTILE_CANARY, '__proto__']) await kit.refused(withRow((t) => setCell(t, 0, 'item_id', bad)), 'hostile');
    await kit.refused(withRow((t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    await kit.refused(withRow((t) => setCell(t, 0, 'item_id', '01A18835-C0B0-719E-BCF3-2EB595A1F1F1')), 'hostile');
    // Une carte absente du fichier (identifiant bien formé, inconnu) : refusée aussi.
    await kit.refused(withRow((t) => setCell(t, 0, 'item_id', '0198a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b')), 'hostile');
    expect(cell(goodTable, 0, 'project_id')).toBe(board.projectId);
    void sha;
  }, 180_000);

  it('projet supprimé puis restauré (A5) : les archives sont intactes ; la carte reste archivée', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Paul');
    const board = await populate(app);
    const before = ARCH(app);
    const p = (await call(app, 'projects.get', { id: board.projectId })).project;
    const del = await call(app, 'projects.delete', { id: p.id, rev: p.rev });
    expect(ARCH(app)).toBe(before);
    await call(app, 'projects.restore', { id: p.id, rev: del.rev });
    expect(ARCH(app)).toBe(before);
    expect((await archived(app, board.projectId)).sort()).toEqual([board.cardId, board.secondId].sort());
    mkdirSync(env.root, { recursive: true });
  }, 120_000);
});
