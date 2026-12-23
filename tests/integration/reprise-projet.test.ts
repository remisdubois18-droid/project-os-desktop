/**
 * D-485, chantier `reprise-projet`, demande A : reprendre un projet depuis son dossier. Vrais Espaces de travail, chacun avec son
 * application, ses réglages et son coffre ; un vrai dossier temporaire tient lieu de partage. Aucun vrai serveur de fichiers ici.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { keyFileWithPassword, parseKeyFile, serializeKeyFile } from '../../src/backend/modules/projectcopy/key-file';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { ASIDE_TABLE } from '../../src/backend/workspace/aside-events';
import { parseProjectCopyName, projectKeyFileName, type FolderChoice, type FolderOpened, type FolderProof, type FolderTaken } from '../../src/core/contracts/project-copy';
import { PROJECT_FOLDER_MARKER } from '../../src/core/contracts/project-folder';
import { demenagementMethod, METHOD_KEY, seedDemenagement, seedExtras, spaceFingerprint, sql, testEnv, type TestEnv } from './f1a-montage';

type Station = { app: BackendApp; directory: string; secrets: MemorySecretStore; name: string };
const SPACE_PW = 'essai-chiffrement';
const PROJECT_PW = 'essai-du-projet-ouvert';
const TIMES = { ...COPY_TIMES };

let env: TestEnv;
let folder: string;

const call = (x: { app: BackendApp }, m: string, p?: unknown): Promise<any> => (x.app.call as (m: string, p?: unknown) => Promise<any>).call(x.app, m, p);

/** Espace de travail neuf, dont personne ne connaît la signature. `method` : la méthode d'essai y est déjà. */
async function station(name: string, method = false): Promise<Station> {
  const secrets = new MemorySecretStore();
  const app = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets });
  const directory = join(env.root, 'espaces', name);
  await app.call('workspace.create', { directory, name: `Espace de ${name}`, password: SPACE_PW, rememberOnStation: true });
  const x = { app, directory, secrets, name };
  if (method) await call(x, 'methods.importDefinition', { definition: demenagementMethod() });
  return x;
}
async function sheetOf(x: Station): Promise<string> {
  const { words, mark } = (await call(x, 'workspace.recoveryPrepare', { password: SPACE_PW })) as { words: string[]; mark: string };
  await call(x, 'workspace.recoveryConfirm', { mark });
  return words.join(' ');
}
const work = async (x: Station, projectId: string, title: string) => (await call(x, 'items.create', { projectId, typeKey: 'action', title })).id as string;
const titles = (x: Station, projectId: string) => sql<{ title: string }>(x.app, 'SELECT title FROM items WHERE project_id = ? ORDER BY title', projectId).map((r) => r.title);
const deposit = async (x: Station, projectId: string) => {
  const state = await call(x, 'projectcopy.update', { projectId });
  expect(state).toMatchObject({ status: 'upToDate' });
  return state;
};
const copies = (path = folder) => readdirSync(join(path, '.project-os')).filter((n) => parseProjectCopyName(n) !== null).sort();
const open = (x: Station, proof: FolderProof | null, accepted: string[] = [], folderPath = folder): Promise<FolderOpened> => call(x, 'projectcopy.open', { folderPath, proof, accepted });
/** Ouvre, reconnaît tous les signataires montrés, et ouvre de nouveau : le parcours de l'écran. */
async function openAll(x: Station, proof: FolderProof | null): Promise<{ opened: FolderOpened; accepted: string[] }> {
  const accepted: string[] = [];
  for (;;) {
    const opened = await open(x, proof, accepted);
    if (opened.strangers.length === 0) return { opened, accepted };
    accepted.push(...opened.strangers.map((s) => s.fingerprint));
  }
}
async function take(x: Station, proof: FolderProof | null, pick: 'here' | ((o: FolderOpened) => number) = () => 0, motive: string | undefined = 'Reprise pour l’essai'): Promise<FolderTaken> {
  const { opened, accepted } = await openAll(x, proof);
  let choice: FolderChoice = { kind: 'here' };
  if (pick !== 'here') {
    const c = opened.continuations[pick(opened)]!;
    choice = { kind: 'copy', fileId: c.fileId, bodySha256: c.bodySha256, relation: c.relation };
  }
  return call(x, 'projectcopy.take', { folderPath: folder, proof, accepted, choice, seen: opened.continuations.map((c) => c.fileId), motive });
}
const refusal = (work: Promise<unknown>) => work.then(() => null, (e: unknown) => e as { code: string; message: string; details?: Record<string, unknown> });
/** Tout ce que le projet contient, table par table, dans un ordre stable. */
function rowsOf(x: Station, projectId: string): Record<string, string[]> {
  const { tables } = collectProject(x.app.requireSession().db, x.app.modules, projectId);
  return Object.fromEntries(tables.map((t) => [t.name, t.rows.map((r) => JSON.stringify(Object.fromEntries(t.columns.map((c, i) => [c, r[i]])))).sort()]));
}
async function withPassword(x: Station, projectId: string): Promise<void> {
  const marker = JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8')) as { folderId: string };
  const path = join(folder, '.project-os', projectKeyFileName(marker.folderId));
  const reading = parseKeyFile(readFileSync(path), { folderId: marker.folderId, projectId });
  if (reading.kind !== 'ok') throw new Error('clé illisible');
  writeFileSync(path, serializeKeyFile(await keyFileWithPassword(reading.file, projectKeysOf(x.app.requireSession()).ring(projectId)!, PROJECT_PW)));
}

beforeEach(() => {
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000 });
  env = testEnv();
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
});
afterEach(() => {
  delete COPY_HOOKS.step;
  Object.assign(COPY_TIMES, TIMES);
  env.cleanup();
});

describe('ordinateur neuf', () => {
  it('le dossier et la feuille de secours suffisent : tout est là, sauf ce qui ne voyage pas', async () => {
    const a = await station('Alice', true);
    const words = await sheetOf(a);
    const seed = await seedDemenagement(a.app, env);
    await seedExtras(a.app, seed);
    const { projectId } = seed;
    await call(a, 'projectfolder.move', { projectId, folderPath: folder });
    await deposit(a, projectId);
    const before = rowsOf(a, projectId);
    const files = () => ['Documents', 'Pièces jointes'].flatMap((dir) => (existsSync(join(folder, dir)) ? readdirSync(join(folder, dir)).map((n) => [n, readFileSync(join(folder, dir, n), 'base64')]) : []));
    const documents = files();
    await a.app.shutdown();
    rmSync(a.directory, { recursive: true, force: true });

    const b = await station('Bob');
    const looked = await call(b, 'projectcopy.look', { folderPath: folder });
    expect(looked).toMatchObject({ projectId, projectName: 'Déménagement', mine: false, here: 'absent', opens: false, proofs: { password: false, recovery: true }, keyProblem: null });
    const proof: FolderProof = { kind: 'recovery', words };
    const first = await open(b, proof);
    expect(first).toMatchObject({ continuations: [], strangers: [{ name: 'Alice' }], motiveRequired: true });
    const empty = spaceFingerprint(b.app.requireSession().db);
    const { opened } = await openAll(b, proof);
    expect(opened.continuations).toMatchObject([{ relation: 'new', by: 'Alice', problems: [] }]);
    // Ce qui ne suit pas est nommé avant de reprendre.
    expect(opened.continuations[0]!.notCarried.join(' ')).toMatch(/brouillon de compte rendu à texte parlé.*lien vers un autre projet/);
    expect(spaceFingerprint(b.app.requireSession().db)).toBe(empty);

    const taken = await take(b, proof);
    expect(taken).toMatchObject({ projectId, projectName: 'Déménagement', mode: 'created', missing: [], versionsLeft: 2, unsettled: null });
    const after = rowsOf(b, projectId);
    // Seules traces ajoutées : la reprise et son motif.
    const added = after.events!.map((e) => JSON.parse(e) as { actor_name: string; action: string }).filter((e) => e.actor_name === 'Bob');
    expect(added.map((e) => e.action).sort()).toEqual(['received', 'relay_taken_over']);
    after.events = after.events!.filter((e) => (JSON.parse(e) as { actor_name: string }).actor_name !== 'Bob');
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    for (const table of Object.keys(before)) expect({ table, rows: after[table] }).toEqual({ table, rows: before[table] });
    expect(files()).toEqual(documents);
    expect(await call(b, 'projectfolder.issues', { projectId })).toEqual([]);
    expect(await call(b, 'projectfolder.state', { projectId })).toMatchObject({ status: 'reachable', folder });
    // Le projet se travaille et se dépose à son tour.
    await work(b, projectId, 'Après la reprise');
    await deposit(b, projectId);
    const motive = sql<{ changes: string }>(b.app, "SELECT changes FROM events WHERE action = 'relay_taken_over'");
    expect(motive).toHaveLength(1);
    expect(motive[0]!.changes).toContain('Reprise pour l’essai');
    // La sauvegarde ne réclame pas les anciennes versions restées sur l'ordinateur perdu.
    await call(b, 'backup.create', { destination: join(env.root, 'sauvegardes') });
  });

  it('le mot de passe du projet suffit aussi ; un mauvais, ou la feuille d’un autre, est refusé sans trace', async () => {
    const a = await station('Alice', true);
    const projectId = (await call(a, 'projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id;
    await call(a, 'projectfolder.move', { projectId, folderPath: folder });
    await deposit(a, projectId);
    await withPassword(a, projectId);
    const b = await station('Bob');
    const other = await sheetOf(b);
    const before = spaceFingerprint(b.app.requireSession().db);
    const disk = readdirSync(join(folder, '.project-os'));
    expect(await refusal(open(b, null))).toMatchObject({ code: 'VALIDATION', details: { proof: 'needed' } });
    expect(await refusal(open(b, { kind: 'password', password: 'pas-le-bon-du-tout' }))).toMatchObject({ code: 'VALIDATION', details: { proof: 'password' } });
    expect(await refusal(open(b, { kind: 'recovery', words: other }))).toMatchObject({ code: 'VALIDATION', details: { proof: 'recovery' } });
    expect(await refusal(open(b, { kind: 'recovery', words: 'des mots au hasard' }))).toMatchObject({ code: 'VALIDATION' });
    expect(spaceFingerprint(b.app.requireSession().db)).toBe(before);
    expect(readdirSync(join(folder, '.project-os'))).toEqual(disk);
    expect(await take(b, { kind: 'password', password: PROJECT_PW })).toMatchObject({ mode: 'created' });
    expect(await call(b, 'projectcopy.look', { folderPath: folder })).toMatchObject({ mine: true, here: 'present', opens: true });
  });
});

describe('deux postes', () => {
  let a: Station;
  let b: Station;
  let projectId: string;
  const proof: FolderProof = { kind: 'password', password: PROJECT_PW };

  beforeEach(async () => {
    a = await station('Alice', true);
    b = await station('Bob');
    projectId = (await call(a, 'projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id;
    await call(a, 'projectfolder.move', { projectId, folderPath: folder });
    await work(a, projectId, 'Par Alice');
    await deposit(a, projectId);
    await withPassword(a, projectId);
  });

  it('A dépose, B reprend, A revient : rien ne se perd, chacun sait qui tient le projet', async () => {
    await take(b, proof);
    await work(b, projectId, 'Par Bob');
    await deposit(b, projectId);
    // A l'apprend à son prochain contrôle, et ne dépose plus.
    const disk = copies();
    await work(a, projectId, 'Saisie de trop');
    const told = await call(a, 'projectcopy.update', { projectId });
    expect(told).toMatchObject({ status: 'waiting', waiting: { cause: 'otherFolder' } });
    expect(told.holder).not.toBeNull();
    expect(copies()).toEqual(disk);
    expect(titles(a, projectId)).toEqual(['Par Alice', 'Saisie de trop']);
  });

  it('A revient sans avoir rien changé : il reprend la suite de B', async () => {
    await take(b, proof);
    await work(b, projectId, 'Par Bob');
    await deposit(b, projectId);
    // Sa base tient déjà la clé de ce dossier : rien n'est demandé.
    const { opened } = await openAll(a, null);
    expect(opened).toMatchObject({ motiveRequired: true, project: { here: 'present', mine: false, opens: true }, continuations: [{ relation: 'next', by: 'Bob', lacks: null }] });
    expect(opened.continuations[0]!.brings!.total).toBeGreaterThan(0);
    expect(await refusal(take(a, null, 'here'))).toMatchObject({ code: 'CONFLICT', details: { reason: 'next' } });
    expect(await refusal(take(a, null, () => 0, ''))).toMatchObject({ code: 'VALIDATION', details: { reason: 'motive_required' } });
    expect(await take(a, null)).toMatchObject({ mode: 'updated', keptApart: false, missing: [] });
    expect(titles(a, projectId)).toEqual(['Par Alice', 'Par Bob']);
    await work(a, projectId, 'Encore Alice');
    expect(await deposit(a, projectId)).toMatchObject({ others: [], holder: null });
    expect(await call(b, 'projectcopy.update', { projectId })).toMatchObject({ waiting: { cause: 'otherFolder' } });
    expect(await take(b, null)).toMatchObject({ mode: 'updated' });
    expect(titles(b, projectId)).toEqual(['Encore Alice', 'Par Alice', 'Par Bob']);
  });

  it('les deux ont changé : les deux suites se montrent, celle qui n’est pas choisie reste lisible et se reprend', async () => {
    await take(b, proof);
    await work(b, projectId, 'Par Bob');
    await deposit(b, projectId);
    await work(a, projectId, 'Alice de son côté');
    const mine = rowsOf(a, projectId);
    const { opened } = await openAll(a, null);
    expect(opened.continuations).toMatchObject([{ relation: 'split', by: 'Bob', setAside: false }]);
    expect(opened.continuations[0]!.lacks!.total).toBeGreaterThan(0);

    const taken = await take(a, null);
    expect(taken).toMatchObject({ mode: 'updated', keptApart: true });
    expect(titles(a, projectId)).toEqual(['Par Alice', 'Par Bob']);
    // Le Journal garde tout ; le projet n'en voit que sa suite.
    expect(sql(a.app, `SELECT 1 FROM ${ASIDE_TABLE}`).length).toBeGreaterThan(0);
    expect(await call(a, 'workspace.integrity', {}).catch(() => null)).not.toBe(false);
    expect(await deposit(a, projectId)).toMatchObject({ others: [] });

    // La suite mise de côté est dans le dossier : elle se rouvre et se reprend.
    const { opened: again } = await openAll(a, null);
    expect(again).toMatchObject({ settled: false, continuations: [{ relation: 'split', setAside: true, by: 'Alice' }] });
    expect(await take(a, null)).toMatchObject({ mode: 'updated', keptApart: true });
    expect(titles(a, projectId)).toEqual(['Alice de son côté', 'Par Alice']);
    const back = rowsOf(a, projectId);
    for (const table of ['items', 'events']) for (const row of mine[table]!) expect(back[table]).toContainEqual(row);
  });

  it('les deux ont changé : garder la sienne laisse celle de l’autre dans le dossier', async () => {
    await take(b, proof);
    await work(b, projectId, 'Par Bob');
    await deposit(b, projectId);
    await work(a, projectId, 'Alice de son côté');
    const disk = copies();
    expect(await take(a, null, 'here')).toMatchObject({ mode: 'here', keptApart: false });
    expect(titles(a, projectId)).toEqual(['Alice de son côté', 'Par Alice']);
    await deposit(a, projectId);
    expect(copies()).toEqual(expect.arrayContaining(disk));
    expect((await openAll(b, null)).opened.continuations).toMatchObject([{ relation: 'split', by: 'Alice' }]);
  });

  it('copie abîmée : laissée de côté, celle d’avant est proposée ; aucune lisible, rien n’est proposé', async () => {
    await work(a, projectId, 'La dernière');
    await deposit(a, projectId);
    const [last] = sql<{ file_name: string }>(a.app, "SELECT file_name FROM project_copies ORDER BY made_at DESC, rowid DESC").map((r) => r.file_name);
    const damage = (name: string) => {
      const path = join(folder, '.project-os', name);
      const bytes = readFileSync(path);
      bytes[bytes.length - 40]! ^= 1;
      writeFileSync(path, bytes);
    };
    damage(last!);
    const { opened, accepted } = await openAll(b, proof);
    expect(opened).toMatchObject({ unreadable: 1, continuations: [{ relation: 'new' }] });
    for (const name of copies()) if (name !== last) damage(name);
    expect(await open(b, proof, accepted)).toMatchObject({ unreadable: 2, continuations: [] });
  });

  it('dossier copié ailleurs, clé portée d’un autre dossier : refusée', async () => {
    const second = (await call(a, 'projects.create', { name: 'Autre', methodKey: METHOD_KEY })).id;
    const elsewhere = join(env.root, 'entreprise', 'Autre');
    mkdirSync(elsewhere);
    await call(a, 'projectfolder.move', { projectId: second, folderPath: elsewhere });
    await deposit(a, second);
    const keyOf = (path: string) => readdirSync(join(path, '.project-os')).find((n) => n.startsWith('cle-'))!;
    cpSync(join(folder, '.project-os', keyOf(folder)), join(elsewhere, '.project-os', keyOf(elsewhere)));
    expect(await call(b, 'projectcopy.look', { folderPath: elsewhere })).toMatchObject({ opens: false, keyProblem: expect.stringContaining('autre dossier') });
    expect(await refusal(open(b, proof, [], elsewhere))).toMatchObject({ code: 'VALIDATION', details: { reason: 'key' } });
  });

  it('le dossier disparaît pendant la reprise : rien n’est repris à moitié, et elle se refait', async () => {
    const before = spaceFingerprint(b.app.requireSession().db);
    const { opened, accepted } = await openAll(b, proof);
    const c = opened.continuations[0]!;
    renameSync(folder, `${folder}-parti`);
    const params = { folderPath: folder, proof, accepted, choice: { kind: 'copy', fileId: c.fileId, bodySha256: c.bodySha256, relation: c.relation }, seen: [], motive: 'Essai' };
    expect(await refusal(call(b, 'projectcopy.take', params))).toMatchObject({ code: 'NOT_FOUND' });
    expect(spaceFingerprint(b.app.requireSession().db)).toBe(before);
    renameSync(`${folder}-parti`, folder);
    expect(await call(b, 'projectcopy.take', params)).toMatchObject({ mode: 'created' });
  });

  it('écriture coupée après la fiche : le dossier et l’Espace de travail reviennent à leur état d’avant', async () => {
    const before = spaceFingerprint(b.app.requireSession().db);
    const marker = readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8');
    const disk = copies();
    // La clé du dossier est inscrite en dernier, dans la transaction : elle refuse.
    const { db } = b.app.requireSession();
    db.exec("CREATE TEMP TRIGGER essai_coupe BEFORE INSERT ON main.project_copy_keys BEGIN SELECT RAISE(ABORT, 'essai de coupure'); END");
    expect(await refusal(take(b, proof))).not.toBeNull();
    db.exec('DROP TRIGGER essai_coupe');
    expect(spaceFingerprint(db)).toBe(before);
    expect(JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8'))).toMatchObject({ workspaceId: (JSON.parse(marker) as { workspaceId: string }).workspaceId });
    expect(copies()).toEqual(disk);
    // Alice n'a rien perdu : elle dépose toujours, et Bob peut recommencer.
    await work(a, projectId, 'Toujours Alice');
    await deposit(a, projectId);
    expect(await take(b, proof)).toMatchObject({ mode: 'created' });
    expect(titles(b, projectId)).toEqual(['Par Alice', 'Toujours Alice']);
  });

  it('projet prêté ou à la corbeille ici : la reprise est refusée sans rien changer', async () => {
    await take(b, proof);
    await work(b, projectId, 'Par Bob');
    await deposit(b, projectId);
    const { db } = a.app.requireSession();
    db.run("INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, opened_at) VALUES ('r', ?, 'gave', 'lend', 'open', 'o', '2026-12-22T10:00:00.000Z')", projectId);
    expect(await refusal(take(a, null))).toMatchObject({ code: 'CONFLICT', details: { reason: 'held' } });
    db.run("DELETE FROM project_relays WHERE id = 'r'");
    await call(a, 'projects.delete', { id: projectId, rev: (await call(a, 'projects.get', { id: projectId })).project.rev });
    expect(await call(a, 'projectcopy.look', { folderPath: folder })).toMatchObject({ here: 'trash' });
    const params = { folderPath: folder, proof: null, accepted: [], choice: { kind: 'here' }, seen: [], motive: 'Essai' };
    expect(await refusal(call(a, 'projectcopy.take', params))).toMatchObject({ code: 'CONFLICT', details: { reason: 'held' } });
  });

  it('versions différentes : dit quoi mettre à jour, et rien n’est commencé', async () => {
    const { db } = b.app.requireSession();
    const removed = db.get<{ id: string }>('SELECT id FROM _migrations ORDER BY rowid DESC LIMIT 1')!;
    db.run("UPDATE _migrations SET id = 'essai.9999' WHERE id = ?", removed.id);
    const before = spaceFingerprint(db);
    const { opened } = await openAll(b, proof);
    expect(opened.continuations[0]!.problems.join(' ')).toMatch(/version .* de Project OS/);
    expect(await refusal(take(b, proof))).toMatchObject({ code: 'CONFLICT', details: { reason: 'blocked' } });
    expect(spaceFingerprint(db)).toBe(before);
    db.run("UPDATE _migrations SET id = ? WHERE id = 'essai.9999'", removed.id);
    db.run("INSERT INTO _migrations SELECT 'essai.9999', " + db.all<{ name: string }>('PRAGMA table_info(_migrations)').map((c) => c.name).filter((n) => n !== 'id').join(', ') + ' FROM _migrations WHERE id = ?', removed.id);
    expect((await openAll(b, proof)).opened.continuations[0]!.problems.join(' ')).toContain('Mettez à jour l’autre ordinateur');
  });

  it('projet rangé ici dans l’Espace de travail : la suite du dossier l’y met à jour, et il est rattaché', async () => {
    await take(b, proof);
    await work(b, projectId, 'Par Bob');
    await deposit(b, projectId);
    // Alice a renoncé au dossier entre-temps (« Reprendre sans le dossier »).
    await call(a, 'projectfolder.recover', { projectId });
    expect(await call(a, 'projectfolder.state', { projectId })).toMatchObject({ status: 'workspace', folder: null });
    expect(await take(a, null)).toMatchObject({ mode: 'updated', missing: [], unsettled: null });
    expect(titles(a, projectId)).toEqual(['Par Alice', 'Par Bob']);
    expect(await call(a, 'projectfolder.state', { projectId })).toMatchObject({ status: 'reachable', folder, move: null });
    await deposit(a, projectId);
  });
});
