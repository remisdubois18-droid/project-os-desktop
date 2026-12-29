/**
 * documents-2 et coupures-5 (relecture d'ensemble de la version 2) : le texte en cours d'un document est gardé dans la base chiffrée du
 * poste, se relit après un arrêt, n'est rendu qu'à la personne qui l'a écrit, et part avec le document ou le projet.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { uiModule } from '../../src/backend/modules/ui';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'essai-chiffrement';
const TEXTE = 'Paragraphe jamais enregistré 7K2Q';

describe('brouillon gardé pendant l’écriture', () => {
  let e: TestEnv;
  let app: BackendApp;
  let directory: string;
  let projectId: string;
  let documentId: string;
  const subject = () => ({ kind: 'document' as const, subjectId: documentId });
  const keep = (extra: { id?: string; content?: string; open?: boolean } = {}) => app.call('ui.keepDraft', { ...subject(), baseVersion: 1, content: TEXTE, open: true, ...extra });

  beforeEach(async () => {
    e = testEnv();
    app = e.makeApp();
    directory = join(e.workspacesDir, 'brouillon');
    await app.call('workspace.create', { directory, name: 'Brouillon', password: PW });
    projectId = (await app.call('projects.create', { name: 'Salle', methodKey: 'builtin.simple' })).id;
    documentId = (await app.call('documents.createPage', { projectId, typeKey: 'document', title: 'Note' })).item.id;
  });
  afterEach(() => e.cleanup());

  it('se relit après une réouverture, puis se supprime ; le Journal n’en dit rien', async () => {
    const events = app.currentSession!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const { id } = await keep();
    expect((await keep({ id, content: `${TEXTE} suite` })).id).toBe(id);
    expect(app.currentSession!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(events);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory, password: PW });
    expect(await app.call('ui.waitingDrafts', {})).toMatchObject([{ id, ...subject(), projectId, title: 'Note', baseVersion: 1, interrupted: true }]);
    expect(JSON.stringify(await app.call('ui.waitingDrafts', {}))).not.toContain(TEXTE);
    expect(await app.call('ui.readDraft', { id })).toEqual({ id, ...subject(), baseVersion: 1, content: `${TEXTE} suite` });
    await app.call('ui.discardDraft', { id });
    expect(await app.call('ui.waitingDrafts', { of: subject() })).toEqual([]);
    await expect(app.call('ui.readDraft', { id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('écran quitté sans enregistrer : proposé dans le document seulement ; cinq copies au plus', async () => {
    await keep({ open: false });
    expect(await app.call('ui.waitingDrafts', {})).toEqual([]);
    expect(await app.call('ui.waitingDrafts', { of: subject() })).toMatchObject([{ interrupted: false }]);
    let last = '';
    for (let i = 0; i < 6; i++) last = (await keep({ content: `texte ${i}` })).id;
    const left = await app.call('ui.waitingDrafts', { of: subject() });
    expect(left).toHaveLength(5);
    expect(left[0]!.id).toBe(last);
  });

  it('une autre personne ne le voit, ne le lit, ne l’écrase et ne l’efface pas', async () => {
    const { id } = await keep();
    app.currentSession!.db.run('UPDATE ui_drafts SET kept_by = ?', 'autre-personne');
    expect(await app.call('ui.waitingDrafts', { of: subject() })).toEqual([]);
    await expect(app.call('ui.readDraft', { id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(keep({ id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('ui.discardDraft', { id });
    expect(app.currentSession!.db.all('SELECT id FROM ui_drafts')).toHaveLength(1);
  });

  it('un brouillon de méthode se garde ; une version publiée est refusée', async () => {
    const builtin = (await app.call('methods.list')).find((m) => m.key === 'builtin.simple')!;
    const draft = await app.call('methods.createDraft', { key: 'maison.simple', name: 'Maison', version: '1.0.0', from: { key: builtin.key, version: builtin.version } } as never);
    const of = { kind: 'method' as const, subjectId: `${draft.key}@${draft.version}` };
    const { id } = await app.call('ui.keepDraft', { ...of, baseVersion: 0, content: '{}', open: true });
    expect(await app.call('ui.waitingDrafts', { of })).toMatchObject([{ id, projectId: null, title: 'Maison', ref: draft.version }]);
    await expect(app.call('ui.keepDraft', { kind: 'method', subjectId: `${builtin.key}@${builtin.version}`, baseVersion: 0, content: '{}', open: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('un commentaire commencé se garde à part du texte du document (D-1030) ; élément supprimé : refusé', async () => {
    const comment = { kind: 'comment' as const, subjectId: documentId };
    const task = await app.call('items.create', { projectId, typeKey: 'action', title: 'Câbler' });
    const { id } = await app.call('ui.keepDraft', { ...comment, baseVersion: 0, content: '{"text":"À vérifier"}', open: true });
    // Les copies du document ne chassent pas celle du commentaire.
    for (let i = 0; i < 6; i++) await keep({ content: `texte ${i}` });
    expect(await app.call('ui.waitingDrafts', { of: comment })).toMatchObject([{ id, kind: 'comment', projectId, title: 'Note', interrupted: true }]);
    expect(await app.call('ui.waitingDrafts', { of: subject() })).toHaveLength(5);
    await app.call('ui.keepDraft', { kind: 'comment', subjectId: task.id, baseVersion: 0, content: '{}', open: true });
    expect(await app.call('ui.waitingDrafts', {})).toContainEqual(expect.objectContaining({ kind: 'comment', title: 'Câbler', ref: task.ref }));
    await app.call('items.delete', { id: task.id, rev: task.rev });
    await expect(app.call('ui.keepDraft', { kind: 'comment', subjectId: task.id, baseVersion: 0, content: '{}', open: true })).rejects.toThrow('Cet élément a été supprimé.');
  });

  it('document supprimé : refusé, puis rien ne reste après son effacement définitif', async () => {
    await keep();
    const rev = (await app.call('items.get', { id: documentId })).rev;
    await app.call('items.delete', { id: documentId, rev });
    await expect(keep()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await app.call('ui.waitingDrafts', {})).toEqual([]);
    expect(app.currentSession!.db.all('SELECT id FROM ui_drafts')).toHaveLength(1);
    uiModule.purgeItemData!(app.currentSession!, { itemIds: [documentId] } as never);
    expect(app.currentSession!.db.all('SELECT id FROM ui_drafts')).toHaveLength(0);
  });

  it('projet clos : refusé ; effacement du projet : plus rien ne reste', async () => {
    await keep();
    app.currentSession!.db.run("UPDATE projects SET status = 'closed' WHERE id = ?", projectId);
    await expect(keep()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    uiModule.purgeProjectData!(app.currentSession!, projectId);
    expect(app.currentSession!.db.all('SELECT id FROM ui_drafts')).toHaveLength(0);
  });
});
