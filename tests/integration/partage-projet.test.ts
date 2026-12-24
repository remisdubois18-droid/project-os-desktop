/**
 * D-485, chantier `reprise-projet`, demande B : mot de passe d'un projet et « Changer la clé du projet ». Vrais Espaces de travail, vrai
 * dossier temporaire. Les mots de passe sont des valeurs d'essai.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { sharedFolders } from '../../src/backend/shared/folders';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { parseProjectCopyName, projectKeyFileName, type FolderOpened, type FolderProof } from '../../src/core/contracts/project-copy';
import { PROJECT_FOLDER_MARKER } from '../../src/core/contracts/project-folder';
import { demenagementMethod, METHOD_KEY, sql, testEnv, type TestEnv } from './f1a-montage';

const [SPACE_PW, FIRST, SECOND] = ['espace', 'projet-un', 'projet-deux'].map((x) => `valeur-d-essai-${x}`) as [string, string, string];
const TIMES = { ...COPY_TIMES };

let env: TestEnv;
let folder: string;
let alice: BackendApp;
let bob: BackendApp;
let projectId: string;
let keyPath: string;

const call = (app: BackendApp, m: string, p?: unknown): Promise<any> => (app.call as (m: string, p?: unknown) => Promise<any>).call(app, m, p);
const vaults = new Map<string, MemorySecretStore>();
const appOf = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: vaults.get(name)! });
const station = async (name: string): Promise<BackendApp> => {
  vaults.set(name, new MemorySecretStore());
  const app = appOf(name);
  await app.call('workspace.create', { directory: join(env.root, 'espaces', name), name: `Espace de ${name}`, password: SPACE_PW, rememberOnStation: true });
  return app;
};
/** Project OS fermé puis rouvert sur le même Espace de travail. */
async function reopenAlice(): Promise<void> {
  await alice.shutdown();
  alice = appOf('Alice');
  await call(alice, 'workspace.open', { directory: join(env.root, 'espaces', 'Alice') });
}
const refusal = (work: Promise<unknown>) => work.then(() => null, (e: unknown) => e as { code: string; message: string; details?: Record<string, unknown> });
const work = (title: string) => call(alice, 'items.create', { projectId, typeKey: 'action', title });
const setPassword = (password: string | null) => call(alice, 'projectcopy.setPassword', { projectId, password });
const changeKey = (password: string | null) => call(alice, 'projectcopy.changeKey', { projectId, password });
const update = () => call(alice, 'projectcopy.update', { projectId });
const state = () => call(alice, 'projectcopy.state', { projectId });
const copies = (dir = folder) => readdirSync(join(dir, '.project-os')).filter((n) => parseProjectCopyName(n) !== null).sort();
/** Ce qu'un autre ordinateur ouvre dans ce dossier, tous les signataires reconnus. */
async function opened(proof: FolderProof, folderPath = folder): Promise<FolderOpened> {
  const accepted: string[] = [];
  for (;;) {
    const found: FolderOpened = await call(bob, 'projectcopy.open', { folderPath, ...proof, accepted });
    if (found.strangers.length === 0) return found;
    accepted.push(...found.strangers.map((s) => s.fingerprint));
  }
}
/** Reprend le projet, ou le garde (`here`), comme le fait l'écran. */
async function take(app: BackendApp, proof: FolderProof, here = false): Promise<void> {
  const accepted: string[] = [];
  for (;;) {
    const found: FolderOpened = await call(app, 'projectcopy.open', { folderPath: folder, ...proof, accepted });
    if (found.strangers.length > 0) {
      accepted.push(...found.strangers.map((s) => s.fingerprint));
      continue;
    }
    const c = found.continuations[0]!;
    const choice = here ? { kind: 'here', without: [] } : { kind: 'copy', fileId: c.fileId, bodySha256: c.bodySha256, relation: c.relation };
    await call(app, 'projectcopy.take', { folderPath: folder, ...proof, accepted, choice, seen: found.continuations.map((x) => x.fileId), motive: 'Essai' });
    return;
  }
}
/** Clé qui ferme chaque copie du dossier, lue dans son en-tête. */
const closedWith = (names = copies()) => names.map((n) => (JSON.parse(readFileSync(join(folder, '.project-os', n)).toString('latin1').split('\n')[0]!) as { keyId: string }).keyId);
const keyInFolder = () => (JSON.parse(readFileSync(keyPath, 'utf8')) as { keyId: string }).keyId;
/** Dates des suites montrées à cet autre ordinateur. */
const newest = async (proof: FolderProof, folderPath = folder) => (await opened(proof, folderPath)).continuations.map((c) => c.at);

beforeEach(async () => {
  // `answerMs` : sur une machine lente, un dépôt passe trois secondes ; l’essai attend la réponse du geste, pas l’état du moment.
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000, answerMs: 60_000 });
  env = testEnv();
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  alice = await station('Alice');
  bob = await station('Bob');
  await call(alice, 'methods.importDefinition', { definition: demenagementMethod() });
  projectId = (await call(alice, 'projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id;
  await call(alice, 'projectfolder.move', { projectId, folderPath: folder });
  await work('Avant');
  await update();
  const { folderId } = JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8')) as { folderId: string };
  keyPath = join(folder, '.project-os', projectKeyFileName(folderId));
});
afterEach(() => {
  delete COPY_HOOKS.step;
  Object.assign(COPY_TIMES, TIMES);
  env.cleanup();
});

describe('mot de passe du projet', () => {
  it('choisi, changé, retiré : un autre ordinateur ouvre avec celui du moment, et rien n’en reste ailleurs', async () => {
    const journal = () => sql(alice, 'SELECT * FROM events ORDER BY seq');
    const before = journal();
    expect(await state()).toMatchObject({ sharing: { password: false, waiting: false } });
    expect(await setPassword(FIRST)).toMatchObject({ status: 'upToDate', sharing: { password: true, waiting: false } });
    expect((await opened({ password: FIRST })).continuations).toMatchObject([{ relation: 'new', problems: [] }]);

    await setPassword(SECOND);
    expect(await refusal(opened({ password: FIRST }))).toMatchObject({ details: { proof: 'password' } });
    expect((await opened({ password: SECOND })).continuations).toHaveLength(1);

    expect(await setPassword(null)).toMatchObject({ sharing: { password: false, waiting: false } });
    expect(await refusal(opened({ password: SECOND }))).toMatchObject({ code: 'VALIDATION' });
    // Ni au Journal, ni dans le fichier de clé, ni dans ce que la base en garde.
    expect(journal()).toEqual(before);
    const kept = JSON.stringify(sql(alice, 'SELECT * FROM project_copy_keys')) + readFileSync(keyPath, 'utf8');
    for (const word of [FIRST, SECOND]) expect(kept).not.toContain(word);
  });

  it('même règle que l’Espace de travail : trop court ou trop courant, refusé sans rien changer', async () => {
    const before = readFileSync(keyPath, 'utf8');
    for (const [weak, reason] of [['court', /au moins 12 caractères/], ['motdepasse123', /courant/]] as const) {
      const refused = await refusal(setPassword(weak));
      expect(refused).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(reason) });
      expect(await refusal(changeKey(weak))).toMatchObject({ code: 'VALIDATION' });
    }
    expect(readFileSync(keyPath, 'utf8')).toBe(before);
    expect(await state()).toMatchObject({ sharing: { password: false, waiting: false } });
  });

  it('dossier absent : refusé et dit, rien n’a changé', async () => {
    await setPassword(FIRST);
    renameSync(folder, `${folder}-parti`);
    for (const gesture of [setPassword(SECOND), changeKey(SECOND)]) expect(await refusal(gesture)).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Rien n’a changé.') });
    renameSync(`${folder}-parti`, folder);
    await update();
    expect((await opened({ password: FIRST })).continuations).toHaveLength(1);
  });
});

describe('changer la clé du projet', () => {
  it('l’ancien mot de passe n’ouvre plus les nouvelles copies, même avec l’ancien fichier de clé ; le nouveau ouvre tout', async () => {
    await setPassword(FIRST);
    await update();
    const old = copies();
    const stolen = join(env.root, 'ancien-fichier.json');
    copyFileSync(keyPath, stolen);

    expect(await changeKey(SECOND)).toMatchObject({ status: 'upToDate', sharing: { password: true, waiting: false } });
    // Une copie fermée avec la nouvelle clé est déjà là, sans attendre un changement du projet.
    const fresh = copies().filter((name) => !old.includes(name));
    expect(fresh).toHaveLength(1);
    expect(copies()).toEqual(expect.arrayContaining(old));
    await work('Après');
    await update();
    const last = (await state()).copyAt as string;

    expect(await refusal(opened({ password: FIRST }))).toMatchObject({ details: { proof: 'password' } });
    expect(await newest({ password: SECOND })).toEqual([last]);

    // Qui a gardé l'ancien fichier de clé relit ce qu'il pouvait déjà lire, rien de plus.
    const elsewhere = join(env.root, 'copie-du-dossier', 'École');
    mkdirSync(join(elsewhere, '.project-os'), { recursive: true });
    copyFileSync(join(folder, PROJECT_FOLDER_MARKER), join(elsewhere, PROJECT_FOLDER_MARKER));
    for (const name of copies()) copyFileSync(join(folder, '.project-os', name), join(elsewhere, '.project-os', name));
    writeFileSync(join(elsewhere, '.project-os', keyPath.split(/[\\/]/).at(-1)!), readFileSync(stolen));
    const seen = await opened({ password: FIRST }, elsewhere);
    const older = copies().filter((name) => old.includes(name)).length;
    expect(older).toBeGreaterThan(0);
    expect(seen).toMatchObject({ otherKey: copies().length - older, unreadable: 0 });
    expect(seen.continuations.every((c) => c.at < last)).toBe(true);
  });

  it('le mot de passe d’avant est refusé ; sans nouveau mot de passe, seuls l’espace et sa feuille ouvrent', async () => {
    const { words, mark } = (await call(alice, 'workspace.recoveryPrepare', { password: SPACE_PW })) as { words: string[]; mark: string };
    await call(alice, 'workspace.recoveryConfirm', { mark });
    await setPassword(FIRST);
    const before = readFileSync(keyPath, 'utf8');
    expect(await refusal(changeKey(FIRST))).toMatchObject({ code: 'VALIDATION', details: { reason: 'samePassword' } });
    expect(readFileSync(keyPath, 'utf8')).toBe(before);
    expect(await changeKey(null)).toMatchObject({ status: 'upToDate', sharing: { password: false, waiting: false } });
    expect(await call(bob, 'projectcopy.look', { folderPath: folder })).toMatchObject({ proofs: { password: false, recovery: true } });
    expect((await opened({ passphrase: words.join(' ') })).continuations).toHaveLength(1);
    expect(await call(alice, 'projectcopy.look', { folderPath: folder })).toMatchObject({ opens: true });
  });

  it('coupure entre la base et le dossier : une copie se lit toujours, et le changement arrive au passage suivant', async () => {
    await setPassword(FIRST);
    const before = await newest({ password: FIRST });
    const ask = sharedFolders.ask.bind(sharedFolders) as (...args: unknown[]) => Promise<unknown>;
    const cutting = vi.spyOn(sharedFolders, 'ask').mockImplementation(((...args: unknown[]) =>
      args[2] === 'writeSmallFile' && (args[3] as { path: string }).path === keyPath ? Promise.reject(Object.assign(new Error('essai de coupure'), { code: 'EIO' })) : ask(...args)) as never);
    const cut = await changeKey(SECOND);
    expect(cut.sharing).toEqual({ password: true, waiting: true, dropped: false });
    expect(cut.status).not.toBe('upToDate');
    cutting.mockRestore();
    // Le dossier a encore l'ancien fichier de clé, et les copies qu'il ouvre.
    expect(await newest({ password: FIRST })).toEqual(before);

    await reopenAlice();
    await update();
    expect(await state()).toMatchObject({ status: 'upToDate', sharing: { password: true, waiting: false } });
    expect(await newest({ password: SECOND })).toHaveLength(1);
    expect(await refusal(opened({ password: FIRST }))).toMatchObject({ details: { proof: 'password' } });
  });

  it('coupure pendant la nouvelle copie : la clé est changée, l’ancienne copie reste, et la suite se rattrape', async () => {
    await setPassword(FIRST);
    const old = copies();
    COPY_HOOKS.step = (_step, path) => {
      if (path.includes('copie-')) throw Object.assign(new Error('essai de coupure'), { code: 'EIO' });
    };
    expect(await changeKey(SECOND)).toMatchObject({ status: 'waiting', sharing: { password: true, waiting: false } });
    delete COPY_HOOKS.step;
    expect(copies()).toEqual(expect.arrayContaining(old));
    expect(await newest({ password: SECOND })).toHaveLength(1);
    // Fermé là, sans dernier dépôt possible : à la réouverture, rien ne dit « à jour » tant que la copie n'est pas refaite.
    COPY_HOOKS.step = (_step, path) => {
      if (path.includes('copie-')) throw Object.assign(new Error('essai de coupure'), { code: 'EIO' });
    };
    await reopenAlice();
    expect((await state()).status).not.toBe('upToDate');
    delete COPY_HOOKS.step;
    expect(await update()).toMatchObject({ status: 'upToDate', late: false });
    expect(closedWith()).toContain(keyInFolder());
  });

  it('l’écran ne dit jamais « à jour » tant que la copie est fermée avec la clé d’avant', async () => {
    expect(await state()).toMatchObject({ status: 'upToDate' });
    await projectKeysOf(alice.requireSession()).renew(projectId, null);
    expect(await state()).toMatchObject({ status: 'behind', late: false });
    expect(await update()).toMatchObject({ status: 'upToDate' });
  });

  it('copie faite avec la nouvelle clé disparue, et la suivante coupée : toujours pas « à jour »', async () => {
    await changeKey(null);
    const fresh = copies().find((n) => closedWith([n])[0] === keyInFolder())!;
    rmSync(join(folder, '.project-os', fresh));
    COPY_HOOKS.step = (_step, path) => {
      if (path.includes('copie-')) throw Object.assign(new Error('essai de coupure'), { code: 'EIO' });
    };
    await update();
    expect(sql(alice, 'SELECT head_event FROM project_copy_folders')).toEqual([{ head_event: null }]);
    delete COPY_HOOKS.step;
    expect(await update()).toMatchObject({ status: 'upToDate' });
    expect(closedWith()).toContain(keyInFolder());
  });

  it('plus de 32 changements : le projet se reprend encore ailleurs', async () => {
    const keys = projectKeysOf(alice.requireSession());
    for (let i = 0; i < 33; i++) await keys.renew(projectId, null);
    await setPassword(FIRST);
    await update();
    await take(bob, { password: FIRST });
    expect(sql(bob, 'SELECT title FROM items WHERE project_id = ?', projectId)).toEqual([{ title: 'Avant' }]);
    expect(await call(bob, 'projectcopy.changeKey', { projectId, password: SECOND })).toMatchObject({ status: 'upToDate' });
  });
});

describe('ancienne clé remise en service', () => {
  it('base revenue à un état d’avant : rien n’est fermé avec l’ancienne clé, et le geste proposé reprend la nouvelle', async () => {
    await setPassword(FIRST);
    await update();
    const [older] = sql<{ key_file: string; known_sha256: string; placed_sha256: string }>(alice, 'SELECT key_file, known_sha256, placed_sha256 FROM project_copy_keys');
    await changeKey(SECOND);
    const present = copies();
    const db = alice.requireSession().db;
    db.run('UPDATE project_copy_keys SET key_file = ?, known_sha256 = ?, placed_sha256 = ?', older!.key_file, older!.known_sha256, older!.placed_sha256);
    await work('Après le retour');
    expect(await update()).toMatchObject({ status: 'waiting', waiting: { cause: 'key' }, keyRefusal: 'ahead' });
    expect(copies()).toEqual(present);
    expect(await call(alice, 'projectcopy.adoptKey', { projectId })).toMatchObject({ status: 'upToDate', keyRefusal: null });
    expect(closedWith(copies().filter((n) => !present.includes(n)))).toEqual([keyInFolder()]);
    expect(await refusal(opened({ password: FIRST }))).toMatchObject({ details: { proof: 'password' } });
  });

  it('ancien fichier remis, puis projet repris par un autre : c’est dit ; au retour, celui qui avait changé la clé garde la sienne', async () => {
    await setPassword(FIRST);
    await update();
    const old = readFileSync(keyPath);
    await changeKey(null);
    const renewed = keyInFolder();
    writeFileSync(keyPath, old);
    expect((await opened({ password: FIRST })).otherKey).toBeGreaterThan(0);
    await take(bob, { password: FIRST });
    await call(bob, 'items.create', { projectId, typeKey: 'action', title: 'Chez Bob' });
    await call(bob, 'projectcopy.update', { projectId });

    await work('Chez Alice');
    // Ses propres copies, fermées avec sa nouvelle clé, ne sont ni abîmées ni inconnues pour elle.
    const back: FolderOpened = await call(alice, 'projectcopy.open', { folderPath: folder, accepted: [] });
    expect(back).toMatchObject({ otherKey: 0, unreadable: 0 });
    const before = copies();
    await take(alice, {}, true);
    expect(keyInFolder()).toBe(renewed);
    await update();
    const added = copies().filter((n) => !before.includes(n));
    expect(added.length).toBeGreaterThan(0);
    expect(new Set(closedWith(added))).toEqual(new Set([renewed]));
    expect(await refusal(opened({ password: FIRST }))).toMatchObject({ code: 'VALIDATION' });
  });
});
