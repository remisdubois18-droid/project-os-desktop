/**
 * D-506, chantier `cle-des-projets` : « Renouveler aussi la clé des données » change la clé des projets et celle de chaque dossier. Vrais Espaces
 * de travail, vrais dossiers temporaires ; un dossier absent est un dossier renommé. Les mots de passe sont des valeurs d'essai.
 *
 * « Mallory » est l'ancien détenteur : une sauvegarde d'avant, de quoi l'ouvrir, et l'accès aux dossiers.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { FolderAccess } from '../../src/backend/modules/projectfolder/access';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { drawProjectKey, openWithKnown, openWithRecovery, openWithWorkspace, parseKeyFile, serializeKeyFile, type ProjectKeyFile } from '../../src/backend/modules/projectcopy/key-file';
import { keyRows, openedRow, readProjectsKeys } from '../../src/backend/modules/projectcopy/projects-key';
import { projectcopyMigrations } from '../../src/backend/modules/projectcopy/migrations';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { markProjectsKeyDue, PROJECTS_KEY_DUE_META } from '../../src/backend/workspace/project-keys';
import { recoveryReference } from '../../src/backend/workspace/recovery-file';
import { readRecoveryKey } from '../../src/backend/workspace/recovery-key';
import { parseProjectCopyName, projectKeyFileName, PROJECT_KEY_MAX_PREVIOUS, type FolderOpened, type FolderProof, type ProjectCopyState, type ProjectKeysReport } from '../../src/core/contracts/project-copy';
import { PROJECT_FOLDER_MARKER } from '../../src/core/contracts/project-folder';
import { demenagementMethod, METHOD_KEY, sql, testEnv, type TestEnv } from './f1a-montage';

const [SPACE_PW, NEXT_PW, FIRST, SECOND] = ['espace', 'espace-suite', 'projet-un', 'projet-deux'].map((x) => `valeur-d-essai-${x}`) as [string, string, string, string];
const TIMES = { ...COPY_TIMES };

let env: TestEnv;
let alice: BackendApp;

const call = (app: BackendApp, m: string, p?: unknown): Promise<any> => (app.call as (m: string, p?: unknown) => Promise<any>).call(app, m, p);
const vaults = new Map<string, MemorySecretStore>();
const appOf = (name: string): BackendApp => {
  if (!vaults.has(name)) vaults.set(name, new MemorySecretStore());
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: vaults.get(name)! });
};
const home = (name = 'Alice') => join(env.root, 'espaces', name);
const station = async (name: string): Promise<BackendApp> => {
  const app = appOf(name);
  await app.call('workspace.create', { directory: home(name), name: `Espace de ${name}`, password: SPACE_PW, rememberOnStation: true });
  return app;
};
const refusal = (work: Promise<unknown>) => work.then(() => null, (e: unknown) => e as { code: string; message: string; details?: Record<string, unknown> });
const until = (check: () => void) => vi.waitFor(check, { timeout: 15_000, interval: 25 });

interface Project {
  id: string;
  name: string;
  folder: string;
}
const identityIn = (folder: string) => {
  const { folderId, projectId } = JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8')) as { folderId: string; projectId: string };
  return { folderId, projectId };
};
const keyPathIn = (folder: string) => join(folder, '.project-os', projectKeyFileName(identityIn(folder).folderId));
const keyFileIn = (folder: string): ProjectKeyFile => {
  const reading = parseKeyFile(readFileSync(keyPathIn(folder)), identityIn(folder));
  if (reading.kind !== 'ok') throw new Error(`fichier de clé : ${reading.kind}`);
  return reading.file;
};
const copiesIn = (folder: string) => readdirSync(join(folder, '.project-os')).filter((n) => parseProjectCopyName(n) !== null);
/** Clé qui ferme chaque copie, lue dans son en-tête. */
const closing = (folder: string, names = copiesIn(folder)) => names.map((n) => (JSON.parse(readFileSync(join(folder, '.project-os', n)).toString('latin1').split('\n')[0]!) as { keyId: string }).keyId);

const work = (p: Project, title: string, app = alice) => call(app, 'items.create', { projectId: p.id, typeKey: 'action', title });
const update = (p: Project, app = alice): Promise<ProjectCopyState> => call(app, 'projectcopy.update', { projectId: p.id });
const state = (p: Project, app = alice): Promise<ProjectCopyState> => call(app, 'projectcopy.state', { projectId: p.id });
const report = (app = alice): Promise<ProjectKeysReport> => call(app, 'projectcopy.keys', {});
/** Projet rangé dans son dossier, avec sa copie relue. */
async function project(name: string, app = alice): Promise<Project> {
  const folder = join(env.root, 'entreprise', name);
  mkdirSync(folder, { recursive: true });
  const { id } = await call(app, 'projects.create', { name, methodKey: METHOD_KEY });
  const p = { id: id as string, name, folder };
  await call(app, 'projectfolder.move', { projectId: id, folderPath: folder });
  await work(p, 'Avant', app);
  expect(await update(p, app)).toMatchObject({ status: 'upToDate' });
  return p;
}
const trash = async (p: Project) => call(alice, 'projects.delete', { id: p.id, rev: (await call(alice, 'projects.get', { id: p.id })).project.rev });
const renew = (current = SPACE_PW, password = NEXT_PW, app = alice) => call(app, 'workspace.setPassword', { current, password, renewKey: true });
async function sheet(password = SPACE_PW, app = alice): Promise<string> {
  const { words, mark } = (await call(app, 'workspace.recoveryPrepare', { password })) as { words: string[]; mark: string };
  await call(app, 'workspace.recoveryConfirm', { mark });
  await projectKeysOf(app.requireSession()).placePending();
  return words.join(' ');
}
const backup = async (password = SPACE_PW, app = alice): Promise<string> => {
  const path = join(env.root, `${randomUUID()}.posbackup`);
  await call(app, 'backup.create', { destination: path, password });
  return path;
};
/** Sauvegarde rouverte sur un autre ordinateur, sans avoir encore rien fait. */
async function restoredAs(name: string, path: string, password = SPACE_PW): Promise<BackendApp> {
  const app = appOf(name);
  await call(app, 'backup.restore', { path, directory: home(name), password });
  await call(app, 'workspace.open', { directory: home(name), password });
  return app;
}
/** Tous les signataires reconnus, comme le fait l'écran. */
async function open(app: BackendApp, folder: string, proof: FolderProof = {}): Promise<{ found: FolderOpened; accepted: string[] }> {
  const accepted: string[] = [];
  for (;;) {
    const found: FolderOpened = await call(app, 'projectcopy.open', { folderPath: folder, ...proof, accepted });
    if (found.strangers.length === 0) return { found, accepted };
    accepted.push(...found.strangers.map((s) => s.fingerprint));
  }
}
async function take(app: BackendApp, folder: string, proof: FolderProof = {}): Promise<void> {
  const { found, accepted } = await open(app, folder, proof);
  const c = found.continuations[0];
  const choice = c ? { kind: 'copy', fileId: c.fileId, bodySha256: c.bodySha256, relation: c.relation } : { kind: 'here', without: [] };
  await call(app, 'projectcopy.take', { folderPath: folder, ...proof, accepted, choice, seen: found.continuations.map((x) => x.fileId), motive: 'Essai' });
}

/** Tout ce qu'une base, copiée à un moment, sait ouvrir : clés des projets et clés de dossier, dans sa mémoire et non dans l'application. */
function secretsOf(app: BackendApp, words?: string) {
  const { db } = app.requireSession();
  const keys = readProjectsKeys(db)!;
  const projects = [keys.now, ...keys.former];
  const rings = keyRows(db).map((row) => openedRow(db, row).ring);
  const ids = new Set(rings.flatMap((r) => r.ids()));
  return {
    opensKeyFile: (folder: string): boolean => {
      const file = keyFileIn(folder);
      return projects.some((p) => openWithWorkspace(file, p) !== null) || rings.some((r) => openWithKnown(file, r) !== null) || (words !== undefined && openWithRecovery(file, readRecoveryKey(words)) !== null);
    },
    /** Copies de ce dossier fermées avec une clé qu'elle connaît. */
    reads: (folder: string): string[] => copiesIn(folder).filter((n) => ids.has(closing(folder, [n])[0]!)),
  };
}

/** Espace de travail remis tel qu'il était, comme par une image du poste : Project OS n'en sait rien. */
const image = () => join(env.root, 'image-du-poste');
async function keepImage(): Promise<void> {
  await call(alice, 'workspace.close', {});
  cpSync(home(), image(), { recursive: true });
  await call(alice, 'workspace.open', { directory: home(), password: SPACE_PW });
}
async function backToImage(): Promise<void> {
  await call(alice, 'workspace.close', {});
  rmSync(home(), { recursive: true });
  cpSync(image(), home(), { recursive: true });
  await call(alice, 'workspace.open', { directory: home(), password: SPACE_PW });
}

beforeEach(async () => {
  // `answerMs` : sur une machine lente, un dépôt passe trois secondes ; l’essai attend la réponse du geste, pas l’état du moment.
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000, answerMs: 60_000 });
  vaults.clear();
  env = testEnv();
  alice = await station('Alice');
  await call(alice, 'methods.importDefinition', { definition: demenagementMethod() });
});
afterEach(() => {
  delete COPY_HOOKS.step;
  vi.restoreAllMocks();
  Object.assign(COPY_TIMES, TIMES);
  env.cleanup();
});

describe('renouveler : ce que garde une personne qui a une sauvegarde d’avant', () => {
  it('ni la sauvegarde, ni sa feuille n’ouvrent la suite ; les copies d’avant se lisent encore, et la feuille du moment ouvre tout', async () => {
    const [school, pool] = [await project('École'), await project('Piscine')];
    const words = await sheet();
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: FIRST });
    const before = secretsOf(alice, words);
    const path = await backup();
    // Sans le renouvellement, elle ouvre tout : c'est la limite d'avant ce chantier.
    for (const p of [school, pool]) expect(before.opensKeyFile(p.folder)).toBe(true);

    // Feuille refaite, puis la case : le même enchaînement que l'écran.
    const fresh = await sheet();
    await renew();
    for (const p of [school, pool]) {
      await work(p, 'Après');
      expect(await update(p)).toMatchObject({ status: 'upToDate', sharing: { password: false, waiting: false } });
      expect(before.opensKeyFile(p.folder)).toBe(false);
      const readable = before.reads(p.folder);
      expect(readable.length).toBeGreaterThan(0);
      expect(copiesIn(p.folder).length).toBeGreaterThan(readable.length);
    }

    const mallory = await restoredAs('Mallory', path);
    expect(await call(mallory, 'projectcopy.look', { folderPath: school.folder })).toMatchObject({ opens: false, keyChanged: true, proofs: { password: false, recovery: true } });
    expect(await refusal(open(mallory, school.folder))).toMatchObject({ details: { proof: 'needed' } });
    expect(await refusal(open(mallory, school.folder, { password: FIRST }))).toMatchObject({ details: { proof: 'password' } });
    expect(await refusal(open(mallory, school.folder, { passphrase: words }))).toMatchObject({ details: { proof: 'recovery' } });

    const { found } = await open(mallory, school.folder, { passphrase: fresh });
    expect(found.continuations.length).toBeGreaterThan(0);
    // Les clés d'avant suivent dans la nouvelle : aucune copie du dossier n'est devenue illisible pour Alice.
    expect(projectKeysOf(alice.requireSession()).ring(school.id)!.ids()).toEqual(expect.arrayContaining(closing(school.folder)));
  });

  it('dossier absent au moment du geste : rien de neuf n’y part sous l’ancienne clé, il est nommé, et suit à son retour', async () => {
    const [school, pool] = [await project('École'), await project('Piscine')];
    await call(alice, 'projectcopy.setPassword', { projectId: pool.id, password: FIRST });
    const before = secretsOf(alice);
    const old = closing(pool.folder);
    renameSync(pool.folder, `${pool.folder}-parti`);
    expect(await report()).toMatchObject({ folders: 2, withPassword: [{ projectName: 'Piscine' }], renewal: null });
    await renew();
    for (const p of [school, pool]) await update(p);
    expect(await report()).toMatchObject({ withPassword: [], dropped: [{ projectName: 'Piscine' }], renewal: { done: 1, total: 2, left: [{ projectName: 'Piscine' }], elsewhere: [] } });
    expect((await report()).renewal!.left[0]!.reason).toMatch(/le dossier n’y est plus/);
    expect(await state(pool)).toMatchObject({ status: 'waiting', sharing: { waiting: true, dropped: true } });

    // Le compte survit à un arrêt de l'application.
    await alice.shutdown();
    alice = appOf('Alice');
    await call(alice, 'workspace.open', { directory: home(), password: NEXT_PW });
    expect((await report()).renewal).toMatchObject({ done: 1, total: 2 });

    renameSync(`${pool.folder}-parti`, pool.folder);
    expect(closing(pool.folder)).toEqual(old);
    expect(await update(pool)).toMatchObject({ status: 'upToDate' });
    expect((await report()).renewal).toBeNull();
    expect(before.opensKeyFile(pool.folder)).toBe(false);
    expect(copiesIn(pool.folder).length).toBeGreaterThan(before.reads(pool.folder).length);

    // Signalé jusqu'à un choix : un nouveau mot de passe, ou « Je ne le partage plus ».
    expect((await report()).dropped).toHaveLength(1);
    expect(await call(alice, 'projectcopy.acknowledge', { projectId: pool.id, what: 'password' })).toMatchObject({ sharing: { dropped: false } });
    expect((await report()).dropped).toEqual([]);
  });

  it('un nouveau mot de passe fait disparaître l’avis, et l’ancien n’ouvre plus', async () => {
    const school = await project('École');
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: FIRST });
    await renew();
    await update(school);
    expect((await state(school)).sharing).toEqual({ password: false, waiting: false, dropped: true });
    expect((await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: SECOND })).sharing).toEqual({ password: true, waiting: false, dropped: false });
    const bob = await station('Bob');
    expect(await refusal(open(bob, school.folder, { password: FIRST }))).toMatchObject({ details: { proof: 'password' } });
    expect((await open(bob, school.folder, { password: SECOND })).found.continuations).toHaveLength(1);
  });

  it('projet à la corbeille : sa clé change aussi, et rien n’est attendu de lui', async () => {
    const [school, pool, park] = [await project('École'), await project('Piscine'), await project('Parc')];
    const ids = () => new Map(keyRows(alice.requireSession().db).map((r) => [r.project_id, openedRow(alice.requireSession().db, r).file.keyId]));
    renameSync(park.folder, `${park.folder}-parti`);
    await trash(pool);
    const before = ids();
    expect(before.size).toBe(3);
    await renew();
    const after = ids();
    for (const [id, keyId] of before) expect(after.get(id)).not.toBe(keyId);
    await update(school);
    expect((await report()).renewal).toMatchObject({ total: 2, left: [{ projectName: 'Parc' }] });
  });

  it('sans aucun projet rangé dans un dossier : rien n’est tiré, rien n’est dit', async () => {
    await renew();
    expect(readProjectsKeys(alice.requireSession().db)).toBeNull();
    expect(await report()).toEqual({ folders: 0, withPassword: [], dropped: [], renewal: null });
  });

  it('mesure : 100 dossiers changent de clé en moins de 20 secondes', async () => {
    const school = await project('École');
    const { db } = alice.requireSession();
    const projects = readProjectsKeys(db)!.now;
    alice.requireSession().tx(() => {
      for (let i = 0; i < 99; i++) {
        const file = drawProjectKey({ folderId: randomUUID(), projectId: school.id }, projects, null);
        db.run("INSERT INTO project_copy_keys (folder_id, project_id, key_file, known_sha256) VALUES (?, ?, ?, '[]')", file.folderId, school.id, serializeKeyFile(file));
      }
    });
    const start = performance.now();
    await renew();
    const all = performance.now() - start;
    console.log(`[mesure] renouvellement entier, 100 dossiers : ${Math.round(all)} ms`);
    expect(all).toBeLessThan(20_000);
    expect(keyRows(db)).toHaveLength(100);
  });
});

describe('arrêt pendant le geste', () => {
  const snapshot = () => {
    const { db } = alice.requireSession();
    return { projects: readProjectsKeys(db)!.now.keyId, folders: keyRows(db).map((r) => openedRow(db, r).file.keyId) };
  };

  it('avant la bascule : rien n’a changé, ni dans la base ni dans les dossiers', async () => {
    const [school, pool] = [await project('École'), await project('Piscine')];
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: FIRST });
    const before = snapshot();
    const files = [school, pool].map((p) => readFileSync(keyPathIn(p.folder), 'utf8'));
    const cuts: [string, () => void][] = [
      ['chiffrement de la copie', () => vi.spyOn(SqliteDb.prototype, 'rekey').mockImplementationOnce(() => { throw new Error('essai de coupure'); })],
      ['bascule', () => vi.spyOn(SqliteDb.prototype, 'replaceFile').mockImplementationOnce(() => { throw new Error('essai de coupure'); })],
    ];
    for (const [where, cut] of cuts) {
      cut();
      expect(await refusal(renew()), where).toMatchObject({ message: expect.stringContaining('rien n’a été changé') });
      expect(snapshot(), where).toEqual(before);
      expect(await report(), where).toMatchObject({ renewal: null, dropped: [], withPassword: [{ projectName: 'École' }] });
    }
    // Coupé au milieu des dossiers, dans la copie : la transaction n'en laisse aucun changé.
    const run = SqliteDb.prototype.run;
    let written = 0;
    const half = vi.spyOn(SqliteDb.prototype, 'run').mockImplementation(function (this: SqliteDb, text: string, ...args: unknown[]) {
      if (text.includes('INSERT INTO project_copy_keys') && ++written === 2) throw new Error('essai de coupure');
      return run.call(this, text, ...args);
    });
    expect(await refusal(renew())).not.toBeNull();
    expect(written).toBe(2);
    half.mockRestore();
    expect(snapshot()).toEqual(before);
    expect([school, pool].map((p) => readFileSync(keyPathIn(p.folder), 'utf8'))).toEqual(files);
    expect(await call(alice, 'workspace.keyStatus')).toMatchObject({ passwordSet: true });
    await renew();
  });

  it('juste après la bascule, puis après chacun des cinq dossiers : la liste est juste, et chaque dossier reste cohérent', async () => {
    const projects: Project[] = [];
    for (const name of ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq']) projects.push(await project(name));
    const before = secretsOf(alice);
    // Tous absents : la base a basculé, aucun dossier n'a suivi. L'application s'arrête là.
    for (const p of projects) renameSync(p.folder, `${p.folder}-parti`);
    await renew();
    for (const [i, p] of projects.entries()) {
      await alice.shutdown();
      alice = appOf('Alice');
      await call(alice, 'workspace.open', { directory: home(), password: NEXT_PW });
      const { renewal } = await report();
      expect(renewal).toMatchObject({ done: i, total: 5 });
      expect(renewal!.left.map((x) => x.projectName).sort()).toEqual(projects.slice(i).map((x) => x.name).sort());
      // Resté en arrière : son ancien fichier ouvre toutes les copies qui s'y trouvent.
      renameSync(`${p.folder}-parti`, p.folder);
      expect(before.reads(p.folder)).toEqual(copiesIn(p.folder));
      // Le fichier de clé seul ne suffit pas à dire « fait ».
      COPY_HOOKS.step = (_step, path) => {
        if (path.includes('copie-')) throw Object.assign(new Error('essai de coupure'), { code: 'EIO' });
      };
      // Le contrôle de l'ouverture a pu voir le dossier encore absent, et répondre pour ce premier essai.
      await vi.waitFor(async () => {
        expect((await update(p)).status).not.toBe('upToDate');
        expect(before.opensKeyFile(p.folder)).toBe(false);
      }, { timeout: 15_000, interval: 50 });
      expect((await report()).renewal).toMatchObject({ done: i });
      delete COPY_HOOKS.step;
      expect(await update(p)).toMatchObject({ status: 'upToDate' });
    }
    expect((await report()).renewal).toBeNull();
  }, 60_000);

  it('copie en cours au moment du geste : elle n’est jamais dite « à jour », une autre suit, et elle quitte le dossier à son tour', async () => {
    const school = await project('École');
    const before = secretsOf(alice);
    await work(school, 'Pendant');
    const steps: string[] = [];
    let renewed: Promise<unknown> | null = null;
    COPY_HOOKS.step = async (step, path) => {
      if (!path.includes('copie-') || renewed !== null) return;
      steps.push(step);
      // Publiée, pas encore relue : elle est dans le dossier, fermée avec la clé d'avant.
      if (step === 'verify') await (renewed = renew());
    };
    const during = await update(school);
    expect(steps).toContain('verify');
    expect(during.status).not.toBe('upToDate');
    const late = before.reads(school.folder);
    expect(late.length).toBeGreaterThanOrEqual(2);
    expect((await report()).renewal).toMatchObject({ done: 0, total: 1 });
    delete COPY_HOOKS.step;
    expect(await update(school)).toMatchObject({ status: 'upToDate' });
    expect(closing(school.folder)).toContain(keyFileIn(school.folder).keyId);
    expect(sql(alice, 'SELECT file_name FROM project_copies').length).toBe(copiesIn(school.folder).length);
    for (const title of ['b', 'c', 'd']) {
      await work(school, title);
      await update(school);
    }
    expect(before.reads(school.folder)).toEqual([]);
  });

  it('Espace de travail repris par un autre poste juste avant la bascule : rien n’a changé', async () => {
    await project('École');
    const before = snapshot();
    const session = alice.requireSession();
    const owned = session.requireLockOwned.bind(session);
    let asked = 0;
    // Contrôles du geste, avant la première écriture, puis juste avant la bascule.
    const lock = vi.spyOn(session, 'requireLockOwned').mockImplementation(() => {
      if (++asked === 3) throw new Error('verrou perdu');
      owned();
    });
    expect(await refusal(renew())).not.toBeNull();
    lock.mockRestore();
    expect(asked).toBe(3);
    expect(snapshot()).toEqual(before);
  });
});

describe('dossiers qui ne peuvent pas suivre', () => {
  it('fichier de clé plein : refusé avant toute écriture, avec le nom ; un projet à la corbeille ne bloque rien', async () => {
    const school = await project('École');
    const keys = projectKeysOf(alice.requireSession());
    for (let i = 0; i < PROJECT_KEY_MAX_PREVIOUS; i++) await keys.renew(school.id, null);
    const full = keys.ring(school.id)!.ids();
    expect(full).toHaveLength(PROJECT_KEY_MAX_PREVIOUS + 1);
    const refused = await refusal(renew());
    expect(refused).toMatchObject({ code: 'CONFLICT', details: { reason: 'keyCrowded' }, message: expect.stringContaining('École') });
    expect(keys.ring(school.id)!.ids()).toEqual(full);
    // Le mot de passe seul se change toujours.
    await call(alice, 'workspace.setPassword', { current: SPACE_PW, password: NEXT_PW });

    // À la corbeille, ce conseil ne se suit pas : les 64 clés les plus récentes sont gardées, la plus ancienne est perdue.
    await trash(school);
    await renew(NEXT_PW, SPACE_PW);
    const { db } = alice.requireSession();
    const ids = openedRow(db, keyRows(db)[0]!).ring.ids();
    expect(ids.slice(1)).toEqual(full.slice(0, PROJECT_KEY_MAX_PREVIOUS));
  }, 60_000);

  it('dossier repris par un autre Espace de travail : nommé à part, laissé tel quel, jusqu’à « J’ai compris »', async () => {
    const school = await project('École');
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: FIRST });
    const bob = await station('Bob');
    await take(bob, school.folder, { password: FIRST });
    const theirs = readFileSync(keyPathIn(school.folder), 'utf8');
    await work(school, 'Chez Alice');
    expect(await update(school)).toMatchObject({ waiting: { cause: 'otherFolder' } });
    await renew();
    await update(school);
    expect(readFileSync(keyPathIn(school.folder), 'utf8')).toBe(theirs);
    expect((await report()).renewal).toEqual({ done: 0, total: 0, left: [], elsewhere: [{ projectId: school.id, projectName: 'École' }] });
    expect((await call(alice, 'projectcopy.keysSeen', {})).renewal).toBeNull();
  });
});

describe('retour à une sauvegarde d’avant', () => {
  /** L'ancien détenteur n'ouvre pas la copie qui suit. */
  const closedTo = async (before: ReturnType<typeof secretsOf>, p: Project, app: BackendApp) => {
    const old = new Set(copiesIn(p.folder));
    await work(p, 'Après la reprise', app);
    expect(await update(p, app)).toMatchObject({ status: 'upToDate' });
    const added = copiesIn(p.folder).filter((n) => !old.has(n));
    expect(added).toHaveLength(1);
    expect(before.opensKeyFile(p.folder)).toBe(false);
    expect(before.reads(p.folder)).not.toContain(added[0]);
  };

  it('avec la feuille du moment : tout revient, et le renouvellement n’est pas annulé', async () => {
    const school = await project('École');
    const words = await sheet();
    const path = await backup();
    const before = secretsOf(alice);
    await renew();
    await work(school, 'Entre-temps');
    await update(school);
    await call(alice, 'workspace.close', {});
    const back = await restoredAs('Retour', path);
    await take(back, school.folder, { passphrase: words });
    expect(sql(back, 'SELECT title FROM items WHERE project_id = ? ORDER BY title', school.id)).toEqual([{ title: 'Avant' }, { title: 'Entre-temps' }]);
    await closedTo(before, school, back);
  });

  it('avec le mot de passe du projet choisi depuis : la même chose', async () => {
    const school = await project('École');
    const path = await backup();
    const before = secretsOf(alice);
    await renew();
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: SECOND });
    await update(school);
    await call(alice, 'workspace.close', {});
    const back = await restoredAs('Retour', path);
    await take(back, school.folder, { password: SECOND });
    // Rien ne distingue ce fichier de celui d'une personne écartée : clé neuve, mot de passe à redonner.
    expect((await state(school, back)).sharing).toMatchObject({ password: false, dropped: true });
    await closedTo(before, school, back);
  });

  it('sans rien : « Retrouver le dossier… » donne une clé neuve que l’ancien détenteur n’ouvre pas', async () => {
    const school = await project('École');
    const path = await backup();
    const before = secretsOf(alice);
    await renew();
    await update(school);
    await call(alice, 'workspace.close', {});
    const back = await restoredAs('Retour', path);
    await call(back, 'projectfolder.relocate', { projectId: school.id, folderPath: school.folder });
    await closedTo(before, school, back);
  });

  it('sauvegarde faite avant d’avoir retrouvé ses dossiers : la clé des projets est neuve quand même', async () => {
    const school = await project('École');
    const first = await backup();
    await call(alice, 'workspace.close', {});
    const middle = await restoredAs('Milieu', first);
    await until(() => expect(sql(middle, 'SELECT 1 FROM workspace_meta WHERE key = ?', PROJECTS_KEY_DUE_META)).toEqual([]));
    const second = await backup(SPACE_PW, middle);
    const before = secretsOf(middle);
    const middleKey = readProjectsKeys(middle.requireSession().db)!.now.keyId;
    await call(middle, 'workspace.close', {});
    const last = await restoredAs('Fin', second);
    await until(() => expect(sql(last, 'SELECT 1 FROM workspace_meta WHERE key = ?', PROJECTS_KEY_DUE_META)).toEqual([]));
    expect(readProjectsKeys(last.requireSession().db)!.now.keyId).not.toBe(middleKey);
    await call(last, 'projectfolder.relocate', { projectId: school.id, folderPath: school.folder });
    await closedTo(before, school, last);
  });

  it('dossier absent au renouvellement, puis revenu : la sauvegarde l’ouvre encore, et l’écran prévient', async () => {
    const school = await project('École');
    const path = await backup();
    renameSync(school.folder, `${school.folder}-parti`);
    await renew();
    await call(alice, 'workspace.close', {});
    renameSync(`${school.folder}-parti`, school.folder);
    const back = await restoredAs('Retour', path);
    expect(await call(back, 'projectcopy.look', { folderPath: school.folder })).toMatchObject({ opens: true, opensFromBefore: true, keyChanged: false });
    await take(back, school.folder);
    expect(await call(back, 'projectcopy.look', { folderPath: school.folder })).toMatchObject({ opens: true, opensFromBefore: false });
  });

  it('état remis tel quel : les copies s’arrêtent, et la feuille reprend le dossier sans rouvrir à l’ancien détenteur', async () => {
    const [school, pool] = [await project('École'), await project('Piscine')];
    const words = await sheet();
    await keepImage();
    const before = secretsOf(alice);
    await renew();
    for (const p of [school, pool]) await update(p);
    await backToImage();
    const present = copiesIn(school.folder);
    await work(school, 'Après le retour');
    expect(await update(school)).toMatchObject({ status: 'waiting', waiting: { cause: 'key' }, keyRefusal: 'unknown' });
    expect(copiesIn(school.folder)).toEqual(present);
    expect(await call(alice, 'projectcopy.look', { folderPath: school.folder })).toMatchObject({ mine: true, opens: false, keyChanged: true });
    await take(alice, school.folder, { passphrase: words });
    await closedTo(before, school, alice);
    // L'autre dossier attend toujours son geste : rien n'y part non plus.
    expect(await update(pool)).toMatchObject({ keyRefusal: 'unknown' });
  });

  it('état remis tel quel, projet que cette base n’avait pas encore rangé : la reprise tire aussi une clé des projets neuve', async () => {
    await project('École');
    const words = await sheet();
    const { id } = await call(alice, 'projects.create', { name: 'Piscine', methodKey: METHOD_KEY });
    await keepImage();
    const before = secretsOf(alice);
    const folder = join(env.root, 'entreprise', 'Piscine');
    mkdirSync(folder);
    const pool: Project = { id, name: 'Piscine', folder };
    await call(alice, 'projectfolder.move', { projectId: id, folderPath: folder });
    await update(pool);
    await renew();
    await update(pool);
    await backToImage();
    await take(alice, folder, { passphrase: words });
    await closedTo(before, pool, alice);
  });

  it('« Remettre le bon fichier » devant une clé inconnue : clés neuves, mot de passe à redonner, l’autre fichier gardé', async () => {
    const school = await project('École');
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: FIRST });
    await keepImage();
    const before = secretsOf(alice);
    await renew();
    await update(school);
    const theirs = readFileSync(keyPathIn(school.folder), 'utf8');
    await backToImage();
    expect(await update(school)).toMatchObject({ keyRefusal: 'unknown' });
    expect(await call(alice, 'projectcopy.restoreKey', { projectId: school.id })).toMatchObject({ status: 'upToDate', keyRefusal: null, sharing: { password: false, waiting: false, dropped: true } });
    await closedTo(before, school, alice);
    const kept = readdirSync(join(school.folder, '.project-os')).filter((n) => parseProjectCopyName(n) === null && n.endsWith('.json') && readFileSync(join(school.folder, '.project-os', n), 'utf8') === theirs);
    expect(kept).toHaveLength(1);
  });

  it('« Remettre le bon fichier » coupé avant le dossier : l’ancienne clé n’est jamais posée', async () => {
    const school = await project('École');
    await keepImage();
    const before = secretsOf(alice);
    await renew();
    await update(school);
    await backToImage();
    await update(school);
    let cut = 0;
    COPY_HOOKS.step = (step) => {
      if (step !== 'aside') return;
      cut += 1;
      throw Object.assign(new Error('essai de coupure'), { code: 'EIO' });
    };
    await refusal(call(alice, 'projectcopy.restoreKey', { projectId: school.id }));
    delete COPY_HOOKS.step;
    expect(cut).toBe(1);
    expect(await update(school)).toMatchObject({ keyRefusal: 'unknown' });
    expect(before.opensKeyFile(school.folder)).toBe(false);
    rmSync(keyPathIn(school.folder));
    await update(school);
    expect(before.opensKeyFile(school.folder)).toBe(false);
  });

  it('projet rangé après la sauvegarde, puis clé renouvelée avant d’avoir rouvert son dossier : la feuille ou le mot de passe le rend encore', async () => {
    await project('École');
    const words = await sheet();
    const path = await backup();
    const [pool, park] = [await project('Piscine'), await project('Parc')];
    await call(alice, 'projectcopy.setPassword', { projectId: park.id, password: FIRST });
    const before = secretsOf(alice);
    await call(alice, 'workspace.close', {});
    const back = await restoredAs('Retour', path);
    await renew(SPACE_PW, NEXT_PW, back);
    for (const [p, proof] of [[pool, { passphrase: words }], [park, { password: FIRST }]] as const) {
      expect(await refusal(open(back, p.folder))).toMatchObject({ details: { proof: 'needed' } });
      await take(back, p.folder, proof);
      expect(sql(back, 'SELECT title FROM items WHERE project_id = ?', p.id)).toEqual([{ title: 'Avant' }]);
      await closedTo(before, p, back);
    }
    expect((await report(back)).dropped).toMatchObject([{ projectName: 'Parc' }]);
  });

  it('clé d’un projet changée avant que la clé des projets ait été tirée : une coupure ne laisse aucun dossier illisible', async () => {
    const [school, pool] = [await project('École'), await project('Piscine')];
    const { db } = alice.requireSession();
    markProjectsKeyDue(db);
    const old = readProjectsKeys(db)!.now.keyId;
    const run = SqliteDb.prototype.run;
    let written = 0;
    const half = vi.spyOn(SqliteDb.prototype, 'run').mockImplementation(function (this: SqliteDb, text: string, ...args: unknown[]) {
      if (text.includes('INSERT INTO project_copy_keys') && ++written === 1) throw new Error('essai de coupure');
      return run.call(this, text, ...args);
    });
    expect(await refusal(call(alice, 'projectcopy.changeKey', { projectId: school.id, password: null }))).not.toBeNull();
    half.mockRestore();
    expect(readProjectsKeys(db)!.now.keyId).toBe(old);
    for (const row of keyRows(db)) expect(openedRow(db, row).ring.ids()).toHaveLength(1);
    await call(alice, 'projectcopy.changeKey', { projectId: school.id, password: null });
    expect(readProjectsKeys(db)!.now.keyId).not.toBe(old);
    expect(keyRows(db).map((row) => openedRow(db, row).ring.ids().length).sort()).toEqual([1, 2]);
    expect(await update(pool)).toMatchObject({ status: 'upToDate' });
  });

  it('migration rejouée sur une base sortie d’une sauvegarde : elle pose la marque', async () => {
    const school = await project('École');
    const path = await backup();
    await call(alice, 'workspace.close', {});
    const back = await restoredAs('Retour', path);
    const { db } = back.requireSession();
    await until(() => expect(sql(back, 'SELECT 1 FROM workspace_meta WHERE key = ?', PROJECTS_KEY_DUE_META)).toEqual([]));
    expect(sql(back, 'SELECT project_id FROM project_folder_traces')).toEqual([{ project_id: school.id }]);
    const last = projectcopyMigrations.find((m) => m.id === 'projectcopy.0005_renewal')!;
    back.requireSession().tx(() => {
      db.exec('ALTER TABLE project_copy_keys DROP COLUMN password_dropped_at; ALTER TABLE project_copy_keys DROP COLUMN renewal; ALTER TABLE project_copies DROP COLUMN key_id');
      last.up(db);
    });
    expect(sql(back, 'SELECT 1 AS x FROM workspace_meta WHERE key = ?', PROJECTS_KEY_DUE_META)).toEqual([{ x: 1 }]);
  });
});

describe('fichier de clé fabriqué par l’ancien détenteur', () => {
  /** Fichier qu'il pose : une clé à lui, fermée aussi pour la feuille, dont la partie publique est dans sa sauvegarde. */
  const plant = (p: Project, projects: { keyId: string; key: Buffer }): ProjectKeyFile => {
    const forged = drawProjectKey(identityIn(p.folder), projects, recoveryReference(alice.requireSession().db));
    writeFileSync(keyPathIn(p.folder), serializeKeyFile(forged));
    return forged;
  };

  it('fermé avec la clé des projets d’avant : jamais suivi seul ; repris avec la feuille, sa clé ne ferme rien', async () => {
    const school = await project('École');
    const words = await sheet();
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: FIRST });
    const old = readProjectsKeys(alice.requireSession().db)!.now;
    await renew();
    await update(school);
    const mine = keyFileIn(school.folder).keyId;
    const forged = plant(school, old);
    await work(school, 'Après');
    const known = new Set(copiesIn(school.folder));
    expect(await update(school)).toMatchObject({ keyRefusal: 'foreign' });
    expect(closing(school.folder, copiesIn(school.folder).filter((n) => !known.has(n)))).toEqual([mine]);
    expect(await call(alice, 'projectcopy.look', { folderPath: school.folder })).toMatchObject({ opens: false });
    expect(await refusal(open(alice, school.folder))).toMatchObject({ details: { proof: 'needed' } });
    expect((await state(school)).sharing.dropped).toBe(true);
    await call(alice, 'projectcopy.adoptKey', { projectId: school.id });
    expect(keyFileIn(school.folder).keyId).toBe(forged.keyId);
    await take(alice, school.folder, { passphrase: words });
    await work(school, 'Repris');
    expect(await update(school)).toMatchObject({ status: 'upToDate', keyRefusal: null, sharing: { password: false, dropped: true } });
    expect([mine, forged.keyId]).not.toContain(keyFileIn(school.folder).keyId);
    expect(closing(school.folder)).not.toContain(forged.keyId);
  });

  it('fermé avec une clé des projets tirée au hasard : les copies s’arrêtent ; repris avec la feuille, sa clé ne ferme rien', async () => {
    const school = await project('École');
    const words = await sheet();
    await renew();
    // Le mot de passe est dans la base ; le fichier trouvé n'en a pas.
    await call(alice, 'projectcopy.setPassword', { projectId: school.id, password: FIRST });
    await update(school);
    const mine = keyFileIn(school.folder).keyId;
    const forged = plant(school, { keyId: randomUUID(), key: randomBytes(32) });
    await work(school, 'Après');
    expect(await update(school)).toMatchObject({ status: 'waiting', keyRefusal: 'unknown' });
    await take(alice, school.folder, { passphrase: words });
    expect(await update(school)).toMatchObject({ status: 'upToDate', keyRefusal: null, sharing: { password: false, dropped: true } });
    expect([mine, forged.keyId]).not.toContain(keyFileIn(school.folder).keyId);
    expect(closing(school.folder)).not.toContain(forged.keyId);
    // Le bon fichier remis à sa place : la même issue, sans preuve.
    const next = plant(school, { keyId: randomUUID(), key: randomBytes(32) });
    expect(await call(alice, 'projectcopy.restoreKey', { projectId: school.id })).toMatchObject({ status: 'upToDate', keyRefusal: null });
    expect(closing(school.folder)).not.toContain(next.keyId);
  });

  it('fermé en citant une clé des projets d’aujourd’hui, qui ne l’ouvre pas : sa clé ne ferme rien', async () => {
    const school = await project('École');
    const words = await sheet();
    await renew();
    await update(school);
    const { keyId } = readProjectsKeys(alice.requireSession().db)!.now;
    const forged = plant(school, { keyId, key: randomBytes(32) });
    await take(alice, school.folder, { passphrase: words });
    await work(school, 'Repris');
    expect(await update(school)).toMatchObject({ status: 'upToDate', keyRefusal: null });
    expect(keyFileIn(school.folder).keyId).not.toBe(forged.keyId);
    expect(closing(school.folder)).not.toContain(forged.keyId);
  });

  it('fiche du dossier réécrite, au nom d’un autre et sous un autre numéro : sa clé ne ferme rien', async () => {
    const school = await project('École');
    const words = await sheet();
    await renew();
    await update(school);
    const marker = join(school.folder, PROJECT_FOLDER_MARKER);
    writeFileSync(marker, JSON.stringify({ ...JSON.parse(readFileSync(marker, 'utf8')), folderId: randomUUID(), workspaceId: randomUUID() }));
    const forged = plant(school, { keyId: randomUUID(), key: randomBytes(32) });
    expect(await call(alice, 'projectcopy.look', { folderPath: school.folder })).toMatchObject({ mine: false });
    await take(alice, school.folder, { passphrase: words });
    await work(school, 'Repris');
    expect(await update(school)).toMatchObject({ status: 'upToDate', keyRefusal: null });
    expect(keyFileIn(school.folder).keyId).not.toBe(forged.keyId);
    expect(closing(school.folder)).not.toContain(forged.keyId);
  });

  it('deux suites : celle d’ici, gardée à part, est déjà fermée avec la clé neuve', async () => {
    const school = await project('École');
    const words = await sheet();
    await keepImage();
    await work(school, 'Suite du dossier');
    await update(school);
    await backToImage();
    await work(school, 'Suite d’ici');
    const forged = plant(school, { keyId: randomUUID(), key: randomBytes(32) });
    const present = new Set(copiesIn(school.folder));
    const { found } = await open(alice, school.folder, { passphrase: words });
    expect(found.continuations).toMatchObject([{ relation: 'split' }]);
    await take(alice, school.folder, { passphrase: words });
    expect(sql(alice, "SELECT title FROM items WHERE title LIKE 'Suite%'")).toEqual([{ title: 'Suite du dossier' }]);
    const kept = copiesIn(school.folder).filter((n) => !present.has(n));
    expect(kept.length).toBeGreaterThan(0);
    expect(closing(school.folder)).not.toContain(forged.keyId);
    expect(new Set(closing(school.folder, kept))).toEqual(new Set([keyFileIn(school.folder).keyId]));
    // Elle se rouvre d'ici : la clé neuve est bien celle que la base a retenue.
    expect((await open(alice, school.folder)).found.continuations).toMatchObject([{ relation: 'split' }]);
  });

  it('clé renouvelée pendant la reprise : la reprise s’arrête, et rien d’ici ne reste sous l’ancienne clé', async () => {
    const school = await project('École');
    await keepImage();
    await work(school, 'Suite du dossier');
    await update(school);
    await backToImage();
    await work(school, 'Suite d’ici');
    const before = secretsOf(alice);
    const present = copiesIn(school.folder);
    let renewed = false;
    COPY_HOOKS.step = async (_step, path) => {
      if (renewed || !path.includes('copie-')) return;
      renewed = true;
      await renew();
    };
    expect(await refusal(take(alice, school.folder))).toMatchObject({ code: 'CONFLICT', details: { reason: 'changed' } });
    delete COPY_HOOKS.step;
    expect(renewed).toBe(true);
    expect(copiesIn(school.folder)).toEqual(present);
    expect(before.reads(school.folder)).toEqual(present);
    expect(sql(alice, "SELECT title FROM items WHERE title LIKE 'Suite%'")).toEqual([{ title: 'Suite d’ici' }]);
  });

  it('second renouvellement juste avant de noter le premier « fini » : le dossier attend encore', async () => {
    const school = await project('École');
    await renew();
    const write = FolderAccess.prototype.write;
    let again = false;
    const late = vi.spyOn(FolderAccess.prototype, 'write').mockImplementation(async function (this: FolderAccess, fn: () => void) {
      if (!again && fn.toString().includes("renewal = 'done'")) {
        again = true;
        await renew(NEXT_PW, SPACE_PW);
      }
      return write.call(this, fn);
    });
    await update(school);
    late.mockRestore();
    expect(again).toBe(true);
    expect((await report()).renewal).toMatchObject({ done: 0, total: 1 });
    await update(school);
    expect((await report()).renewal).toBeNull();
  });

  it('63 anciennes clés déjà : la reprise et « Remettre le bon fichier » n’en font tomber aucune', async () => {
    const school = await project('École');
    const words = await sheet();
    const keys = projectKeysOf(alice.requireSession());
    for (let i = 0; i < PROJECT_KEY_MAX_PREVIOUS - 1; i++) await keys.renew(school.id, null);
    const all = keys.ring(school.id)!.ids();
    plant(school, { keyId: randomUUID(), key: randomBytes(32) });
    expect(await refusal(take(alice, school.folder, { passphrase: words }))).not.toBeNull();
    expect(keys.ring(school.id)!.ids()).toEqual(all);
    expect(await call(alice, 'projectcopy.restoreKey', { projectId: school.id })).toMatchObject({ status: 'upToDate' });
    expect(keys.ring(school.id)!.ids()).toEqual(expect.arrayContaining(all));
    plant(school, { keyId: randomUUID(), key: randomBytes(32) });
    expect(await refusal(call(alice, 'projectcopy.restoreKey', { projectId: school.id }))).toMatchObject({ details: { reason: 'keyCrowded' } });
    expect(keys.ring(school.id)!.ids()).toEqual(expect.arrayContaining(all));
  }, 60_000);

  it('clé au bon numéro, mais d’une autre valeur : refusé aussi', async () => {
    const school = await project('École');
    const wanted = keyFileIn(school.folder);
    const forged = { ...drawProjectKey(identityIn(school.folder), { keyId: randomUUID(), key: randomBytes(32) }, null), keyId: wanted.keyId };
    writeFileSync(keyPathIn(school.folder), serializeKeyFile(forged));
    expect(await update(school)).toMatchObject({ keyRefusal: 'foreign' });
  });
});
