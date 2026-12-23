/**
 * D-485, chantier `reprise-projet`, demande B : mot de passe d'un projet et « Changer la clé du projet ». Vrais Espaces de travail, vrai
 * dossier temporaire. Les mots de passe sont des valeurs d'essai.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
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
const station = async (name: string): Promise<BackendApp> => {
  const app = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.root, 'espaces', name), name: `Espace de ${name}`, password: SPACE_PW, rememberOnStation: true });
  return app;
};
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
/** Dates des suites montrées à cet autre ordinateur. */
const newest = async (proof: FolderProof, folderPath = folder) => (await opened(proof, folderPath)).continuations.map((c) => c.at);

beforeEach(async () => {
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000 });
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
    expect(seen.unreadable).toBe(copies().length - older);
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
    expect(cut.sharing).toEqual({ password: true, waiting: true });
    expect(cut.status).not.toBe('upToDate');
    cutting.mockRestore();
    // Le dossier a encore l'ancien fichier de clé, et les copies qu'il ouvre.
    expect(await newest({ password: FIRST })).toEqual(before);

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
    expect(await update()).toMatchObject({ status: 'upToDate' });
    expect(copies().length).toBeGreaterThan(old.length);
  });
});
