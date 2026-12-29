/**
 * D-1032 : une pièce conservée absente ou modifiée ne prive plus de sauvegarde. Celle qui se fait est marquée incomplète, partout où elle se lit ;
 * « garder les N dernières » ne retire jamais la dernière qui contient encore la pièce ; un instantané interne reste entier ou refusé.
 */
import { appendFileSync, chmodSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SCHEDULE_DIR, SCHEDULE_FILE } from '../../src/backend/modules/backup/schedule-store';
import { PASSWORD, twoProjects, type TwoProjects } from '../helpers/ensemble';
import { versionSurDisque } from '../helpers/magasin';

let t: TwoProjects;
beforeEach(async () => {
  t = await twoProjects();
});
afterEach(() => t.cleanup());

/** Version de la note du Gymnase, sur le disque. */
const note = () => {
  const db = t.app.requireSession().db;
  const row = db.get<{ path: string; id: string }>('SELECT v.relative_path AS path, v.document_id AS id FROM document_versions v JOIN items i ON i.id = v.document_id WHERE i.project_id = ?', t.gym.id)!;
  return { ...row, file: versionSurDisque(t.app, row.path) };
};
const lose = () => {
  const n = note();
  const kept = join(t.env.root, 'copie-de-la-note');
  copyFileSync(n.file, kept);
  rmSync(n.file);
  return { ...n, back: () => copyFileSync(kept, n.file) };
};
const events = (action: string) => t.app.requireSession().db.all<{ data: string }>('SELECT data FROM events WHERE action = ? ORDER BY seq', action).map((e) => JSON.parse(e.data) as Record<string, unknown>);

describe('sauvegarde incomplète', () => {
  it('à la main : faite, la pièce nommée ; relue et restaurée, elle le dit encore ; le reste y est', { timeout: 60_000 }, async () => {
    const lost = lose();
    const path = join(t.env.root, 'main.posbackup');
    const made = await t.app.call('backup.create', { destination: path, password: PASSWORD });
    expect(made.leftOut).toEqual([expect.stringMatching(/^document \S+ « Note », version 1 \(projet « Gymnase »\)$/)]);
    // Le Journal en garde le nombre, jamais le nom.
    expect(events('backup.created').at(-1)).toMatchObject({ leftOut: 1 });
    expect(await t.app.call('backup.filesToCheck')).toMatchObject([{ path: lost.path, problem: 'missing', declarable: true }]);

    expect(await t.app.call('backup.inspect', { path, password: PASSWORD })).toMatchObject({ valid: true, leftOut: made.leftOut });
    const directory = join(t.env.workspacesDir, 'restauré');
    await t.app.call('backup.restore', { path, directory, password: PASSWORD });
    await t.app.call('workspace.open', { directory, password: PASSWORD });
    expect((await t.app.call('cardfile.list', { itemId: t.gym.task })).files).toMatchObject([{ fileName: 'plan.txt', state: 'available' }]);
    await expect(t.app.call('documents.viewVersion', { documentId: lost.id })).rejects.toBeTruthy();
  });

  it('pièce modifiée : laissée de côté elle aussi, jamais enregistrée comme bonne ; remise, la suivante est entière', { timeout: 60_000 }, async () => {
    const { file } = note();
    const good = readFileSync(file);
    chmodSync(file, 0o644);
    appendFileSync(file, 'x');
    expect((await t.app.call('backup.create', { destination: join(t.env.root, 'a.posbackup'), password: PASSWORD })).leftOut).toHaveLength(1);
    rmSync(file);
    writeFileSync(file, good);
    expect((await t.app.call('backup.create', { destination: join(t.env.root, 'b.posbackup'), password: PASSWORD })).leftOut).toBeUndefined();
  });

  it('instantané interne, sans mot de passe : refusé comme avant', async () => {
    lose();
    await expect(t.app.call('backup.create', { destination: join(t.env.root, 'interne.zip') })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
  });

  it('programmée, « garder 1 » : la dernière qui a la pièce reste tant qu’elle manque, annoncée ; remise, elle part', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    const [whole] = t.copies();
    const lost = lose();
    for (let day = 0; day < 3; day++) {
      const view = await t.nextDay();
      expect(view.lastError).toBeNull();
      expect(view.lastLeftOut).toEqual([expect.stringContaining('« Note »')]);
      expect(view.heldCopies).toMatchObject([{ fileName: whole, projects: [], pieces: ['N-1 Note.txt'] }]);
      expect(t.copies()).toHaveLength(2);
      expect(t.copies()).toContain(whole);
    }
    expect(events('backup.scheduled_created').at(-1)).toMatchObject({ leftOut: 1 });
    // L'état du poste est en clair : aucun nom.
    const state = readFileSync(join(t.env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE), 'utf8');
    expect(state).not.toContain('Note.txt');
    expect((JSON.parse(state) as { version: number }).version).toBe(3);
    lost.back();
    const after = await t.nextDay();
    expect(after.lastLeftOut).toBeUndefined();
    expect(after.heldCopies).toBeUndefined();
    expect(t.copies()).toHaveLength(1);
    expect(t.copies()).not.toContain(whole);
  });

  it('déclarée perdue : elle ne retient plus aucune sauvegarde', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    const lost = lose();
    await t.nextDay();
    expect(t.copies()).toHaveLength(2);
    await t.app.call('backup.declareFileLost', { path: lost.path });
    expect((await t.nextDay()).lastLeftOut).toBeUndefined();
    expect(t.copies()).toHaveLength(1);
  });
});
