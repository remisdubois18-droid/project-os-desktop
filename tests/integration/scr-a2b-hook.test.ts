/**
 * SCR-A2b (UC-30, UC-32) : crochet « après transition » — le brouillon du compte rendu se génère à la clôture, dans
 * la transaction de `items.transition`, sans doublon, sans jamais bloquer la clôture.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MeetingService } from '../../src/backend/modules/meetings/service';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

const draftCount = (x: BackendApp, meetingId: string) =>
  x.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)!.n;
const closeIt = async (x: BackendApp, id: string) => x.call('items.transition', { id, rev: (await x.call('items.get', { id })).rev, to: 'tenue' });

async function single() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' })).meeting.id;
  return { app, projectId, meetingId };
}

describe('SCR-A2b : brouillon à la clôture', () => {
  it('[1] clôture → brouillon présent sans ouvrir l’écran, tracé dans l’historique', async () => {
    const { app, meetingId } = await single();
    expect(draftCount(app, meetingId)).toBe(0);
    await expect(closeIt(app, meetingId)).resolves.toMatchObject({ state: 'tenue' });
    expect(draftCount(app, meetingId)).toBe(1);
    expect((await app.call('meetings.get', { meetingId })).minutesDraft).not.toBeNull();
    expect(app.requireSession().db.get('SELECT 1 AS x FROM events WHERE action = ? AND entity_id = ?', 'meetings.minutes_generated', meetingId)).toBeTruthy();
  });

  it('[3] génération en échec → la clôture réussit, l’échec est dit en français, « Générer » relance', async () => {
    const { app, meetingId } = await single();
    const spy = vi.spyOn(MeetingService.prototype, 'generateMinutes').mockImplementationOnce(() => {
      throw new Error('panne simulée');
    });
    await expect(closeIt(app, meetingId)).resolves.toMatchObject({ state: 'tenue' });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(draftCount(app, meetingId)).toBe(0);
    const ev = app.requireSession().db.get<{ data: string }>('SELECT data FROM events WHERE action = ? AND entity_id = ?', 'meetings.minutes_generation_failed', meetingId);
    expect(ev?.data).toContain('n’a pas pu être généré');
    await app.call('meetings.generateMinutes', { meetingId });
    expect(draftCount(app, meetingId)).toBe(1);
  });

  it('[4] version publiée existante → pas de brouillon automatique', async () => {
    const { app, meetingId } = await single();
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    app.requireSession().db.run('DELETE FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    expect((await app.call('meetings.get', { meetingId })).minutesVersions).toHaveLength(1);
    await closeIt(app, meetingId);
    expect(draftCount(app, meetingId)).toBe(0);
  });

  it('autre transition (hors catégorie « terminé ») et autre type d’objet : aucun brouillon', async () => {
    const { app, projectId, meetingId } = await single();
    await app.call('items.transition', { id: meetingId, rev: (await app.call('items.get', { id: meetingId })).rev, to: 'annulee' });
    expect(draftCount(app, meetingId)).toBe(0);
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'A' });
    await expect(app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours' })).resolves.toBeTruthy();
  });
});
