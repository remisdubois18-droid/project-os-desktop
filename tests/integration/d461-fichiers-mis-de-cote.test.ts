/**
 * D-461 (suite de D-420) — dossier `fichiers-mis-de-cote/` de l'espace, sur le backend réel :
 * - contenu (nombre, taille) : `null` quand il est absent, vide, ou remplacé par un lien ;
 * - vidage à la demande : seuls les fichiers et dossiers ordinaires sous ce dossier sont supprimés ; un lien piégé vers l'extérieur
 *   (fichier, dossier) n'est jamais suivi, la cible reste intacte et le lien est laissé ; un dossier remplacé par un lien : rien ;
 *   un fichier lié physiquement à une pièce de l'espace : seul le nom mis de côté part ; une ligne au Journal ; refus pendant une
 *   opération de sauvegarde et dans un lot ;
 * - fichier de version resté sans sa ligne au nom de la version suivante : mis de côté tout de suite à l'import de la version
 *   (Journal), jamais s'il est cité (même fichier sous un autre nom) ni si c'est un lien.
 */
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SET_ASIDE_DIR } from '../../src/backend/workspace/orphan-files';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Fichiers en clair sur le disque, comme ceux d'avant D-500 : ce sont leurs protections qui sont essayées ici. */
vi.mock('../../src/backend/workspace/document-contents', async (original) => ({ ...(await original<typeof import('../../src/backend/workspace/document-contents')>()), storesDocuments: () => false }));

let env: TestEnv;
let app: BackendApp;
let directory: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  directory = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory, name: 'Témoin D-461' });
});
afterEach(() => env.cleanup());

function tree(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, name.name);
      if (name.isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

const aside = (...parts: string[]) => join(directory, SET_ASIDE_DIR, ...parts);
const journal = async (action: string) => (await app.call('history.list', {})).filter((e) => e.action === action);

describe('D-461 : vider les fichiers mis de côté', () => {
  it('rien quand le dossier est absent ou vide ; nombre et taille ; vidage complet, dossier retiré, une ligne au Journal', async () => {
    expect(await app.call('backup.setAsideFiles')).toBeNull();
    mkdirSync(aside('20261201-080000'), { recursive: true });
    expect(await app.call('backup.setAsideFiles')).toBeNull();
    // Rien à supprimer : aucune ligne au Journal.
    expect(await app.call('backup.emptySetAside')).toEqual({ removed: 0, bytes: 0, left: 0 });
    expect(await journal('set_aside_emptied')).toHaveLength(0);

    mkdirSync(aside('20261201-080000', 'files', 'documents', 'x', 'versions'), { recursive: true });
    writeFileSync(aside('20261201-080000', 'files', 'documents', 'x', 'versions', 'v2-a.docx'), 'a'.repeat(1000));
    mkdirSync(aside('20261202-090000', 'files', 'cards'), { recursive: true });
    writeFileSync(aside('20261202-090000', 'files', 'cards', 'piece.txt'), 'b'.repeat(500));
    // Fichier protégé en écriture (une version l'est toujours) : supprimé aussi.
    writeFileSync(aside('20261202-090000', 'lecture-seule.docx'), 'c'.repeat(24), { mode: 0o444 });
    expect(await app.call('backup.setAsideFiles')).toEqual({ files: 3, bytes: 1524 });

    const r = await app.call('backup.emptySetAside');
    expect(r).toEqual({ removed: 3, bytes: 1524, left: 0 });
    expect(existsSync(aside())).toBe(false);
    expect(await app.call('backup.setAsideFiles')).toBeNull();
    const lines = await journal('set_aside_emptied');
    expect(lines).toHaveLength(1);
    expect(lines[0]!.data).toMatchObject({ count: 3, bytes: 1524, left: 0 });
    expect(String((lines[0]!.data as { summary: string }).summary)).toBe('3 fichiers mis de côté (1,5 Ko) ont été supprimés définitivement à la demande de la personne.');
    // Le reste de l'espace est intact : la base s'ouvre, l'espace se rouvre.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
  });

  it('lien symbolique piégé vers l’extérieur (fichier, dossier) : jamais suivi, cible intacte, lien laissé ; le reste est vidé', async () => {
    const outside = join(env.root, 'dehors');
    mkdirSync(join(outside, 'sous'), { recursive: true });
    writeFileSync(join(outside, 'precieux.txt'), 'à garder');
    writeFileSync(join(outside, 'sous', 'aussi.txt'), 'à garder aussi');
    mkdirSync(aside('20261201-080000', 'files'), { recursive: true });
    writeFileSync(aside('20261201-080000', 'files', 'orphelin.txt'), 'orphelin');
    symlinkSync(outside, aside('20261201-080000', 'files', 'lien-dossier'), 'dir');
    symlinkSync(join(outside, 'precieux.txt'), aside('20261201-080000', 'lien-fichier.txt'));
    symlinkSync(outside, aside('lien-racine'), 'dir');
    // Le contenu ne compte que le fichier ordinaire (les liens ne sont pas suivis).
    expect(await app.call('backup.setAsideFiles')).toEqual({ files: 1, bytes: 8 });

    const r = await app.call('backup.emptySetAside');
    expect(r).toEqual({ removed: 1, bytes: 8, left: 3 });
    expect(tree(outside)).toEqual(['precieux.txt', 'sous/aussi.txt']);
    expect(readFileSync(join(outside, 'precieux.txt'), 'utf8')).toBe('à garder');
    expect(existsSync(aside('20261201-080000', 'files', 'orphelin.txt'))).toBe(false);
    // Les liens restent où ils étaient (le dossier qui les porte aussi).
    expect(readdirSync(aside('20261201-080000', 'files'))).toEqual(['lien-dossier']);
    expect(existsSync(aside('lien-racine'))).toBe(true);
    expect(await app.call('backup.setAsideFiles')).toBeNull();
    expect((await journal('set_aside_emptied'))[0]!.data).toMatchObject({ count: 1, left: 3 });
  });

  it('dossier de mise de côté remplacé par un lien vers l’extérieur : rien n’est lu ni supprimé', async () => {
    const outside = join(env.root, 'cible');
    mkdirSync(join(outside, 'files'), { recursive: true });
    writeFileSync(join(outside, 'files', 'a.txt'), 'a');
    symlinkSync(outside, aside(), 'dir');
    expect(await app.call('backup.setAsideFiles')).toBeNull();
    expect(await app.call('backup.emptySetAside')).toEqual({ removed: 0, bytes: 0, left: 0 });
    expect(tree(outside)).toEqual(['files/a.txt']);
  });

  it('fichier mis de côté lié physiquement à une pièce de l’espace : seul le nom mis de côté part, la pièce reste entière', async () => {
    const simple = await app.call('projects.create', { name: 'Cartes', methodKey: 'builtin.simple' });
    const card = await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Carte' });
    writeFileSync(join(env.root, 'piece.txt'), 'pièce jointe');
    await app.call('cardfile.add', { itemId: card.id, sourcePath: join(env.root, 'piece.txt') });
    const cited = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM card_files')!.relative_path;
    mkdirSync(aside('20261201-080000'), { recursive: true });
    linkSync(join(directory, cited), aside('20261201-080000', 'double.txt'));
    expect(await app.call('backup.emptySetAside')).toMatchObject({ removed: 1, left: 0 });
    expect(readFileSync(join(directory, cited), 'utf8')).toBe('pièce jointe');
    expect(await app.call('backup.verifyFiles')).toMatchObject({ problems: 0 });
  });

  it('refusé pendant une sauvegarde en cours et dans un lot ; rien n’est supprimé', async () => {
    mkdirSync(aside('20261201-080000'), { recursive: true });
    writeFileSync(aside('20261201-080000', 'a.txt'), 'a');
    const running = app.call('backup.create', { destination: join(env.root, 's.posbackup'), password: 'Mot-de-passe-solide-1' });
    await expect(app.call('backup.emptySetAside')).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('sauvegarde') });
    await running;
    expect(existsSync(aside('20261201-080000', 'a.txt'))).toBe(true);

    const begun = await app.invoke('batch.begin');
    const id = (begun as { data: { id: string } }).data.id;
    const inBatch = await app.invoke('backup.emptySetAside', {}, { batch: id });
    expect(inBatch).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringContaining('au milieu d’un autre geste') } });
    await app.invoke('batch.abort', { id });
    expect(existsSync(aside('20261201-080000', 'a.txt'))).toBe(true);
    expect(await app.call('backup.emptySetAside')).toMatchObject({ removed: 1 });
  });
});

describe('D-461 : fichier de version resté sans sa ligne', () => {
  async function documentWithLeftover() {
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const project = await app.call('projects.create', { name: 'Projet', methodKey: NOTE_METHOD_KEY });
    const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'cr.docx')), title: 'Compte rendu' });
    const db = app.requireSession().db;
    const v1 = db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!.relative_path;
    const v2 = v1.replace(/\/v1-([^/]+)$/, '/v2-$1');
    return { doc, v1, v2 };
  }

  it('arrêt brutal pendant l’import d’une version : le fichier qui bloque est mis de côté à l’import suivant, Journal', async () => {
    const { doc, v2 } = await documentWithLeftover();
    writeFileSync(join(directory, v2), 'version jamais validée');
    const after = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: writeDocx(join(env.root, 'v2.docx')) });
    expect(after.versions.map((v) => v.version)).toEqual([1, 2]);
    // La nouvelle version occupe son nom ; l'ancien fichier est dans le dossier de mise de côté, intact.
    expect(readFileSync(join(directory, v2)).subarray(0, 2).toString()).toBe('PK');
    const moved = tree(aside());
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatch(new RegExp(`^\\d{8}-\\d{6}/${v2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    expect(readFileSync(aside(...moved[0]!.split('/')), 'utf8')).toBe('version jamais validée');
    const lines = await journal('orphan_files_set_aside');
    expect(lines).toHaveLength(1);
    expect(String((lines[0]!.data as { summary: string }).summary)).toContain('occupait la place de la nouvelle version');
    // Le geste de vidage le voit et le retire.
    expect(await app.call('backup.setAsideFiles')).toEqual({ files: 1, bytes: Buffer.byteLength('version jamais validée') });
  });

  it('version annulée après la mise de côté : le fichier reste mis de côté et la ligne du Journal est gardée', async () => {
    const { doc, v1, v2 } = await documentWithLeftover();
    // Copie de travail modifiée hors de l'application : l'import enregistre d'abord ce relevé en version 2, puis la version 3.
    const working = (await app.call('documents.get', { documentId: doc.item.id })).workingPath!;
    writeFileSync(working, readFileSync(writeDocx(join(env.root, 'modifiee.docx'), undefined, 'Modifiée dans Word')));
    writeFileSync(join(directory, v2), 'version jamais validée');
    // La place de la version 3 est prise par un dossier : l'écriture de la version 3 échoue, toute la transaction est annulée.
    mkdirSync(join(directory, v1.replace(/\/v1-([^/]+)$/, '/v3-$1')));
    await expect(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: writeDocx(join(env.root, 'v3.docx')) })).rejects.toThrow();
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions.map((v) => v.version)).toEqual([1]);
    expect(tree(aside())).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 0));
    const lines = await journal('orphan_files_set_aside');
    expect(lines).toHaveLength(1);
    expect(String((lines[0]!.data as { summary: string }).summary)).toContain('occupait la place de la nouvelle version');
  });

  it('jamais si le fichier est cité (même fichier que la version 1) ni si c’est un lien : l’import garde son refus', async () => {
    const { doc, v1, v2 } = await documentWithLeftover();
    linkSync(join(directory, v1), join(directory, v2));
    await expect(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: writeDocx(join(env.root, 'v2.docx')) })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(aside())).toBe(false);
    expect(statSync(join(directory, v2)).nlink).toBe(2);

    const { unlinkSync } = await import('node:fs');
    unlinkSync(join(directory, v2));
    const outside = join(env.root, 'dehors.docx');
    writeFileSync(outside, 'hors de l’Espace de travail');
    symlinkSync(outside, join(directory, v2));
    await expect(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: writeDocx(join(env.root, 'v2b.docx')) })).rejects.toThrow();
    expect(existsSync(aside())).toBe(false);
    expect(readFileSync(outside, 'utf8')).toBe('hors de l’Espace de travail');
    expect(await journal('orphan_files_set_aside')).toHaveLength(0);
  });
});
