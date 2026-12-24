/**
 * Un renvoi vers une ligne disparue ne rend pas le fichier du projet illisible : réunions qui se répètent (D-566), couverture dont l'image est
 * retirée (D-552), tableau retiré dont l'étiquette est supprimée (D-606). Et ce qui ne se relirait pas ne s'écrit pas.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MemorySecretStore } from '../../src/backend/app/secrets';
import { newId } from '../../src/core/domain/ids';
import { forge, poste, recognizes, sql, table, testEnv, type TestEnv } from './f1a-montage';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let env: TestEnv;
let paul: { app: BackendApp; secrets: MemorySecretStore };
let marie: { app: BackendApp; secrets: MemorySecretStore };
let projectId: string;
let cardId: string;
let count = 0;

const call = (x: { app: BackendApp }, m: string, p?: unknown): Promise<any> => (x.app.call as (m: string, p?: unknown) => Promise<any>).call(x.app, m, p);
const refusal = (work: Promise<unknown>) => work.then(() => null, (e: unknown) => e as { code: string; message: string; details?: Record<string, unknown> });
async function build(): Promise<string> {
  const filePath = join(env.root, `projet-${++count}.posprojet`);
  await call(paul, 'projectfile.build', { projectId, filePath, plain: true });
  return filePath;
}
/** Le fichier se relit et se reprend chez Marie. */
async function takenBy(filePath: string): Promise<void> {
  const seen = await call(marie, 'projectfile.inspect', { filePath });
  expect(seen.blockers).toEqual([]);
  await call(marie, 'projectfile.apply', { filePath, expected: { bodySha256: seen.bodySha256, signerFingerprint: seen.signature.fingerprint } });
}
/** Une image jointe à la carte, et posée en couverture. */
async function covered(): Promise<string> {
  const image = join(env.root, 'plan.png');
  writeFileSync(image, PNG);
  const id = (await call(paul, 'cardfile.add', { itemId: cardId, sourcePath: image })).files[0].id as string;
  await call(paul, 'board.setCover', { itemId: cardId, cover: { fileId: id } });
  return id;
}

beforeEach(async () => {
  env = testEnv();
  paul = await poste(env, 'Paul');
  marie = await poste(env, 'Marie');
  projectId = (await call(paul, 'projects.create', { name: 'École', methodKey: 'builtin.simple' })).id;
  cardId = (await call(paul, 'items.create', { projectId, typeKey: 'action', title: 'Préparer la maquette' })).id;
  await recognizes(marie.app, await build());
});
afterEach(() => env.cleanup());

describe('fichier du projet : renvois', () => {
  it('réunions qui se répètent : le fichier se relit, la série reste une série', async () => {
    await call(paul, 'meetings.schedule', { projectId, title: 'Point d’équipe', date: '2027-01-05', repeat: { unit: 'week', interval: 1, count: 3 } });
    await takenBy(await build());
    const series = (x: { app: BackendApp }) => sql<{ s: string }>(x.app, 'SELECT series_id AS s FROM meeting_details ORDER BY meeting_id').map((r) => r.s);
    expect(series(marie)).toHaveLength(3);
    expect(series(marie)).toEqual(series(paul));
  });

  it('image de couverture retirée de la carte : la couverture part avec elle', async () => {
    await call(paul, 'cardfile.remove', { id: await covered() });
    expect(sql(paul.app, 'SELECT * FROM board_card_covers')).toEqual([]);
    await takenBy(await build());
  });

  it('couverture restée sans son image, d’avant la correction : écrite, relue et reprise', async () => {
    paul.app.requireSession().db.run('DELETE FROM card_files WHERE id = ?', await covered());
    expect(sql(paul.app, 'SELECT * FROM board_card_covers')).toHaveLength(1);
    await takenBy(await build());
    expect((await call(marie, 'board.getLook', { projectId, viewKey: 'kanban' })).covers).toEqual([]);
  });

  it('étiquette d’un tableau retiré, puis supprimée : le fichier se relit', async () => {
    const { labels } = await call(paul, 'label.create', { projectId, name: 'Sprint', color: 'bleu' });
    const board = await call(paul, 'board.addBoard', { projectId, name: 'Sprint 1', typeKeys: ['action'], labelId: labels[0].id, statusColumns: true });
    await call(paul, 'board.retireBoard', { projectId, id: board.id });
    await call(paul, 'label.remove', { projectId, id: labels[0].id });
    await takenBy(await build());
  });

  it('une couverture qui désigne la pièce jointe d’un autre projet d’ici est refusée', async () => {
    const mine = (await call(marie, 'projects.create', { name: 'À Marie', methodKey: 'builtin.simple' })).id;
    const card = (await call(marie, 'items.create', { projectId: mine, typeKey: 'action', title: 'Sa carte' })).id;
    const path = join(env.root, 'sien.png');
    writeFileSync(path, PNG);
    const hers = (await call(marie, 'cardfile.add', { itemId: card, sourcePath: path })).files[0].id;
    paul.app.requireSession().db.run('DELETE FROM card_files WHERE id = ?', await covered());
    const cites = async (fileId: string) => {
      const filePath = join(env.root, `forge-${++count}.posprojet`);
      const bytes = forge(readFileSync(await build()), (body) => {
        const covers = table(body, 'board_card_covers');
        covers.rows[0]![covers.columns.indexOf('file_id')] = fileId;
      });
      writeFileSync(filePath, bytes);
      return refusal(call(marie, 'projectfile.inspect', { filePath }));
    };
    expect(await cites(newId())).toBeNull();
    expect(await cites(hers)).toMatchObject({ code: 'VALIDATION', details: { reason: 'hostile' } });
  });

  it('un renvoi que le lecteur refuserait : rien n’est écrit, et c’est dit', async () => {
    const { db } = paul.app.requireSession();
    db.run('INSERT INTO label_assignments (item_id, label_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?, ?)', cardId, newId(), projectId, '2026-12-22T10:00:00.000Z', 'Paul');
    const filePath = join(env.root, 'illisible.posprojet');
    expect(await refusal(call(paul, 'projectfile.build', { projectId, filePath, plain: true }))).toMatchObject({ code: 'VALIDATION', details: { reason: 'unwritable' } });
    expect(existsSync(filePath)).toBe(false);
  });
});
