/**
 * Chantier SEC, correctif E — `portfolio.overview` : le résumé de la dernière activité d'un projet
 * (`rows[].lastActivity.summary`). Non-régression du mode individuel : résumés d'un objet et d'un lien du même projet
 * inchangés. (Les essais des comptes qui ne lisent pas tout ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const today = '2026-10-20';

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

const summaryOf = async (app: BackendApp, projectId: string) => (await app.call('portfolio.overview', { today })).rows.find((r) => r.projectId === projectId)!.lastActivity?.summary;

describe('SEC E — non-régressions : synthèse inchangée pour qui lit tout', () => {
  it('mode individuel : résumés d’un objet et d’un lien du même projet inchangés', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action A' });
    expect(await summaryOf(app, alpha.id)).toBe(`Création : ${a.ref} « Action A »`);
    const b = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action B' });
    await app.call('links.create', { projectId: alpha.id, fromId: a.id, toId: b.id, kind: 'depends_on' });
    expect(await summaryOf(app, alpha.id)).toBe(`Création d’un lien : ${a.ref} « Action A » dépend de ${b.ref} « Action B »`);
  }, 60_000);
});
