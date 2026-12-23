/**
 * Audit du 21/12/2026, suite de V-09 : sauvegarder depuis un poste dont l'espace a été repris ailleurs. Rien n'est écrit ni réglé avant le
 * refus ; si la reprise survient pendant la copie, le fichier est bon et la réponse le dit (avant : un échec annoncé à tort).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { SCHEDULE_DIR, SCHEDULE_FILE, ScheduleStore } from '../../src/backend/modules/backup/schedule-store';
import { LOCK_LOST_MESSAGE } from '../../src/backend/workspace/session';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'essai-chiffrement';
const REFUS = { code: 'WORKSPACE_LOCKED', message: LOCK_LOST_MESSAGE, details: { lockLost: true } };

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const secrets = new MemorySecretStore(true);
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: secrets });
  const app: BackendApp = env.makeApp({ vault });
  const dir = join(env.workspacesDir, 'repris');
  await app.call('workspace.create', { directory: dir, name: 'Espace de travail repris' });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest);
  /** Un autre poste prend le verrou : son jeton remplace le nôtre. */
  const takenOver = () => {
    const lock = join(dir, '.project-os.lock');
    renameSync(join(lock, readdirSync(lock)[0]!), join(lock, '01234567-89ab-cdef-0123-456789abcdef.json'));
  };
  const actions = async () => (await app.call('history.list', { limit: 50 })).map((e) => e.action);
  return { app, dir, dest, takenOver, actions, secrets };
}
const station = () => {
  const file = join(env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
};

describe('espace repris sur un autre poste', () => {
  it('« Sauvegarder » : refusé avant d’écrire, aucun fichier laissé', async () => {
    const { app, dest, takenOver } = await setup();
    takenOver();
    await expect(app.call('backup.create', { destination: join(dest, 'a.posbackup'), password: PW })).rejects.toMatchObject(REFUS);
    expect(readdirSync(dest)).toEqual([]);
  });

  it('repris pendant la copie : la sauvegarde et les exports sont annoncés réussis, sans trace au Journal de l’espace', async () => {
    const { app, dest, takenOver, actions } = await setup();
    const projectId = (await app.call('projects.create', { name: 'Salle des fêtes', methodKey: 'builtin.simple' })).id;
    const before = await actions();
    const during = async <T>(phase: string, run: Promise<T>): Promise<T> => {
      await expect.poll(async () => (await app.call('backup.progress'))?.phase ?? phase, { timeout: 10_000, interval: 1 }).not.toBe(phase);
      takenOver();
      return run;
    };
    const saved = await during('Préparation de la sauvegarde', app.call('backup.create', { destination: join(dest, 'b.posbackup'), password: PW }));
    expect(await app.call('backup.inspect', { path: saved.path, password: PW })).toMatchObject({ valid: true });
    // Verrou déjà perdu : un export ne lit que l'espace et n'y écrit rien ; il dit vrai lui aussi.
    expect(existsSync((await app.call('backup.exportData', { destination: join(dest, 'c.json'), plain: true })).path)).toBe(true);
    expect(existsSync((await app.call('backup.exportProjectDossier', { projectId, destination: join(dest, 'd.zip'), plain: true })).path)).toBe(true);
    expect(await actions()).toEqual(before);
  });

  it('sauvegarde programmée : ni réglée, ni changée, ni retirée', async () => {
    const { app, dest, takenOver, secrets } = await setup();
    const set = (keep: number, password?: string) => app.call('backup.scheduleSet', { destination: dest, rhythm: { kind: 'daily', time: '12:00' }, keep, ...(password ? { password } : {}) });
    await set(9, 'mot-de-passe-repris-42');
    const before = station();
    const kept = structuredClone(secrets);
    takenOver();
    await expect(set(5, 'un-autre-mot-de-passe-42')).rejects.toMatchObject(REFUS);
    await expect(app.call('backup.scheduleClear')).rejects.toMatchObject(REFUS);
    expect(station()).toBe(before);
    expect(secrets, 'mot de passe inchangé').toEqual(kept);
    expect(await app.call('backup.scheduleGet')).toMatchObject({ settings: { keep: 9 }, passwordSet: true });
  });

  it('« Sauvegarder maintenant » : jamais annoncée faite quand aucun fichier n’est gardé', async () => {
    const { app, dest, takenOver, secrets } = await setup();
    const set = (keep: number, password?: string) => app.call('backup.scheduleSet', { destination: dest, rhythm: { kind: 'daily', time: '12:00' }, keep, ...(password ? { password } : {}) });
    await set(9, 'mot-de-passe-repris-42');
    const running = () => expect.poll(async () => (await app.call('backup.progress'))?.scheduled, { timeout: 10_000, interval: 1 }).toBe(true);

    // Annulée.
    const cancelled = app.call('backup.scheduleRunNow').catch((e: unknown) => e);
    await running();
    await app.call('backup.cancel');
    expect(await cancelled).toMatchObject({ code: 'CANCELLED' });

    // Réglage enregistré au même instant : une seule issue, dite.
    const [run, setting] = await Promise.allSettled([app.call('backup.scheduleRunNow'), set(8)]);
    expect([run.status, setting.status].sort()).toEqual(['fulfilled', 'rejected']);
    expect((run.status === 'rejected' ? run : (setting as PromiseRejectedResult)).reason).toMatchObject({ code: 'CONFLICT' });
    const written = run.status === 'fulfilled' ? 1 : 0;
    expect(readdirSync(dest)).toHaveLength(written);

    // Réglage refusé par le disque : le mot de passe d'avant reste celui des sauvegardes.
    const kept = structuredClone(secrets);
    vi.spyOn(ScheduleStore.prototype, 'set').mockImplementationOnce(() => {
      throw new Error('disque plein (essai)');
    });
    await expect(set(7, 'un-autre-mot-de-passe-42')).rejects.toThrow();
    expect(secrets).toEqual(kept);

    // Espace repris pendant la copie, puis support retiré : aucun fichier, et la réponse le dit.
    const lost = app.call('backup.scheduleRunNow').catch((e: unknown) => e);
    await running();
    takenOver();
    rmSync(dest, { recursive: true, force: true });
    expect(await lost).toMatchObject(REFUS);
  });

  it('fichiers de l’espace : une copie de sécurité et les fichiers mis de côté ne s’effacent plus d’ici', async () => {
    const { app, dir, takenOver } = await setup();
    const auto = join(dir, 'files', 'backup', 'auto');
    const aside = join(dir, 'fichiers-mis-de-cote');
    const copy = 'avant-migration-2026-01-01T08-00-00-000Z.posbackup';
    for (const [d, n] of [[auto, copy], [aside, 'reste.txt']] as const) {
      mkdirSync(d, { recursive: true });
      writeFileSync(join(d, n), 'contenu');
    }
    takenOver();
    await expect(app.call('backup.deleteAutomatic', { copyName: copy })).rejects.toMatchObject(REFUS);
    await expect(app.call('backup.emptySetAside')).rejects.toMatchObject(REFUS);
    expect([existsSync(join(auto, copy)), existsSync(join(aside, 'reste.txt'))]).toEqual([true, true]);
  });
});
