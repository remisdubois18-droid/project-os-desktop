/**
 * Garde par compte attendu (U-16 (a), retenue par K pour L3 ; constat de la revue du 2026-10-14, zone 3) : l'écran
 * transmet hors des paramètres le compte sous lequel il a lu ses droits ; un compte courant différent est refusé
 * avant toute décision (`CONFLICT`, `account_changed`), sans inscription au Journal. Rejeu et absence du champ :
 * comportement inchangé.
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
  const other = await app.call('access.createAccount', { name: 'Compte B fictif' });
  return { app, owner, other };
}

const denialsCount = async (app: Awaited<ReturnType<typeof setup>>['app']) =>
  (await app.call('history.list', { limit: 500 })).filter((e) => e.action === 'access.denied').length;

describe('garde par compte attendu (U-16 (a))', () => {
  it('compte attendu identique au compte courant : appel accepté', async () => {
    const { app, owner } = await setup();
    const r = await app.invoke('projects.create', { name: 'Projet fictif', methodKey: 'builtin.simple' }, { expectedAccountId: owner.id });
    expect(r.ok).toBe(true);
  });

  it('compte changé depuis la lecture des droits : refus CONFLICT account_changed, rien écrit ni tracé', async () => {
    const { app, owner, other } = await setup();
    const before = await denialsCount(app);
    const projectsBefore = (await app.call('projects.list')).length;
    // L'écran a lu ses droits sous B, puis le compte du poste est redevenu le propriétaire.
    const r = await app.invoke('projects.create', { name: 'Ne doit pas exister', methodKey: 'builtin.simple' }, { expectedAccountId: other.id });
    expect(r).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { reason: 'account_changed' } } });
    expect(r.ok ? '' : r.error.message).toContain('rechargez l’écran');
    expect((await app.call('projects.list')).length).toBe(projectsBefore);
    expect(await denialsCount(app)).toBe(before);
    expect(owner.id).not.toBe(other.id);
  });

  it('mode équipe sans compte choisi : null attendu accepté, un identifiant attendu refusé', async () => {
    const { app, owner } = await setup();
    await app.call('access.leaveAccount');
    const status = await app.call('access.status');
    expect(status.currentAccount).toBeNull();
    const refused = await app.invoke('projects.list', undefined, { expectedAccountId: owner.id });
    expect(refused).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { reason: 'account_changed' } } });
    const asNull = await app.invoke('access.status', undefined, { expectedAccountId: owner.id });
    expect(asNull.ok).toBe(true); // relire le statut reste toujours possible
  });

  it('changer de compte ou relire le statut n’est jamais bloqué par un compte attendu périmé', async () => {
    const { app, owner, other } = await setup();
    const sel = await app.invoke('access.selectAccount', { accountId: other.id }, { expectedAccountId: 'compte-perime' });
    expect(sel.ok).toBe(true);
    const status = await app.invoke('access.status', undefined, { expectedAccountId: owner.id });
    expect(status.ok).toBe(true);
  });

  it('sans compte attendu (mode individuel, appel ancien) : aucun contrôle nouveau', async () => {
    const { app, other } = await setup();
    await app.call('access.selectAccount', { accountId: other.id });
    const r = await app.invoke('access.status');
    expect(r.ok).toBe(true);
  });
});
