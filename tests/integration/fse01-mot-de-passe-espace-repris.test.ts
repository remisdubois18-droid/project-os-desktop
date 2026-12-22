/**
 * V-02 (vérification du 22/12/2026 des corrections de l'audit) — effet de bord entre la reprise d'un espace par un autre poste
 * (FSE-01, RCD-02) et le changement de mot de passe (D-315, D-396) : un poste dont l'espace a été repris ailleurs n'écrit plus le
 * fichier de clé, à quelque moment que la reprise arrive ; l'ancien mot de passe, que les autres connaissent, reste le bon.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { RENEW_DB_SUFFIX, RENEW_KEY_FILE } from '../../src/backend/workspace/key-renewal';
import { KEY_COPY_FILE, KEY_FILE, openKeyFile, readKeyFile } from '../../src/backend/workspace/keys';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { WorkspaceLock } from '../../src/backend/workspace/lock';
import { LOCK_LOST_MESSAGE } from '../../src/backend/workspace/session';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

const ancien = randomUUID();
const nouveau = randomUUID();

/** Espace commun ouvert par le poste A. */
async function posteA(): Promise<{ a: BackendApp; dir: string }> {
  env = testEnv();
  const dir = join(env.workspacesDir, 'commun');
  const a = env.makeApp({ settingsDir: join(env.root, 'poste-a') });
  await a.call('workspace.create', { directory: dir, name: 'Commun', password: ancien });
  return { a, dir };
}

/** Verrou de A réécrit au nom d'un autre poste (même jeton), puis repris par B après confirmation. */
async function repris(dir: string): Promise<BackendApp> {
  const verrou = join(dir, '.project-os.lock');
  const jeton = join(verrou, readdirSync(verrou)[0]!);
  const info = JSON.parse(readFileSync(jeton, 'utf8')) as { since: string };
  writeFileSync(jeton, JSON.stringify({ ...info, host: 'autre-poste' }));
  const b = env.makeApp({ settingsDir: join(env.root, 'poste-b') });
  await b.call('workspace.open', { directory: dir, password: ancien, takeOverLock: { host: 'autre-poste', since: info.since } });
  return b;
}

const cles = (dir: string) => [KEY_FILE, KEY_COPY_FILE].map((f) => readFileSync(join(dir, f), 'utf8'));
const refusRepris = { code: 'WORKSPACE_LOCKED', message: LOCK_LOST_MESSAGE, details: { lockLost: true } };

describe('mot de passe changé par un poste dont l’espace a été repris ailleurs', () => {
  for (const renewKey of [false, true]) {
    it(`refus sans rien écrire : fichier de clé inchangé, B écrit encore, ancien mot de passe toujours bon (${renewKey ? 'clé renouvelée' : 'clé gardée'})`, async () => {
      const { a, dir } = await posteA();
      const b = await repris(dir);
      const avant = cles(dir);
      await expect(a.call('workspace.setPassword', { current: ancien, password: nouveau, renewKey })).rejects.toMatchObject(refusRepris);

      expect(cles(dir)).toEqual(avant);
      await b.call('workspace.rename', { name: 'Commun de B' });
      await b.call('workspace.close');
      await a.call('workspace.close');
      const c = env.makeApp({ settingsDir: join(env.root, 'poste-c') });
      await expect(c.call('workspace.open', { directory: dir, password: ancien })).resolves.toMatchObject({ name: 'Commun de B' });
    });

    // Le verrou est tenu au début de l'appel et perdu pendant les calculs du mot de passe ou la copie de la base.
    it(`reprise pendant le changement : arrêt avant l’écriture suivante, rien ne reste (${renewKey ? 'clé renouvelée' : 'clé gardée'})`, async () => {
      for (const tenu of [1, 2]) {
        const { a, dir } = await posteA();
        const avant = [...cles(dir), readFileSync(join(dir, DB_FILE)).toString('base64')];
        let lectures = 0;
        vi.spyOn(WorkspaceLock.prototype, 'stillOwned').mockImplementation(() => ++lectures <= tenu);
        await expect(a.call('workspace.setPassword', { current: ancien, password: nouveau, renewKey })).rejects.toMatchObject(refusRepris);
        vi.restoreAllMocks();
        expect([...cles(dir), readFileSync(join(dir, DB_FILE)).toString('base64')], `verrou perdu après ${tenu} lecture(s)`).toEqual(avant);
        for (const reste of [RENEW_KEY_FILE, `${DB_FILE}${RENEW_DB_SUFFIX}`]) expect(existsSync(join(dir, reste))).toBe(false);
        // Toujours utilisable : la clé en mémoire est l'ancienne.
        await a.call('workspace.rename', { name: 'Toujours là' });
        env.cleanup();
      }
    });
  }

  it('reprise juste après la bascule d’une clé renouvelée : le message dit que le mot de passe a changé', async () => {
    const { a, dir } = await posteA();
    let bascule = false;
    const remplacer = SqliteDb.prototype.replaceFile;
    vi.spyOn(SqliteDb.prototype, 'replaceFile').mockImplementation(function (this: SqliteDb, ...args) {
      remplacer.apply(this, args);
      bascule = true;
    });
    vi.spyOn(WorkspaceLock.prototype, 'stillOwned').mockImplementation(() => !bascule);
    await expect(a.call('workspace.setPassword', { current: ancien, password: nouveau, renewKey: true })).rejects.toMatchObject({
      code: 'WORKSPACE_LOCKED',
      message: expect.stringContaining('a bien été changé'),
      details: { lockLost: true },
    });
    expect(openKeyFile(readKeyFile(dir)!, nouveau)).not.toBeNull();
  });

  it('fichiers du renouvellement en cours sur l’autre poste : jamais retirés par celui qui abandonne', async () => {
    const { a, dir } = await posteA();
    // Un fichier de clé valable d'un autre renouvellement prend la place du nôtre au moment du second contrôle.
    const autre = JSON.stringify({ ...readKeyFile(dir)!, keyId: randomUUID() }, null, 2);
    let lectures = 0;
    vi.spyOn(WorkspaceLock.prototype, 'stillOwned').mockImplementation(() => {
      if (++lectures < 3) return true;
      writeFileSync(join(dir, RENEW_KEY_FILE), autre);
      return false;
    });
    await expect(a.call('workspace.setPassword', { current: ancien, password: nouveau, renewKey: true })).rejects.toMatchObject(refusRepris);
    expect(readFileSync(join(dir, RENEW_KEY_FILE), 'utf8')).toBe(autre);
  });

  it('Journal non validé après l’écriture du fichier de clé : l’ancien est remis, l’ancien mot de passe reste le bon', async () => {
    const { a, dir } = await posteA();
    const avant = cles(dir);
    const db = a.requireSession().db;
    const transaction = db.transaction.bind(db);
    vi.spyOn(db, 'transaction').mockImplementationOnce((fn) =>
      transaction(() => {
        fn();
        throw new Error('disque plein (essai)');
      }),
    );
    await expect(a.call('workspace.setPassword', { current: ancien, password: nouveau })).rejects.toThrow();
    expect(cles(dir)).toEqual(avant);
  });

  it('« Se souvenir » et « Oublier ce poste », espace repris pendant le calcul du mot de passe : refusés, la clé du poste ne change pas', async () => {
    const { a } = await posteA();
    for (const remember of [true, false]) {
      let lectures = 0;
      vi.spyOn(WorkspaceLock.prototype, 'stillOwned').mockImplementation(() => ++lectures <= 1);
      await expect(a.call('workspace.rememberOnStation', { remember, password: ancien })).rejects.toMatchObject(refusRepris);
      vi.restoreAllMocks();
      expect(await a.call('workspace.keyStatus')).toMatchObject({ remembered: !remember });
      await a.call('workspace.rememberOnStation', { remember, password: ancien });
    }
  });

  it('« Oublier ce poste » refusé : la clé gardée sur ce poste ne change pas', async () => {
    const { a, dir } = await posteA();
    await a.call('workspace.rememberOnStation', { remember: true, password: ancien });
    await repris(dir);
    await expect(a.call('workspace.rememberOnStation', { remember: false, password: ancien })).rejects.toMatchObject(refusRepris);
    expect(await a.call('workspace.keyStatus')).toMatchObject({ remembered: true });
  });
});
