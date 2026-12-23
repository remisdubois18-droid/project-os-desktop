/**
 * D-485, chantier `etat-depose`, demande A : la clé de chaque dossier de projet et sa copie chiffrée, sur de vrais espaces et de vrais
 * dossiers temporaires. Aucun vrai serveur de fichiers : un dossier absent est un dossier renommé. Le dépôt
 * automatique est essayé dans `copie-deposee.test.ts` : ici, l'essai appelle le service du module.
 */
import { randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MemorySecretStore } from '../../src/backend/app/secrets';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { buildProjectCopy, copyJudge, openProjectCopy, strangerJudge, type ProjectCopy } from '../../src/backend/modules/projectcopy/copy';
import { sha256Hex } from '../../src/backend/modules/projectcopy/crypto';
import { COPY_TIMES, ProjectCopies } from '../../src/backend/modules/projectcopy/deposit';
import { drawProjectKey, openWithPassword, openWithRecovery, openWithWorkspace, parseKeyFile, renewProjectKey, serializeKeyFile, keyFileWithPassword, type ProjectKeyFile, type ProjectKeyring, type ProjectsKey } from '../../src/backend/modules/projectcopy/key-file';
import { openSealedFile } from '../../src/backend/modules/projectcopy/sealed-file';
import { dbStamp } from '../../src/backend/db/sqlite';
import { applyProjectFile } from '../../src/backend/modules/projectfile/apply';
import { readProjectFileBytes } from '../../src/backend/modules/projectfile/read';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { stationDataOf } from '../../src/backend/modules/projectfile/station-data';
import { CONTENTS_KEY_META, contentsKeyOf } from '../../src/backend/workspace/contents-key';
import { PROJECTS_KEY_META } from '../../src/backend/workspace/project-keys';
import { recoveryReference } from '../../src/backend/workspace/recovery-file';
import { drawRecoveryKey, readRecoveryKey } from '../../src/backend/workspace/recovery-key';
import { PROJECT_COPY_LIMITS, PROJECT_SEALED_HEADER_MAX_BYTES, projectKeyFileName } from '../../src/core/contracts/project-copy';
import type { ProjectFileBody } from '../../src/core/contracts/project-file';
import { PROJECT_FOLDER_MARKER, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { fileContains } from '../fixtures/sondages/fichiers';
import { METHOD_KEY, poste, seedBigProject, seedDemenagement, seedExtras, splitFile, sql, SPOKEN_TEXT, testEnv, type Seed, type TestEnv } from './f1a-montage';

type Station = { app: BackendApp; directory: string; secrets: MemorySecretStore };
/** Mot de passe que `poste` donne à chaque espace d'essai. */
const SPACE_PW = 'essai-chiffrement';

let env: TestEnv;
let a: Station;
let folder: string;
let projectId: string;

const call = (app: BackendApp, m: string, p?: unknown): Promise<any> => (app.call as (m: string, p?: unknown) => Promise<any>).call(app, m, p);
const dir = (name: string) => {
  const path = join(env.root, 'entreprise', name);
  mkdirSync(path, { recursive: true });
  return path;
};
const attach = (app: BackendApp, id: string, path: string) => call(app, 'projectfolder.move', { projectId: id, folderPath: path });
const newProject = async (app: BackendApp, name: string) => (await call(app, 'projects.create', { name, methodKey: METHOD_KEY })).id as string;

beforeEach(async () => {
  // Le dépôt automatique a ses propres essais : ici, chaque geste est appelé par l'essai.
  COPY_TIMES.tickMs = 24 * 3600_000;
  vi.spyOn(ProjectCopies.prototype, 'settle').mockResolvedValue();
  env = testEnv();
  a = await poste(env, 'Alice');
  projectId = await newProject(a.app, 'École Jaurès');
  folder = dir('École');
  await attach(a.app, projectId, folder);
});
afterEach(() => env.cleanup());

const keys = (app = a.app) => projectKeysOf(app.requireSession());
const identityIn = (path: string) => {
  const m = JSON.parse(readFileSync(join(path, PROJECT_FOLDER_MARKER), 'utf8')) as ProjectFolderMarker;
  return { folderId: m.folderId, projectId: m.projectId };
};
const keyPath = (path = folder) => join(path, '.project-os', projectKeyFileName(identityIn(path).folderId));
const keyFileIn = (path = folder): ProjectKeyFile => {
  const reading = parseKeyFile(readFileSync(keyPath(path)), identityIn(path));
  if (reading.kind !== 'ok') throw new Error(`fichier de clé : ${reading.kind}`);
  return reading.file;
};
const projectsKey = (app = a.app): ProjectsKey => {
  const { keyId, key } = JSON.parse(sql<{ value: string }>(app, 'SELECT value FROM workspace_meta WHERE key = ?', PROJECTS_KEY_META)[0]!.value) as { keyId: string; key: string };
  return { keyId, key: Buffer.from(key, 'base64') };
};
type WholeCopy = ProjectCopy & { data: Buffer };
/** Copie fabriquée, gardée entière en mémoire. */
const build = async (station: Station = a, id = projectId): Promise<WholeCopy> => {
  const copy = await buildProjectCopy({ session: station.app.requireSession(), modules: station.app.modules, profile: station.app.profile(), secrets: station.secrets, keys: keys(station.app), projectId: id });
  return { ...copy, data: Buffer.concat([...copy.parts]) };
};
const judgeIn = (station: Station, folderId: string, secrets: MemorySecretStore | undefined = station.secrets) => copyJudge(station.app.requireSession(), secrets, keys(station.app), folderId);
const reason = (name: string) => ({ details: expect.objectContaining({ reason: name }) });

/** Crée (ou refait) la clé de secours de l'espace ; rend ses mots. */
async function sheet(app = a.app): Promise<string> {
  const s = await call(app, 'workspace.recoveryPrepare', { password: SPACE_PW });
  await call(app, 'workspace.recoveryConfirm', { mark: s.mark });
  return (s.words as string[]).join(' ');
}
/** Empreinte de la clé qui a signé une copie. */
const copySigner = (copy: WholeCopy) => strangerJudge(copy.sealed.folderId)(copy.header).fingerprint!;
/** Ouvre une copie comme une personne sans aucune base : elle voit qui a signé, puis accepte. */
const openByStranger = async (bytes: Uint8Array, ring: ProjectKeyring) => {
  const judge = strangerJudge(ring.folderId);
  const refused = await openProjectCopy(bytes, ring, judge).catch((e) => e);
  return openProjectCopy(bytes, ring, judge, refused.details.signer.fingerprint);
};
/** Laisse finir la pose différée qui suit un geste sur la clé de secours. */
const settled = async (app = a.app) => {
  await new Promise((done) => setImmediate(done));
  await keys(app).placePending();
};

describe('clé posée dans le dossier', () => {
  it('rien n’est tiré ni écrit tant que rien ne le demande, même quand la clé de secours change', async () => {
    await sheet();
    await settled();
    expect(readdirSync(join(folder, '.project-os'))).toEqual([]);
    expect(sql(a.app, 'SELECT 1 FROM project_copy_keys')).toEqual([]);
    expect(sql(a.app, 'SELECT 1 FROM workspace_meta WHERE key = ?', PROJECTS_KEY_META)).toEqual([]);
    expect(keys().ring(projectId)).toBeNull();
    await expect(build()).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('une clé par dossier, posée et relue ; le fichier ne dit rien de plus que la fiche', async () => {
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(readdirSync(join(folder, '.project-os'))).toEqual([projectKeyFileName(identityIn(folder).folderId)]);
    expect(keys().pending()).toEqual([]);
    const text = readFileSync(keyPath(), 'utf8');
    for (const secret of ['Alice', 'École', env.root, projectsKey().key.toString('base64')]) expect(text).not.toContain(secret);
    const second = await newProject(a.app, 'Piscine');
    await attach(a.app, second, dir('Piscine'));
    await keys().ensure(second);
    expect(keyFileIn(dir('Piscine')).keyId).not.toBe(keyFileIn().keyId);
    // Rappelé, il ne change rien.
    const before = readFileSync(keyPath());
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(readFileSync(keyPath()).equals(before)).toBe(true);
  });

  it('un projet rangé dans l’Espace de travail n’a pas de clé', async () => {
    const inside = await newProject(a.app, 'Dedans');
    expect(await keys().ensure(inside)).toEqual({ state: 'none' });
  });

  it('fichier de clé effacé : réécrit à l’identique', async () => {
    await keys().ensure(projectId);
    const before = readFileSync(keyPath());
    rmSync(keyPath());
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(readFileSync(keyPath()).equals(before)).toBe(true);
  });

  it('arrêt entre l’écriture et l’inscription : au retour, le fichier est reconnu', async () => {
    await keys().ensure(projectId);
    a.app.requireSession().tx(() => a.app.requireSession().db.run('UPDATE project_copy_keys SET placed_sha256 = NULL'));
    expect(keys().pending()).toEqual([{ projectId, projectName: 'École Jaurès', refusal: null }]);
    await call(a.app, 'workspace.close', {});
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    // L'ouverture seule la reprend : rien n'est appelé ici.
    await vi.waitFor(() => expect(keys().pending()).toEqual([]), { timeout: 10_000 });
  });

  it('Espace de travail fermé pendant la pose : rien de perdu, la clé est posée à l’ouverture suivante', async () => {
    const asked = keys().ensure(projectId).catch(() => 'fermé');
    await call(a.app, 'workspace.close', {});
    await asked;
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(keyFileIn().keyId).toBe(keys().ring(projectId)!.keyId);
  });

  it('un seul Espace de travail écrit : verrou perdu, aucun fichier de clé n’est posé', async () => {
    const s = a.app.requireSession();
    const owned = vi.spyOn(s, 'requireLockOwned').mockImplementation(() => {
      throw new Error('verrou perdu');
    });
    await keys().ensure(projectId).catch(() => undefined);
    expect(readdirSync(join(folder, '.project-os'))).toEqual([]);
    owned.mockRestore();
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
  });

  it('dossier absent : la clé attend, nommée ; dossier revenu : posée', async () => {
    renameSync(folder, `${folder}-parti`);
    expect(await keys().ensure(projectId)).toMatchObject({ state: 'waiting' });
    // Aucune clé n'est tirée sans avoir vu le dossier : il en a peut-être déjà une. La demande, elle, est notée.
    expect(sql(a.app, 'SELECT 1 FROM project_copy_keys WHERE key_file IS NOT NULL')).toEqual([]);
    expect(keys().pending()).toEqual([{ projectId, projectName: 'École Jaurès', refusal: null }]);
    renameSync(`${folder}-parti`, folder);
    await keys().placePending();
    expect(keys().pending()).toEqual([]);
    renameSync(folder, `${folder}-parti`);
    await sheet();
    await settled();
    expect(keys().pending()).toEqual([{ projectId, projectName: 'École Jaurès', refusal: null }]);
    renameSync(`${folder}-parti`, folder);
    await keys().placePending();
    expect(keys().pending()).toEqual([]);
    expect(keyFileIn().envelopes.recovery?.publicKey).toBe(recoveryReference(a.app.requireSession().db)!.publicKey);
  });
});

describe('fichier de clé modifié hors de l’application : refusé, dit, jamais suivi ni remplacé', () => {
  let original: ProjectKeyFile;
  beforeEach(async () => {
    await sheet();
    await keys().ensure(projectId);
    original = keyFileIn();
  });

  const refusedWith = async (content: string | Buffer, refusal: string) => {
    writeFileSync(keyPath(), content);
    expect(await keys().ensure(projectId)).toEqual({ state: 'refused', refusal, ...(refusal === 'unknown' ? { changed: true } : {}) });
    expect(keys().pending()).toEqual([{ projectId, projectName: 'École Jaurès', refusal }]);
    expect(readFileSync(keyPath()).equals(Buffer.from(content))).toBe(true);
    // La clé d'aujourd'hui reste celle de la base : la copie suivante est fermée avec elle.
    expect((await build()).sealed.keyId).toBe(original.keyId);
  };

  it('partie publique de la clé de secours remplacée', async () => {
    const intruder = drawRecoveryKey();
    await refusedWith(serializeKeyFile({ ...original, envelopes: { ...original.envelopes, recovery: { ...original.envelopes.recovery!, publicKey: intruder.publicKey } } }), 'foreign');
  });

  it('fichier entier remplacé par un autre, qui ouvrirait à quelqu’un d’autre : les copies s’arrêtent', async () => {
    const theirs = drawProjectKey(identityIn(folder), { keyId: randomUUID(), key: Buffer.alloc(32, 7) }, drawRecoveryKey());
    // Rien ne le distingue d'une clé renouvelée depuis un état d'avant de cette base : les copies s'arrêtent aussi (D-506).
    await refusedWith(serializeKeyFile(theirs), 'unknown');
  });

  it('enveloppe de mot de passe ajoutée sans la clé', async () => {
    const theirs = drawProjectKey(identityIn(folder), { keyId: randomUUID(), key: Buffer.alloc(32, 7) }, null);
    const ring = openWithWorkspace(theirs, { keyId: theirs.envelopes.workspace.projectsKeyId, key: Buffer.alloc(32, 7) })!;
    const { password } = (await keyFileWithPassword(theirs, ring, randomUUID())).envelopes;
    await refusedWith(serializeKeyFile({ ...original, envelopes: { ...original.envelopes, password } }), 'foreign');
  });

  it('fichier de clé d’un autre projet du même Espace de travail', async () => {
    const second = await newProject(a.app, 'Piscine');
    await attach(a.app, second, dir('Piscine'));
    await keys().ensure(second);
    await refusedWith(readFileSync(keyPath(dir('Piscine'))), 'foreign');
    // Son enveloppe, portée dans le bon fichier, ne s'ouvre pas non plus.
    await refusedWith(serializeKeyFile({ ...original, envelopes: { ...original.envelopes, workspace: keyFileIn(dir('Piscine')).envelopes.workspace } }), 'foreign');
  });

  it('fichier abîmé, trop gros, ou d’un format plus récent', async () => {
    // Coupé au milieu, il n'a rien que la base n'ait déjà : c'est une pose interrompue, refaite.
    writeFileSync(keyPath(), serializeKeyFile(original).slice(0, 200));
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    await refusedWith(serializeKeyFile(original).slice(1, 200), 'damaged');
    await refusedWith('x'.repeat(100_000), 'damaged');
    await refusedWith(JSON.stringify({ format: 'project-os/project-key', formatVersion: 2 }), 'tooNew');
  });

  it('enveloppe de secours effacée du fichier : remise', async () => {
    const before = readFileSync(keyPath());
    writeFileSync(keyPath(), serializeKeyFile({ ...original, envelopes: { ...original.envelopes, recovery: null } }));
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(readFileSync(keyPath()).equals(before)).toBe(true);
  });

  it('clé déjà changée dans la base : un ancien fichier est remplacé, et sa reprise refusée', async () => {
    const ring = openWithWorkspace(original, projectsKey())!;
    const renewed = await renewProjectKey(original, ring, { projects: projectsKey(), sheet: recoveryReference(a.app.requireSession().db), password: null });
    a.app.requireSession().tx(() => a.app.requireSession().db.run('UPDATE project_copy_keys SET key_file = ?', serializeKeyFile(renewed)));
    // Même ancienne clé, dans un fichier que la base n'a jamais vu.
    writeFileSync(keyPath(), serializeKeyFile(await keyFileWithPassword(original, ring, randomUUID())));
    await expect(keys().adopt(projectId)).rejects.toMatchObject(reason('keyRefused'));
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(keyFileIn().keyId).toBe(renewed.keyId);
  });

  it('un lien à sa place n’est ni lu ni écrit', async () => {
    const target = join(env.root, 'ailleurs.json');
    writeFileSync(target, 'à moi');
    rmSync(keyPath());
    symlinkSync(target, keyPath());
    expect(await keys().ensure(projectId)).toEqual({ state: 'refused', refusal: 'damaged' });
    expect(readFileSync(target, 'utf8')).toBe('à moi');
  });

  it('un ancien fichier que l’application avait posé, remis en place : remplacé par celui d’aujourd’hui', async () => {
    const old = readFileSync(keyPath());
    const words = await sheet();
    await settled();
    writeFileSync(keyPath(), old);
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(openWithRecovery(keyFileIn(), readRecoveryKey(words))).not.toBeNull();
  });
});

describe('clé de secours créée, refaite, retirée', () => {
  it('chaque dossier suit, dossier absent nommé ; le mot de passe seul ne les touche pas', async () => {
    await keys().ensure(projectId);
    const second = await newProject(a.app, 'Piscine');
    const pool = dir('Piscine');
    await attach(a.app, second, pool);
    await keys().ensure(second);
    expect(keyFileIn().envelopes.recovery).toBeNull();

    const first = await sheet();
    // Le geste seul met les dossiers à jour : rien n'est appelé ici.
    await vi.waitFor(() => expect(keys().pending()).toEqual([]), { timeout: 10_000 });
    for (const path of [folder, pool]) expect(openWithRecovery(keyFileIn(path), readRecoveryKey(first))).not.toBeNull();

    renameSync(pool, `${pool}-parti`);
    const next = await sheet();
    await settled();
    expect(openWithRecovery(keyFileIn(), readRecoveryKey(first))).toBeNull();
    expect(openWithRecovery(keyFileIn(), readRecoveryKey(next))).not.toBeNull();
    expect(keys().pending()).toEqual([{ projectId: second, projectName: 'Piscine', refusal: null }]);
    renameSync(`${pool}-parti`, pool);
    await keys().placePending();
    expect(openWithRecovery(keyFileIn(pool), readRecoveryKey(next))).not.toBeNull();

    const before = readFileSync(keyPath());
    const NEW_PW = randomUUID();
    await call(a.app, 'workspace.setPassword', { current: SPACE_PW, password: NEW_PW });
    await settled();
    expect(readFileSync(keyPath()).equals(before)).toBe(true);

    await call(a.app, 'workspace.recoveryRemove', { password: NEW_PW });
    await settled();
    for (const path of [folder, pool]) expect(keyFileIn(path).envelopes.recovery).toBeNull();
    expect(keys().pending()).toEqual([]);
  });

  it('une ligne illisible n’empêche ni le geste ni les autres dossiers', async () => {
    await keys().ensure(projectId);
    const second = await newProject(a.app, 'Piscine');
    await attach(a.app, second, dir('Piscine'));
    await keys().ensure(second);
    a.app.requireSession().tx(() => a.app.requireSession().db.run("UPDATE project_copy_keys SET key_file = '{}' WHERE project_id = ?", second));
    const words = await sheet();
    await settled();
    expect(openWithRecovery(keyFileIn(), readRecoveryKey(words))).not.toBeNull();
    expect(keys().pending()).toMatchObject([{ projectName: 'Piscine' }]);
  });
});

describe('copie du projet : aller et retour', () => {
  let seed: Seed;
  let copy: WholeCopy;
  let words: string;
  const PROJECT_PW = randomUUID();
  let file: ProjectKeyFile;

  beforeEach(async () => {
    seed = await seedDemenagement(a.app, env);
    await seedExtras(a.app, seed);
    projectId = seed.projectId;
    folder = dir('Déménagement');
    await attach(a.app, projectId, folder);
    words = await sheet();
    await keys().ensure(projectId);
    // Le mot de passe d'un projet se choisira avec la reprise : son enveloppe est déjà dans le format.
    file = await keyFileWithPassword(keyFileIn(), openWithWorkspace(keyFileIn(), projectsKey())!, PROJECT_PW);
    copy = await build();
  }, 60_000);

  const rings = async (): Promise<Record<string, ProjectKeyring | null>> => ({
    'Espace de travail': openWithWorkspace(file, projectsKey()),
    'clé de secours': openWithRecovery(file, readRecoveryKey(words)),
    'mot de passe du projet': await openWithPassword(file, PROJECT_PW),
  });

  it('chacune des trois enveloppes ouvre la copie, reprise ligne à ligne dans un autre Espace de travail', async () => {
    const exchange = join(env.root, 'échange.posprojet');
    await call(a.app, 'projectfile.build', { projectId, filePath: exchange, plain: true });
    const exchanged = JSON.parse(readFileSync(exchange, 'utf8').split('\n')[1]!) as ProjectFileBody;
    const origin = collectProject(a.app.requireSession().db, a.app.modules, projectId).tables;
    const receivers = ['Bruno', 'Chloé', 'David'];
    for (const [name, ring] of Object.entries(await rings())) {
      expect(ring, name).not.toBeNull();
      const read = await openByStranger(copy.data, ring!);
      // Même contenu que le fichier d'échange du même projet ; seule la présence des fichiers n'est pas contrôlée.
      const same = (body: ProjectFileBody) => ({ ...body, files: body.files.map((f) => ({ ...f, presentAtOrigin: null })).sort((x, y) => x.rowId.localeCompare(y.rowId)) });
      expect(same(read.bodyValue as ProjectFileBody), name).toEqual(same(exchanged));
      const b = await poste(env, receivers.pop()!);
      await call(b.app, 'documents.setFolder', { folderPath: dir(`partage-${name}`) });
      await applyProjectFile({ session: b.app.requireSession(), modules: b.app.modules, profile: b.app.profile(), path: '', read, expectedSha256: read.bodySha256, expectedSigner: read.signer.fingerprint! });
      const taken = collectProject(b.app.requireSession().db, b.app.modules, projectId).tables;
      const rowsOf = (tables: typeof origin, table: string) => {
        const t = tables.find((x) => x.name === table)!;
        return t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]]))).filter((r) => r.action !== 'received');
      };
      for (const t of origin.filter((x) => x.name !== 'project_migrations' && x.name !== 'workcal_project_copies')) expect(rowsOf(taken, t.name), `${name} : ${t.name}`).toEqual(rowsOf(origin, t.name));
    }
    expect(await openWithPassword(file, randomUUID())).toBeNull();
    expect(openWithRecovery(file, readRecoveryKey(drawRecoveryKey().words.join(' ')))).toBeNull();
  }, 120_000);

  it('feuille de secours seule, sans aucune base : les mots et le dossier suffisent', async () => {
    writeFileSync(join(folder, '.project-os', 'copie'), copy.data);
    await call(a.app, 'workspace.close', {});
    // À partir d'ici, rien d'autre que le dossier et la feuille.
    const identity = identityIn(folder);
    const reading = parseKeyFile(readFileSync(keyPath()), identity);
    const ring = reading.kind === 'ok' ? openWithRecovery(reading.file, readRecoveryKey(words)) : null;
    const read = await openByStranger(readFileSync(join(folder, '.project-os', 'copie')), ring!);
    expect(read.header.project).toMatchObject({ id: projectId, name: 'Déménagement' });
    expect((read.bodyValue as ProjectFileBody).tables.find((t) => t.name === 'items')!.rows.length).toBeGreaterThan(5);
    // Personne n'est encore reconnu : la personne voit d'abord qui a signé. L'accord vaut pour cette signature, pas pour une autre.
    const refused = await openProjectCopy(copy.data, ring!, strangerJudge(identity.folderId)).catch((e) => e);
    expect(refused.details).toEqual({ reason: 'signer_unknown', signer: { fingerprint: copySigner(copy), name: 'Alice', at: copy.header.createdAt } });
    await expect(openProjectCopy(copy.data, ring!, strangerJudge(identity.folderId), sha256Hex('autre'))).rejects.toMatchObject(reason('signer_unknown'));
  });

  it('signature : reconnue par cet Espace de travail, même sur un ordinateur neuf ; ni fichier d’échange, ni autre dossier', async () => {
    const ring = keys().ring(projectId)!;
    expect((await openProjectCopy(copy.data, ring, judgeIn(a, ring.folderId))).signer.state).toBe('mine');
    // Ordinateur neuf : le même Espace de travail, un coffre qui n'a pas la clé de signature.
    expect((await openProjectCopy(copy.data, ring, judgeIn(a, ring.folderId, undefined))).signer.state).toBe('mine');
    await expect(openProjectCopy(copy.data, ring, strangerJudge(randomUUID()), copySigner(copy))).rejects.toMatchObject(reason('signature_invalid'));
    const { content } = await openSealedFile(copy.data, ring, 'state', PROJECT_COPY_LIMITS.fileBytes);
    const asExchange = join(env.root, 'détourné.posprojet');
    writeFileSync(asExchange, content);
    expect((await call(a.app, 'projectfile.inspect', { filePath: asExchange }).catch((e) => e)).details).toMatchObject({ reason: 'signature_invalid' });
  });

  it('copie d’un autre dossier, abîmée, coupée, rallongée ou d’un format plus récent : refusée', async () => {
    const ring = keys().ring(projectId)!;
    const open = (bytes: Uint8Array) => openProjectCopy(bytes, ring, judgeIn(a, ring.folderId));
    const second = await newProject(a.app, 'Piscine');
    await attach(a.app, second, dir('Piscine'));
    await keys().ensure(second);
    await expect(open((await build(a, second)).data)).rejects.toMatchObject(reason('otherFolder'));
    const at = (i: number) => {
      const b = Buffer.from(copy.data);
      b[i]! ^= 1;
      return b;
    };
    const headerEnd = copy.data.indexOf(10);
    await expect(open(at(headerEnd + 5))).rejects.toMatchObject(reason('altered'));
    await expect(open(at(copy.data.length - 1))).rejects.toMatchObject(reason('altered'));
    await expect(open(copy.data.subarray(0, copy.data.length - 40))).rejects.toMatchObject(reason('altered'));
    await expect(open(Buffer.concat([copy.data, Buffer.alloc(40)]))).rejects.toMatchObject(reason('altered'));
    await expect(open(copy.data.subarray(0, 50))).rejects.toMatchObject(reason('notSealed'));
    const header = JSON.parse(copy.data.subarray(0, headerEnd).toString('utf8')) as Record<string, unknown>;
    const withHeader = (h: object) => Buffer.concat([Buffer.from(`${JSON.stringify(h)}\n`), copy.data.subarray(headerEnd + 1)]);
    await expect(open(withHeader({ ...header, formatVersion: 2 }))).rejects.toMatchObject({ code: 'UNSUPPORTED', ...reason('tooNew') });
    await expect(open(withHeader({ ...header, id: randomUUID() }))).rejects.toMatchObject(reason('altered'));
    await expect(open(withHeader({ ...header, keyId: randomUUID() }))).rejects.toMatchObject(reason('unknownKey'));
  });

  it('contenu : ni son, ni transcription, ni note privée, ni temps, ni affectation, ni taux ; dehors, aucun nom ni titre', async () => {
    const db = a.app.requireSession().db;
    const person = (await call(a.app, 'people.add', { name: 'Zoé Tilleul' })).people.find((p: { name: string }) => p.name === 'Zoé Tilleul').id;
    const parts = await call(a.app, 'resources.project', { projectId });
    const action = parts.items[0].itemId;
    await call(a.app, 'resources.assign', { projectId, itemId: action, parts: [{ personId: person, percent: 37 }] });
    await call(a.app, 'resources.setRate', { personId: person, amount: 987.65, currency: '€', unit: 'j' });
    await call(a.app, 'timesheets.setFor', { projectId, personId: person, entries: [{ itemId: action, day: '2026-11-16', quantity: 2, note: 'NOTE-DE-TEMPS' }] });
    await call(a.app, 'meetings.savePrivateNotes', { meetingId: seed.items.meeting, agendaId: null, text: 'NOTE-PRIVEE' });
    db.run("UPDATE recording_transcripts SET text = 'TRANSCRIPTION-ENTIERE', deleted_at = NULL");
    copy = await build();
    const { content } = await openSealedFile(copy.data, keys().ring(projectId)!, 'state', PROJECT_COPY_LIMITS.fileBytes);
    const text = content.toString('utf8');
    expect(text).toContain('Réserver le camion');
    for (const secret of ['Zoé Tilleul', '987.65', 'NOTE-DE-TEMPS', 'NOTE-PRIVEE', 'TRANSCRIPTION-ENTIERE', SPOKEN_TEXT, 'x.webm', 'files/recordings', projectsKey().key.toString('base64'), PROJECTS_KEY_META]) expect(text, secret).not.toContain(secret);
    const body = JSON.parse(text.slice(text.indexOf('\n') + 1)) as ProjectFileBody;
    const station = new Set(stationDataOf(a.app.modules).tables);
    for (const t of ['recordings', 'recording_transcripts', 'meeting_private_notes', 'timesheets_entries', 'resources_assignments', 'resources_rates']) expect(station).toContain(t);
    expect(body.tables.filter((t) => station.has(t.name))).toEqual([]);

    const outside = copy.data.toString('latin1');
    for (const clear of ['Alice', 'Marie', 'camion', 'D\u00c3\u00a9m\u00c3\u00a9nagement', 'DEM']) expect(outside, clear).not.toContain(clear);
    const line = copy.data.subarray(0, copy.data.indexOf(10));
    expect(line.length).toBeLessThan(PROJECT_SEALED_HEADER_MAX_BYTES);
    expect(Object.keys(JSON.parse(line.toString('utf8'))).sort()).toEqual(['chunkBytes', 'cipher', 'compression', 'folderId', 'format', 'formatVersion', 'id', 'keyId', 'kind', 'projectId', 'salt']);
  });

  it('contenu fait de millions de listes vides : refusé avant d’être décodé', async () => {
    const ring = keys().ring(projectId)!;
    const { content } = await openSealedFile(copy.data, ring, 'state', PROJECT_COPY_LIMITS.fileBytes);
    const { header } = splitFile(content);
    const body = `[${'[],'.repeat(3_000_000)}[]]`;
    const forged = Buffer.from(`${JSON.stringify({ ...header, body: { bytes: body.length, sha256: sha256Hex(body) } })}\n${body}`);
    const parse = vi.spyOn(JSON, 'parse');
    expect(() => readProjectFileBytes(forged, () => ({ state: 'mine', fingerprint: null, label: null }), PROJECT_COPY_LIMITS)).toThrow(expect.objectContaining(reason('hostile')));
    expect(parse.mock.calls.some(([text]) => text.length > 1_000_000)).toBe(false);
    parse.mockRestore();
  });

  it('projet au-delà des bornes : refusé en entier, jamais coupé', async () => {
    const input = { session: a.app.requireSession(), modules: a.app.modules, profile: a.app.profile(), secrets: a.secrets, keys: keys(), projectId };
    await expect(buildProjectCopy(input, { ...PROJECT_COPY_LIMITS, rowsTotal: 10 })).rejects.toMatchObject({ message: expect.stringContaining('trop gros'), ...reason('too_big') });
    await expect(buildProjectCopy(input, { ...PROJECT_COPY_LIMITS, fileBytes: 2000 })).rejects.toMatchObject(reason('too_big'));
  });
});

describe('la clé des projets et celle des contenus gardés ne sortent jamais de la base', () => {
  const contentsKey = () => contentsKeyOf(a.app.requireSession().db)!;
  const secrets = () => [projectsKey().key.toString('base64'), PROJECTS_KEY_META, projectsKey().keyId, Buffer.from(contentsKey().key).toString('base64'), contentsKey().keyId, CONTENTS_KEY_META];
  beforeEach(async () => {
    await keys().ensure(projectId);
  });

  for (const anonymize of [false, true]) {
    it(`export des données ${anonymize ? 'anonymisé' : 'complet'}`, async () => {
      const destination = join(env.root, 'export.json');
      await call(a.app, 'backup.exportData', { destination, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const text = readFileSync(destination, 'utf8');
      expect(text).toContain('created_at');
      for (const s of [projectsKey().key.toString('base64'), projectsKey().keyId, keyFileIn().keyId, Buffer.from(contentsKey().key).toString('base64'), contentsKey().keyId]) expect(text.includes(s)).toBe(false);
      // Son nom n'est cité que dans la notice, qui dit qu'elle n'y est pas.
      const rows = (JSON.parse(text) as { tables: { name: string; rows: { key: string }[] }[] }).tables.find((t) => t.name === 'workspace_meta')!.rows;
      for (const key of [PROJECTS_KEY_META, CONTENTS_KEY_META]) expect(rows.map((r) => r.key)).not.toContain(key);
    });
  }

  it('fichier d’un projet', async () => {
    const filePath = join(env.root, 'projet.posprojet');
    await call(a.app, 'projectfile.build', { projectId, filePath, plain: true });
    expect(fileContains(filePath, 'École Jaurès')).toBe(true);
    for (const s of secrets()) expect(fileContains(filePath, s)).toBe(false);
  });

  it('archive à lire', async () => {
    const destination = join(env.root, 'archive.zip');
    await call(a.app, 'backup.exportProjectDossier', { projectId, destination, plain: true });
    const { inflateRawSync } = await import('node:zlib');
    const zip = readFileSync(destination);
    let seen = '';
    // Chaque entrée locale (« PK\3\4 ») est relue, dépliée ou telle quelle.
    for (let at = zip.indexOf('PK\u0003\u0004', 0, 'latin1'); at >= 0; at = zip.indexOf('PK\u0003\u0004', at + 4, 'latin1')) {
      const start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
      seen += zip.readUInt16LE(at + 8) === 8 ? inflateRawSync(zip.subarray(start)).toString('utf8') : '';
    }
    expect(seen + zip.toString('utf8')).toContain('École Jaurès');
    for (const s of secrets()) expect(seen + zip.toString('latin1')).not.toContain(s);
  });

  it('« Tout ce qui la concerne », même pour une personne nommée comme la clé', async () => {
    // Un nom qui se trouve dans la ligne : seule la règle `isSecretRow` empêche de la montrer.
    const id = (await call(a.app, 'people.add', { name: PROJECTS_KEY_META })).people.find((p: { name: string }) => p.name === PROJECTS_KEY_META).id;
    const other = (await call(a.app, 'people.add', { name: projectsKey().keyId })).people.find((p: { name: string }) => p.name === projectsKey().keyId).id;
    for (const one of [id, other]) {
      const { groups } = await call(a.app, 'people.everything', { id: one });
      expect(JSON.stringify(groups)).not.toContain(projectsKey().key.toString('base64'));
      expect((groups as { entries: { label: string }[] }[]).flatMap((g) => g.entries).filter((t) => t.label === 'Espace')).toEqual([]);
    }
  });

  it('la sauvegarde complète l’emporte ; une copie restaurée comme nouvel Espace de travail ne pose rien', async () => {
    const key = projectsKey();
    const before = readFileSync(keyPath());
    const archive = join(env.root, 'a.posbackup');
    await call(a.app, 'backup.create', { destination: archive, password: SPACE_PW });
    await call(a.app, 'workspace.close', {});
    const directory = join(env.root, 'copie');
    await call(a.app, 'backup.restore', { path: archive, directory, password: SPACE_PW, copy: {} });
    await call(a.app, 'workspace.open', { directory, password: SPACE_PW });
    // Une clé des projets renouvelée depuis la sauvegarde ne doit pas revenir en service (D-506).
    await vi.waitFor(() => expect(projectsKey().keyId).not.toBe(key.keyId), { timeout: 10_000 });
    expect(keys().ring(projectId)).toBeNull();
    expect(await keys().ensure(projectId)).toEqual({ state: 'none' });
    await sheet();
    await settled();
    expect(keys().pending()).toEqual([]);
    expect(readFileSync(keyPath()).equals(before)).toBe(true);
  });
});

describe('base plus ancienne que le dossier', () => {
  const kept = () => join(env.root, 'version-precedente');
  /** Garde l'Espace de travail tel qu'il est, comme le font les « versions précédentes » de Windows ou la sauvegarde d'un poste entier. */
  const keep = async () => {
    await call(a.app, 'workspace.close', {});
    cpSync(a.directory, kept(), { recursive: true });
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
  };
  const bringBack = async () => {
    await call(a.app, 'workspace.close', {});
    rmSync(a.directory, { recursive: true });
    cpSync(kept(), a.directory, { recursive: true });
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
  };
  /** Mot de passe de projet posé après la sauvegarde, comme le fera la reprise d'un projet. */
  const moreRecent = async (password: string) => writeFileSync(keyPath(), serializeKeyFile(await keyFileWithPassword(keyFileIn(), openWithWorkspace(keyFileIn(), projectsKey())!, password)));

  it('fichier de clé plus récent : laissé, dit à part, repris par un geste, avec les copies qu’il ouvre', async () => {
    const other = await newProject(a.app, 'Premier');
    await attach(a.app, other, dir('Premier'));
    await keys().ensure(other); // la clé des projets existe déjà dans la sauvegarde
    await keep();
    await keys().ensure(projectId);
    const copy = await build();
    const password = randomUUID();
    await moreRecent(password);
    const recent = readFileSync(keyPath());
    await bringBack();
    const words = await sheet();
    expect(await keys().ensure(projectId)).toEqual({ state: 'refused', refusal: 'ahead' });
    expect(readFileSync(keyPath()).equals(recent)).toBe(true);
    expect(keys().ring(projectId)).toBeNull();
    // Nommé, même sans clé dans la base, et encore après un geste sur la clé de secours.
    const named = [{ projectId, projectName: 'École Jaurès', refusal: 'ahead' }];
    await vi.waitFor(() => expect(keys().pending()).toEqual(named), { timeout: 10_000 });
    await keys().placePending();
    expect(keys().pending()).toEqual(named);

    expect(await keys().adopt(projectId)).toEqual({ state: 'placed' });
    const ring = keys().ring(projectId)!;
    expect((await openByStranger(copy.data, ring)).header.project.id).toBe(projectId);
    // Le mot de passe du projet reste ; l'enveloppe de secours suit la base.
    expect(await openWithPassword(keyFileIn(), password)).not.toBeNull();
    expect(openWithRecovery(keyFileIn(), readRecoveryKey(words))).not.toBeNull();
    expect(keys().pending()).toEqual([]);
  });

  it('clé connue de la base, mais fichier plus récent : même réponse', async () => {
    await keys().ensure(projectId);
    await keep();
    const password = randomUUID();
    await moreRecent(password);
    await bringBack();
    expect(await keys().ensure(projectId)).toEqual({ state: 'refused', refusal: 'ahead' });
    expect(keys().pending()).toMatchObject([{ refusal: 'ahead' }]);
    expect(await keys().adopt(projectId)).toEqual({ state: 'placed' });
    expect(await openWithPassword(keyFileIn(), password)).not.toBeNull();
  });

  it('base d’avant la clé des projets : seule la feuille de secours rend la clé du dossier', async () => {
    await keep();
    const words = await sheet();
    await keys().ensure(projectId);
    const { keyId } = keyFileIn();
    await bringBack();
    expect(await keys().ensure(projectId)).toEqual({ state: 'refused', refusal: 'unknown' });
    expect(await keys().adopt(projectId)).toEqual({ state: 'refused', refusal: 'foreign' });
    expect(await keys().adopt(projectId, readRecoveryKey(words))).toEqual({ state: 'placed' });
    // Rendue pour lire ; rien ne la distingue de la clé d'une personne écartée, une neuve ferme donc la suite (D-506).
    expect(keys().ring(projectId)!.has(keyId)).toBe(true);
    expect(keys().ring(projectId)!.keyId).not.toBe(keyId);
    expect(keyFileIn().keyId).toBe(keys().ring(projectId)!.keyId);
  });

  it('sauvegarde restaurée par Project OS : le dossier repris reçoit une nouvelle clé, les copies d’avant s’ouvrent encore', async () => {
    await keys().ensure(projectId);
    const copy = await build();
    const former = { id: identityIn(folder).folderId, path: keyPath(), bytes: readFileSync(keyPath()) };
    const archive = join(env.root, 'a.posbackup');
    await call(a.app, 'backup.create', { destination: archive, password: SPACE_PW });
    await call(a.app, 'workspace.close', {});
    const directory = join(env.root, 'restauré');
    await call(a.app, 'backup.restore', { path: archive, directory, password: SPACE_PW });
    await call(a.app, 'workspace.open', { directory, password: SPACE_PW });
    await call(a.app, 'projectfolder.relocate', { projectId, folderPath: folder });
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(keyPath()).not.toBe(former.path);
    expect(readFileSync(former.path).equals(former.bytes)).toBe(true);
    // Des fichiers déposés par un autre ne cachent pas l'ancienne clé, et la liste se dit incomplète.
    for (let i = 0; i < 60; i++) writeFileSync(join(folder, '.project-os', projectKeyFileName(randomUUID())), '{}');
    const found = await keys().former(projectId);
    expect(found).toMatchObject({ state: 'read', closed: 32, more: true, rings: [{ folderId: former.id }] });
    const [ring] = (found as { rings: ProjectKeyring[] }).rings;
    expect((await openProjectCopy(copy.data, ring!, judgeIn(a, former.id))).signer.state).toBe('mine');
  });
});

describe('dossier repris par un autre Espace de travail', () => {
  it('l’ancien fichier de clé et ses copies restent, à côté du nouveau', async () => {
    const words = await sheet();
    await keys().ensure(projectId);
    const copy = await build();
    const former = { identity: identityIn(folder), path: keyPath() };
    const archive = join(env.root, 'a.posbackup');
    await call(a.app, 'backup.create', { destination: archive, password: SPACE_PW });
    await call(a.app, 'workspace.close', {});
    const directory = join(env.root, 'autre');
    await call(a.app, 'backup.restore', { path: archive, directory, password: SPACE_PW, copy: {} });
    await call(a.app, 'workspace.open', { directory, password: SPACE_PW });
    await call(a.app, 'projectfolder.relocate', { projectId, folderPath: folder, takeOver: true });
    expect(await keys().ensure(projectId)).toEqual({ state: 'placed' });
    expect(keyPath()).not.toBe(former.path);
    // Cet Espace de travail est une copie de l'autre : il a sa clé des projets. Un troisième n'aurait que la feuille.
    a.app.requireSession().tx(() => a.app.requireSession().db.run("UPDATE workspace_meta SET value = json_remove(json_set(value, '$.key', ?), '$.former') WHERE key = ?", Buffer.alloc(32, 9).toString('base64'), PROJECTS_KEY_META));
    expect(await keys().former(projectId)).toEqual({ state: 'read', rings: [], closed: 1, more: false });
    const found = await keys().former(projectId, readRecoveryKey(words));
    const ring = found.state === 'read' ? found.rings[0] : null;
    expect((await openByStranger(copy.data, ring!)).header.project.id).toBe(projectId);
  });
});

describe('mesure', () => {
  it('index de la recherche construit pendant une copie : il ne l’arrête pas, une vraie modification si', async () => {
    const id = await seedBigProject(a.app);
    await attach(a.app, id, dir('Gros'));
    await keys().ensure(id);
    await build(a, id); // la première copie note l'empreinte de sa signature
    const session = a.app.requireSession();
    const { db } = session;
    const waiting = () => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM temp.search_dirty')!.n;
    /** Index déjà construit ou non selon la vitesse du poste : tout est remis à relire, pour qu'il travaille à coup sûr pendant la copie. */
    const refill = async () => {
      await call(a.app, 'search.run', { query: 'introuvable' });
      db.temporary(() => db.exec("INSERT OR IGNORE INTO temp.search_dirty (kind, source_id) SELECT 'item', id FROM main.items"));
      expect(waiting()).toBeGreaterThanOrEqual(5000);
      return dbStamp(db);
    };
    const stamp = await refill();
    const search = call(a.app, 'search.run', { query: 'introuvable' });
    expect((await build(a, id)).contentBytes).toBeGreaterThan(0);
    await search;
    expect(waiting()).toBe(0);
    expect(dbStamp(db)).toBe(stamp);

    // Même chose, mais le projet change pour de bon entre deux lots de l'index.
    expect(await refill()).toBe(stamp);
    const again = call(a.app, 'search.run', { query: 'introuvable' });
    const during: number[] = [];
    const check = () => {
      during.push(waiting());
      db.run('UPDATE projects SET description = ? WHERE id = ?', `Modifié ${during.length} fois`, id);
    };
    const copy = buildProjectCopy({ session, modules: a.app.modules, profile: a.app.profile(), secrets: a.secrets, keys: keys(), projectId: id, check });
    await expect(copy).rejects.toMatchObject(reason('changed'));
    await again;
    expect(during).toHaveLength(3); // trois essais, chacun arrêté dès sa première pause
    expect(during[0]).toBeGreaterThan(0);
    expect(dbStamp(db)).not.toBe(stamp);
  }, 120_000);

  it('5 000 éléments et 60 000 événements : durée, taille et mémoire d’une copie', async () => {
    const id = await seedBigProject(a.app);
    const big = dir('Gros');
    await attach(a.app, id, big);
    await keys().ensure(id);
    globalThis.gc?.();
    const before = process.memoryUsage().rss;
    let peak = before;
    const watch = setInterval(() => (peak = Math.max(peak, process.memoryUsage().rss)), 5);
    const t0 = performance.now();
    const copy = await build(a, id);
    const built = performance.now() - t0;
    peak = Math.max(peak, process.memoryUsage().rss);
    const ring = keys().ring(id)!;
    const t1 = performance.now();
    const read = await openProjectCopy(copy.data, ring, judgeIn(a, ring.folderId));
    const opened = performance.now() - t1;
    clearInterval(watch);
    const mio = (n: number) => `${(n / 2 ** 20).toFixed(1)} Mio`;
    process.stderr.write(`[mesure] copie : ${built.toFixed(0)} ms, ${mio(copy.contentBytes)} → ${mio(copy.data.length)} ; mémoire +${mio(peak - before)} ; relecture ${opened.toFixed(0)} ms\n`);
    expect(sha256Hex(copy.data)).toHaveLength(64);
    expect(read.header.counts.items).toBe(5000);
    expect(built + opened).toBeLessThan(60_000);
  }, 120_000);
});
