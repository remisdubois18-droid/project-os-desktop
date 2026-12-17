/**
 * D-420 (audit du 16/12/2026, DATA-N04) — fichiers sans propriétaire laissés dans `files/` par un arrêt brutal.
 *
 * Essayé sur le backend réel : un lot d'imports de documents jamais validé (processus « tué » : les fichiers écrits par le lot sont
 * remis après son annulation, comme si le processus avait disparu avant), une version, une pièce de carte et un temporaire orphelins.
 * La sauvegarde ne les emporte pas (restauration comparée) ; à une ouverture moins de 24 h après, rien ne bouge ; 24 h plus tard ils
 * sont mis de côté hors de `files/` (jamais effacés), le Journal le dit ; aucun fichier cité ne bouge, « Fichiers à vérifier » reste
 * vide. Jamais touchés : un fichier posé par la personne dans le dossier d'un document, le dossier d'un document supprimé
 * définitivement (ses événements restent), un fichier cité par un autre nom (même fichier sur le disque, autre forme Unicode).
 */
import { cpSync, existsSync, linkSync, mkdirSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { findOrphanFiles, SET_ASIDE_DIR, setAsideOrphans, setAsideStamp } from '../../src/backend/workspace/orphan-files';
import { fileChecksFinished } from '../../src/backend/workspace/file-checks';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let now = new Date('2026-12-17T08:00:00.000Z');
const clock = () => now;
beforeEach(() => {
  env = testEnv();
  now = new Date();
});
afterEach(() => env.cleanup());

const PASSWORD = 'Mot-de-passe-solide-1';

/** Fichiers ordinaires sous `dir`, chemins relatifs en `/`. */
function tree(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

const ok = (r: { ok: boolean; data?: unknown; error?: { message: string } }) => {
  if (!r.ok) throw new Error(r.error!.message);
  return r.data;
};

async function scene(app: BackendApp, directory: string) {
  await app.call('workspace.create', { directory, name: 'Témoin D-420', password: PASSWORD, rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const project = await app.call('projects.create', { name: 'Projet témoin', methodKey: NOTE_METHOD_KEY });
  const kept = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'cr.docx')), title: 'Compte rendu' });
  const simple = await app.call('projects.create', { name: 'Cartes', methodKey: 'builtin.simple' });
  const card = await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Carte' });
  writeFileSync(join(env.root, 'piece.txt'), 'pièce jointe');
  await app.call('cardfile.add', { itemId: card.id, sourcePath: join(env.root, 'piece.txt') });
  const db = app.requireSession().db;
  const keptVersion = db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', kept.item.id)!.relative_path;
  const cardPath = db.get<{ relative_path: string }>('SELECT relative_path FROM card_files WHERE item_id = ?', card.id)!.relative_path;

  // Document supprimé définitivement : ses événements restent ; un fichier posé ensuite dans son dossier n'est jamais touché.
  const purged = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'autre.docx')), title: 'Supprimé' });
  const gone = await app.call('items.delete', { id: purged.item.id, rev: purged.item.rev });
  await app.call('trash.purge', { projectId: project.id, targets: [{ kind: 'item', id: gone.id }] });
  mkdirSync(join(directory, 'files', 'documents', purged.item.id), { recursive: true });
  writeFileSync(join(directory, 'files', 'documents', purged.item.id, 'Mon brouillon.docx'), 'à moi');

  // Lot de deux imports jamais validé, processus « tué » : les fichiers écrits restent, aucune ligne ne les cite.
  const files = join(directory, 'files');
  const before = new Set(tree(files));
  const { id } = ok(await app.invoke('batch.begin')) as { id: string };
  for (const title of ['Import A', 'Import B']) {
    ok(await app.invoke('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title}.docx`)), title }, { batch: id }));
  }
  const written = tree(files).filter((f) => !before.has(f) && !f.startsWith('.contents/'));
  const saved = join(env.root, 'lot-tue');
  for (const f of written) cpSync(join(files, f), join(saved, f));
  ok(await app.invoke('batch.abort', { id }));
  for (const f of written) cpSync(join(saved, f), join(files, f));
  expect(written.length).toBeGreaterThanOrEqual(4);

  // Version orpheline d'un document connu, pièce de carte orpheline, temporaire d'import ; fichier de la personne près de la copie de travail.
  const keptDir = `files/documents/${kept.item.id}`;
  writeFileSync(join(directory, keptDir, 'versions', 'v9-Compte rendu.docx'), 'version jamais validée');
  writeFileSync(join(directory, 'files', 'cards', card.id, `${randomUUID()}-perdu.txt`), 'pièce jamais validée');
  writeFileSync(join(directory, 'files', 'documents', `.import-${randomUUID()}.project-os-tmp`), 'temporaire');
  writeFileSync(join(directory, keptDir, 'Ma copie à moi.docx'), 'fichier de la personne');
  // Même fichier que la pièce citée, sous un autre nom (lien physique) ; nom cité réécrit en forme Unicode décomposée.
  linkSync(join(directory, cardPath), join(directory, 'files', 'cards', card.id, `${randomUUID()}-double.txt`));
  return { project, kept, keptVersion, keptDir, cardPath, card, written: written.map((f) => `files/${f}`), purgedDir: `files/documents/${purged.item.id}` };
}

describe('D-420 : fichiers sans propriétaire', () => {
  it('ni sauvegardés, ni bougés avant 24 h ; mis de côté ensuite, jamais effacés ; rien de cité ne bouge', async () => {
    const app = env.makeApp({ clock });
    const directory = join(env.workspacesDir, 'orphelins');
    const s = await scene(app, directory);
    const orphans = findOrphanFiles(app.requireSession().db, directory).map((o) => o.rel).sort();
    const expected = [
      ...s.written.filter((f) => f.startsWith('files/documents/')),
      `${s.keptDir}/versions/v9-Compte rendu.docx`,
      ...tree(join(directory, 'files', 'cards', s.card.id)).filter((f) => f.endsWith('-perdu.txt')).map((f) => `files/cards/${s.card.id}/${f}`),
      ...tree(join(directory, 'files', 'documents')).filter((f) => f.startsWith('.import-')).map((f) => `files/documents/${f}`),
    ].sort();
    expect(orphans).toEqual(expected);

    // Sauvegarde : ni les orphelins, mais tout le reste (fichier de la personne, dossier du document supprimé, pièces citées).
    const archive = join(env.root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: archive, password: PASSWORD });
    const copy = await app.call('backup.restore', { path: archive, directory: join(env.root, 'copie'), copy: {}, password: PASSWORD });
    const restored = tree(join(copy.directory, 'files')).map((f) => `files/${f}`);
    for (const o of orphans) expect(restored).not.toContain(o);
    for (const k of [s.keptVersion, s.cardPath, `${s.keptDir}/Ma copie à moi.docx`, `${s.purgedDir}/Mon brouillon.docx`]) expect(restored).toContain(k);

    // Réouverture moins de 24 h après : rien ne bouge.
    await app.call('workspace.open', { directory });
    expect(existsSync(join(directory, SET_ASIDE_DIR))).toBe(false);
    await app.call('workspace.close');

    // 25 h plus tard : tout est mis de côté, rien n'est effacé, le Journal le dit.
    const allBefore = tree(directory).filter((f) => f.startsWith('files/'));
    now = new Date(Date.now() + 25 * 3600 * 1000);
    await app.call('workspace.open', { directory });
    const aside = tree(join(directory, SET_ASIDE_DIR));
    const stamp = aside[0]!.split('/')[0]!;
    expect(aside.map((f) => f.slice(stamp.length + 1)).sort()).toEqual(orphans);
    for (const o of orphans) expect(existsSync(join(directory, o))).toBe(false);
    const allAfter = tree(directory).filter((f) => f.startsWith('files/'));
    expect(allAfter).toEqual(allBefore.filter((f) => !orphans.includes(f)));
    // Dossiers des documents du lot jamais validé retirés, vides ; rien d'autre.
    for (const f of s.written) expect(existsSync(join(directory, f.split('/').slice(0, 3).join('/')))).toBe(false);
    const journal = (await app.call('history.list', {})).filter((e) => e.action === 'orphan_files_set_aside');
    expect(journal).toHaveLength(1);
    expect(journal[0]!.data).toMatchObject({ count: orphans.length, left: 0, folder: `${SET_ASIDE_DIR}/${stamp}` });
    expect(String((journal[0]!.data as { summary: string }).summary)).toContain(`${orphans.length} fichiers que plus rien ne cite`);
    await fileChecksFinished(app.requireSession().db);
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    expect(findOrphanFiles(app.requireSession().db, directory)).toEqual([]);

    // Ouverture suivante : plus rien à mettre de côté, pas de nouvelle ligne au Journal.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect((await app.call('history.list', {})).filter((e) => e.action === 'orphan_files_set_aside')).toHaveLength(1);
  });

  it('un nom cité en autre forme Unicode n’est jamais relevé ; un dossier inconnu récent ne bouge pas en partie', async () => {
    const app = env.makeApp({ clock });
    const directory = join(env.workspacesDir, 'formes');
    await app.call('workspace.create', { directory, name: 'Formes', password: PASSWORD, rememberOnStation: true });
    const simple = await app.call('projects.create', { name: 'Cartes', methodKey: 'builtin.simple' });
    const card = await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Carte' });
    writeFileSync(join(env.root, 'Réunion été.txt'), 'pièce');
    await app.call('cardfile.add', { itemId: card.id, sourcePath: join(env.root, 'Réunion été.txt') });
    const db = app.requireSession().db;
    const cited = db.get<{ relative_path: string }>('SELECT relative_path FROM card_files')!.relative_path;
    const nfd = cited.normalize('NFD');
    expect(nfd).not.toBe(cited);
    renameSync(join(directory, cited), join(directory, nfd));
    expect(findOrphanFiles(db, directory)).toEqual([]);

    // Dossier d'un document inconnu dont un fichier est récent : rien n'en bouge, même 25 h après pour les autres.
    const unknown = join(directory, 'files', 'documents', randomUUID());
    mkdirSync(join(unknown, 'versions'), { recursive: true });
    writeFileSync(join(unknown, 'versions', 'v1-a.docx'), 'a');
    writeFileSync(join(unknown, 'b.docx'), 'b');
    expect(findOrphanFiles(db, directory)).toHaveLength(2);
    await app.call('workspace.close');
    // Horloge 25 h en avance, mais un fichier du dossier touché « maintenant » (heure de l'horloge) : il est plus récent que la limite.
    now = new Date(Date.now() + 25 * 3600 * 1000);
    const { utimesSync } = await import('node:fs');
    utimesSync(join(unknown, 'b.docx'), now, now);
    await app.call('workspace.open', { directory });
    expect(existsSync(join(directory, SET_ASIDE_DIR))).toBe(false);
    expect(tree(unknown)).toEqual(['b.docx', 'versions/v1-a.docx']);
  });

  it('relecture : double de la copie de travail jamais relevé ; dossier inconnu dont un fichier est cité jamais relevé', async () => {
    const app = env.makeApp({ clock });
    const directory = join(env.workspacesDir, 'relecture');
    await app.call('workspace.create', { directory, name: 'Relecture', password: PASSWORD, rememberOnStation: true });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const project = await app.call('projects.create', { name: 'Projet', methodKey: NOTE_METHOD_KEY });
    const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'cr.docx')), title: 'Compte rendu' });
    const db = app.requireSession().db;
    const working = db.get<{ working_path: string }>('SELECT working_path FROM document_details WHERE document_id = ?', doc.item.id)!.working_path;
    // M1 : double posé à côté de la copie de travail par un import `.one` interrompu (copy-io `tempBeside`), nom en autre casse
    // compris ; un autre temporaire du dossier, lui, est relevé.
    const double = `${working}.${randomUUID()}.project-os-tmp`;
    writeFileSync(join(directory, double), 'copie de la personne avant remplacement');
    const upper = `${working.slice(0, working.lastIndexOf('/') + 1)}${working.split('/').pop()!.toUpperCase()}.${randomUUID()}.project-os-tmp`;
    writeFileSync(join(directory, upper), 'même double, autre casse');
    const other = `files/documents/${doc.item.id}/.import-${randomUUID()}.project-os-tmp`;
    writeFileSync(join(directory, other), 'temporaire d’import');
    expect(findOrphanFiles(db, directory).map((o) => o.rel)).toEqual([other]);

    // M2 : dossier d'un document inconnu dont un fichier est cité par une ligne (chemin d'une version) : tout le groupe est écarté.
    const unknownId = randomUUID();
    const unknown = `files/documents/${unknownId}`;
    mkdirSync(join(directory, unknown, 'versions'), { recursive: true });
    writeFileSync(join(directory, unknown, 'versions', 'v1-cite.docx'), 'cité');
    writeFileSync(join(directory, unknown, 'autre.docx'), 'voisin');
    expect(findOrphanFiles(db, directory).map((o) => o.group)).toContain(unknown);
    const own = db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!.relative_path;
    db.exec('DROP TRIGGER IF EXISTS document_versions_no_update');
    db.run('UPDATE document_versions SET relative_path = ? WHERE document_id = ?', `${unknown}/versions/v1-cite.docx`, doc.item.id);
    // (La version d'origine du document, que la ligne ne cite plus, est relevée : attendu.)
    expect(findOrphanFiles(db, directory).map((o) => o.rel).sort()).toEqual([own, other].sort());
  });

  it('relecture : un groupe ne bouge qu’en entier (renommage refusé au milieu : tout reprend sa place) ; nom de dossier court', async () => {
    const app = env.makeApp({ clock });
    const directory = join(env.workspacesDir, 'groupes');
    await app.call('workspace.create', { directory, name: 'Groupes', password: PASSWORD, rememberOnStation: true });
    const db = app.requireSession().db;
    const unknown = join(directory, 'files', 'documents', randomUUID());
    mkdirSync(join(unknown, 'versions'), { recursive: true });
    writeFileSync(join(unknown, 'versions', 'v1-a.docx'), 'a');
    writeFileSync(join(unknown, 'versions', 'v2-a.docx'), 'a2');
    writeFileSync(join(unknown, 'b.docx'), 'b');
    const single = join(directory, 'files', 'documents', `.import-${randomUUID()}.project-os-tmp`);
    writeFileSync(single, 'seul');
    const later = new Date(Date.now() + 25 * 3600 * 1000);
    // Deuxième renommage du groupe refusé : le premier reprend sa place, le groupe reste entier ; le fichier seul, lui, est mis de côté.
    let renames = 0;
    const flaky = (from: string, to: string) => {
      if (from.startsWith(unknown) && ++renames === 2) throw Object.assign(new Error('retenu'), { code: 'EBUSY' });
      renameSync(from, to);
    };
    const r = setAsideOrphans(db, directory, later, undefined, flaky);
    expect(r).toMatchObject({ moved: 1, left: 3 });
    expect(tree(unknown)).toEqual(['b.docx', 'versions/v1-a.docx', 'versions/v2-a.docx']);
    expect(existsSync(single)).toBe(false);
    // M4 : dossier daté court (AAAAMMJJ-HHMMSS), aucun dossier vide préparé pour le groupe resté en place.
    expect(r.folder).toMatch(new RegExp(`^${SET_ASIDE_DIR}/\\d{8}-\\d{6}$`));
    expect(r.folder).toBe(`${SET_ASIDE_DIR}/${setAsideStamp(later)}`);
    expect(tree(join(directory, r.folder!))).toEqual([`files/documents/${single.split(sep).pop()}`]);
    expect(readdirSync(join(directory, r.folder!, 'files', 'documents'))).toEqual([single.split(sep).pop()]);

    // Rien ne peut bouger (dossier de mise de côté impossible à créer) : rien ne bouge, aucune ligne au Journal, à chaque ouverture.
    const blocked = join(env.workspacesDir, 'bloque');
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: blocked, name: 'Bloqué', password: PASSWORD, rememberOnStation: true });
    const orphan = join(blocked, 'files', 'documents', `.import-${randomUUID()}.project-os-tmp`);
    mkdirSync(join(blocked, 'files', 'documents'), { recursive: true });
    writeFileSync(orphan, 'orphelin');
    writeFileSync(join(blocked, SET_ASIDE_DIR), 'un fichier, pas un dossier');
    await app.call('workspace.close');
    now = later;
    for (let i = 0; i < 2; i++) {
      await app.call('workspace.open', { directory: blocked });
      expect((await app.call('history.list', {})).filter((e) => e.action === 'orphan_files_set_aside')).toEqual([]);
      expect(existsSync(orphan)).toBe(true);
      await app.call('workspace.close');
    }
  });

  it('DATA-N14 : un nouveau document au titre long a un nom de fichier de 60 signes au plus ; ses chemins restent sous 150 signes', async () => {
    const app = env.makeApp();
    const directory = join(env.workspacesDir, 'titres');
    await app.call('workspace.create', { directory, name: 'Titres', password: PASSWORD, rememberOnStation: true });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const project = await app.call('projects.create', { name: 'Projet', methodKey: NOTE_METHOD_KEY });
    const title = `Compte rendu très détaillé de la réunion ${'du comité de pilotage élargi '.repeat(10)}`.slice(0, 300);
    const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'long.docx')), title });
    const db = app.requireSession().db;
    const working = db.get<{ working_path: string }>('SELECT working_path FROM document_details WHERE document_id = ?', doc.item.id)!.working_path;
    const version = db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!.relative_path;
    const name = working.split('/').pop()!.replace(/\.docx$/, '');
    expect(name.length).toBeLessThanOrEqual(60);
    expect(name.startsWith(`${doc.item.ref} Compte rendu très détaillé`)).toBe(true);
    expect(version.length).toBeLessThanOrEqual(150);
    expect(existsSync(join(directory, version))).toBe(true);
  });
});
