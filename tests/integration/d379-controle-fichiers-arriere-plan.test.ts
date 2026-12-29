/**
 * D-379 (audit du 16/12/2026, DATA-N05, chantier C4) — l'ouverture ne relit plus le contenu des fichiers conservés.
 *
 * Essayé sur le backend réel : un fichier modifié sans changer de taille n'est plus relu pendant l'ouverture ; il est signalé
 * dans « Fichiers à vérifier » dès la fin du contrôle en arrière-plan. Un fichier déjà vérifié par ce poste et inchangé n'est
 * pas relu à l'ouverture suivante. « Vérifier les fichiers » relit tout, y compris un fichier modifié qui a gardé ses dates.
 * Avec une mise à jour en attente, le contrôle reste complet avant (cas couvert par les essais D-372).
 */
import { chmodSync, closeSync, openSync, readFileSync, statSync, utimesSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sha256 } from '../../src/backend/util/hash';
import { fileChecksFinished, VERIFIED_FILES_FILE } from '../../src/backend/workspace/file-checks';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { versionSurDisque } from '../helpers/magasin';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

async function workspaceWithDocument() {
  const app = env.makeApp();
  const directory = join(env.workspacesDir, 'arriere-plan');
  await app.call('workspace.create', { directory, name: 'Témoin D-379', password: 'essai-chiffrement', rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const project = await app.call('projects.create', { name: 'Projet témoin', methodKey: NOTE_METHOD_KEY });
  const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'cr.docx')), title: 'Compte rendu' });
  const path = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!.relative_path;
  return { app, directory, path, file: versionSurDisque(app, path) };
}

/** Remplace un octet au milieu du fichier : même taille ; `keepDates` remet ensuite ses dates d'origine. */
function flipByte(file: string, keepDates = false): void {
  const before = statSync(file);
  chmodSync(file, 0o644);
  const fd = openSync(file, 'r+');
  const middle = Math.floor(before.size / 2);
  const old = readFileSync(file)[middle]!;
  writeSync(fd, Buffer.from([old ^ 0xff]), 0, 1, middle);
  closeSync(fd);
  if (keepDates) utimesSync(file, before.atime, before.mtime);
}

describe('D-379 : contrôle des fichiers conservés en arrière-plan', () => {
  it('fichier modifié à taille égale : ouverture sans relecture, signalé à la fin du contrôle en arrière-plan', async () => {
    const { app, directory, path, file } = await workspaceWithDocument();
    await app.call('workspace.close');
    flipByte(file);

    await app.call('workspace.open', { directory });
    // Le contrôle du contenu est en arrière-plan : l'ouverture a rendu la main avant lui.
    const started = await app.call('backup.filesCheckProgress');
    expect(started.total).toBe(1);
    await fileChecksFinished(app.requireSession().db);
    expect(await app.call('backup.filesCheckProgress')).toMatchObject({ pending: 0, total: 1 });
    expect((await app.call('backup.filesCheckProgress')).generation).toBeGreaterThan(started.generation);
    expect(await app.call('backup.filesToCheck')).toEqual([expect.objectContaining({ path, problem: 'altered', title: 'Compte rendu' })]);
    // La sauvegarde garde sa vérification complète : dite incomplète tant que la pièce est signalée (D-1032).
    expect((await app.call('backup.create', { destination: join(env.root, 'copie.posbackup'), password: 'mot-de-passe-de-sauvegarde' })).leftOut).toEqual([expect.stringContaining('Compte rendu')]);
  });

  it('fichier déjà vérifié par ce poste et inchangé : pas relu à l’ouverture suivante ; un changement de taille reste vu tout de suite', async () => {
    const { app, directory, path, file } = await workspaceWithDocument();
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    await fileChecksFinished(app.requireSession().db);
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    await app.call('workspace.close');
    // La mémoire du poste ne contient ni nom ni chemin : des empreintes de chemins, des tailles, des dates et des empreintes.
    const memory = readFileSync(join(env.settingsDir, VERIFIED_FILES_FILE), 'utf8');
    expect(memory).toMatch(/"[0-9a-f]{32}":\[\d+,/);
    expect(memory).not.toContain(path.split('/').pop()!);
    expect(memory).not.toContain('Compte rendu');
    // Ni l'empreinte simple du contenu ou du chemin, qui dirait à qui a le document que cet espace l'a aussi (D-500).
    for (const simple of [sha256(path), sha256(readFileSync(file))]) expect(memory).not.toContain(simple.slice(0, 32));

    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesCheckProgress')).toMatchObject({ pending: 0, total: 0 });
    await app.call('workspace.close');

    chmodSync(file, 0o644);
    writeFileAtEnd(file);
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toEqual([expect.objectContaining({ path, problem: 'altered' })]);
  });

  it('« Vérifier les fichiers » relit tout, même un fichier modifié qui a gardé sa taille et ses dates', async () => {
    const { app, directory, path, file } = await workspaceWithDocument();
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    await fileChecksFinished(app.requireSession().db);
    await app.call('workspace.close');
    flipByte(file, true);

    await app.call('workspace.open', { directory });
    await fileChecksFinished(app.requireSession().db);
    // Mêmes taille et date de modification : la date de changement (que personne ne règle) suffit déjà le plus souvent ; la
    // relecture complète, elle, ne dépend d'aucune date.
    expect(await app.call('backup.verifyFiles')).toEqual({ checked: 1, problems: 1 });
    expect(await app.call('backup.filesToCheck')).toEqual([expect.objectContaining({ path, problem: 'altered' })]);
  });
});

function writeFileAtEnd(file: string): void {
  const fd = openSync(file, 'a');
  writeSync(fd, 'x');
  closeSync(fd);
}
