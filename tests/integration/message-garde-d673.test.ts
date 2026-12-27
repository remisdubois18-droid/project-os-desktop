/** D-673 : le texte d'un modèle de message est gardé pendant l'écriture, rendu à son auteur, et ne survit pas au modèle. */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeAll(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterAll(() => env.cleanup());

describe('brouillon d’un modèle de message', () => {
  it('gardé, retrouvé après un arrêt, puis supprimé ; archivé : il n’est plus proposé ni gardé', async () => {
    const t = await app.call('communications.createTemplate', { title: 'Relance', subject: 'Rappel', body: 'Bonjour' });
    const content = JSON.stringify({ title: 'Relance', subject: 'Rappel', body: 'Bonjour à tous' });
    const kept = await app.call('ui.keepDraft', { kind: 'message', subjectId: t.id, baseVersion: t.rev, content, open: true });
    const waiting = await app.call('ui.waitingDrafts', {});
    expect(waiting).toMatchObject([{ id: kept.id, kind: 'message', subjectId: t.id, projectId: null, ref: 'Message', title: 'Relance', interrupted: true }]);
    expect((await app.call('ui.readDraft', { id: kept.id })).content).toBe(content);
    await app.call('communications.archiveTemplate', { id: t.id, archived: true });
    expect(await app.call('ui.waitingDrafts', {})).toEqual([]);
    await expect(app.call('ui.keepDraft', { kind: 'message', subjectId: t.id, baseVersion: t.rev, content, open: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('communications.archiveTemplate', { id: t.id, archived: false });
    await app.call('ui.discardDraft', { id: kept.id });
    expect(await app.call('ui.waitingDrafts', { of: { kind: 'message', subjectId: t.id } })).toEqual([]);
  });
});
