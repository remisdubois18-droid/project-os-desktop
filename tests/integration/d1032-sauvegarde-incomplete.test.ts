/**
 * D-1032 : une pièce conservée absente ou modifiée ne prive plus de sauvegarde. Celle qui se fait est marquée incomplète, partout où elle se lit ;
 * « garder les N dernières » ne retire jamais la dernière qui contient encore la pièce ; un instantané interne reste entier ou refusé.
 */
import { appendFileSync, chmodSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SCHEDULE_DIR, SCHEDULE_FILE } from '../../src/backend/modules/backup/schedule-store';
import { PASSWORD, twoProjects, type TwoProjects } from '../helpers/ensemble';
import { createArchive } from '../../src/backend/modules/backup/archive';
import { fichierGarde, versionSurDisque } from '../helpers/magasin';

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

  it('incomplète puis restaurée : la pièce est de nouveau réclamée, et la dernière qui l’a reste', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    const [whole] = t.copies();
    const lost = lose();
    await t.nextDay();
    const incomplete = t.copies().find((f) => f !== whole)!;
    const directory = join(t.env.workspacesDir, 'restauré');
    await t.app.call('backup.restore', { path: join(t.dest, incomplete), directory, password: PASSWORD });
    await t.app.call('workspace.open', { directory, password: PASSWORD, rememberOnStation: true });
    expect(await t.app.call('backup.filesToCheck')).toMatchObject([{ path: lost.path, problem: 'missing' }]);
    await t.schedule(1);
    const view = await t.nextDay();
    expect(view.lastError).toBeNull();
    expect(view.lastLeftOut).toHaveLength(1);
    expect(t.copies()).toContain(whole);
  });

  it('document effacé pour de bon pendant l’écriture : la sauvegarde ne le nomme pas', { timeout: 60_000 }, async () => {
    const lost = lose();
    const db = t.app.requireSession().db;
    await t.app.call('items.delete', { id: lost.id, rev: db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', lost.id)!.rev });
    let purged: Promise<unknown> | null = null;
    const made = createArchive(
      { db, directory: t.app.requireSession().info.directory, destination: join(t.env.root, 'course.posbackup'), appVersion: '0', createdBy: null, reason: 'manual', withoutLost: true, encryption: { password: PASSWORD } },
      { onProgress: (p) => { if (p.phase.startsWith('Contrôle des fichiers')) purged ??= t.app.call('trash.purge', { projectId: t.gym.id, targets: [{ kind: 'item', id: lost.id }] }); } },
    );
    expect((await made).leftOut).toBeUndefined();
    await purged;
  });

  it('pièce perdue avant toute sauvegarde : aucune sauvegarde plus ancienne n’est retenue pour elle', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    t.clock.t += 6 * 3_600_000;
    await t.app.call('documents.importFile', { projectId: t.gym.id, typeKey: 'note', title: 'Neuve', sourcePath: t.source('neuve.txt', 'Neuve') });
    const { path } = t.app.requireSession().db.get<{ path: string }>("SELECT v.relative_path AS path FROM document_versions v JOIN items i ON i.id = v.document_id WHERE i.title = 'Neuve'")!;
    rmSync(versionSurDisque(t.app, path));
    const view = await t.nextDay();
    expect(view.lastLeftOut).toHaveLength(1);
    expect(view.heldCopies).toBeUndefined();
    expect(t.copies()).toHaveLength(1);
  });

  it('pièce de la corbeille au contenu perdu : dite, et la dernière sauvegarde qui l’a reste', { timeout: 60_000 }, async () => {
    const [plan] = (await t.app.call('cardfile.list', { itemId: t.gym.task })).files;
    await t.app.call('cardfile.remove', { id: plan!.id });
    await t.schedule(1);
    await t.nextDay();
    const [whole] = t.copies();
    const { sha256 } = t.app.requireSession().db.get<{ sha256: string }>('SELECT sha256 FROM trash_files')!;
    rmSync(fichierGarde(t.app.requireSession(), sha256));
    const view = await t.nextDay();
    expect(view.lastLeftOut).toEqual(['pièce jointe dans la corbeille « plan.txt »']);
    expect(view.heldCopies).toMatchObject([{ fileName: whole, pieces: ['plan.txt (à la corbeille)'] }]);
    expect((await t.app.call('backup.create', { destination: join(t.env.root, 'c.posbackup'), password: PASSWORD })).leftOut).toEqual(view.lastLeftOut);
    await t.app.call('trash.empty', { projectId: t.gym.id });
    expect((await t.nextDay()).lastLeftOut).toBeUndefined();
    expect(t.copies()).toHaveLength(1);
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
