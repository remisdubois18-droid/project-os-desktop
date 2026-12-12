/**
 * LIRE (UC-08, UC-36) — modifier un élément demandait de pouvoir le lire ; en mode individuel, aucune décision : la
 * modification est inchangée. (Les essais des comptes qui écrivent sans lire ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('LIRE : mode individuel', () => {
  it('mode individuel : inchangé (aucune décision)', async () => {
    env = testEnv();
    const a: BackendApp = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const it0 = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action', fields: { description: 'SECRET-E1' } });
    expect(await a.call('items.update', { id: it0.id, rev: it0.rev, title: 'Action 2' })).toMatchObject({ title: 'Action 2', fields: { description: 'SECRET-E1' } });
  }, 60_000);
});
