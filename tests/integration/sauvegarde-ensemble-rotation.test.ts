/**
 * Sauvegarde de l'ensemble (D-485, question 6) : la dernière copie des fichiers d'un projet n'est jamais retirée par « garder les N
 * dernières », l'écran la nomme, les calculs à blanc annoncent ce que la rotation fait ; un projet effacé ne retient rien ; un projet
 * que les sauvegardes manquent est rappelé même si la dernière est récente.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { erasedCopiesSentences } from '../../src/core/backup/erased-copies';
import { trackedProjects } from '../../src/backend/modules/backup/last-copies';
import { pruneScheduledFilesForTests } from '../../src/backend/modules/backup/schedule';
import { SCHEDULE_DIR, SCHEDULE_FILE, type ScheduleWrittenFile } from '../../src/backend/modules/backup/schedule-store';
import { PASSWORD, tree, twoProjects, type TwoProjects } from '../helpers/ensemble';

let t: TwoProjects;
beforeEach(async () => {
  t = await twoProjects();
});
afterEach(() => t.cleanup());

const away = () => `${t.folder}-absent`;
const unplug = () => renameSync(t.folder, away());
const plug = () => renameSync(away(), t.folder);
const stateFile = () => JSON.parse(readFileSync(join(t.env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE), 'utf8')) as { version: number };
const restored = async (name: string) => {
  const directory = join(t.env.workspacesDir, `restaure-${name.replace(/\W/g, '')}`);
  await t.app.call('backup.restore', { path: join(t.dest, name), directory, password: PASSWORD });
  return Object.values(tree(join(directory, 'files')));
};

describe('dernière copie d’un projet', () => {
  it('dix sauvegardes, dossier absent à partir de la troisième : la deuxième reste, elle est nommée ; le dossier revenu, elle part', { timeout: 60_000 }, async () => {
    await t.schedule(2);
    await t.nextDay();
    await t.nextDay();
    const second = t.copies().at(-1)!;
    const inFolder = Object.values(tree(join(t.folder, 'Documents')));
    expect(inFolder).toHaveLength(1);
    unplug();
    for (let day = 3; day <= 10; day++) {
      const before = await t.app.call('backup.scheduleGet');
      const was = t.copies();
      await t.nextDay();
      const gone = was.filter((n) => !t.copies().includes(n)).length;
      expect(gone, `annoncé puis fait, jour ${day}`).toBe(before.erasedByKeep?.[1] ?? Math.max(0, before.trackedCount! - 1));
      expect(t.copies()).toContain(second);
    }
    expect(t.copies()).toHaveLength(3);
    expect(await restored(second)).toEqual(expect.arrayContaining(inFolder));
    const view = await t.app.call('backup.scheduleGet');
    expect(view.heldCopies).toMatchObject([{ fileName: second, projects: [{ name: 'École', files: null }] }]);
    expect(view.lastFolders).toMatchObject([{ name: 'École', taken: false, message: expect.stringMatching(/\S/), missing: [] }]);
    expect(view.lastOthers).toBe(1);
    // « Garder 1 » n'en effacerait qu'une au passage suivant : la dernière copie d'École n'est pas annoncée comme effacée.
    expect(view).toMatchObject({ trackedCount: 3 });
    expect(view.erasedByKeep?.slice(0, 4)).toEqual([2, 1, 0, 0]);
    expect(stateFile().version).toBe(3);
    // Rien de lisible sur les fichiers dans les réglages du poste, qui ne sont pas chiffrés.
    expect(JSON.stringify(stateFile())).not.toMatch(/plan\.txt|note\.txt/i);

    plug();
    const after = await t.nextDay();
    expect(t.copies()).toHaveLength(2);
    expect(t.copies()).not.toContain(second);
    expect(after.heldCopies).toBeUndefined();
    expect(after.lastFolders).toMatchObject([{ name: 'École', taken: true, message: null, missing: [] }]);
    await t.nextDay();
    // Plus aucune sauvegarde incomplète dans la liste : l'état redevient lisible par une version antérieure.
    expect(stateFile().version).toBe(1);
  });

  it('un seul fichier manque dans le dossier : la dernière sauvegarde qui l’a reste, et le fichier est nommé', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    const [first] = t.copies();
    const [piece] = readdirSync(join(t.folder, 'Pièces jointes'));
    rmSync(join(t.folder, 'Pièces jointes', piece!));
    await t.nextDay();
    const view = await t.nextDay();
    expect(t.copies()).toHaveLength(2);
    expect(t.copies()).toContain(first);
    expect(view.heldCopies).toMatchObject([{ fileName: first, projects: [{ name: 'École', files: [piece] }] }]);
    expect(view.lastFolders).toMatchObject([{ name: 'École', taken: true, missing: [piece] }]);
  });

  it('deux projets absents à des dates différentes : chacun garde sa dernière copie, pas une de plus', { timeout: 60_000 }, async () => {
    const gymFolder = join(t.env.root, 'entreprise', 'Gymnase');
    mkdirSync(gymFolder);
    await t.app.call('projectfolder.move', { projectId: t.gym.id, folderPath: gymFolder });
    await t.schedule(1);
    await t.nextDay();
    unplug();
    await t.nextDay();
    renameSync(gymFolder, `${gymFolder}-absent`);
    for (let i = 0; i < 3; i++) await t.nextDay();
    const all = t.copies();
    expect(all).toHaveLength(3);
    const view = await t.app.call('backup.scheduleGet');
    expect(view.heldCopies!.map((c) => c.projects.map((p) => p.name))).toEqual([['École'], ['Gymnase']]);
  });

  it('projet effacé pour de bon : aucune sauvegarde n’est plus retenue pour lui', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    const [first] = t.copies();
    unplug();
    await t.nextDay();
    expect(t.copies()).toContain(first);
    // La sauvegarde retenue pour École garde aussi ce qui est effacé ailleurs : l'écran le dit, sans promettre de date.
    t.clock.t += 1000;
    const kept = await t.app.call('backup.copiesBefore', {});
    expect(kept.scheduled).toMatchObject({ before: 2, held: 1 });
    expect(erasedCopiesSentences(kept).join(' ')).toMatch(/une d’elles reste tant que les suivantes/);

    await t.app.call('projects.delete', { id: t.school.id, rev: (await t.app.call('projects.get', { id: t.school.id })).project.rev });
    await t.app.call('trash.purgeProject', { projectId: t.school.id, confirmName: 'École' });
    expect((await t.app.call('backup.scheduleGet')).heldCopies).toBeUndefined();
    await t.nextDay();
    expect(t.copies()).toHaveLength(1);
    expect(t.copies()).not.toContain(first);
  });

  it('application arrêtée au milieu de la rotation, puis support plein : la dernière copie est toujours là', { timeout: 60_000 }, async () => {
    await t.schedule(null);
    for (let i = 0; i < 2; i++) await t.nextDay();
    unplug();
    for (let i = 0; i < 2; i++) await t.nextDay();
    const all = t.copies();
    const { files } = Object.values((stateFile() as unknown as { workspaces: Record<string, { files: ScheduleWrittenFile[] }> }).workspaces)[0]!;
    const db = t.app.requireSession().db;
    const input = { files, justWritten: files.at(-1)!, keep: 1, destination: t.dest, workspaceDir: t.ws, now: new Date(t.clock.t), projects: () => trackedProjects(db) };
    const stopped = () => {
      throw new Error('arrêt');
    };
    expect(() => pruneScheduledFilesForTests(input, { afterPark: stopped })).toThrow('arrêt');
    expect(t.copies()).toContain(all[1]);
    // Effacement refusé par le support : tout reprend son nom.
    const full = () => {
      throw Object.assign(new Error('plein'), { code: 'ENOSPC' });
    };
    expect(pruneScheduledFilesForTests(input, { unlink: full }).deleted).toEqual([]);
    expect(t.copies()).toEqual(all);
    const done = pruneScheduledFilesForTests(input, {});
    expect(done.kept).toMatchObject([{ name: all[1], reason: 'last-copy' }]);
    expect(t.copies()).toEqual([all[1], all[3]]);
    expect(await restored(all[1]!)).toEqual(expect.arrayContaining(['Documents', 'Pièces jointes'].flatMap((d) => Object.values(tree(join(away(), d))))));
  });

  it('Espace de travail restauré sans les fichiers d’École : ses sauvegardes suivantes ne font pas oublier la dernière qui les a', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    const [first] = t.copies();
    unplug();
    await t.nextDay();
    const incomplete = t.copies().at(-1)!;
    const directory = join(t.env.workspacesDir, 'restauré');
    await t.app.call('backup.restore', { path: join(t.dest, incomplete), directory, password: PASSWORD });
    await t.app.call('workspace.open', { directory, password: PASSWORD });
    await t.schedule(1);
    await t.nextDay();
    const view = await t.nextDay();
    expect(view.lastError).toBeNull();
    expect(t.copies()).toHaveLength(2);
    expect(t.copies()).toContain(first);
    expect(view.lastFolders).toMatchObject([{ name: 'École', taken: false, message: expect.stringContaining('restauration') }]);
    // Le dossier retrouvé, la sauvegarde suivante a tout : plus rien n'est retenu.
    plug();
    await t.app.call('projectfolder.relocate', { projectId: t.school.id, folderPath: t.folder });
    await t.nextDay();
    expect(t.copies()).toHaveLength(1);
  });

  it('dossier des sauvegardes débranché : rien n’est retiré, rien n’est annoncé', { timeout: 60_000 }, async () => {
    await t.schedule(1);
    await t.nextDay();
    unplug();
    await t.nextDay();
    renameSync(t.dest, `${t.dest}-debranchee`);
    const view = await t.nextDay();
    expect(view.lastError).toMatchObject({ kind: 'destination' });
    expect(view.heldCopies).toBeUndefined();
    renameSync(`${t.dest}-debranchee`, t.dest);
    await t.nextDay();
    expect(t.copies()).toHaveLength(2);
  });
});

describe('rappel projet par projet', () => {
  it('dossier manqué depuis plus de sept jours : nommé, même si la sauvegarde de la veille a réussi', { timeout: 60_000 }, async () => {
    await t.schedule(3);
    await t.nextDay();
    unplug();
    for (let i = 0; i < 7; i++) await t.nextDay();
    expect((await t.app.call('backup.freshness')).folders).toBeUndefined();
    await t.nextDay();
    expect(await t.app.call('backup.freshness')).toMatchObject({ stale: false, daysSince: 0, folders: [{ name: 'École', days: 8, never: false }] });
    plug();
    await t.nextDay();
    expect((await t.app.call('backup.freshness')).folders).toBeUndefined();
  });

  it('sans programmation : la sauvegarde faite à la main compte de même ; jamais prise, c’est dit', { timeout: 60_000 }, async () => {
    unplug();
    t.clock.t += 9 * 86_400_000;
    const info = await t.app.call('backup.create', { destination: join(t.dest, 'a.posbackup'), password: PASSWORD });
    expect(info.projectFolders).toMatchObject([{ name: 'École', taken: false }]);
    expect(await t.app.call('backup.freshness')).toMatchObject({ configured: false, unscheduled: null, folders: [{ name: 'École', days: 9, never: true }] });
  });
});
