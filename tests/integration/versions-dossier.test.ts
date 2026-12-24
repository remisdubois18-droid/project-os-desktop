/**
 * D-500, chantier `magasin-chiffre`, troisième demande : les anciennes versions des documents sont aussi dans le dossier du projet, chiffrées.
 * Vrais espaces, vrais dossiers temporaires ; un dossier absent est un dossier renommé, une coupure est posée par `COPY_HOOKS`.
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MemorySecretStore } from '../../src/backend/app/secrets';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { LISTING } from '../../src/backend/modules/projectcopy/store';
import { VERSION_TIMES } from '../../src/backend/modules/projectcopy/versions';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { damagedFilesOf, inspectFilesOnDisk, setDamagedFiles } from '../../src/backend/workspace/integrity';
import { projectFoldersOf } from '../../src/backend/workspace/project-folders';
import { isProjectVersionName, type FolderOpened, type FolderTaken, type ProjectCopyState } from '../../src/core/contracts/project-copy';
import { fichierGarde, lireVersion } from '../helpers/magasin';
import { METHOD_KEY, poste, sql, testEnv, type TestEnv } from './f1a-montage';

type Station = { app: BackendApp; directory: string; secrets: MemorySecretStore };
const SPACE_PW = 'essai-chiffrement';
const PROJECT_PW = 'essai-du-projet-ouvert';
const TIMES = { ...COPY_TIMES };
const PASS = { ...VERSION_TIMES };
const LIST_MS = LISTING.ms;

let env: TestEnv;
let a: Station;
let folder: string;
let projectId: string;

const call = (x: Station, m: string, p?: unknown): Promise<any> => (x.app.call as (m: string, p?: unknown) => Promise<any>).call(x.app, m, p);
const update = (x = a): Promise<ProjectCopyState> => call(x, 'projectcopy.update', { projectId });
const state = (x = a): Promise<ProjectCopyState> => call(x, 'projectcopy.state', { projectId });
const place = (path = folder) => join(path, '.project-os', 'versions');
const inside = (path = folder) => (existsSync(place(path)) ? readdirSync(place(path)).sort() : []);
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const written = (text: string): string => {
  const source = join(env.root, 'note.txt');
  writeFileSync(source, text);
  return source;
};
const newDocument = async (text: string, title = 'Note de cadrage'): Promise<string> => (await call(a, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: written(text), title })).item.id;
const newVersion = (documentId: string, text: string, x = a) => call(x, 'documents.importVersion', { documentId, sourcePath: written(text) });
/** Contenus des versions du projet, tels que cet Espace de travail les lit ; `null` : absent d'ici. */
const contents = (x = a) => sql<{ path: string }>(x.app, 'SELECT relative_path AS path FROM document_versions ORDER BY created_at, version').map(({ path }) => lireVersion(x.app, path));
const recorded = (x = a) => sql<{ name: string; checked: number }>(x.app, 'SELECT name, checked FROM project_copy_versions WHERE gone_at IS NULL ORDER BY owner');
const erase = async (id: string, x = a) => {
  await call(x, 'items.delete', { id, rev: (await call(x, 'items.get', { id })).rev });
  await call(x, 'trash.purge', { projectId, targets: [{ kind: 'item', id }] });
};
const onVersion = (step: string, act: (path: string) => void) => {
  COPY_HOOKS.step = (name, path) => (name === step && path.startsWith(place()) ? act(path) : undefined);
};
/** Un autre Espace de travail a repris ce dossier entre-temps ; celui-ci le reprend, sous un nouvel identifiant. */
const takenElsewhere = (path = join(folder, 'projet-project-os.json')) =>
  writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, 'utf8')), folderId: crypto.randomUUID(), workspaceId: crypto.randomUUID() }));
const reattach = async () => {
  await call(a, 'workspace.close', {});
  takenElsewhere();
  await call(a, 'workspace.open', { directory: a.directory, password: SPACE_PW });
  await call(a, 'projectfolder.relocate', { projectId, folderPath: folder, takeOver: true });
};
/** Change un octet vers la fin de ce fichier du dossier. */
const damageThere = (name: string) => {
  const bytes = readFileSync(join(place(), name));
  bytes[bytes.length - 20]! ^= 1;
  writeFileSync(join(place(), name), bytes);
};
/** Dépôts lancés par l'application elle-même, sans geste. */
const alone = async () => {
  await call(a, 'workspace.close', {});
  Object.assign(COPY_TIMES, { tickMs: 20, openMs: 0, soonMs: 0, calmMs: 0, idleMs: 0 });
  await call(a, 'workspace.open', { directory: a.directory, password: SPACE_PW });
};
const reopen = async (x = a) => {
  await call(x, 'workspace.close', {});
  await call(x, 'workspace.open', { directory: x.directory, password: SPACE_PW });
};
const take = async (x: Station, password: string | null): Promise<FolderTaken> => {
  const proof = password === null ? {} : { password };
  const opened: FolderOpened = await call(x, 'projectcopy.open', { folderPath: folder, ...proof, accepted: [] });
  const [c] = opened.continuations;
  return call(x, 'projectcopy.take', { folderPath: folder, ...proof, accepted: [], seen: opened.continuations.map((o) => o.fileId), motive: 'Reprise pour l’essai', choice: { kind: 'copy', fileId: c!.fileId, bodySha256: c!.bodySha256, relation: c!.relation } });
};

beforeEach(async () => {
  // `answerMs` : sur une machine lente, un dépôt passe trois secondes ; l’essai attend la réponse du geste, pas l’état du moment.
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000, answerMs: 60_000 });
  env = testEnv();
  a = await poste(env, 'Alice');
  projectId = (await call(a, 'projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id;
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  await call(a, 'projectfolder.move', { projectId, folderPath: folder });
});
afterEach(() => {
  delete COPY_HOOKS.step;
  Object.assign(COPY_TIMES, TIMES);
  Object.assign(VERSION_TIMES, PASS);
  LISTING.ms = LIST_MS;
  env.cleanup();
});

describe('dépôt', () => {
  it('chaque version est dans le dossier ; ni le nom des fichiers ni leur contenu ne disent rien', async () => {
    const id = await newDocument('SECRET-UN du budget');
    await newVersion(id, 'SECRET-DEUX du budget');
    expect((await state()).versions).toEqual({ total: 2, left: 2, unfit: 0, absent: 0 });
    expect(await update()).toMatchObject({ status: 'upToDate', versions: { total: 2, left: 0, unfit: 0, absent: 0 } });
    expect(inside()).toHaveLength(2);
    expect(inside().every(isProjectVersionName)).toBe(true);
    for (const name of inside()) {
      const bytes = readFileSync(join(place(), name)).toString('latin1');
      for (const text of ['SECRET-UN du budget', 'SECRET-DEUX du budget']) {
        expect(name).not.toContain(sha(text));
        expect(bytes).not.toContain(text);
        expect(bytes).not.toContain(sha(text));
      }
      expect(bytes).not.toMatch(/Note de cadrage|note\.txt/);
    }
  });

  it('rien n’a changé : aucun fichier n’est réécrit ; un contenu identique n’est déposé qu’une fois', async () => {
    const [one, two] = [await newDocument('Le même texte', 'Un'), await newDocument('Le même texte', 'Deux')];
    await update();
    expect(inside()).toHaveLength(1);
    expect(recorded()).toHaveLength(2);
    const before = statSync(join(place(), inside()[0]!)).mtimeMs;
    await update();
    expect(statSync(join(place(), inside()[0]!)).mtimeMs).toBe(before);
    // Encore cité par l'autre document : il reste.
    await erase(one);
    await update();
    expect(inside()).toHaveLength(1);
    await erase(two);
    await update();
    expect(inside()).toEqual([]);
    expect(recorded()).toEqual([]);
  });

  it('fichier retiré du dossier : redéposé au prochain regard', async () => {
    await newDocument('Un');
    await update();
    const [name] = inside();
    rmSync(join(place(), name!));
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    expect(inside()).toEqual([name]);
  });

  it('coupure entre la pose et la relecture, puis fichier abîmé : relu, refait, jamais compté avant', async () => {
    await newDocument('Un');
    onVersion('verify', (path) => {
      const bytes = readFileSync(path);
      bytes[bytes.length - 20]! ^= 1;
      writeFileSync(path, bytes);
      throw Object.assign(new Error('panne'), { code: 'EIO' });
    });
    expect((await update()).versions).toEqual({ total: 1, left: 1, unfit: 0, absent: 0 });
    expect(recorded()).toMatchObject([{ checked: 0 }]);
    delete COPY_HOOKS.step;
    const [name] = inside();
    const damaged = readFileSync(join(place(), name!));
    await reopen();
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    expect(inside()).toEqual([name]);
    expect(readFileSync(join(place(), name!)).equals(damaged)).toBe(false);
  });

  it('coupure au milieu : la copie du projet est faite, rien de provisoire ne reste, la suite se reprend', async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    await newVersion(id, 'Trois');
    let seen = 0;
    onVersion('publish', () => {
      seen += 1;
      if (seen === 2) throw Object.assign(new Error('plein'), { code: 'ENOSPC' });
    });
    expect(await update()).toMatchObject({ status: 'upToDate', versions: { total: 3, left: 2, unfit: 0, absent: 0 } });
    expect(inside()).toHaveLength(1);
    delete COPY_HOOKS.step;
    expect((await update()).versions).toEqual({ total: 3, left: 0, unfit: 0, absent: 0 });
    expect(inside()).toHaveLength(3);
  });

  it('beaucoup de versions : en plusieurs passages, sans en oublier', async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    VERSION_TIMES.passMs = -1;
    expect((await update()).versions).toEqual({ total: 2, left: 2, unfit: 0, absent: 0 });
    VERSION_TIMES.passMs = PASS.passMs;
    expect((await update()).versions).toEqual({ total: 2, left: 0, unfit: 0, absent: 0 });
  });

  it('sans aucun geste : la suite se reprend toute seule, passage après passage', async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    await newVersion(id, 'Trois');
    let passes = 0;
    onVersion('verify', () => void (passes += 1));
    await call(a, 'workspace.close', {});
    // Le temps d'une version par passage.
    VERSION_TIMES.passMs = 0;
    onVersion('verify', () => {
      passes += 1;
      return new Promise((done) => setTimeout(done, 5)) as unknown as void;
    });
    await alone();
    await expect.poll(async () => (await state()).versions, { timeout: 15_000 }).toEqual({ total: 3, left: 0, unfit: 0, absent: 0 });
    expect(passes).toBe(3);
  });

  it('un geste interrompt un envoi : la suite n’attend pas dix minutes', async () => {
    await newDocument('Un');
    await alone();
    await expect.poll(() => inside(), { timeout: 15_000 }).toHaveLength(1);
    await newDocument('Deux', 'Autre');
    await call(a, 'projectcopy.setPassword', { projectId, password: PROJECT_PW });
    await expect.poll(() => inside(), { timeout: 15_000 }).toHaveLength(2);
  });

  it('un fichier refusé par le dossier n’arrête pas les autres', async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    await newVersion(id, 'Trois');
    let refused: string | null = null;
    onVersion('publish', (path) => {
      refused ??= path;
      if (path === refused) throw Object.assign(new Error('refusé'), { code: 'EACCES' });
    });
    expect((await update()).versions).toEqual({ total: 3, left: 1, unfit: 0, absent: 0 });
    delete COPY_HOOKS.step;
    expect((await update()).versions).toEqual({ total: 3, left: 0, unfit: 0, absent: 0 });
  });

  it('un fichier refusé après un long envoi : les autres passent devant, et il n’est pas redemandé sans fin', async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    await newVersion(id, 'Trois');
    let refused: string | null = null;
    let tries = 0;
    onVersion('publish', (path) => {
      refused ??= path;
      return new Promise<void>((done, fail) => setTimeout(() => (path === refused ? ((tries += 1), fail(Object.assign(new Error('refusé'), { code: 'EACCES' }))) : done()), 5)) as unknown as void;
    });
    VERSION_TIMES.passMs = 0;
    await alone();
    await expect.poll(async () => (await state()).versions.left, { timeout: 15_000 }).toBe(1);
    await new Promise((done) => setTimeout(done, 500));
    expect(tries).toBeLessThanOrEqual(3);
  });

  it('dossier plein : le passage s’arrête, et la copie du projet reste faite', async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    let tries = 0;
    onVersion('publish', () => {
      tries += 1;
      throw Object.assign(new Error('plein'), { code: 'ENOSPC' });
    });
    expect(await update()).toMatchObject({ status: 'upToDate', versions: { left: 2 } });
    expect(tries).toBe(1);
  });

  it('les versions n’avancent pas : la copie du projet, elle, n’attend pas', async () => {
    await newDocument('Un');
    mkdirSync(join(folder, '.project-os'), { recursive: true });
    symlinkSync(join(env.root, 'ailleurs'), place());
    await alone();
    await expect.poll(async () => (await state()).status, { timeout: 15_000 }).toBe('upToDate');
    await newDocument('Deux', 'Autre');
    await expect.poll(async () => (await state()).status, { timeout: 15_000 }).toBe('upToDate');
  });

  it('toutes les clés renouvelées : aucune version ne se perd, et un autre ordinateur les ouvre toutes', async () => {
    const id = await newDocument('Un');
    await update();
    await call(a, 'workspace.setPassword', { current: SPACE_PW, password: `${SPACE_PW}-2`, renewKey: true });
    await newVersion(id, 'Deux');
    await call(a, 'projectcopy.setPassword', { projectId, password: PROJECT_PW });
    expect(await update()).toMatchObject({ status: 'upToDate', versions: { total: 2, left: 0, unfit: 0, absent: 0 } });
    expect(inside()).toHaveLength(2);
    const b = await poste(env, 'Bob');
    await take(b, PROJECT_PW);
    await update(b);
    expect(contents(b)).toEqual(['Un', 'Deux']);
  });

  it('dossier des documents commun : les versions d’avant y restent, et l’écran le dit', async () => {
    const shared = join(env.root, 'commun');
    mkdirSync(shared);
    await call(a, 'documents.setFolder', { folderPath: shared });
    const other = (await call(a, 'projects.create', { name: 'Maison', methodKey: METHOD_KEY })).id;
    const { item } = await call(a, 'documents.importFile', { projectId: other, typeKey: 'document', sourcePath: written('Un'), title: 'Note' });
    await newVersion(item.id, 'Deux');
    const its = join(env.root, 'entreprise', 'Maison');
    mkdirSync(its);
    await call(a, 'projectfolder.move', { projectId: other, folderPath: its });
    await newVersion(item.id, 'Trois');
    const { versions } = await call(a, 'projectcopy.update', { projectId: other });
    expect(versions).toMatchObject({ total: 3, left: 0, unfit: 0 });
    // L'écran ne dit pas qu'elles suivent : cette application ne les copie pas.
    expect(versions.absent).toBeGreaterThan(0);
    expect(inside(its)).toHaveLength(3 - versions.absent);
  });

  it('dossier absent : on continue de travailler, et tout part à son retour', async () => {
    const id = await newDocument('Un');
    await update();
    const away = `${folder} (débranché)`;
    renameSync(folder, away);
    await call(a, 'items.create', { projectId, typeKey: 'action', title: 'Pendant l’absence' });
    expect(await update()).toMatchObject({ status: 'waiting', versions: { total: 1, left: 0, unfit: 0, absent: 0 } });
    renameSync(away, folder);
    await update();
    await newVersion(id, 'Deux');
    expect(await update()).toMatchObject({ status: 'upToDate', versions: { total: 2, left: 0, unfit: 0, absent: 0 } });
    expect(inside()).toHaveLength(2);
  });

  it('un lien à la place du sous-dossier : rien n’est écrit ni retiré ailleurs', async () => {
    const elsewhere = join(env.root, 'ailleurs');
    mkdirSync(elsewhere);
    writeFileSync(join(elsewhere, `${'a'.repeat(64)}.project-os`), 'à quelqu’un d’autre');
    await update();
    symlinkSync(elsewhere, place());
    await newDocument('Un');
    expect((await update()).versions).toEqual({ total: 1, left: 1, unfit: 0, absent: 0 });
    expect(readdirSync(elsewhere)).toHaveLength(1);
  });

  it('clé du projet changée : les versions d’avant restent là et s’ouvrent, les suivantes sont fermées avec la nouvelle', async () => {
    const id = await newDocument('Un');
    await update();
    const before = inside();
    await call(a, 'projectcopy.changeKey', { projectId, password: PROJECT_PW });
    await newVersion(id, 'Deux');
    expect((await update()).versions).toEqual({ total: 2, left: 0, unfit: 0, absent: 0 });
    expect(inside()).toEqual(expect.arrayContaining(before));
    expect(new Set(sql<{ k: string }>(a.app, 'SELECT key_id AS k FROM project_copy_versions').map((r) => r.k)).size).toBe(2);
    const b = await poste(env, 'Bob');
    expect(await take(b, PROJECT_PW)).toMatchObject({ versionsLeft: 0, versionsComing: 2 });
    await update(b);
    expect(contents(b)).toEqual(['Un', 'Deux']);
  });
});

/** Abîme le fichier de ce contenu dans le magasin de l'Espace de travail. */
const damageHere = (text: string, x = a) => {
  const path = fichierGarde(x.app.requireSession(), sha(text));
  const bytes = readFileSync(path);
  bytes[bytes.length - 20]! ^= 1;
  chmodSync(path, 0o644);
  writeFileSync(path, bytes);
};

describe('exemplaire abîmé d’un côté', () => {
  it('abîmé ici, bon dans le dossier : ramené, le projet garde le bon', async () => {
    await newDocument('Un');
    await update();
    damageHere('Un');
    await call(a, 'projectfolder.bringBack', { projectId });
    expect(contents()).toEqual(['Un']);
    expect(inside()).toEqual([]);
  });

  it('abîmé ici, et la vérification des fichiers l’a vu : repris du dossier', async () => {
    await newDocument('Un');
    await update();
    damageHere('Un');
    const { db, info } = a.app.requireSession();
    setDamagedFiles(db, inspectFilesOnDisk(db, info.directory).required.map((f) => ({ ...f, problem: 'altered' })));
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    expect(contents()).toEqual(['Un']);
    expect(damagedFilesOf(db)).toEqual([]);
  });

  it('abîmé ici, bon seulement sous un ancien rattachement du dossier : repris de là', async () => {
    await newDocument('Un');
    await update();
    const [former] = inside();
    await reattach();
    damageHere('Un');
    const { db, info } = a.app.requireSession();
    setDamagedFiles(db, inspectFilesOnDisk(db, info.directory).required.map((f) => ({ ...f, problem: 'altered' })));
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    expect(contents()).toEqual(['Un']);
    expect(inside()).toHaveLength(2);
    await call(a, 'projectcopy.clearFormer', { projectId });
    expect(inside()).toHaveLength(1);
    expect(inside()).not.toContain(former);
  });

  it('le même, sans que l’abîme ait été signalé : repris aussi', async () => {
    await newDocument('Un');
    await update();
    await reattach();
    damageHere('Un');
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    expect(contents()).toEqual(['Un']);
  });

  it('un document effacé, un autre cite le même contenu : le seul bon exemplaire reste, et revient', async () => {
    const one = await newDocument('Le même', 'Un');
    await newDocument('Le même', 'Deux');
    await update();
    await reattach();
    damageHere('Le même');
    await erase(one);
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    expect(contents()).toEqual(['Le même']);
  });

  it('clé d’un ancien rattachement illisible : l’effacement et le dépôt se font quand même', async () => {
    const id = await newDocument('Un');
    await update();
    await reattach();
    await update();
    const { db } = a.app.requireSession();
    db.run("UPDATE project_copy_keys SET key_file = json_set(key_file, '$.envelopes.workspace.sealed', 'AAAA') WHERE folder_id <> ?", projectFoldersOf(db)!.placeOf(sql<{ p: string }>(a.app, 'SELECT working_path AS p FROM document_details')[0]!.p) ? (sql<{ id: string }>(a.app, 'SELECT folder_id AS id FROM project_folders')[0]!.id) : '');
    await erase(id);
    await newDocument('Deux', 'Autre');
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
  });

  it('ancien fichier fermé avec une clé que la base n’a plus : il reste si la version n’est pas sûre ici', async () => {
    await newDocument('Un');
    await update();
    const row = sql<{ folder_id: string; key_file: string; known_sha256: string }>(a.app, 'SELECT folder_id, key_file, known_sha256 FROM project_copy_keys')[0]!;
    await call(a, 'projectcopy.changeKey', { projectId, password: null });
    await newVersion(sql<{ id: string }>(a.app, 'SELECT document_id AS id FROM document_versions')[0]!.id, 'Deux');
    await update();
    const closedWithNew = inside();
    await reattach();
    // Base revenue d'une sauvegarde d'avant le changement de clé.
    a.app.requireSession().db.run('UPDATE project_copy_keys SET key_file = ?, known_sha256 = ? WHERE folder_id = ?', row.key_file, row.known_sha256, row.folder_id);
    damageHere('Deux');
    await expect(call(a, 'projectcopy.clearFormer', { projectId })).rejects.toThrow('y restent');
    expect(inside().filter((name) => closedWithNew.includes(name)).length).toBeGreaterThan(0);
  });

  it('« Retirer les anciennes copies » : une version que rien d’ici ne remplace reste, avec sa clé', async () => {
    await newDocument('Un');
    await update();
    const [former] = inside();
    await reattach();
    damageHere('Un');
    damageThere(former!);
    await expect(call(a, 'projectcopy.clearFormer', { projectId })).rejects.toThrow('y restent');
    expect(inside()).toContain(former);
    expect(readdirSync(join(folder, '.project-os')).filter((name) => name.startsWith('cle-'))).toHaveLength(2);
  });

  it('le même, un lien à la place du sous-dossier : les anciennes copies partent quand même', async () => {
    await newDocument('Un');
    await update();
    await reattach();
    await update();
    const apart = join(env.root, 'ailleurs');
    renameSync(place(), apart);
    symlinkSync(apart, place());
    const before = readdirSync(apart);
    expect(await call(a, 'projectcopy.clearFormer', { projectId })).toMatchObject({ formerFiles: 0 });
    expect(readdirSync(apart)).toEqual(before);
  });

  it('abîmé des deux côtés : rien n’est retiré, et c’est dit', async () => {
    await newDocument('Un');
    onVersion('verify', () => {
      throw Object.assign(new Error('panne'), { code: 'EIO' });
    });
    await update();
    delete COPY_HOOKS.step;
    const [name] = inside();
    const bytes = readFileSync(join(place(), name!));
    bytes[bytes.length - 20]! ^= 1;
    writeFileSync(join(place(), name!), bytes);
    damageHere('Un');
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 1, absent: 0 });
    expect(inside()).toEqual([name]);
    await call(a, 'projectfolder.bringBack', { projectId });
    expect(inside()).toEqual([name]);
  });
});

describe('partage du temps', () => {
  /** Dépôt retenu à la publication de la première version, jusqu'à ce que l'essai le relâche. */
  const heldAtFirst = () => {
    let release = () => undefined as void;
    let reached = () => undefined as void;
    const there = new Promise<void>((done) => (reached = done));
    const free = new Promise<void>((done) => (release = done));
    let seen = 0;
    COPY_HOOKS.step = (name, path) => {
      if (name !== 'publish' || !path.startsWith(place())) return undefined;
      seen += 1;
      reached();
      return seen === 1 ? free : undefined;
    };
    return { there, release: () => release(), seen: () => seen };
  };

  it('un geste sur la clé n’attend pas la fin du dépôt des versions ; la suite se reprend', async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    await newVersion(id, 'Trois');
    const held = heldAtFirst();
    const first = update();
    await held.there;
    const gesture = call(a, 'projectcopy.setPassword', { projectId, password: PROJECT_PW });
    held.release();
    await gesture;
    await first;
    expect(held.seen()).toBe(1);
    expect(inside()).toEqual([]);
    delete COPY_HOOKS.step;
    expect((await update()).versions).toEqual({ total: 3, left: 0, unfit: 0, absent: 0 });
  });

  it('fermeture pendant la copie d’un projet : aucune version n’est commencée, et le projet suivant est copié', async () => {
    const other = join(env.root, 'entreprise', 'Maison');
    mkdirSync(other);
    const otherId = (await call(a, 'projects.create', { name: 'Maison', methodKey: METHOD_KEY })).id;
    await call(a, 'projectfolder.move', { projectId: otherId, folderPath: other });
    await newDocument('Un');
    let started = 0;
    let closing: Promise<unknown> | null = null;
    COPY_HOOKS.step = (name, path) => {
      if (path.startsWith(place())) started += 1;
      if (name === 'copy' && path.startsWith(join(folder, '.project-os')) && path.includes('copie-')) closing ??= call(a, 'workspace.close', {});
    };
    await update().catch(() => undefined);
    await closing;
    expect(started).toBe(0);
    expect(readdirSync(join(other, '.project-os')).filter((name) => name.startsWith('copie-'))).toHaveLength(1);
  });
});

describe('reprise sur un autre ordinateur', () => {
  let b: Station;
  beforeEach(async () => {
    const id = await newDocument('Un');
    await newVersion(id, 'Deux');
    await call(a, 'projectcopy.setPassword', { projectId, password: PROJECT_PW });
    await update();
    b = await poste(env, 'Bob');
  });

  it('les versions reviennent du dossier, chiffrées dans l’autre Espace de travail', async () => {
    expect(await take(b, PROJECT_PW)).toMatchObject({ mode: 'created', versionsLeft: 0, versionsComing: 2 });
    expect(contents(b)).toEqual([null, null]);
    expect((await update(b)).versions).toEqual({ total: 2, left: 0, unfit: 0, absent: 0 });
    expect(contents(b)).toEqual(['Un', 'Deux']);
    expect(existsSync(fichierGarde(b.app.requireSession(), sha('Un')))).toBe(true);
    expect(inside()).toHaveLength(2);
    expect(await call(b, 'backup.filesToCheck')).toEqual([]);
  });

  it('fichier abîmé ou d’un autre contenu : refusé, jamais rangé ; les autres reviennent', async () => {
    const [one, two] = inside();
    // L'un sous le nom de l'autre : bien fermé, avec la bonne clé, mais ce n'est pas ce contenu.
    writeFileSync(join(place(), one!), readFileSync(join(place(), two!)));
    await take(b, PROJECT_PW);
    expect((await update(b)).versions).toEqual({ total: 2, left: 0, unfit: 1, absent: 0 });
    expect(contents(b).filter((c) => c !== null)).toHaveLength(1);
    // Il reste dans le dossier : rien d'autre ne le remplace.
    expect(inside()).toEqual([one, two]);
  });

  it('fichier encore incomplet à la reprise, puis complété : « Mettre à jour » le reprend', async () => {
    const [one] = inside();
    const whole = readFileSync(join(place(), one!));
    writeFileSync(join(place(), one!), whole.subarray(0, whole.length - 30));
    await take(b, PROJECT_PW);
    expect((await update(b)).versions).toEqual({ total: 2, left: 0, unfit: 1, absent: 0 });
    writeFileSync(join(place(), one!), whole);
    expect((await update(b)).versions).toEqual({ total: 2, left: 0, unfit: 0, absent: 0 });
    expect(contents(b)).toEqual(['Un', 'Deux']);
  });

  it('un fichier illisible n’empêche pas de rapporter les autres', async () => {
    const [one] = inside();
    rmSync(join(place(), one!));
    mkdirSync(join(place(), one!));
    await take(b, PROJECT_PW);
    await update(b);
    expect(contents(b).filter((text) => text !== null)).toHaveLength(1);
  });

  it('dossier mal relevé à la reprise, puis document effacé : aucun de ses fichiers ne reste', async () => {
    const apart = join(env.root, 'ailleurs');
    renameSync(place(), apart);
    writeFileSync(place(), '');
    await take(b, PROJECT_PW);
    rmSync(place());
    renameSync(apart, place());
    const { id } = sql<{ id: string }>(b.app, 'SELECT document_id AS id FROM document_versions LIMIT 1')[0]!;
    await erase(id, b);
    expect(inside()).toHaveLength(2);
    await update(b);
    expect(inside()).toEqual([]);
  });

  it('un lien à la place du sous-dossier : la reprise se fait, et dit ce qui n’a pas été cherché', async () => {
    const apart = join(env.root, 'ailleurs');
    renameSync(place(), apart);
    symlinkSync(apart, place());
    expect(await take(b, PROJECT_PW)).toMatchObject({ mode: 'created', versionsLeft: 0, versionsComing: 0, versionsUnseen: 2 });
  });

  it('projet ramené dans l’Espace de travail avant d’avoir tout rapporté : rien n’est perdu', async () => {
    await take(b, PROJECT_PW);
    expect(contents(b)).toEqual([null, null]);
    await call(b, 'projectfolder.bringBack', { projectId });
    expect(contents(b)).toEqual(['Un', 'Deux']);
    expect(inside()).toEqual([]);
    expect(existsSync(place())).toBe(false);
  });

  it('le même, une version illisible : elle reste dans le dossier, avec la clé qui l’ouvre', async () => {
    const [one, two] = inside();
    writeFileSync(join(place(), one!), readFileSync(join(place(), two!)));
    await take(b, PROJECT_PW);
    await call(b, 'projectfolder.bringBack', { projectId });
    expect(contents(b).filter((c) => c !== null)).toHaveLength(1);
    expect(inside()).toEqual([one]);
    expect(readdirSync(join(folder, '.project-os'))).toEqual(expect.arrayContaining([expect.stringMatching(/^cle-/)]));
  });

  it('versions pas encore déposées par l’autre ordinateur : dites, et reprises plus tard si elles arrivent', async () => {
    const [one] = inside();
    const apart = join(env.root, 'en-retard');
    renameSync(join(place(), one!), apart);
    expect(await take(b, PROJECT_PW)).toMatchObject({ versionsLeft: 1, versionsComing: 1 });
    expect((await update(b)).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    renameSync(apart, join(place(), one!));
    expect((await update(b)).versions).toEqual({ total: 2, left: 0, unfit: 0, absent: 0 });
    expect(contents(b)).toEqual(['Un', 'Deux']);
  });
});

describe('effacement', () => {
  const eraseProject = async () => {
    await call(a, 'projects.delete', { id: projectId, rev: (await call(a, 'projects.get', { id: projectId })).project.rev });
    return (await call(a, 'trash.purgeProject', { projectId, confirmName: 'École Jaurès' })).projectFolder;
  };

  it('document supprimé pour de bon : ses versions quittent aussi le dossier, dossier absent compris', async () => {
    const id = await newDocument('À oublier');
    const kept = await newDocument('À garder', 'Autre');
    await newVersion(kept, 'À garder, suite');
    await update();
    renameSync(folder, `${folder} (débranché)`);
    await erase(id);
    await update();
    renameSync(`${folder} (débranché)`, folder);
    expect(inside()).toHaveLength(3);
    expect((await update()).versions).toEqual({ total: 2, left: 0, unfit: 0, absent: 0 });
    expect(inside()).toHaveLength(2);
  });

  it('document effacé pendant que le dossier était à un autre Espace de travail : son fichier part au retour', async () => {
    const id = await newDocument('À oublier');
    await update();
    renameSync(folder, `${folder} (débranché)`);
    await erase(id);
    renameSync(`${folder} (débranché)`, folder);
    takenElsewhere();
    await call(a, 'projectfolder.relocate', { projectId, folderPath: folder, takeOver: true });
    expect(inside()).toHaveLength(1);
    await update();
    expect(inside()).toEqual([]);
  });

  it('projet à la corbeille, un de ses documents effacé : son fichier part aussi', async () => {
    const id = await newDocument('À oublier');
    await update();
    await call(a, 'items.delete', { id, rev: (await call(a, 'items.get', { id })).rev });
    await call(a, 'projects.delete', { id: projectId, rev: (await call(a, 'projects.get', { id: projectId })).project.rev });
    await call(a, 'trash.purge', { projectId, targets: [{ kind: 'item', id }] });
    await call(a, 'workspace.close', {});
    expect(inside()).toEqual([]);
  });

  it('document effacé juste avant la fermeture : son fichier part avant qu’elle finisse, et rien n’est déposé', async () => {
    const id = await newDocument('À oublier');
    await update();
    await erase(id);
    await newDocument('À garder', 'Autre');
    await call(a, 'workspace.close', {});
    expect(inside()).toEqual([]);
  });

  it('fichier d’un document effacé remis plus tard par une synchronisation : il repart ; la base n’en garde qu’un nom, un temps', async () => {
    const id = await newDocument('À oublier');
    const versionId = sql<{ id: string }>(a.app, 'SELECT id FROM document_versions')[0]!.id;
    await update();
    const [name] = inside();
    const bytes = readFileSync(join(place(), name!));
    rmSync(join(place(), name!));
    await erase(id);
    await update();
    writeFileSync(join(place(), name!), bytes);
    await update();
    expect(inside()).toEqual([]);
    const rows = sql<{ owner: string }>(a.app, 'SELECT * FROM project_copy_versions');
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain(versionId);
    expect(JSON.stringify(rows)).not.toContain(sha('À oublier'));
    VERSION_TIMES.goneMs = -1;
    await update();
    expect(sql(a.app, 'SELECT * FROM project_copy_versions')).toEqual([]);
  });

  it('le même contenu ajouté de nouveau après un effacement : il est déposé et reste', async () => {
    await erase(await newDocument('Le même'));
    await newDocument('Le même', 'Autre');
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    await update();
    expect(inside()).toHaveLength(1);
  });

  it('projet effacé alors qu’un fichier d’un document effacé est tenu : clé, copies et versions partent, la fiche attend', async () => {
    const id = await newDocument('À oublier');
    await newDocument('Autre', 'Autre');
    await update();
    const documents = join(folder, 'Documents');
    const [file] = readdirSync(documents).filter((name) => name.includes('Note de cadrage'));
    COPY_HOOKS.step = (step, path) => {
      if (step === 'remove' && path === join(documents, file!)) throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
    };
    await erase(id);
    await eraseProject();
    expect(readdirSync(folder)).toContain('projet-project-os.json');
    expect(existsSync(join(folder, '.project-os')) ? readdirSync(join(folder, '.project-os')) : []).toEqual([]);
    delete COPY_HOOKS.step;
    await reopen();
    await expect.poll(() => readdirSync(folder), { timeout: 15_000 }).toEqual([]);
  });

  it('document effacé, relevé du dossier coupé : son fichier part quand même', async () => {
    const id = await newDocument('À oublier');
    await update();
    await erase(id);
    LISTING.ms = -1;
    await update();
    LISTING.ms = LIST_MS;
    await update();
    expect(inside()).toEqual([]);
    expect(recorded()).toEqual([]);
  });

  it('document effacé pendant que le dossier changeait de place : son fichier part une fois le dossier rouvert', async () => {
    const id = await newDocument('À oublier');
    await newDocument('À garder', 'Autre');
    await update();
    const moved = join(env.root, 'entreprise', 'École 2');
    renameSync(folder, moved);
    await erase(id);
    folder = moved;
    const opened: FolderOpened = await call(a, 'projectcopy.open', { folderPath: folder, accepted: [] });
    await call(a, 'projectcopy.take', { folderPath: folder, accepted: [], seen: opened.continuations.map((c) => c.fileId), motive: 'Dossier déplacé', choice: { kind: 'here', without: [] } });
    expect((await update()).versions).toEqual({ total: 1, left: 0, unfit: 0, absent: 0 });
    expect(inside()).toHaveLength(1);
  });

  it('un lien à la place du sous-dossier : le projet se ramène quand même, sans rien toucher ailleurs', async () => {
    await newDocument('Un');
    await update();
    const apart = join(env.root, 'ailleurs');
    renameSync(place(), apart);
    symlinkSync(apart, place());
    expect((await call(a, 'projectfolder.bringBack', { projectId })).move).toBeNull();
    expect(readdirSync(apart)).toHaveLength(1);
    expect(contents()).toEqual(['Un']);
  });

  it('projet effacé : toutes ses versions partent, et les fichiers provisoires d’un arrêt brutal ; un fichier de la personne reste', async () => {
    await newDocument('Un');
    await update();
    const [name] = inside();
    writeFileSync(join(place(), `provisoire-abcdefabcdef-${name}.project-os-tmp`), 'morceau');
    // Posée par un autre poste : la base ne la connaît pas, mais elle dit être à ce projet.
    writeFileSync(join(place(), `${'b'.repeat(64)}.project-os`), readFileSync(join(place(), name!)));
    expect(await eraseProject()).toMatchObject({ message: null });
    expect(readdirSync(folder)).toEqual([]);
  });

  it('le même avec un fichier de la personne dans le sous-dossier : il reste, seul', async () => {
    await newDocument('Un');
    await update();
    writeFileSync(join(place(), 'note de la personne.txt'), 'à moi');
    await eraseProject();
    expect(inside()).toEqual(['note de la personne.txt']);
  });

  it('dossier absent à l’effacement du projet : retirées à son retour', async () => {
    await newDocument('Un');
    await update();
    renameSync(folder, `${folder} (débranché)`);
    expect((await eraseProject()).message).toContain('réessaiera');
    renameSync(`${folder} (débranché)`, folder);
    await projectFoldersOf(a.app.requireSession().db)!.finishRemovals();
    expect(existsSync(join(folder, '.project-os'))).toBe(false);
  });
});
