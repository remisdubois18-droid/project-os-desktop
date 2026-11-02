/**
 * CORR-COURSE-COMPTE (D-116) : une demande préparée pour un compte, arrivée après un changement de compte, est refusée
 * sans rien lire ni écrire et sans inscription au Journal ; un vrai refus (compte courant sans droit, compte attendu
 * juste) reste inscrit. La garde du noyau (U-16 (a)) est inchangée : l'essai la fige.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Testeur',
    modules: [...BACKEND_MODULES],
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const project = await app.call('projects.create', { name: 'Projet fictif', methodKey: 'builtin.simple' });
  const limited = await app.call('access.createAccount', { name: 'Compte sans rôle fictif' });
  return { app, owner, limited, projectId: (project as { id?: string; project?: { id: string } }).id ?? (project as { project: { id: string } }).project.id };
}

type Setup = Awaited<ReturnType<typeof setup>>;
/** Refus inscrits, lus par le propriétaire (un compte sans rôle ne lit pas l'historique) puis retour au compte d'essai. */
async function denials(app: Setup['app'], owner: Setup['owner'], back: Setup['limited']): Promise<number> {
  await app.call('access.selectAccount', { accountId: owner.id });
  const n = (await app.call('history.list', { limit: 500 })).filter((e) => e.action === 'access.denied').length;
  await app.call('access.selectAccount', { accountId: back.id });
  return n;
}

describe('CORR-COURSE-COMPTE : compte attendu périmé et Journal', () => {
  it('lecture préparée sous le propriétaire, arrivée sous un autre compte : refus account_changed, rien lu, rien inscrit', async () => {
    const { app, owner, limited, projectId } = await setup();
    await app.call('access.selectAccount', { accountId: limited.id });
    const before = await denials(app, owner, limited);
    const r = await app.invoke('board.get', { projectId, viewKey: 'kanban' }, { expectedAccountId: owner.id });
    expect(r).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { reason: 'account_changed' } } });
    expect(r.ok ? 'données rendues' : (r.error.details as { reason?: string }).reason).toBe('account_changed');
    expect(await denials(app, owner, limited)).toBe(before);
  });

  it('vrai refus (compte courant sans droit, compte attendu juste) : reste inscrit au Journal', async () => {
    const { app, owner, limited, projectId } = await setup();
    await app.call('access.selectAccount', { accountId: limited.id });
    const before = await denials(app, owner, limited);
    const r = await app.invoke('board.get', { projectId, viewKey: 'kanban' }, { expectedAccountId: limited.id });
    expect(r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(await denials(app, owner, limited)).toBe(before + 1);
  });

  it('même vrai refus sans compte attendu (appel ancien) : reste inscrit', async () => {
    const { app, owner, limited, projectId } = await setup();
    await app.call('access.selectAccount', { accountId: limited.id });
    const before = await denials(app, owner, limited);
    const r = await app.invoke('board.get', { projectId, viewKey: 'kanban' });
    expect(r.ok).toBe(false);
    expect(await denials(app, owner, limited)).toBe(before + 1);
  });
});
