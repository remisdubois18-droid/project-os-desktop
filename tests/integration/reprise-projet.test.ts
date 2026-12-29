/**
 * D-485, chantier `reprise-projet`, demande A : reprendre un projet depuis son dossier. Vrais Espaces de travail, chacun avec son
 * application, ses réglages et son coffre ; un vrai dossier temporaire tient lieu de partage. Aucun vrai serveur de fichiers ici.
 */
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { sha256Hex } from '../../src/backend/modules/projectcopy/crypto';
import { keyFileWithPassword, parseKeyFile, serializeKeyFile } from '../../src/backend/modules/projectcopy/key-file';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { projectFolderService } from '../../src/backend/modules/projectfolder';
import { withProtectionsLifted } from '../../src/backend/modules/trash/purge';
import { ASIDE_TABLE, ASIDE_USE, hasHeldFiles, liveEvent, settleAsideFiles } from '../../src/backend/workspace/aside-events';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { findOrphanFiles } from '../../src/backend/workspace/orphan-files';
import { parseProjectCopyName, projectKeyFileName, type FolderChoice, type FolderOpened, type FolderProof, type FolderTaken } from '../../src/core/contracts/project-copy';
import { PROJECT_FOLDER_MARKER } from '../../src/core/contracts/project-folder';
import { newId } from '../../src/core/domain/ids';
import { SPOKEN_SECTION_KEY } from '../../src/core/meetings/spoken';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { SEAL_PACE } from '../../src/backend/workspace/seal-existing';
import { fichierGarde, lire, lireVersion, remettreEnClair } from '../helpers/magasin';
import { fillProject } from './projet-entier-montage';
import { demenagementMethod, METHOD_KEY, seedDemenagement, seedExtras, spaceFingerprint, sql, testEnv, type TestEnv } from './f1a-montage';

type Station = { app: BackendApp; directory: string; secrets: MemorySecretStore; name: string };
const SPACE_PW = 'essai-chiffrement';
const PROJECT_PW = 'essai-du-projet-ouvert';
const TIMES = { ...COPY_TIMES };
const PACE = { ...SEAL_PACE };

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
/** Contenu gardé par cet Espace de travail (D-500), même si seule une suite mise de côté le cite. */
const keptText = (x: Station, sha256: string): string => lire(keptContentsOf(x.app.requireSession().db)!, { sha256 });
const copies = (path = folder) => readdirSync(join(path, '.project-os')).filter((n) => parseProjectCopyName(n) !== null).sort();
const open = (x: Station, proof: FolderProof | null, accepted: string[] = [], folderPath = folder): Promise<FolderOpened> => call(x, 'projectcopy.open', { folderPath, ...proof, accepted });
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
  let choice: FolderChoice = { kind: 'here', without: [] };
  if (pick !== 'here') {
    const c = opened.continuations[pick(opened)]!;
    choice = { kind: 'copy', fileId: c.fileId, bodySha256: c.bodySha256, relation: c.relation };
  }
  return call(x, 'projectcopy.take', { folderPath: folder, ...proof, accepted, choice, seen: opened.continuations.map((c) => c.fileId), motive });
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
  // `answerMs` : sur une machine lente, un dépôt passe trois secondes ; l’essai attend la réponse du geste, pas l’état du moment.
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000, answerMs: 60_000 });
  // Un fichier remis en clair pour l'essai le reste : le passage qui suit l'ouverture a ses propres essais.
  Object.assign(SEAL_PACE, { startMs: 24 * 3600_000 });
  env = testEnv();
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
});
afterEach(() => {
  delete COPY_HOOKS.step;
  Object.assign(COPY_TIMES, TIMES);
  Object.assign(SEAL_PACE, PACE);
  env.cleanup();
});

describe('ordinateur neuf', () => {
  it('projet entier, chaque table et chaque identifiant remplis, et une couverture sans son image : repris de son dossier', async () => {
    const a = await station('Alice', true);
    const words = await sheetOf(a);
    const { projectId } = await seedDemenagement(a.app, env);
    fillProject(a.app, projectId);
    a.app.requireSession().db.run('UPDATE board_card_covers SET file_id = ? WHERE file_id IS NOT NULL', newId());
    await call(a, 'projectfolder.move', { projectId, folderPath: folder });
    await deposit(a, projectId);
    const b = await station('Bob');
    const proof: FolderProof = { passphrase: words };
    expect((await openAll(b, proof)).opened.continuations).toMatchObject([{ relation: 'new', problems: [] }]);
    expect(await take(b, proof)).toMatchObject({ mode: 'created' });
    const kept = (x: Station) => Object.fromEntries(Object.entries(rowsOf(x, projectId)).map(([t, rows]) => [t, rows.length]));
    // Les jours portés par un prêt ne voyagent qu'avec lui.
    expect(kept(b)).toMatchObject({ ...kept(a), events: expect.any(Number), workcal_project_copies: 0 });
  });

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
    const proof: FolderProof = { passphrase: words };
    const first = await open(b, proof);
    expect(first).toMatchObject({ continuations: [], strangers: [{ name: 'Alice' }], motiveRequired: true });
    const empty = spaceFingerprint(b.app.requireSession().db);
    const { opened } = await openAll(b, proof);
    expect(opened.continuations).toMatchObject([{ relation: 'new', by: 'Alice', problems: [] }]);
    // Ce qui ne suit pas est nommé avant de reprendre.
    expect(opened.continuations[0]!.notCarried.join(' ')).toMatch(/brouillon de compte rendu à texte parlé.*lien vers un autre projet/);
    expect(spaceFingerprint(b.app.requireSession().db)).toBe(empty);

    const taken = await take(b, proof);
    expect(taken).toMatchObject({ projectId, projectName: 'Déménagement', mode: 'created', missing: [], versionsLeft: 0, versionsComing: 2, unsettled: null });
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
    // Les anciennes versions ont été reprises du dossier : elles s'ouvrent, et la sauvegarde les emporte.
    expect(await call(b, 'projectcopy.state', { projectId })).toMatchObject({ versions: { total: 2, left: 0, unfit: 0, absent: 0 } });
    const carried = sql<{ path: string }>(b.app, 'SELECT relative_path AS path FROM document_versions');
    expect(carried.map(({ path }) => lireVersion(b.app, path) !== null)).toEqual([true, true]);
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
    expect(await refusal(open(b, { password: 'pas-le-bon-du-tout' }))).toMatchObject({ code: 'VALIDATION', details: { proof: 'password' } });
    expect(await refusal(open(b, { passphrase: other }))).toMatchObject({ code: 'VALIDATION', details: { proof: 'recovery' } });
    expect(await refusal(open(b, { passphrase: 'des mots au hasard' }))).toMatchObject({ code: 'VALIDATION' });
    expect(spaceFingerprint(b.app.requireSession().db)).toBe(before);
    expect(readdirSync(join(folder, '.project-os'))).toEqual(disk);
    expect(await take(b, { password: PROJECT_PW })).toMatchObject({ mode: 'created' });
    expect(await call(b, 'projectcopy.look', { folderPath: folder })).toMatchObject({ mine: true, here: 'present', opens: true });
  });
});

describe('deux postes', () => {
  let a: Station;
  let b: Station;
  let projectId: string;
  const proof: FolderProof = { password: PROJECT_PW };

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
    const params = { folderPath: folder, ...proof, accepted, choice: { kind: 'copy', fileId: c.fileId, bodySha256: c.bodySha256, relation: c.relation }, seen: [], motive: 'Essai' };
    expect(await refusal(call(b, 'projectcopy.take', params))).toMatchObject({ code: 'NOT_FOUND' });
    expect(spaceFingerprint(b.app.requireSession().db)).toBe(before);
    renameSync(`${folder}-parti`, folder);
    expect(await call(b, 'projectcopy.take', params)).toMatchObject({ mode: 'created' });
  });

  it('un autre poste prend le dossier entre le choix et la reprise : sa fiche reste, rien n’est repris ici', async () => {
    const c = await station('Chloé');
    const markerOf = () => JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8')) as { workspaceId: string };
    const before = spaceFingerprint(b.app.requireSession().db);
    // Le dossier est contrôlé par Bob, et sa fiche pas encore remplacée : Chloé va au bout de sa reprise à ce moment.
    let theirs: Promise<FolderTaken> | null = null;
    const { claim } = projectFolderService(b.app.requireSession());
    projectFolderService(b.app.requireSession()).claim = async function (...args) {
      theirs ??= take(c, proof);
      await theirs;
      return claim.apply(this, args);
    };
    expect(await refusal(take(b, proof))).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('La fiche de ce dossier vient de changer. Recommencez.') });
    expect(await theirs).toMatchObject({ mode: 'created' });
    expect(markerOf().workspaceId).toBe(c.app.requireSession().info.id);
    expect(spaceFingerprint(b.app.requireSession().db)).toBe(before);
    await work(c, projectId, 'Par Chloé');
    await deposit(c, projectId);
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
    const params = { folderPath: folder, accepted: [], choice: { kind: 'here' }, seen: [], motive: 'Essai' };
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

describe('ce que l’autre suite n’a pas', () => {
  let a: Station;
  let b: Station;
  let projectId: string;
  /** Élément connu des deux suites. */
  let common: string;
  const proof: FolderProof = { password: PROJECT_PW };
  const erase = async (x: Station, id: string) => {
    await call(x, 'items.delete', { id, rev: (await call(x, 'items.get', { id })).rev });
    await call(x, 'trash.purge', { projectId, targets: [{ kind: 'item', id }] });
  };
  const eraseProject = async (x: Station) => {
    await call(x, 'projects.delete', { id: projectId, rev: (await call(x, 'projects.get', { id: projectId })).project.rev });
    await call(x, 'trash.purgeProject', { projectId, confirmName: 'École Jaurès' });
  };
  const intact = (x: Station) => expect(x.app.requireSession().db.all('PRAGMA foreign_key_check')).toEqual([]);
  const linkAway = async (x: Station, id: string) => {
    const other = (await call(x, 'projects.create', { name: 'Autre projet', methodKey: METHOD_KEY })).id;
    const target = (await call(x, 'items.create', { projectId: other, typeKey: 'action', title: 'Ailleurs' })).id;
    await call(x, 'links.create', { projectId, fromId: id, toId: target, kind: 'depends_on' });
  };
  const draft = (x: Station, meetingId: string, key: string) =>
    x.app.requireSession().db.run("INSERT INTO meeting_minutes_drafts (meeting_id, meeting_type, sections, generated_at, updated_at, updated_by, rev) VALUES (?, 'point', ?, '2026-12-22T10:00:00.000Z', '2026-12-22T10:00:00.000Z', 'essai', 1)", meetingId, JSON.stringify([{ key, title: 'Échanges', body: 'Texte du brouillon' }]));

  beforeEach(async () => {
    a = await station('Alice', true);
    b = await station('Bob');
    projectId = (await call(a, 'projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id;
    await call(a, 'projectfolder.move', { projectId, folderPath: folder });
    common = await work(a, projectId, 'Commun');
    await deposit(a, projectId);
    await withPassword(a, projectId);
    await take(b, proof);
    await work(b, projectId, 'Par Bob');
  });

  it('B supprime pour de bon : A reprend sa suite, et l’effacement passe chez A', async () => {
    await erase(b, common);
    await deposit(b, projectId);
    const { opened } = await openAll(a, null);
    expect(opened.continuations).toMatchObject([{ relation: 'next', problems: [] }]);
    expect(await take(a, null)).toMatchObject({ mode: 'updated', keptApart: false });
    expect(titles(a, projectId)).toEqual(['Par Bob']);
    expect(sql<{ data: string }>(a.app, 'SELECT data FROM events WHERE entity_id = ?', common).every((e) => e.data.includes('purged'))).toBe(true);
    intact(a);
  });

  it('A a supprimé pour de bon : la copie de B le contient encore, et c’est dit avant le choix', async () => {
    await deposit(b, projectId);
    await erase(a, common);
    const { opened } = await openAll(a, null);
    expect(opened.continuations).toMatchObject([{ relation: 'split', warnings: ['Vous avez supprimé pour de bon « Commun ». Cette copie le contient encore : il reviendra.'] }]);
  });

  it('lien vers un autre projet, brouillon tiré d’un enregistrement, temps passé : mis de côté, nommés, puis remis en place', async () => {
    await deposit(b, projectId);
    const mine = await work(a, projectId, 'Par Alice seule');
    await linkAway(a, mine);
    await linkAway(a, common);
    draft(a, mine, SPOKEN_SECTION_KEY);
    a.app.requireSession().db.run("INSERT INTO timesheets_entries (project_id, item_id, person_id, day, quantity, unit, updated_at, updated_by) VALUES (?, ?, 'p', '2026-12-22', 1, 'h', '2026-12-22T10:00:00.000Z', 'essai')", projectId, mine);
    await call(a, 'reminder.create', { itemId: mine, note: '', when: { kind: 'at', at: '2099-01-01T08:00:00.000Z' } });
    const { opened } = await openAll(a, null);
    expect(opened.continuations[0]!.staysHere).toEqual(['1 temps passé', '1 rappel que vous avez posé', '1 lien avec un autre projet', '1 brouillon de compte rendu tiré d’un enregistrement']);
    expect(await take(a, null)).toMatchObject({ mode: 'updated', keptApart: true, staysHere: expect.arrayContaining(['1 temps passé']) });
    expect(titles(a, projectId)).toEqual(['Commun', 'Par Bob']);
    intact(a);
    await deposit(a, projectId);
    // Sa propre suite est toujours reconnue, bien qu'une copie n'ait jamais porté ces liens.
    const { opened: again } = await openAll(a, null);
    expect(again.continuations).toMatchObject([{ setAside: true, problems: [] }]);
    expect(await take(a, null)).toMatchObject({ mode: 'updated' });
    expect(titles(a, projectId)).toEqual(['Commun', 'Par Alice seule']);
    expect(sql(a.app, 'SELECT 1 FROM links WHERE project_id = ?', projectId)).toHaveLength(2);
    expect(sql(a.app, 'SELECT 1 FROM meeting_minutes_drafts WHERE meeting_id = ?', mine)).toHaveLength(1);
    expect(sql(a.app, 'SELECT 1 FROM project_rows_aside')).toEqual([]);
    intact(a);
  });

  it('un brouillon de chaque côté pour la même réunion : celui d’ici, tiré d’un enregistrement, est mis de côté et nommé', async () => {
    draft(b, common, 'autre');
    await deposit(b, projectId);
    draft(a, common, SPOKEN_SECTION_KEY);
    const { opened } = await openAll(a, null);
    expect(opened.continuations).toMatchObject([{ relation: 'next', problems: [], staysHere: ['1 brouillon de compte rendu tiré d’un enregistrement'] }]);
    await take(a, null);
    expect(sql<{ sections: string }>(a.app, 'SELECT sections FROM meeting_minutes_drafts')[0]!.sections).toContain('autre');
    expect(sql(a.app, 'SELECT 1 FROM project_rows_aside')).toHaveLength(1);
  });

  it('document ajouté seulement ici : son fichier n’est ni perdu ni pris pour un fichier sans propriétaire', async () => {
    await deposit(b, projectId);
    await call(a, 'projectfolder.recover', { projectId });
    const source = join(env.root, 'note.txt');
    writeFileSync(source, 'Contenu d’Alice');
    await call(a, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: source, title: 'Note d’Alice' });
    const { opened } = await openAll(a, null);
    expect(opened.continuations[0]!.staysHere).toEqual(['1 document ou pièce jointe, dont le fichier reste où il est']);
    await take(a, null);
    const { db, info } = a.app.requireSession();
    const [version] = sql<{ sha256: string }>(a.app, 'SELECT sha256 FROM project_files_aside');
    expect(keptText(a, version!.sha256)).toBe('Contenu d’Alice');
    expect(findOrphanFiles(db, info.directory)).toEqual([]);
    await deposit(a, projectId);
    // Sa suite revient : la version enregistrée est de nouveau celle du document.
    await take(a, null);
    expect(titles(a, projectId)).toContain('Note d’Alice');
    expect(sql(a.app, 'SELECT 1 FROM project_files_aside')).toEqual([]);
    expect(findOrphanFiles(db, info.directory)).toEqual([]);
  });

  it('projet effacé pour de bon : la suite mise de côté part avec lui, lignes, fichiers et données du poste', async () => {
    await deposit(b, projectId);
    await call(a, 'projectfolder.recover', { projectId });
    const source = join(env.root, 'note.txt');
    writeFileSync(source, 'Contenu d’Alice');
    const { item } = await call(a, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: source, title: 'Note d’Alice' });
    const mine = await work(a, projectId, 'Par Alice seule');
    await linkAway(a, mine);
    draft(a, mine, SPOKEN_SECTION_KEY);
    const { db, info } = a.app.requireSession();
    db.run("INSERT INTO meeting_private_notes (meeting_id, agenda_id, text, updated_at) VALUES (?, 'g', 'Note privée', '2026-12-22T10:00:00.000Z')", mine);
    await take(a, null);
    const tables = ['project_events_aside', 'project_rows_aside', 'project_files_aside', 'meeting_private_notes'];
    for (const table of tables) expect(sql(a.app, `SELECT 1 FROM ${table}`).length, table).toBeGreaterThan(0);
    const [{ sha256 } = { sha256: '' }] = sql<{ sha256: string }>(a.app, 'SELECT sha256 FROM project_files_aside');
    const place = fichierGarde({ db, info }, sha256);
    expect(existsSync(place)).toBe(true);
    await eraseProject(a);
    for (const table of [...tables, 'project_takes_begun', 'trash_pending_files']) expect(sql(a.app, `SELECT 1 FROM ${table}`), table).toEqual([]);
    expect(existsSync(place)).toBe(false);
    expect(existsSync(join(info.directory, 'files', 'documents', item.id))).toBe(false);
    for (const { data } of sql<{ data: string }>(a.app, 'SELECT data FROM events WHERE entity_id IN (?, ?)', item.id, mine)) expect(data).toContain('purged');
  });

  it('copie d’un inconnu : continuer ici demande de le dire', async () => {
    await deposit(b, projectId);
    const opened = await open(a, null);
    expect(opened).toMatchObject({ continuations: [], strangers: [{ name: 'Bob' }] });
    const go = (without: string[]) => call(a, 'projectcopy.take', { folderPath: folder, accepted: [], choice: { kind: 'here', without }, seen: [], motive: 'Essai' });
    expect(await refusal(go([]))).toMatchObject({ code: 'CONFLICT', details: { reason: 'stranger' } });
    expect(await go([opened.strangers[0]!.fingerprint])).toMatchObject({ mode: 'here' });
  });

  it('reprise coupée alors que le dossier est parti : le motif est de nouveau demandé', async () => {
    await deposit(b, projectId);
    const { db } = a.app.requireSession();
    db.exec("CREATE TEMP TRIGGER essai_coupe BEFORE UPDATE ON main.project_copy_keys BEGIN SELECT RAISE(ABORT, 'essai de coupure'); END");
    // La fiche porte déjà le nom de cet Espace de travail, et ne peut plus être remise comme avant.
    const marker = join(folder, PROJECT_FOLDER_MARKER);
    let mine: string | null = null;
    COPY_HOOKS.step = (_step: unknown, path: unknown) => {
      if (mine === null && existsSync(marker) && (JSON.parse(readFileSync(marker, 'utf8')) as { workspaceId: string }).workspaceId === a.app.requireSession().info.id) mine = String(path);
    };
    expect(await refusal(take(a, null))).not.toBeNull();
    db.exec('DROP TRIGGER essai_coupe');
    delete COPY_HOOKS.step;
    const written = JSON.parse(readFileSync(marker, 'utf8')) as { workspaceId: string };
    // Remise en place réussie : rien n'est noté. Le cas coupé : la fiche reste au nom d'Alice et la note demeure.
    expect(written.workspaceId).not.toBe(a.app.requireSession().info.id);
    expect(sql(a.app, 'SELECT 1 FROM project_takes_begun')).toEqual([]);
    writeFileSync(marker, JSON.stringify({ ...written, workspaceId: a.app.requireSession().info.id }));
    db.run("INSERT INTO project_takes_begun (folder_id, begun_at) VALUES (?, '2026-12-22T10:00:00.000Z')", (written as unknown as { folderId: string }).folderId);
    expect((await openAll(a, null)).opened).toMatchObject({ motiveRequired: true, project: { mine: false, begun: true } });
    expect(await refusal(take(a, null, () => 0, ''))).toMatchObject({ details: { reason: 'motive_required' } });
    await take(a, null);
    expect(sql(a.app, "SELECT 1 FROM events WHERE action = 'relay_taken_over' AND actor_name = 'Alice'")).toHaveLength(1);
    expect(sql(a.app, 'SELECT 1 FROM project_takes_begun')).toEqual([]);
  });

  it('projet supprimé pour de bon ici : dit clairement, et refusé', async () => {
    await deposit(b, projectId);
    await eraseProject(a);
    // L'effacement a retiré du dossier ce qui était à Alice, pas la copie de Bob.
    expect(await call(a, 'projectcopy.look', { folderPath: folder })).toMatchObject({ here: 'erased' });
    const params = { folderPath: folder, ...proof, accepted: [], choice: { kind: 'here', without: [] }, seen: [], motive: 'Essai' };
    expect(await refusal(call(a, 'projectcopy.take', params))).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('supprimé pour de bon'), details: { reason: 'held' } });
  });

  /** Document connu des deux postes, avec une version enregistrée ; Bob tient le projet. */
  const sharedDocument = async (): Promise<string> => {
    const { item } = await call(b, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: written('Première version'), title: 'Note commune' });
    await deposit(b, projectId);
    await take(a, null);
    await deposit(a, projectId);
    await take(b, null);
    return item.id;
  };
  const written = (text: string): string => {
    const source = join(env.root, 'note.txt');
    writeFileSync(source, text);
    return source;
  };
  const newVersion = (x: Station, documentId: string, text: string) => call(x, 'documents.importVersion', { documentId, sourcePath: written(text) });
  const versions = (x: Station, documentId: string) =>
    sql<{ path: string; version: number }>(x.app, 'SELECT relative_path AS path, version FROM document_versions WHERE document_id = ? ORDER BY version', documentId).map(({ path, version }) => `${version} ${lireVersion(x.app, path) ?? 'restée ailleurs'}`);
  /** Met en clair la dernière version de ce document, comme dans un Espace de travail d'avant D-500. */
  const inClear = (x: Station, documentId: string): string =>
    remettreEnClair(x.app, sql<{ path: string }>(x.app, 'SELECT relative_path AS path FROM document_versions WHERE document_id = ? ORDER BY version DESC LIMIT 1', documentId)[0]!.path);
  const newClearVersion = async (x: Station, documentId: string, text: string) => {
    await newVersion(x, documentId, text);
    return inClear(x, documentId);
  };
  /** La sauvegarde relit chaque fichier attendu : elle refuse un fichier manquant ou différent. */
  const backUp = (x: Station, name: string) => call(x, 'backup.create', { destination: join(env.root, `${name}.posbackup`), password: `${PROJECT_PW}-sauvegarde` });

  it('B supprime pour de bon un document et ses versions : dit avant la reprise, puis retiré chez A aussi', async () => {
    const id = await sharedDocument();
    const { db } = a.app.requireSession();
    db.run("INSERT INTO meeting_private_notes (meeting_id, agenda_id, text, updated_at) VALUES (?, 'g', 'Note privée', '2026-12-22T10:00:00.000Z')", id);
    await call(a, 'reminder.create', { itemId: id, note: 'À relire', when: { kind: 'at', at: '2099-01-01T08:00:00.000Z' } });
    const place = join(a.app.requireSession().info.directory, 'files', 'documents', id);
    // Une version gardée à part du même document part avec lui.
    mkdirSync(join(place, 'versions'), { recursive: true });
    mkdirSync(join(place, 'a-part'), { recursive: true });
    const old = sql<{ path: string }>(a.app, 'SELECT relative_path AS path FROM document_versions WHERE document_id = ?', id)[0]!.path;
    const aside = `files/documents/${id}/a-part/essai`;
    for (const path of [old, aside]) writeFileSync(join(a.app.requireSession().info.directory, path), 'Première version');
    db.run("INSERT INTO project_files_aside (path, of_project, sha256, origin, set_aside_at) VALUES (?, ?, ?, NULL, '2026-12-22T10:00:00.000Z')", aside, projectId, '0'.repeat(64));
    await erase(b, id);
    await deposit(b, projectId);
    const { opened } = await openAll(a, null);
    expect(opened.continuations).toMatchObject([{ relation: 'next', problems: [], warnings: ['Supprimé pour de bon dans cette copie : « Note commune ». Il disparaîtra aussi d’ici.'], staysHere: ['1 note privée'] }]);
    await take(a, null);
    expect(titles(a, projectId)).toEqual(['Commun', 'Par Bob']);
    expect(versions(a, id)).toEqual([]);
    for (const path of [old, aside]) expect(existsSync(join(a.app.requireSession().info.directory, path)), path).toBe(false);
    expect(sql(a.app, 'SELECT 1 FROM trash_pending_files')).toEqual([]);
    intact(a);
    // Un rappel sur cet élément n'a plus d'objet : il part avec lui.
    expect(sql(a.app, 'SELECT 1 FROM personal_reminders')).toEqual([]);
    // Une donnée du poste n'est pas effacée par la reprise ; elle part avec le projet.
    expect(sql(a.app, 'SELECT 1 FROM meeting_private_notes')).toHaveLength(1);
    await eraseProject(a);
    expect(sql(a.app, 'SELECT 1 FROM meeting_private_notes')).toEqual([]);
  });

  it('une copie qui perd un élément sans l’avoir supprimé pour de bon est refusée', async () => {
    const other = await work(b, projectId, 'Autre');
    await call(b, 'links.create', { projectId, fromId: other, toId: common, kind: 'depends_on' });
    const { db } = b.app.requireSession();
    db.run('DELETE FROM links WHERE project_id = ?', projectId);
    db.run('DELETE FROM items WHERE id = ?', common);
    await deposit(b, projectId);
    const { opened } = await openAll(a, null);
    expect(opened.continuations[0]!.problems).toHaveLength(1);
    expect(await refusal(take(a, null))).toMatchObject({ code: 'CONFLICT' });
    expect(titles(a, projectId)).toEqual(['Commun']);
  });

  it('même numéro de version des deux côtés : chaque suite retrouve son fichier, et la sauvegarde passe', async () => {
    const id = await sharedDocument();
    await call(a, 'projectfolder.recover', { projectId });
    await newVersion(a, id, 'Deux d’Alice');
    await newVersion(b, id, 'Deux de Bob');
    await deposit(b, projectId);
    const { opened } = await openAll(a, null);
    expect(opened.continuations).toMatchObject([{ relation: 'split', problems: [], staysHere: ['1 version enregistrée d’un document'] }]);
    expect(await take(a, null)).toMatchObject({ mode: 'updated', versionsLeft: 0, versionsComing: 1 });
    expect(versions(a, id)).toEqual(['1 Première version', '2 restée ailleurs']);
    // Rapportée du dossier par le premier dépôt, puis mise de côté à son tour.
    await deposit(a, projectId);
    expect(versions(a, id)).toEqual(['1 Première version', '2 Deux de Bob']);
    const { db, info } = a.app.requireSession();
    const [kept] = sql<{ sha256: string }>(a.app, 'SELECT sha256 FROM project_files_aside');
    expect(keptText(a, kept!.sha256)).toBe('Deux d’Alice');
    expect(findOrphanFiles(db, info.directory)).toEqual([]);
    await backUp(a, 'suite-de-bob');
    await newVersion(a, id, 'Trois, après Bob');
    await deposit(a, projectId);
    const again = (o: FolderOpened) => o.continuations.findIndex((c) => c.setAside);
    await take(a, null, again);
    expect(versions(a, id)).toEqual(['1 Première version', '2 Deux d’Alice']);
    await backUp(a, 'suite-d-alice');
    intact(a);
  });

  it('version ajoutée seulement ici : son numéro resservira, et son fichier ne gêne pas', async () => {
    const id = await sharedDocument();
    await call(a, 'projectfolder.recover', { projectId });
    await newVersion(a, id, 'Deux d’Alice');
    await work(b, projectId, 'Encore Bob');
    await deposit(b, projectId);
    await take(a, null);
    await newVersion(a, id, 'Deux, après Bob');
    expect(versions(a, id)).toEqual(['1 Première version', '2 Deux, après Bob']);
    // Supprimé pour de bon : ce qui en était gardé à part l'est aussi.
    const [kept] = sql<{ sha256: string }>(a.app, 'SELECT sha256 FROM project_files_aside');
    const place = fichierGarde(a.app.requireSession(), kept!.sha256);
    expect(existsSync(place)).toBe(true);
    await erase(a, id);
    expect(sql(a.app, 'SELECT 1 FROM project_files_aside')).toEqual([]);
    expect(existsSync(place)).toBe(false);
  });

  it('suite mise de côté : ses pièces, ses versions et leur fichier d’origine sont dans la sauvegarde ; restaurée, la suite revient et tout s’ouvre', async () => {
    const id = await sharedDocument();
    await call(a, 'projectfolder.recover', { projectId });
    await newVersion(a, id, 'Deux d’Alice');
    const task = await work(a, projectId, 'Par Alice, avec une pièce');
    writeFileSync(join(env.root, 'plan.txt'), 'Plan d’Alice');
    await call(a, 'cardfile.add', { itemId: task, sourcePath: join(env.root, 'plan.txt') });
    // Fichier d'origine d'un ancien format, gardé avec la version importée.
    const saved = process.env[CONVERTER_ENV];
    process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
    resetConverterCache();
    const old = join(env.root, 'cadrage.doc');
    cpSync(join(CORPUS_DIR, 'texte', 'note.docx'), old);
    const imported = await call(a, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: old, title: 'Cadrage' }).finally(() => {
      if (saved === undefined) delete process.env[CONVERTER_ENV];
      else process.env[CONVERTER_ENV] = saved;
      resetConverterCache();
    });
    await newVersion(b, id, 'Deux de Bob');
    await deposit(b, projectId);
    await take(a, null);
    const aside = (x: Station) => sql<{ sha256: string }>(x.app, "SELECT sha256 FROM stored_contents WHERE use = 'project_aside' ORDER BY sha256").map((r) => r.sha256);
    const ofAlice = [Buffer.from('Deux d’Alice'), Buffer.from('Plan d’Alice'), readFileSync(old)].map(sha256Hex);
    // Deux versions, une pièce et un fichier d'origine, celui-ci égal à sa version : le convertisseur d'essai recopie.
    expect(aside(a)).toHaveLength(4);
    expect([...new Set(aside(a))].sort()).toEqual([...ofAlice].sort());
    await backUp(a, 'deux-suites');

    const secrets = new MemorySecretStore();
    const app = env.makeApp({ settingsDir: join(env.root, 'reglages-restaure'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Alice', secrets });
    const directory = join(env.root, 'espaces', 'restaure');
    await call({ app }, 'backup.restore', { path: join(env.root, 'deux-suites.posbackup'), password: `${PROJECT_PW}-sauvegarde`, directory });
    await call({ app }, 'workspace.open', { directory, password: SPACE_PW });
    const r: Station = { app, directory, secrets, name: 'Alice' };
    const again = (o: FolderOpened) => o.continuations.findIndex((c) => c.setAside);
    // Leur fichier n'est plus dans le dossier : c'est dit, et leur contenu gardé dans la sauvegarde le remet.
    expect((await take(r, proof, again)).missing).toEqual(['DOC-2 « Cadrage »', '« plan.txt » (A-3 Par Alice, avec une pièce)']);
    expect(titles(r, projectId)).toEqual(expect.arrayContaining(['Par Alice, avec une pièce', 'Cadrage']));
    expect(versions(r, id)).toEqual(['1 Première version', '2 Deux d’Alice']);
    const list = async () => ((await call(r, 'cardfile.list', { itemId: task })) as { files: { id: string; absolutePath: string }[] }).files[0]!;
    const piece = await list();
    rmSync(piece.absolutePath, { force: true });
    await call(r, 'projectfolder.recreateAttachment', { fileId: piece.id });
    for (const params of [{}, { versionId: imported.versions[0].id }]) {
      const opened = await call(r, 'documents.pathToOpen', { documentId: imported.item.id, ...params });
      expect(sha256Hex(readFileSync(opened.path))).toBe(imported.versions[0].sha256);
    }
    expect(readFileSync(piece.absolutePath, 'utf8')).toBe('Plan d’Alice');
    const target = join(env.root, 'origine.doc');
    await call(r, 'documents.exportOriginal', { documentId: imported.item.id, versionId: imported.versions[0].id, targetPath: target });
    expect(readFileSync(target).equals(readFileSync(old))).toBe(true);
    // C'est au tour de la version de Bob, restée chez lui.
    expect(aside(r)).toEqual([sha256Hex(Buffer.from('Deux de Bob'))]);
    expect(sql(r.app, "SELECT 1 FROM stored_contents WHERE use = 'document_original'")).toHaveLength(1);
  });

  it('versions en clair d’avant, coupure avant le rangement des versions : repris à l’ouverture suivante', async () => {
    const id = await sharedDocument();
    await call(a, 'projectfolder.recover', { projectId });
    await newClearVersion(a, id, 'Deux d’Alice');
    await newVersion(b, id, 'Deux de Bob');
    await deposit(b, projectId);
    await take(a, null);
    const { info } = a.app.requireSession();
    const [kept] = sql<{ path: string; origin: string }>(a.app, 'SELECT path, origin FROM project_files_aside');
    renameSync(join(info.directory, kept!.path), join(info.directory, kept!.origin));
    await call(a, 'workspace.close');
    await call(a, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    expect(existsSync(join(info.directory, kept!.origin))).toBe(false);
    expect(readFileSync(join(info.directory, kept!.path), 'utf8')).toBe('Deux d’Alice');
  });

  /** Alice a repris la suite de Bob : sa version 2 est rangée à part. */
  const twoSecondVersions = async () => {
    const id = await sharedDocument();
    await call(a, 'projectfolder.recover', { projectId });
    await newClearVersion(a, id, 'Deux d’Alice');
    await work(b, projectId, 'Encore Bob');
    await deposit(b, projectId);
    await take(a, null);
    const { info, db } = a.app.requireSession();
    const [kept] = sql<{ path: string; origin: string }>(a.app, 'SELECT path, origin FROM project_files_aside');
    return { id, db, info, kept: join(info.directory, kept!.path), origin: join(info.directory, kept!.origin) };
  };
  const mineAgain = async () => {
    await deposit(a, projectId);
    return take(a, null, (o) => o.continuations.findIndex((c) => c.setAside));
  };

  it('fichier retenu pendant le rangement : une nouvelle version ne le confond pas avec le sien', async () => {
    const { id, kept, origin } = await twoSecondVersions();
    renameSync(kept, origin);
    // Elle va dans le magasin : la place encore prise ne la gêne pas, et n'est pas prise pour elle.
    await newVersion(a, id, 'Deux, après Bob');
    expect(versions(a, id)).toEqual(['1 Première version', '2 Deux, après Bob']);
    await backUp(a, 'fichier-retenu');
    expect(readFileSync(origin, 'utf8')).toBe('Deux d’Alice');
    const { db, info } = a.app.requireSession();
    settleAsideFiles(db, info.directory, () => {
      throw new Error('fichier retenu');
    });
    expect(hasHeldFiles(db)).toBe(true);
    settleAsideFiles(db, info.directory);
    expect(hasHeldFiles(db)).toBe(false);
    expect(readFileSync(kept, 'utf8')).toBe('Deux d’Alice');
    expect(existsSync(origin)).toBe(false);
    expect(versions(a, id)).toEqual(['1 Première version', '2 Deux, après Bob']);
  });

  it('dossier de documents commun réglé entre-temps : la version qui revient y est déposée', async () => {
    const { origin, info } = await twoSecondVersions();
    const shared = join(env.root, 'documents-communs');
    mkdirSync(shared);
    await call(a, 'documents.setFolder', { folderPath: shared });
    expect(await mineAgain()).toMatchObject({ unsettled: null });
    const path = join(shared, origin.slice(join(info.directory, 'files', 'documents').length));
    expect(readFileSync(path, 'utf8')).toBe('Deux d’Alice');
    expect(sql(a.app, 'SELECT 1 FROM project_files_aside WHERE origin IS NOT NULL')).toEqual([]);
  });

  it('rangement coupé au retour de sa suite : la réouverture remet le fichier avant de vérifier les autres', async () => {
    const { db, kept, origin } = await twoSecondVersions();
    const [note] = sql<Record<string, string>>(a.app, 'SELECT * FROM project_files_aside');
    await mineAgain();
    expect(existsSync(kept)).toBe(false);
    renameSync(origin, kept);
    db.run('INSERT INTO project_files_aside (path, of_project, sha256, origin, set_aside_at) VALUES (?, ?, ?, ?, ?)', note!.path!, projectId, note!.sha256!, note!.origin!, note!.set_aside_at!);
    await call(a, 'workspace.close');
    await call(a, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    expect(readFileSync(origin, 'utf8')).toBe('Deux d’Alice');
    expect(await call(a, 'backup.filesToCheck')).toEqual([]);
  });

  it('version abîmée avant la mise de côté : elle reste signalée quand sa suite revient', async () => {
    const id = await sharedDocument();
    await call(a, 'projectfolder.recover', { projectId });
    await newClearVersion(a, id, 'Deux d’Alice');
    const { info } = a.app.requireSession();
    const [v] = sql<{ path: string }>(a.app, 'SELECT relative_path AS path FROM document_versions WHERE document_id = ? AND version = 2', id);
    const at = join(info.directory, v!.path);
    chmodSync(at, 0o644);
    writeFileSync(at, 'Abîmé');
    await work(b, projectId, 'Encore Bob');
    await deposit(b, projectId);
    await take(a, null);
    // Rien à refaire : ce fichier n'est pas relu à chaque passage.
    expect(existsSync(at)).toBe(true);
    expect(hasHeldFiles(a.app.requireSession().db)).toBe(false);
    expect(await mineAgain()).toMatchObject({ versionsLeft: 0 });
    // Faite à la main, la sauvegarde se dit incomplète au lieu d'être refusée (D-1032).
    expect((await backUp(a, 'abimee')).leftOut).toEqual([expect.stringContaining('version 2')]);
  });

  const BASELINE = '5a1d3b0e-1c52-4f3e-8a77-0d1f6b8a9c21';
  const baseline = (x: Station, change: string | null, items: readonly { id: string; title: string }[]) =>
    x.app.requireSession().db.run("INSERT INTO project_baselines (id, project_id, number, label, change_id, captured_at, captured_by, snapshot) VALUES (?, ?, 1, 'Référence signée', ?, '2026-12-22T10:00:00.000Z', 'essai', ?)", BASELINE, projectId, change, JSON.stringify({ items }));

  it('référence du planning : la suppression pour de bon y retire l’élément ; aucune autre retouche n’est acceptée', async () => {
    const other = await work(b, projectId, 'Autre');
    await deposit(b, projectId);
    await take(a, null);
    for (const x of [a, b]) baseline(x, common, [{ id: common, title: 'Commun' }, { id: other, title: 'Autre' }]);
    await deposit(a, projectId);
    await take(b, null);
    await erase(b, common);
    await deposit(b, projectId);
    expect((await openAll(a, null)).opened.continuations).toMatchObject([{ relation: 'next', problems: [] }]);
    const { db } = b.app.requireSession();
    const relabel = (label: string) => db.transaction(() => withProtectionsLifted(db, () => db.run('UPDATE project_baselines SET label = ?', label)));
    relabel('Référence falsifiée');
    await work(b, projectId, 'Pour une copie neuve');
    await deposit(b, projectId);
    expect((await openAll(a, null)).opened.continuations[0]!.problems).toHaveLength(1);
    relabel('Référence signée');
    await work(b, projectId, 'Pour une autre copie neuve');
    await deposit(b, projectId);
    await take(a, null);
    expect(sql(a.app, 'SELECT label, change_id AS change, snapshot FROM project_baselines')).toEqual([{ label: 'Référence signée', change: null, snapshot: JSON.stringify({ items: [{ id: other, title: 'Autre' }] }) }]);
  });

  it('point d’avancement supprimé pour de bon par l’autre : nommé avant la reprise', async () => {
    const { id } = await call(b, 'report.create', { projectId, reportDate: '2026-12-01', weather: 'watch', weatherNote: '' });
    await deposit(b, projectId);
    await take(a, null);
    await deposit(a, projectId);
    await take(b, null);
    await call(b, 'report.remove', { id });
    await call(b, 'trash.purge', { projectId, targets: [{ kind: 'report', id }] });
    await deposit(b, projectId);
    const { opened } = await openAll(a, null);
    expect(opened.continuations[0]!.warnings).toEqual(['Supprimé pour de bon dans cette copie : « Point d’avancement du 01/12/2026 ». Il disparaîtra aussi d’ici.']);
  });

  it('brouillon mis de côté : il part avec sa réunion supprimée pour de bon', async () => {
    draft(b, common, 'autre');
    await deposit(b, projectId);
    draft(a, common, SPOKEN_SECTION_KEY);
    await take(a, null);
    expect(sql(a.app, 'SELECT 1 FROM project_rows_aside')).toHaveLength(1);
    await erase(a, common);
    expect(sql(a.app, 'SELECT 1 FROM project_rows_aside')).toEqual([]);
  });

  it('suppression pour de bon : les copies mises de côté quittent le dossier, une fois pour toutes', async () => {
    await deposit(b, projectId);
    await work(a, projectId, 'Par Alice seule');
    expect(await call(a, 'projectcopy.state', { projectId })).toMatchObject({ aside: { leaves: false, stays: [] } });
    const before = copies();
    await take(a, null);
    const [aside] = copies().filter((name) => !before.includes(name));
    expect(aside).toBeDefined();
    expect(await deposit(a, projectId)).toMatchObject({ aside: { leaves: true, stays: [] }, others: [] });
    expect((await openAll(a, null)).opened.continuations).toMatchObject([{ setAside: true }]);

    // Dossier débranché pendant la suppression : la suite ne se reprend déjà plus, et sa copie part au retour du dossier.
    const kept = readFileSync(join(folder, '.project-os', aside!));
    renameSync(folder, `${folder}-parti`);
    await erase(a, common);
    expect(await call(a, 'projectcopy.state', { projectId })).toMatchObject({ aside: { leaves: false, stays: [] } });
    renameSync(`${folder}-parti`, folder);
    expect(copies()).toContain(aside);
    expect((await openAll(a, null)).opened.continuations).toEqual([]);
    expect(await deposit(a, projectId)).toMatchObject({ status: 'upToDate', others: [] });
    expect(copies()).not.toContain(aside);
    // Le Journal garde ses lignes, et rien de cette suite ne revient dans le projet.
    expect(sql(a.app, `SELECT 1 FROM ${ASIDE_TABLE}`).length).toBeGreaterThan(0);
    expect(titles(a, projectId)).toEqual(['Par Bob']);
    intact(a);

    // Un poste qui suit encore cette suite y repose sa copie : c'est la sienne, elle reste et se montre.
    writeFileSync(join(folder, '.project-os', aside!), kept);
    await deposit(a, projectId);
    await work(a, projectId, 'Encore');
    await deposit(a, projectId);
    expect(copies()).toContain(aside);
    expect((await openAll(a, null)).opened.continuations).toMatchObject([{ setAside: true }]);
  });

  it('copie mise de côté tenue par un autre programme : dite, puis retirée au passage suivant', async () => {
    await deposit(b, projectId);
    await work(a, projectId, 'Par Alice seule');
    const before = copies();
    await take(a, null);
    const [aside] = copies().filter((name) => !before.includes(name));
    await deposit(a, projectId);
    await erase(a, common);
    COPY_HOOKS.step = (name, path) => {
      if (name === 'remove' && path.endsWith(aside!)) throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
    };
    try {
      expect(await call(a, 'projectcopy.update', { projectId })).toMatchObject({ status: 'waiting', waiting: { cause: 'asideStays' } });
      expect(copies()).toContain(aside);
    } finally {
      delete COPY_HOOKS.step;
    }
    expect(await deposit(a, projectId)).toMatchObject({ waiting: null });
    expect(copies()).not.toContain(aside);
  });

  it('suite mise de côté juste après une suppression pour de bon : la copie d’avant part, celle de la suite reste', async () => {
    await deposit(b, projectId);
    const mine = await work(a, projectId, 'Par Alice seule');
    await call(a, 'projectcopy.update', { projectId });
    const before = copies();
    await erase(a, mine);
    await work(a, projectId, 'Alice ensuite');
    await take(a, null);
    const [aside] = copies().filter((name) => !before.includes(name));
    expect(aside).toBeDefined();
    const old = before.filter((name) => copies().includes(name));
    await deposit(a, projectId);
    expect(copies()).toContain(aside);
    expect(old.filter((name) => !copies().includes(name))).toHaveLength(1);
    expect((await openAll(a, null)).opened.continuations).toMatchObject([{ setAside: true }]);
  });

  it('projet ramené dans l’Espace de travail : la copie mise de côté reste dans l’ancien dossier, et c’est dit avant de supprimer', async () => {
    await deposit(b, projectId);
    await work(a, projectId, 'Par Alice seule');
    await take(a, null);
    await deposit(a, projectId);
    await call(a, 'projectfolder.bringBack', { projectId });
    expect(await call(a, 'projectcopy.state', { projectId })).toMatchObject({ status: 'none', aside: { leaves: false, stays: [folder] } });
  });

  it('suppression pour de bon après avoir gardé la sienne : la copie de l’autre, jamais reprise, n’est pas retirée', async () => {
    await deposit(b, projectId);
    await work(a, projectId, 'Par Alice seule');
    const theirs = copies();
    await take(a, null, 'here');
    await erase(a, common);
    await deposit(a, projectId);
    const left = copies();
    expect(theirs.some((name) => left.includes(name))).toBe(true);
    expect((await openAll(b, null)).opened.continuations).toHaveLength(1);
  });

  it('import fait seulement ici : son fichier d’origine lui revient, ou part avec le projet', async () => {
    await deposit(b, projectId);
    await work(a, projectId, 'Par Alice seule');
    const { db, info } = a.app.requireSession();
    const batch = '0b9f8a52-6f0e-4c55-9d5e-6a0f4d1c7e11';
    const stored = `files/imports/${batch}/source.csv`;
    db.run("INSERT INTO import_batches (id, project_id, kind, type_key, file_name, stored_path, settings, counts, created_at, created_by) VALUES (?, ?, 'items', 'action', 'source.csv', ?, '{}', '{}', '2026-12-22T10:00:00.000Z', 'essai')", batch, projectId, stored);
    mkdirSync(join(info.directory, 'files', 'imports', batch), { recursive: true });
    writeFileSync(join(info.directory, stored), 'a;b');
    await take(a, null);
    expect(sql(a.app, 'SELECT 1 FROM import_batches')).toEqual([]);
    await deposit(a, projectId);
    await take(a, null);
    expect(sql(a.app, 'SELECT stored_path AS path FROM import_batches')).toEqual([{ path: stored }]);
    await take(a, null);
    await eraseProject(a);
    expect(existsSync(join(info.directory, stored))).toBe(false);
  });

  it('fichier importé gardé chiffré (D-500) : mis de côté, il reste ; il revient avec sa suite, et part avec le projet', async () => {
    await deposit(b, projectId);
    await work(a, projectId, 'Par Alice seule');
    const sourcePath = join(env.root, 'actions.csv');
    writeFileSync(sourcePath, 'Titre\nLigne importée\n');
    const params = { target: { projectId }, sourcePath, typeKey: 'action', settings: { mapping: ['title'] } };
    const { fingerprint } = await call(a, 'imports.preview', params);
    const batch = await call(a, 'imports.execute', { ...params, fingerprint });
    const { db } = a.app.requireSession();
    const there = () => keptContentsOf(db)!.holds(batch.fileSha256);
    const uses = () => sql<{ use: string }>(a.app, 'SELECT use FROM stored_contents WHERE sha256 = ?', batch.fileSha256).map((r) => r.use);
    expect(uses()).toEqual(['imported_file']);
    await take(a, null);
    expect(sql(a.app, 'SELECT 1 FROM import_batches')).toEqual([]);
    expect(there()).toBe(true);
    expect(uses()).toEqual([ASIDE_USE]);
    await deposit(a, projectId);
    await take(a, null);
    expect(uses()).toEqual(['imported_file']);
    expect(keptText(a, batch.fileSha256)).toContain('Ligne importée');
    await take(a, null);
    await eraseProject(a);
    expect(there()).toBe(false);
  });

  it('un autre projet cite un élément mis de côté : dit avant, et le lien part avec le projet effacé', async () => {
    await deposit(b, projectId);
    const mine = await work(a, projectId, 'Par Alice seule');
    const other = (await call(a, 'projects.create', { name: 'Autre projet', methodKey: METHOD_KEY })).id;
    const from = await work(a, other, 'Ailleurs');
    await call(a, 'links.create', { projectId: other, fromId: from, toId: mine, kind: 'depends_on' });
    const { opened } = await openAll(a, null);
    expect(opened.continuations[0]!.staysHere).toEqual(['1 lien avec un autre projet']);
    await take(a, null);
    expect(sql(a.app, 'SELECT 1 FROM links WHERE to_id = ?', mine)).toHaveLength(1);
    await eraseProject(a);
    expect(sql(a.app, 'SELECT 1 FROM links WHERE to_id = ?', mine)).toEqual([]);
  });

  it('dossier déjà à ce nom : une reprise manquée ne se note pas, et n’efface pas une note d’avant', async () => {
    await deposit(b, projectId);
    await take(a, null);
    const { db } = a.app.requireSession();
    const fail = async () => {
      db.exec("CREATE TEMP TRIGGER essai_coupe BEFORE UPDATE ON main.project_copy_keys BEGIN SELECT RAISE(ABORT, 'essai de coupure'); END");
      expect(await refusal(take(a, null, 'here'))).not.toBeNull();
      db.exec('DROP TRIGGER essai_coupe');
    };
    await fail();
    expect(await call(a, 'projectcopy.look', { folderPath: folder })).toMatchObject({ mine: true, begun: false });
    const { folderId } = JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8')) as { folderId: string };
    db.run("INSERT INTO project_takes_begun (folder_id, begun_at) VALUES (?, '2026-12-22T10:00:00.000Z')", folderId);
    await fail();
    expect(await call(a, 'projectcopy.look', { folderPath: folder })).toMatchObject({ mine: false, begun: true });
  });

  it('Journal lu sans condition tant que rien n’est à part, et de nouveau quand tout est revenu', async () => {
    const { db } = a.app.requireSession();
    expect(liveEvent(db, 'events')).toBe('1');
    await work(a, projectId, 'Encore Alice');
    await work(b, projectId, 'Encore Bob');
    await deposit(b, projectId);
    await take(a, null);
    expect(liveEvent(db, 'events')).toContain(ASIDE_TABLE);
    db.run(`DELETE FROM ${ASIDE_TABLE}`);
    expect(liveEvent(db, 'events')).toBe('1');
  });

  it('reprise par la même personne, sur un autre ordinateur : dite « depuis son dossier »', async () => {
    await deposit(b, projectId);
    const { opened } = await openAll(a, null);
    expect(opened.continuations[0]!.brings!.traces).toContainEqual(expect.objectContaining({ kind: 'taken_over', personName: 'Bob', motive: 'Reprise pour l’essai', fromFolder: true }));
  });
});
