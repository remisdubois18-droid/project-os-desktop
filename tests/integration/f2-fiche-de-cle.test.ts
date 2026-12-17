/**
 * F2 (audit du 16/12/2026, DATA-N15) — le petit fichier de clé de l'espace n'est plus un point de fragilité unique.
 *
 * Critères d'acceptation (preuve p15 reprise) : fichier abîmé ou absent → l'espace s'ouvre grâce à la copie de secours, et le
 * fichier est remis ; fichier et copie perdus sur un poste qui garde la clé → l'espace s'ouvre, le fichier est recréé sans
 * mot de passe (à choisir de nouveau), inscrit au Journal ; sur un poste qui ne garde pas la clé → refus qui dit quoi faire,
 * rien n'est écrit. La clé d'un autre espace du poste n'est jamais prise pour la sienne.
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KEY_COPY_FILE, KEY_FILE, readKeyFile } from '../../src/backend/workspace/keys';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

const PW = 'mot-de-passe-essai';
type Variant = 'souvenir' | 'sans-souvenir' | 'sans-mot-de-passe';

async function create(variant: Variant, name = 'espace') {
  const app = env.makeApp();
  const directory = join(env.workspacesDir, name);
  await app.call('workspace.create', {
    directory,
    name: `Espace ${name}`,
    ...(variant === 'sans-mot-de-passe' ? {} : { password: PW }),
    ...(variant === 'souvenir' ? { rememberOnStation: true } : {}),
  } as never);
  await app.call('methods.importDefinition', { definition: noteMethod() });
  await app.call('projects.create', { name: 'Projet gardé', methodKey: NOTE_METHOD_KEY });
  await app.call('workspace.close');
  return { app, directory };
}

const damage = (path: string) => writeFileSync(path, '{ "format": "project-os/workspace-key", abîmé');
const projects = async (app: Awaited<ReturnType<typeof create>>['app']) => (await app.call('projects.list', {})).map((p) => p.name);
const open = (app: Awaited<ReturnType<typeof create>>['app'], directory: string, variant: Variant) =>
  app.call('workspace.open', { directory, ...(variant === 'sans-souvenir' ? { password: PW } : {}) });

describe('F2 : fichier de clé et copie de secours', () => {
  it('la création écrit le fichier et sa copie, identiques', async () => {
    const { directory } = await create('souvenir');
    expect(readFileSync(join(directory, KEY_COPY_FILE), 'utf8')).toBe(readFileSync(join(directory, KEY_FILE), 'utf8'));
  });

  for (const variant of ['souvenir', 'sans-souvenir', 'sans-mot-de-passe'] as const) {
    for (const state of ['absent', 'abîmé'] as const) {
      it(`${variant} : fichier ${state} → ouvert par la copie de secours, fichier remis, Journal`, async () => {
        const { app, directory } = await create(variant);
        const original = readFileSync(join(directory, KEY_FILE), 'utf8');
        if (state === 'absent') rmSync(join(directory, KEY_FILE));
        else damage(join(directory, KEY_FILE));
        await open(app, directory, variant);
        expect(await projects(app)).toContain('Projet gardé');
        expect(readFileSync(join(directory, KEY_FILE), 'utf8')).toBe(original);
        expect((await app.call('history.list', { limit: 20 })).map((e) => e.action)).toContain('key_file_repaired');
        // Un exemplaire abîmé n'est jamais écrasé : il est mis de côté.
        expect(readdirSync(directory).some((n) => n.startsWith(`${KEY_FILE}.abime-`))).toBe(state === 'abîmé');
      });
    }
  }

  it('copie de secours absente (espace d’avant F2) ou abîmée : recréée à l’ouverture, sans trace au Journal', async () => {
    const { app, directory } = await create('souvenir');
    rmSync(join(directory, KEY_COPY_FILE));
    await app.call('workspace.open', { directory });
    expect(readFileSync(join(directory, KEY_COPY_FILE), 'utf8')).toBe(readFileSync(join(directory, KEY_FILE), 'utf8'));
    await app.call('workspace.close');
    damage(join(directory, KEY_COPY_FILE));
    await app.call('workspace.open', { directory });
    expect(readFileSync(join(directory, KEY_COPY_FILE), 'utf8')).toBe(readFileSync(join(directory, KEY_FILE), 'utf8'));
    expect((await app.call('history.list', { limit: 20 })).map((e) => e.action)).not.toContain('key_file_repaired');
  });

  for (const variant of ['souvenir', 'sans-mot-de-passe'] as const) {
    it(`${variant} : fichier et copie perdus, clé gardée sur ce poste → ouvert, fichier recréé sans mot de passe, Journal`, async () => {
      const { app, directory } = await create(variant);
      const keyId = readKeyFile(directory)!.keyId;
      damage(join(directory, KEY_FILE));
      rmSync(join(directory, KEY_COPY_FILE));
      await app.call('workspace.open', { directory });
      expect(await projects(app)).toContain('Projet gardé');
      const recreated = readKeyFile(directory)!;
      expect(recreated).toMatchObject({ keyId, password: null });
      expect(existsSync(join(directory, KEY_COPY_FILE))).toBe(true);
      expect((await app.call('history.list', { limit: 20 })).map((e) => e.action)).toContain('key_file_recreated');
      // Mot de passe à choisir de nouveau, sans l'ancien (qui ne peut plus être vérifié) ; il rouvre ensuite sur un autre poste.
      expect(await app.call('workspace.keyStatus')).toMatchObject({ passwordSet: false, remembered: true });
      await app.call('workspace.setPassword', { password: 'nouveau-mot-de-passe' });
      await app.call('workspace.close');
      const autre = env.makeApp({ settingsDir: join(env.root, 'autre-poste') });
      await autre.call('workspace.open', { directory, password: 'nouveau-mot-de-passe' });
      expect(await projects(autre)).toContain('Projet gardé');
    });
  }

  it('fichier et copie perdus, clé non gardée sur ce poste → refus qui dit quoi faire, rien n’est écrit', async () => {
    const { app, directory } = await create('sans-souvenir');
    rmSync(join(directory, KEY_FILE));
    damage(join(directory, KEY_COPY_FILE));
    const before = readdirSync(directory).sort();
    const refus = app.call('workspace.open', { directory, password: PW });
    await expect(refus).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    await expect(refus).rejects.toThrow(/endommagé.*restaurez une sauvegarde/);
    expect(readdirSync(directory).sort()).toEqual(before);
    expect(existsSync(join(directory, KEY_FILE))).toBe(false);
  });

  it('la clé d’un autre espace gardée sur ce poste n’est jamais prise pour la sienne', async () => {
    const a = await create('souvenir', 'a');
    const b = await create('sans-souvenir', 'b');
    rmSync(join(b.directory, KEY_FILE));
    rmSync(join(b.directory, KEY_COPY_FILE));
    // Même application, même poste : la clé de « a » est gardée, celle de « b » non.
    await expect(a.app.call('workspace.open', { directory: b.directory, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(join(b.directory, KEY_FILE))).toBe(false);
  });

  it('sauvegarde d’un espace dont le fichier est abîmé : c’est la copie lisible qui part, la restauration ailleurs s’ouvre', async () => {
    const { app, directory } = await create('souvenir');
    await app.call('workspace.open', { directory });
    damage(join(directory, KEY_FILE));
    const saved = await app.call('backup.create', { destination: join(env.root, 's.posbackup'), password: 'sauvegarde-essai' });
    await app.call('workspace.close');
    const autre = env.makeApp({ settingsDir: join(env.root, 'autre-poste') });
    const target = join(env.workspacesDir, 'restauree');
    await autre.call('backup.restore', { path: saved.path, directory: target, password: 'sauvegarde-essai' });
    await autre.call('workspace.open', { directory: target, password: PW });
    expect(await projects(autre)).toContain('Projet gardé');
  });

  it('fichier et copie retirés pendant que l’espace est ouvert : la sauvegarde est refusée plutôt que partir sans clé', async () => {
    const { app, directory } = await create('souvenir');
    await app.call('workspace.open', { directory });
    rmSync(join(directory, KEY_FILE));
    rmSync(join(directory, KEY_COPY_FILE));
    await expect(app.call('backup.create', { destination: join(env.root, 'sans-cle.posbackup'), password: 'sauvegarde-essai' })).rejects.toThrow(/fichier de clé.*absent/);
    expect(existsSync(join(env.root, 'sans-cle.posbackup'))).toBe(false);
  });
});
