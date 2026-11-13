/**
 * AUD-4 — refus du serveur pour un point d’ordre du jour repris d’un élément (UC-29) : élément d’un autre projet, élément
 * supprimé, la réunion elle-même, élément déjà inscrit. Trou trouvé par mutation : retirer l’un des deux premiers refus laissait
 * tous les essais du domaine verts. Via l’API réelle (SQLite temporaire).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let otherId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  otherId = (await app.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('point d’ordre du jour repris d’un élément', () => {
  it('refuse un élément d’un autre projet, un élément supprimé, la réunion elle-même ; garde le point déjà inscrit une seule fois', async () => {
    const m = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-10' });
    const here = await app.call('items.create', { projectId, typeKey: 'action', title: 'Ici', fields: {} });
    const elsewhere = await app.call('items.create', { projectId: otherId, typeKey: 'action', title: 'Ailleurs', fields: {} });
    const gone = await app.call('items.create', { projectId, typeKey: 'action', title: 'Supprimée', fields: {} });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });

    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: elsewhere.id })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Le point doit porter sur un élément du même projet.',
    });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: gone.id })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Impossible d’inscrire un élément supprimé à l’ordre du jour.',
    });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: m.meeting.id })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Une réunion ne peut pas figurer à son propre ordre du jour.',
    });
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).agenda).toHaveLength(0);

    const point = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: here.id });
    expect(point.title).toBe(`${here.ref} — Ici`);
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: here.id })).rejects.toMatchObject({ code: 'CONFLICT', message: `${here.ref} figure déjà à l’ordre du jour.` });
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).agenda).toHaveLength(1);
  });
});
