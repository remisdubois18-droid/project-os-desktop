/**
 * D-1031 : une pièce jointe retirée d'un élément ou d'une réunion va dans la corbeille de ce poste, avec son contenu ; elle se restaure par la
 * méthode de son module, ou s'efface pour de bon (base, Journal, magasin). Rien n'est gardé pour une pièce recopiée ailleurs ou refusée.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { WorkspaceContentStore } from '../../src/backend/content-store/store';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { contentUse } from '../../src/backend/workspace/stored-contents';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fichierGarde } from '../helpers/magasin';

const PW = 'essai-chiffrement';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

let e: TestEnv;
let app: BackendApp;
let dir: string;
let projectId: string;
let itemId: string;
const db = () => app.requireSession().db;
const trash = () => app.call('trash.list', { projectId });
const source = (name: string, content: string) => {
  mkdirSync(join(e.root, 'sources'), { recursive: true });
  const path = join(e.root, 'sources', name);
  writeFileSync(path, content);
  return path;
};
const addCard = async (name: string, content: string) => (await app.call('cardfile.add', { itemId, sourcePath: source(name, content) })).files.find((f) => f.fileName === name)!;

beforeEach(async () => {
  e = testEnv();
  app = e.makeApp();
  dir = join(e.workspacesDir, 'corbeille');
  await app.call('workspace.create', { directory: dir, name: 'Corbeille', password: PW });
  projectId = (await app.call('projects.create', { name: 'Salle', methodKey: 'builtin.simple' })).id;
  itemId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Câbler' })).id;
});
afterEach(() => e.cleanup());

describe('pièce jointe retirée d’un élément', () => {
  it('reste dans la corbeille après une réouverture, se restaure à l’identique, et la recherche ne la montre plus', async () => {
    const piece = await addCard('plan.txt', 'Plan de câblage unique');
    await app.call('cardfile.remove', { id: piece.id });
    expect((await app.call('cardfile.list', { itemId })).files).toEqual([]);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir, password: PW });
    expect(await trash()).toEqual([expect.objectContaining({ kind: 'file', id: piece.id, title: 'plan.txt', typeLabel: expect.stringMatching(/^Pièce jointe de .+ Câbler$/), deletedBy: 'Testeur' })]);
    await app.call('trash.restore', { kind: 'file', id: piece.id });
    const [back] = (await app.call('cardfile.list', { itemId })).files;
    expect(back).toMatchObject({ fileName: 'plan.txt', state: 'available' });
    expect(back!.id).not.toBe(piece.id);
    expect(readFileSync(back!.absolutePath!, 'utf8')).toBe('Plan de câblage unique');
    expect(await trash()).toEqual([]);
    await expect(app.call('trash.restore', { kind: 'file', id: piece.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('supprimée définitivement : ni nom dans la base ou le Journal, ni contenu dans le magasin ; un contenu encore joint ailleurs reste', async () => {
    const piece = await addCard('zorglub.txt', 'Contenu à effacer');
    const shared = await addCard('commun.txt', 'Contenu commun');
    await addCard('jumeau.txt', 'Contenu commun');
    await app.call('cardfile.remove', { id: piece.id });
    await app.call('cardfile.remove', { id: shared.id });
    expect(contentUse(db(), sha('Contenu à effacer'))).toBe('cited');
    const done = await app.call('trash.purge', { projectId, targets: [{ kind: 'file', id: piece.id }, { kind: 'file', id: shared.id }] });
    expect(done).toMatchObject({ purged: [{ kind: 'file', count: 2 }], filesLeft: [] });
    expect(contentUse(db(), sha('Contenu à effacer'))).toBe('free');
    expect(contentUse(db(), sha('Contenu commun'))).toBe('cited');
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE instr(COALESCE(data, ''), 'zorglub') > 0")!.n).toBe(0);
    expect((await app.call('cardfile.list', { itemId })).files).toMatchObject([{ fileName: 'jumeau.txt', state: 'available' }]);
  });

  it('élément à la corbeille : la restauration le dit et ne change rien ; élément effacé pour de bon : sa pièce retirée part avec lui', async () => {
    const piece = await addCard('plan.txt', 'Plan du local');
    await app.call('cardfile.remove', { id: piece.id });
    await app.call('items.delete', { id: itemId, rev: (await app.call('items.get', { id: itemId })).rev });
    await expect(app.call('trash.restore', { kind: 'file', id: piece.id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect((await trash()).map((t) => t.kind).sort()).toEqual(['file', 'item']);
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: itemId }] });
    expect(await trash()).toEqual([]);
    expect(contentUse(db(), sha('Plan du local'))).toBe('free');
  });

  it('projet effacé pour de bon : plus rien ne reste', async () => {
    const piece = await addCard('plan.txt', 'Plan du projet');
    await app.call('cardfile.remove', { id: piece.id });
    await app.call('projects.delete', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev });
    await app.call('trash.purgeProject', { projectId, confirmName: 'Salle' });
    expect(db().all('SELECT * FROM trash_files')).toEqual([]);
    expect(contentUse(db(), sha('Plan du projet'))).toBe('free');
  });

  it('pièce recopiée ailleurs puis retirée (`unchanged`) : pas de corbeille', async () => {
    const piece = await addCard('plan.txt', 'Plan recopié');
    await app.call('cardfile.remove', { id: piece.id, unchanged: true });
    expect(await trash()).toEqual([]);
  });

  it('contenu absent du magasin : repris du fichier de la pièce s’il est intact ; sinon la pièce part sans corbeille', async () => {
    const whole = await addCard('intact.txt', 'Fichier intact');
    const broken = await addCard('change.txt', 'Fichier changé');
    const kept = (text: string) => rmSync(fichierGarde(app.requireSession(), sha(text)));
    kept('Fichier intact');
    kept('Fichier changé');
    writeFileSync(broken.absolutePath!, 'Autre contenu !');
    await app.call('cardfile.remove', { id: whole.id });
    await app.call('cardfile.remove', { id: broken.id });
    expect((await trash()).map((t) => t.title)).toEqual(['intact.txt']);
    expect(contentUse(db(), sha('Autre contenu !'))).toBe('free');
    await app.call('trash.restore', { kind: 'file', id: whole.id });
    expect((await app.call('cardfile.list', { itemId })).files).toMatchObject([{ fileName: 'intact.txt', state: 'available' }]);
  });

  it('contenu absent du magasin, fichier intact, copie refusée par le disque : le retrait est refusé et la pièce reste', async () => {
    const piece = await addCard('seule.txt', 'Dernière copie');
    rmSync(fichierGarde(app.requireSession(), sha('Dernière copie')));
    const refused = vi.spyOn(WorkspaceContentStore.prototype, 'take').mockRejectedValueOnce(new PosError('VALIDATION', 'Dépôt refusé par le système.'));
    await expect(app.call('cardfile.remove', { id: piece.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    refused.mockRestore();
    expect(readFileSync(piece.absolutePath!, 'utf8')).toBe('Dernière copie');
    await app.call('cardfile.remove', { id: piece.id });
    expect((await trash()).map((t) => t.title)).toEqual(['seule.txt']);
  });

  it('contenu abîmé dans le magasin : repris du fichier intact avant qu’il parte ; un autre contenu ne reste pas sur le disque', async () => {
    const piece = await addCard('plan.txt', 'Fichier encore bon');
    const kept = fichierGarde(app.requireSession(), sha('Fichier encore bon'));
    const bytes = readFileSync(kept);
    bytes[bytes.length - 3]! ^= 1;
    rmSync(kept);
    writeFileSync(kept, bytes);
    await app.call('cardfile.remove', { id: piece.id });
    await app.call('trash.restore', { kind: 'file', id: piece.id });
    expect((await app.call('cardfile.list', { itemId })).files).toMatchObject([{ fileName: 'plan.txt', state: 'available' }]);

    const other = await addCard('autre.txt', 'Contenu voulu');
    rmSync(fichierGarde(app.requireSession(), sha('Contenu voulu')));
    writeFileSync(other.absolutePath!, 'Contenu faux!');
    await app.call('cardfile.remove', { id: other.id });
    expect(keptContentsOf(db())!.find(sha('Contenu faux!'))).toBeNull();
  });

  it('deux restaurations à la fois : une seule pièce', async () => {
    const piece = await addCard('plan.txt', 'Une fois');
    await app.call('cardfile.remove', { id: piece.id });
    const done = await Promise.allSettled([1, 2].map(() => app.call('trash.restore', { kind: 'file', id: piece.id })));
    expect(done.map((d) => d.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await app.call('cardfile.list', { itemId })).files).toHaveLength(1);
  });

  it('fichier en clair resté au retrait : parti avec l’élément effacé, ou à la restauration', async () => {
    const [a, b] = [await addCard('a.txt', 'Reste A'), await addCard('b.txt', 'Reste B')];
    for (const p of [a, b]) {
      await app.call('cardfile.remove', { id: p.id });
      mkdirSync(join(p.absolutePath!, '..'), { recursive: true });
      writeFileSync(p.absolutePath!, 'retenu');
    }
    await app.call('trash.restore', { kind: 'file', id: a.id });
    expect(existsSync(a.absolutePath!)).toBe(false);
    await app.call('items.delete', { id: itemId, rev: db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', itemId)!.rev });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: itemId }] });
    expect(existsSync(b.absolutePath!)).toBe(false);
  });

  it('retirée, restaurée, retirée, effacée : son nom quitte le Journal ; celui d’une pièce homonyme encore jointe reste', async () => {
    const piece = await addCard('zorglub.txt', 'Un');
    await app.call('cardfile.remove', { id: piece.id });
    await app.call('trash.restore', { kind: 'file', id: piece.id });
    await app.call('cardfile.remove', { id: (await app.call('cardfile.list', { itemId })).files[0]!.id });
    await app.call('trash.empty', { projectId });
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE instr(COALESCE(data, ''), 'zorglub') > 0")!.n).toBe(0);
    const first = await addCard('jumeau.txt', 'Un');
    await addCard('jumeau.txt', 'Deux');
    await app.call('cardfile.remove', { id: first.id });
    await app.call('trash.empty', { projectId });
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE instr(COALESCE(data, ''), 'jumeau') > 0")!.n).toBe(1);
  });

  it('la sauvegarde emporte la corbeille : la pièce se restaure dans l’espace restauré', async () => {
    const piece = await addCard('plan.txt', 'Plan sauvegardé');
    await app.call('cardfile.remove', { id: piece.id });
    const saved = await app.call('backup.create', { destination: join(e.root, 'a.posbackup'), password: PW });
    await app.call('workspace.close');
    const directory = join(e.workspacesDir, 'restaure');
    await app.call('backup.restore', { path: saved.path, directory, password: PW });
    await app.call('workspace.open', { directory });
    await app.call('trash.restore', { kind: 'file', id: piece.id });
    const [back] = (await app.call('cardfile.list', { itemId })).files;
    expect(readFileSync(back!.absolutePath!, 'utf8')).toBe('Plan sauvegardé');
  });
});

describe('pièce jointe retirée d’une réunion', () => {
  it('se restaure dans la réunion ; refusée par l’application (`unwanted`), elle ne passe pas par la corbeille', async () => {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
    const a = await app.call('meetings.addAttachment', { meetingId, sourcePath: source('ordre.txt', 'Ordre du jour') });
    await app.call('meetings.removeAttachment', { id: a.id });
    expect(await trash()).toMatchObject([{ kind: 'file', id: a.id, title: 'ordre.txt' }]);
    await app.call('trash.restore', { kind: 'file', id: a.id });
    const [back] = (await app.call('meetings.get', { meetingId })).attachments;
    expect(back).toMatchObject({ fileName: 'ordre.txt', file: { state: 'available' } });
    await app.call('meetings.removeAttachment', { id: back!.id, unwanted: true });
    expect(await trash()).toEqual([]);
    expect((await app.call('meetings.get', { meetingId })).attachments).toEqual([]);
  });
});
