/**
 * Passage au chiffré des fichiers d'avant D-500 : vrai Espace de travail de la 0.9.0, arrêt à chaque étape, fichier abîmé ou remplacé, copie du
 * magasin abîmée, effacement pendant le passage, travail en cours, dossier commun, suite mise de côté ; puis fichiers que plus rien ne cite.
 */
import { createHash, randomUUID } from 'node:crypto';
import fs, { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkspaceContentStore } from '../../src/backend/content-store/store';
import type { Db } from '../../src/backend/db/sqlite';
import { documentContents, keptDocument } from '../../src/backend/workspace/document-contents';
import { documentPath } from '../../src/backend/workspace/integrity';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { sharedFolders } from '../../src/backend/shared/folders';
import { ExistingFilesSeal, SEAL_PACE } from '../../src/backend/workspace/seal-existing';
import { knownContents } from '../../src/backend/workspace/stored-contents';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeWordLikeDocx } from '../fixtures/documents/docx-builder';
import { readFileSync as readKept } from '../../src/backend/util/fs';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fichierGarde, remettreEnClair, versionSurDisque } from '../helpers/magasin';
import { partage, retablirPartage } from '../helpers/partage-coupe';

vi.mock('node:fs', async (original) => (await import('../helpers/partage-coupe')).partageFs(await original()));

const LIVRE = join(__dirname, '..', 'fixtures', 'espaces-livres');
const livre = JSON.parse(readFileSync(join(LIVRE, '0.9.0.json'), 'utf8')) as { motDePasseEspace: string; motDePasseSauvegarde: string };
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const DAY = 24 * 60 * 60 * 1000;
const pace = { ...SEAL_PACE };

let env: TestEnv;
let app: BackendApp;
let dir: string;
let projectId: string;
beforeEach(async () => {
  Object.assign(SEAL_PACE, { startMs: 0, betweenMs: 0, busyMs: 1, retryMs: [1, 1] });
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'espace');
});
afterEach(() => {
  vi.restoreAllMocks();
  retablirPartage();
  Object.assign(SEAL_PACE, pace);
  env.cleanup();
});

const session = () => app.requireSession();
const db = () => session().db as Db;
const abs = (rel: string) => join(session().info.directory, ...rel.split('/'));
/** Fichiers en clair que l'application garde : versions, modèles, originaux, contenus joints. */
const enClair = () =>
  (readdirSync(join(session().info.directory, 'files'), { recursive: true, withFileTypes: true }))
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(session().info.directory.length + 1).replace(/\\/g, '/'))
    .filter((f) => /^files\/documents\/(modeles\/|[^/]+\/(versions|originals|a-part)\/)/.test(f) || (f.startsWith('files/.contents/') && !f.endsWith('.project-os')));
const toutSeLit = () => {
  for (const c of documentContents(db())) expect(sha(readKept(documentPath(db(), session().info.directory, c))), c.rel).toBe(c.sha256);
};
const passer = async (isCalm: () => Promise<boolean> = async () => true) => new ExistingFilesSeal(session(), isCalm).finished;
const journal = async (action: string) => (await app.call('history.list', {})).filter((e) => e.action === action);

/** Un Espace de travail neuf, un document à `n` versions ; rend les chemins de ses versions, remises en clair. */
async function anciennes(n: number): Promise<{ id: string; rels: string[] }> {
  await app.call('workspace.create', { directory: dir, name: 'Espace' });
  await app.filesSealed;
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: NOTE_METHOD_KEY })).id;
  const recu = (i: number) => writeWordLikeDocx(join(env.root, `recu-${i}.docx`), { header: `Texte ${i} ${randomUUID()}` });
  const doc = await app.call('documents.importFile', { projectId, typeKey: 'note', title: 'Note', sourcePath: recu(1) });
  for (let i = 2; i <= n; i += 1) await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: recu(i) });
  const rels = db().all<{ rel: string }>('SELECT relative_path AS rel FROM document_versions ORDER BY relative_path').map((r) => r.rel);
  for (const rel of rels) remettreEnClair(app, rel);
  expect(enClair()).toHaveLength(n);
  return { id: doc.item.id, rels };
}

describe('passage d’un Espace de travail de la 0.9.0', () => {
  it('tout ce que la base cite est chiffré, relu à l’identique, noté au Journal ; la table des contenus et les colonnes disent la même chose', { timeout: 120_000 }, async () => {
    await app.call('backup.restore', { path: join(LIVRE, '0.9.0.posbackup'), directory: dir, password: livre.motDePasseSauvegarde });
    // Mémoire du poste d'avant, avec des empreintes simples : partie dès cette ouverture, qui met pourtant la base à jour.
    const memoire = join(env.settingsDir, 'fichiers-verifies.json');
    writeFileSync(memoire, JSON.stringify({ version: 1, workspaces: { x: { 'files/a': [1, 1, 1, sha(Buffer.from('a'))] } } }));
    await app.call('workspace.open', { directory: dir, password: livre.motDePasseEspace });
    expect(existsSync(memoire) && readFileSync(memoire, 'utf8').includes(sha(Buffer.from('a')))).toBe(false);
    const avant = documentContents(db());
    expect(avant.length).toBeGreaterThan(3);
    await app.filesSealed;
    expect(enClair()).toEqual([]);
    for (const c of avant) expect(keptDocument(db(), c), c.rel).not.toBeNull();
    toutSeLit();
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    expect(await app.call('backup.verifyFiles')).toMatchObject({ problems: 0 });
    expect(await journal('files_sealed')).toMatchObject([{ data: { count: expect.any(Number) } }]);

    // Table et colonnes : aucun fichier du magasin n'est cité par l'une sans l'autre, ni par aucune.
    const known = knownContents(db());
    expect(keptContentsOf(db())!.uncited(known, Number.POSITIVE_INFINITY)).toEqual([]);
    expect(await app.call('backup.uncitedFiles')).toBeNull();

    // Une sauvegarde restaurée les pose en clair ; le passage suivant les reprend. Sans rien à faire, il n'écrit rien.
    const copie = join(env.root, 'copie.posbackup'), password = randomUUID();
    await app.call('backup.create', { destination: copie, password });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir, password: livre.motDePasseEspace });
    await app.filesSealed;
    expect(await journal('files_sealed')).toHaveLength(1);
    await app.call('workspace.close');
    const ailleurs = join(env.workspacesDir, 'restaure');
    await app.call('backup.restore', { path: copie, directory: ailleurs, password });
    await app.call('workspace.open', { directory: ailleurs, password: livre.motDePasseEspace });
    await app.filesSealed;
    expect(enClair()).toEqual([]);
    expect(documentContents(db())).toEqual(avant);
    toutSeLit();
  });
});

describe('passage d’un fichier', () => {
  it('arrêté à chaque accès au disque : le contenu se lit toujours, et le passage suivant finit', { timeout: 60_000 }, async () => {
    const { rels: [rel] } = await anciennes(1);
    const [content] = documentContents(db()).filter((c) => c.rel === rel);
    const contents = keptContentsOf(db())! as WorkspaceContentStore;
    let arrets = 0;
    for (let n = 1; ; n += 1) {
      Object.assign(partage, { racine: session().info.directory, appels: [], coupeAu: n });
      const fini = await contents.sealExisting(content!.sha256, [abs(rel!)], async (gesture) => (gesture(), true), () => false).catch(() => null);
      const atteint = partage.appels.length >= n;
      retablirPartage();
      contents.cleanTemporaries();
      toutSeLit();
      if (!atteint) {
        expect(fini).toEqual({ removed: [abs(rel!)], held: [] });
        break;
      }
      arrets += 1;
      if (!existsSync(abs(rel!))) remettreEnClair(app, rel!);
    }
    expect(arrets).toBeGreaterThan(20);
    expect(enClair()).toEqual([]);
    expect(readdirSync(abs('files/.contents')).filter((f) => f.startsWith('.pos-tmp-'))).toEqual([]);
  });

  it('abîmé, remplacé par un lien, ou derrière un dossier remplacé : laissé tel quel ; les autres passent', async () => {
    const { rels } = await anciennes(3);
    const [abime, lien, sain] = rels as [string, string, string];
    chmodSync(abs(abime), 0o644);
    writeFileSync(abs(abime), 'modifié par un autre logiciel');
    const ailleurs = join(env.root, 'ailleurs.docx');
    renameSync(abs(lien), ailleurs);
    symlinkSync(ailleurs, abs(lien));
    await passer();
    expect(enClair()).toEqual([abime]);
    expect(readFileSync(abs(abime), 'utf8')).toBe('modifié par un autre logiciel');
    expect(existsSync(ailleurs)).toBe(true);
    expect(existsSync(abs(sain))).toBe(false);

    remettreEnClair(app, sain);
    const versions = dirname(abs(sain));
    renameSync(versions, join(env.root, 'versions'));
    symlinkSync(join(env.root, 'versions'), versions);
    await passer();
    expect(readdirSync(join(env.root, 'versions'))).toHaveLength(3);
  });

  it('copie abîmée dans le magasin et fichier d’avant intact : la copie est refaite avant que le fichier parte', async () => {
    const { rels: [rel] } = await anciennes(1);
    const { sha256 } = documentContents(db()).find((c) => c.rel === rel)!;
    const clair = readFileSync(abs(rel!));
    await passer();
    const garde = fichierGarde(session(), sha256);
    const bytes = readFileSync(garde);
    bytes[bytes.length - 20]! ^= 1;
    chmodSync(garde, 0o644);
    writeFileSync(garde, bytes);
    mkdirSync(dirname(abs(rel!)), { recursive: true });
    writeFileSync(abs(rel!), clair);
    expect(await app.call('backup.verifyFiles')).toMatchObject({ problems: 1 });
    await passer();
    expect(enClair()).toEqual([]);
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    toutSeLit();
  });

  it('un fichier refusé n’arrête pas les suivants : repris ensuite ; retenu jusqu’au bout, il est compté au Journal et passe à l’ouverture suivante', async () => {
    const { rels } = await anciennes(4);
    const renommer = fs.renameSync;
    let renommes = 0;
    const noms = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (String(from).includes('.pos-tmp-') && (renommes += 1) === 2) throw Object.assign(new Error('illisible'), { code: 'EIO' });
      renommer(from, to);
    });
    await passer();
    noms.mockRestore();
    expect(renommes).toBe(5);
    expect(enClair()).toEqual([]);

    for (const rel of rels) remettreEnClair(app, rel);
    partage.retenu = (path) => path === abs(rels[1]!);
    await passer();
    expect(enClair()).toEqual([rels[1]]);
    toutSeLit();
    partage.retenu = null;
    await passer();
    expect(enClair()).toEqual([]);
    expect((await journal('files_sealed')).map((e) => (e.data as { count: number; left: number })).map(({ count, left }) => [count, left]).sort()).toEqual([[1, 0], [3, 1], [4, 0]]);
  });

  it('disque plein : le passage s’arrête, tout reste lisible, le Journal dit ce qui est fait et ce qui reste', async () => {
    const { rels } = await anciennes(4);
    const renommer = fs.renameSync;
    let renommes = 0;
    const noms = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (String(from).includes('.pos-tmp-') && (renommes += 1) === 3) throw Object.assign(new Error('plein'), { code: 'ENOSPC' });
      renommer(from, to);
    });
    await passer();
    noms.mockRestore();
    expect(renommes).toBe(3);
    expect(enClair()).toHaveLength(2);
    expect(rels).toEqual(expect.arrayContaining(enClair()));
    expect(await journal('files_sealed')).toMatchObject([{ data: { count: 2, left: 2 } }]);
    toutSeLit();
  });

  it('même contenu à deux places, l’une illisible : l’autre est chiffrée', async () => {
    const { rels: [rel] } = await anciennes(1);
    const illisible = `files/.contents/${sha(readFileSync(abs(rel!)))}`;
    writeFileSync(abs(illisible), readFileSync(abs(rel!)));
    const contents = keptContentsOf(db())! as WorkspaceContentStore;
    const lire = vi.spyOn(contents as unknown as { clearCopy: (path: string) => Promise<unknown> }, 'clearCopy');
    const vrai = lire.getMockImplementation() ?? Object.getPrototypeOf(contents).clearCopy.bind(contents);
    lire.mockImplementation(async (path, ...rest: []) => {
      if (path === abs(rel!)) throw Object.assign(new Error('illisible'), { code: 'EIO' });
      return vrai(path, ...rest);
    });
    await passer();
    expect(enClair()).toEqual([rel]);
    toutSeLit();
    lire.mockRestore();
    await passer();
    expect(enClair()).toEqual([]);
  });

  it('fiche ouverte avant le passage : le chemin d’avant ouvre et joint encore la version', async () => {
    const { rels: [rel] } = await anciennes(1);
    const octets = readFileSync(abs(rel!));
    await passer();
    const ouvert = await app.call('documents.prepareFileOpen', { path: abs(rel!) });
    expect(readFileSync(ouvert.path)).toEqual(octets);
    await expect(app.call('documents.prepareFileOpen', { path: abs('files/documents/inconnu/versions/v1.docx') }).then((r) => existsSync(r.path))).resolves.toBe(false);
  });

  it('fichier d’une suite mise de côté à la reprise d’un projet : chiffré lui aussi', async () => {
    await anciennes(1);
    await passer();
    const bytes = Buffer.from('version de l’autre suite'), rel = `files/documents/${randomUUID()}/a-part/${randomUUID()}.docx`;
    mkdirSync(dirname(abs(rel)), { recursive: true });
    writeFileSync(abs(rel), bytes);
    db().run('INSERT INTO project_files_aside (path, of_project, sha256, origin, set_aside_at) VALUES (?, ?, ?, ?, ?)', rel, projectId, sha(bytes), 'files/documents/x/versions/v1.docx', session().now());
    await passer();
    expect(existsSync(abs(rel))).toBe(false);
    expect(Buffer.concat([...keptContentsOf(db())!.blocks(sha(bytes))])).toEqual(bytes);
  });

  it('attend la fin du travail en cours ; un document effacé pendant l’attente ne revient pas', async () => {
    const { id, rels: [rel] } = await anciennes(1);
    let demandes = 0;
    await passer(async () => {
      demandes += 1;
      expect(existsSync(abs(rel!)), String(demandes)).toBe(true);
      return demandes > 3;
    });
    expect(demandes).toBeGreaterThan(3);
    expect(enClair()).toEqual([]);

    remettreEnClair(app, rel!);
    const { item } = await app.call('documents.get', { documentId: id });
    let efface = false;
    await passer(async () => {
      if (efface) return true;
      efface = true;
      await app.call('items.delete', { id, rev: item.rev });
      await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id }] });
      return false;
    });
    expect(efface).toBe(true);
    expect(enClair()).toEqual([]);
    expect(readdirSync(abs('files/.contents'))).toEqual([]);
  });

  it('fermeture pendant le passage : rien n’est touché ensuite, et l’ouverture suivante finit', async () => {
    const { rels } = await anciennes(3);
    let fermeture: Promise<unknown> | null = null;
    await passer(async () => {
      fermeture ??= app.call('workspace.close');
      await fermeture;
      return true;
    });
    for (const rel of rels) expect(existsSync(join(dir, ...rel.split('/')))).toBe(true);
    await app.call('workspace.open', { directory: dir });
    await app.filesSealed;
    expect(enClair()).toEqual([]);
    toutSeLit();
  });

  it('changement de dossier demandé par l’écran pendant le passage : le passage attend sa fin, rien n’est refusé', async () => {
    const { rels } = await anciennes(3);
    await app.call('workspace.close');
    const commun = join(env.root, 'commun');
    mkdirSync(commun);
    // La copie dure : le passage, ouvert en même temps qu'elle, aurait cent fois le temps de ranger ces fichiers.
    const mener = sharedFolders.run.bind(sharedFolders) as (...args: unknown[]) => Promise<unknown>;
    let pendant: string[] = [];
    vi.spyOn(sharedFolders, 'run').mockImplementation((async (...args: unknown[]) => {
      if (args[2] === 'copyDocuments') {
        await new Promise((done) => setTimeout(done, 300));
        // Sans le provisoire du passage, prêt et qui attend.
        pendant = enClair().filter((f) => !f.includes('.pos-tmp-')).sort();
      }
      return mener(...args);
    }) as typeof sharedFolders.run);
    await app.call('workspace.open', { directory: dir });
    expect(await app.invoke('documents.setFolder', { folderPath: commun })).toMatchObject({ ok: true, data: { folder: commun, status: 'reachable' } });
    expect(pendant).toEqual(rels);
    await app.filesSealed;
    expect(enClair()).toEqual([]);
    toutSeLit();
  });

  it('dossier commun : rien n’y bouge ; les anciennes copies restées dans l’Espace de travail sont chiffrées', async () => {
    const { rels } = await anciennes(2);
    const commun = join(env.root, 'commun');
    mkdirSync(commun);
    await app.call('documents.setFolder', { folderPath: commun });
    const vu = () => (readdirSync(commun, { recursive: true }) as string[]).sort().map((f) => [f, statSync(join(commun, f)).mtimeMs]);
    const avant = vu();
    expect(enClair()).toEqual(rels);
    await passer();
    expect(enClair()).toEqual([]);
    expect(vu()).toEqual(avant);
    toutSeLit();
  });
});

describe('fichiers que plus rien ne cite', () => {
  const vieillir = (path: string) => utimesSync(path, new Date(Date.now() - 3 * DAY), new Date(Date.now() - 3 * DAY));

  it('montrés passé un jour, gardés si une colonne les cite, retirés seulement par le geste, avec une ligne au Journal', async () => {
    const { rels } = await anciennes(1);
    await passer();
    const contents = keptContentsOf(db())!;
    const libre = Buffer.from('reste d’un arrêt brutal'), cite = Buffer.from('cité par un import');
    for (const bytes of [libre, cite]) contents.put({ sha256: sha(bytes), size: bytes.length }, { bytes });
    db().exec('CREATE TABLE essai_citation (id TEXT PRIMARY KEY, file_sha256 TEXT)');
    db().run('INSERT INTO essai_citation (id, file_sha256) VALUES (?, ?)', 'x', sha(cite));
    // Tout juste écrits : une ligne va peut-être les citer.
    expect(await app.call('backup.uncitedFiles')).toBeNull();
    const demain = Date.now() + 2 * DAY;
    vi.spyOn(session(), 'now').mockImplementation(() => new Date(demain).toISOString());
    const taille = (bytes: Buffer) => statSync(fichierGarde(session(), sha(bytes))).size;
    expect(await app.call('backup.uncitedFiles')).toEqual({ files: 1, bytes: taille(libre), kept: { files: 1, bytes: taille(cite) } });

    // Encore en clair, d'avant D-500 : cité par une colonne, le passage le chiffre ; libre, il n'y touche pas.
    const clairs = [Buffer.from('vieux et libre'), Buffer.from('vieux et cité')] as const;
    db().run('INSERT INTO essai_citation (id, file_sha256) VALUES (?, ?)', 'y', sha(clairs[1]));
    for (const bytes of clairs) {
      writeFileSync(abs(`files/.contents/${sha(bytes)}`), bytes);
      vieillir(abs(`files/.contents/${sha(bytes)}`));
    }
    await passer();
    expect(enClair()).toEqual([`files/.contents/${sha(clairs[0])}`]);
    expect(await app.call('backup.uncitedFiles')).toMatchObject({ files: 2, kept: { files: 2 } });

    expect(await app.call('backup.removeUncitedFiles')).toMatchObject({ removed: 2, left: 0 });
    expect(await app.call('backup.uncitedFiles')).toMatchObject({ files: 0, kept: { files: 2 } });
    for (const bytes of [cite, clairs[1]]) expect(Buffer.concat([...contents.blocks(sha(bytes))])).toEqual(bytes);
    expect(await journal('uncited_files_removed')).toMatchObject([{ data: { count: 2 } }]);
    expect(existsSync(versionSurDisque(app, rels[0]!))).toBe(true);
    toutSeLit();
  });

  it('libre, encore en clair : absent des sauvegardes ; cité par une colonne seulement : présent', async () => {
    await anciennes(1);
    const libre = Buffer.from('vieux et libre');
    writeFileSync(abs(`files/.contents/${sha(libre)}`), libre);
    // Cité par une colonne sans l'être par la table, et déjà chiffré : gardé par prudence, donc sauvegardé.
    const simple = await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    const { id } = await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Carte' });
    const source = join(env.root, 'piece.txt');
    writeFileSync(source, 'pièce que la table oublie');
    await app.call('cardfile.add', { itemId: id, sourcePath: source });
    const piece = sha(readFileSync(source));
    db().run('DELETE FROM stored_contents WHERE sha256 = ?', piece);
    const copie = join(env.root, 'sans-usage.posbackup'), password = randomUUID();
    await app.call('backup.create', { destination: copie, password });
    await app.call('backup.restore', { path: copie, directory: join(env.root, 'restaure'), password });
    expect(readdirSync(join(env.root, 'restaure', 'files', '.contents'))).toEqual([piece]);
  });

  it('refusé pendant une sauvegarde et dans un lot', async () => {
    await anciennes(1);
    const running = app.call('backup.create', { destination: join(env.root, 's.posbackup'), password: randomUUID() });
    await expect(app.call('backup.removeUncitedFiles')).rejects.toMatchObject({ code: 'CONFLICT' });
    await running;
    const begun = (await app.invoke('batch.begin')) as { data: { id: string } };
    expect(await app.invoke('backup.removeUncitedFiles', {}, { batch: begun.data.id })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    await app.invoke('batch.abort', { id: begun.data.id });
  });
});
