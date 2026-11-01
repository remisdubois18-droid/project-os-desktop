/**
 * T4b, étape 5 : l'archive d'une colonne dans la sauvegarde, la restauration, le fichier du projet (F1A : un projet donné garde ses
 * colonnes archivées ; un fichier fabriqué à la main avec une ligne d'archive de colonne forgée est refusé **en entier**), le projet
 * supprimé puis restauré (A5) et — le point précis de la fiche — **un retrait rejoué d'un poste ancien (D-87) sur une colonne
 * archivée ou choisie ne laisse aucune ligne qui pend** : le fichier que le projet fabrique ensuite est accepté par le receveur.
 * Modèle : `t4-sauvegarde`. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { HOSTILE_CANARY, forge, hostileKit, poste, seedTableauLibre, setCell, sql, table, testEnv, type Kit, type TestEnv } from './f1a-montage';
import { replayAsOldPost } from './t4-poste-ancien';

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
const COLS = (a: BackendApp) => JSON.stringify(sql(a, 'SELECT * FROM board_archived_columns ORDER BY column_id'));
const archivedColumns = async (a: BackendApp, projectId: string) => (await call(a, 'board.getArchive', { projectId, viewKey: 'kanban' })).columns.map((c: { columnId: string }) => c.columnId);

/** Tableau libre à deux colonnes de plus ; la dernière est archivée. */
async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const more = (await call(a, 'board.createColumns', { projectId: board.projectId, viewKey: 'kanban', columns: [{ label: 'En cours', rank: 'W' }, { label: 'Fait', rank: 'X' }] })).columns as { id: string; label: string }[];
  const doing = more.find((c) => c.label === 'En cours')!;
  const done = more.find((c) => c.label === 'Fait')!;
  await call(a, 'board.archiveColumn', { projectId: board.projectId, viewKey: 'kanban', id: done.id });
  return { ...board, doingId: doing.id, doneId: done.id };
}

describe('sauvegarde et restauration', () => {
  it('chiffrée, sur une nouvelle installation : la table des colonnes archivées est identique ; la restauration comme copie aussi ; la colonne se restaure', async () => {
    env = testEnv();
    const app1 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste1') });
    await app1.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Espace à sauvegarder' });
    const board = await populate(app1);
    const before = COLS(app1);
    expect(JSON.parse(before)).toHaveLength(1);
    const archive = join(env.root, 'archive.posbackup');
    await app1.call('backup.create', { destination: archive, password: PW });
    app1.dispose();

    const app2 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste2'), defaultUserName: 'Dominique' });
    expect(await app2.call('backup.inspect', { path: archive, password: PW })).toMatchObject({ valid: true, migrationsToApply: [] });
    const target = join(env.root, 'restauration', 'espace');
    await app2.call('backup.restore', { path: archive, directory: target, password: PW });
    await app2.call('workspace.open', { directory: target });
    expect(COLS(app2)).toBe(before);
    expect(await archivedColumns(app2, board.projectId)).toEqual([board.doneId]);
    await call(app2, 'board.restoreColumn', { projectId: board.projectId, viewKey: 'kanban', id: board.doneId });
    expect(await archivedColumns(app2, board.projectId)).toEqual([]);

    const copie = join(env.root, 'copies', 'c1');
    const res = await app2.call('backup.restore', { path: archive, directory: copie, copy: {}, password: PW });
    await app2.call('workspace.open', { directory: res.directory });
    expect(COLS(app2)).toBe(before);
  }, 120_000);
});

describe('fichier du projet (F1A) et projet supprimé (A5)', () => {
  it('un projet donné garde sa colonne archivée ; une ligne forgée (autre projet, identifiant hostile, colonne absente du fichier) refuse le fichier entier', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await populate(a);
    const out = join(kit.env.root, 'recus', 'tableau.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const goodTable = table(JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8')), 'board_archived_columns');
    expect(goodTable.rows).toHaveLength(1);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(await archivedColumns(b, board.projectId)).toEqual([board.doneId]);
    const withRow = (mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, 'board_archived_columns'))));
    for (const bad of ['../x', '..\\x', '', 'pas-un-uuid', HOSTILE_CANARY, '__proto__']) await kit.refused(withRow((t) => setCell(t, 0, 'column_id', bad)), 'hostile');
    await kit.refused(withRow((t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    await kit.refused(withRow((t) => setCell(t, 0, 'column_id', '0198a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b')), 'hostile');
  }, 180_000);

  it('un retrait rejoué d’un poste ancien sur la colonne archivée : aucune ligne qui pend, le fichier que le projet fabrique ensuite est accepté par le receveur', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await populate(a);
    await replayAsOldPost(a, 'board.removeColumn', { projectId: board.projectId, viewKey: 'kanban', id: board.doneId, destinationId: board.doingId, cardIds: [] });
    expect(JSON.parse(COLS(a))).toEqual([]);
    expect(sql(a, 'SELECT id FROM board_columns WHERE id = ?', board.doneId)).toEqual([]);
    const out = join(kit.env.root, 'recus', 'apres-retrait.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(await archivedColumns(b, board.projectId)).toEqual([]);
  }, 180_000);

  it('projet supprimé puis restauré (A5) : la colonne reste archivée', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Paul');
    const board = await populate(app);
    const before = COLS(app);
    const p = (await call(app, 'projects.get', { id: board.projectId })).project;
    const del = await call(app, 'projects.delete', { id: p.id, rev: p.rev });
    expect(COLS(app)).toBe(before);
    await call(app, 'projects.restore', { id: p.id, rev: del.rev });
    expect(COLS(app)).toBe(before);
    expect(await archivedColumns(app, board.projectId)).toEqual([board.doneId]);
  }, 120_000);
});

describe('colonne des cartes nouvelles (T4b, étape 7) : sauvegarde et fichier du projet', () => {
  const INTAKE = (a: BackendApp) => JSON.stringify(sql(a, 'SELECT * FROM board_intake ORDER BY project_id'));
  const intakeOf = async (a: BackendApp, projectId: string) => (await call(a, 'board.getArchive', { projectId, viewKey: 'kanban' })).intakeColumnId as string | null;
  async function withIntake(a: BackendApp) {
    const board = await populate(a);
    await call(a, 'board.setIntakeColumn', { projectId: board.projectId, viewKey: 'kanban', columnId: board.doingId, previousId: board.columnId, cardIds: [] });
    return board;
  }

  it('sauvegarde chiffrée puis restauration, et restauration comme copie : la table du réglage est identique', async () => {
    env = testEnv();
    const app1 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste1') });
    await app1.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Espace à sauvegarder' });
    const board = await withIntake(app1);
    const before = INTAKE(app1);
    expect(JSON.parse(before)).toHaveLength(1);
    const archive = join(env.root, 'archive.posbackup');
    await app1.call('backup.create', { destination: archive, password: PW });
    app1.dispose();
    const app2 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste2'), defaultUserName: 'Dominique' });
    const target = join(env.root, 'restauration', 'espace');
    await app2.call('backup.restore', { path: archive, directory: target, password: PW });
    await app2.call('workspace.open', { directory: target });
    expect(INTAKE(app2)).toBe(before);
    expect(await intakeOf(app2, board.projectId)).toBe(board.doingId);
    const res = await app2.call('backup.restore', { path: archive, directory: join(env.root, 'copies', 'c1'), copy: {}, password: PW });
    await app2.call('workspace.open', { directory: res.directory });
    expect(INTAKE(app2)).toBe(before);
  }, 120_000);

  it('un projet donné garde son réglage ; une ligne forgée (colonne d’un autre projet, identifiant hostile, colonne absente du fichier, projet étranger) refuse le fichier entier', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await withIntake(a);
    const out = join(kit.env.root, 'recus', 'accueil.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const goodTable = table(JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8')), 'board_intake');
    expect(goodTable.rows).toHaveLength(1);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(await intakeOf(b, board.projectId)).toBe(board.doingId);
    const withRow = (mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, 'board_intake'))));
    for (const bad of ['../x', '..\\x', '', 'pas-un-uuid', HOSTILE_CANARY, '__proto__']) await kit.refused(withRow((t) => setCell(t, 0, 'column_id', bad)), 'hostile');
    await kit.refused(withRow((t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    await kit.refused(withRow((t) => setCell(t, 0, 'column_id', '0198a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b')), 'hostile');
  }, 180_000);

  it('un retrait rejoué d’un poste ancien de la colonne choisie : aucune ligne qui pend, le fichier fabriqué ensuite est accepté', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await withIntake(a);
    await replayAsOldPost(a, 'board.removeColumn', { projectId: board.projectId, viewKey: 'kanban', id: board.doingId, destinationId: board.columnId, cardIds: [] });
    expect(JSON.parse(INTAKE(a))).toEqual([]);
    const out = join(kit.env.root, 'recus', 'accueil-retire.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(await intakeOf(b, board.projectId)).toBeNull();
  }, 180_000);
});

