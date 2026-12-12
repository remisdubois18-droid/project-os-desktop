/**
 * uc08-ACCEPT — accepter une proposition de réunion (UC-08), garde du mode individuel : l'acceptation est inchangée.
 * (Les essais des droits par compte, de la relecture hostile et du rejeu à deux postes ont été retirés avec le mode
 * équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

function makeApp(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

describe('uc08-ACCEPT : mode individuel', () => {
  it('garde : mode individuel — acceptation inchangée', async () => {
    env = testEnv();
    const a = makeApp('Seul');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'Seul'), name: 'Seul' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const copil = (await a.call('meetings.schedule', { projectId: alpha, title: 'Copil', date: '2026-10-10' })).meeting;
    const p = await a.call('meetings.createProposal', { meetingId: copil.id, targetTypeKey: 'action', title: 'Action' });
    expect((await a.call('meetings.acceptProposal', { id: p.proposal.id })).proposal.status).toBe('accepted');
  }, 60_000);
});
