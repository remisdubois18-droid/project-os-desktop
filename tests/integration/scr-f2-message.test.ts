/** SCR-F2 (UC-30, UC-32) : le refus de clôture pour présences non qualifiées n'a pas de raison identique au message. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('refus de clôture : message affiché une seule fois (E3-1)', () => {
  it('le message nomme les participants et aucune raison ne le répète', async () => {
    const projectId = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' }).then((p) => p.id);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Ana', attendance: 'unknown' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Bob', attendance: 'unknown' });
    const refused = await app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' }).then(() => null, (e) => e);
    expect(refused).toMatchObject({ code: 'TRANSITION_BLOCKED', message: expect.stringContaining('Ana') });
    expect(refused.message).toContain('Bob');
    const reasons = (refused.details as { reasons: string[] }).reasons;
    expect(reasons).not.toContain(refused.message);
    expect(reasons.filter((r) => r === refused.message)).toHaveLength(0);
  });
});
