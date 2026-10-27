/** SEC-001 : changer le coffre ne retire pas la protection d'un compte. API réelles et POSVAULT réel. */
import { join } from 'node:path';
import { rmSync, readFileSync, writeFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
/**
 * Chaque création, ouverture ou écriture d'un coffre POSVAULT dérive sa clé en scrypt N = 2^17 depuis la décision 4C du
 * propriétaire (2026-10-15) : ~0,4 s et 128 Mio chacune, contre ~0,1 s avant. Seuls ou en suite, ces essais tiennent
 * en 10 s ; sous la charge de la suite complète, ils ont dépassé 20 s. Délai élargi, comportement inchangé.
 */
const POSVAULT_TIMEOUT = 120_000;

for (const original of ['os', 'posvault'] as const) {
  for (const requireCode of [false, true]) {
    it(`${original}, code exigé=${requireCode} : coffre vide refusé avant/après réouverture, puis reprise par l'original`, async () => {
      env = testEnv();
      const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(original === 'os') });
      const oldPath = join(env.settingsDir, 'original.posvault');
      if (original === 'posvault') vault.create({ path: oldPath, password: 'mot de passe original' });
      const app = env.makeApp({ vault });
      const directory = join(env.workspacesDir, 'equipe');
      await app.call('workspace.create', { directory, name: 'Équipe' });
      const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
      await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-proprietaire' });
      // Retirer l'exigence passe par l'avertissement acquitté, la raison et la preuve du code propre (C1) ; la remettre est libre.
      await app.call('access.setStationPolicy', requireCode ? { requireCode } : { requireCode, acknowledged: true, reason: 'essai : poste partagé', secret: 'code-proprietaire' });
      await app.call('access.leaveAccount');
      if (original === 'posvault') await app.call('vault.forget');
      await app.call('vault.create', { path: join(env.settingsDir, 'vide.posvault'), password: 'mot de passe nouveau' });
      const missing = { code: 'VALIDATION', details: { accountCode: 'missing-verifier' } };
      expect((await app.call('access.status')).selectableAccounts.find((a) => a.id === ownerId)?.hasCode).toBe(true);
      await expect(app.call('access.selectAccount', { accountId: ownerId })).rejects.toMatchObject(missing);
      await expect(app.call('access.setAccountCode', { accountId: ownerId, secret: 'substitution' })).rejects.toMatchObject(missing);
      await expect(app.call('access.clearAccountCode', { accountId: ownerId })).rejects.toMatchObject(missing);
      await expect(app.call('access.createAccount', { name: 'Intrus' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await app.call('workspace.close');
      const reopened = env.makeApp({ vault });
      await reopened.call('workspace.open', { directory });
      await expect(reopened.call('access.selectAccount', { accountId: ownerId, secret: 'code-proprietaire' })).rejects.toMatchObject(missing);
      await reopened.call('vault.forget');
      if (original === 'posvault') {
        await reopened.call('vault.declare', { path: oldPath });
        await reopened.call('vault.unlock', { password: 'mot de passe original' });
      }
      expect((await reopened.call('access.selectAccount', { accountId: ownerId, secret: 'code-proprietaire' })).currentAccount?.id).toBe(ownerId);
      expect((await reopened.call('access.createAccount', { name: 'Compte autorisé' })).name).toBe('Compte autorisé');
    }, POSVAULT_TIMEOUT);
  }
}

describe('reprise des protections', () => {
  it('un choix propriétaire mémorisé ne permet pas d’administrer avec un coffre vide', async () => {
    env = testEnv();
    const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
    const app = env.makeApp({ vault });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'equipe'), name: 'Équipe' });
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-proprietaire' });
    await app.call('vault.create', { password: 'autre coffre vide' });
    await expect(app.call('access.createAccount', { name: 'Intrus' })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    await expect(app.call('access.setAccountCode', { accountId: ownerId, secret: 'substitution' })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    // Quitter ce choix doit rester possible, même si son code a disparu.
    expect((await app.call('access.leaveAccount')).currentAccount).toBeNull();
  });

  it('migration : un code existant est marqué au statut, même sans nouvelle pose', async () => {
    env = testEnv();
    const original = new MemorySecretStore();
    const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: original });
    const app = env.makeApp({ vault });
    const directory = join(env.workspacesDir, 'equipe');
    await app.call('workspace.create', { directory, name: 'Équipe' });
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'ancien-code' });
    // État de l'ancienne version : empreinte présente, aucun marqueur indépendant.
    app.requireSession().db.run("DELETE FROM access_station_settings WHERE key LIKE 'pin_required.%'");
    await app.call('access.status');
    await app.call('access.leaveAccount');
    await app.call('vault.create', { password: 'coffre de remplacement' });
    await expect(app.call('access.selectAccount', { accountId: ownerId })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
  });

  it('migration : bascule API avant le premier statut marque les codes encore présents', async () => {
    env = testEnv();
    const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
    const app = env.makeApp({ vault });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'equipe'), name: 'Équipe' });
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'ancien-code' });
    app.requireSession().db.run("DELETE FROM access_station_settings WHERE key LIKE 'pin_required.%'");
    await app.call('vault.create', { password: 'coffre de remplacement' });
    await expect(app.call('access.createAccount', { name: 'Intrus' })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    expect((await app.call('access.status')).canManage).toBe(false);
  });

  it('autre gestionnaire utilisable : réinitialisation tracée, puis code de nouveau exigé', async () => {
    env = testEnv();
    const original = new MemorySecretStore();
    const app = env.makeApp({ secrets: original });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'equipe'), name: 'Équipe' });
    await app.call('access.enableTeam', { confirm: true });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'ancien-code' });
    original.delete(`access/pin.${bob.id}`);
    // C5 (D-A) : le gestionnaire ne choisit plus le code d'un autre compte — il retire la protection (tracé), invite, et Bob choisit.
    await expect(app.call('access.setAccountCode', { accountId: bob.id, secret: 'code-repris' })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    await app.call('access.clearAccountCode', { accountId: bob.id });
    const inv = (await app.call('access.issueInvitation', { accountId: bob.id })) as { invitation: string };
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-repris' });
    await app.call('access.leaveAccount');
    await expect(app.call('access.selectAccount', { accountId: bob.id })).rejects.toMatchObject({ details: { accountCode: 'required' } });
    expect((await app.call('access.selectAccount', { accountId: bob.id, secret: 'code-repris' })).currentAccount?.id).toBe(bob.id);
  });
});

for (const openBeforeSwitch of [false, true]) {
  it(`migration ancienne POSVAULT verrouillée, espace ouvert=${openBeforeSwitch} : inventaire authentifié avant retrait`, async () => {
    env = testEnv();
    const directory = join(env.workspacesDir, 'ancienne-equipe');
    const original = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(false) });
    original.create({ password: 'mot de passe original' });
    const app = env.makeApp({ vault: original });
    await app.call('workspace.create', { directory, name: 'Ancienne équipe' });
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-ancien' });
    await app.call('access.leaveAccount');
    // Exact état de la version précédente : empreinte seule dans POSVAULT, aucun des deux inventaires.
    app.requireSession().db.run("DELETE FROM access_station_settings WHERE key LIKE 'pin_required.%'");
    app.dispose();
    rmSync(join(env.settingsDir, 'account-code-protections.json'));
    const configBefore = readFileSync(join(env.settingsDir, 'vault.json'), 'utf8');
    const migrated = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(false) });
    const newer = env.makeApp({ vault: migrated });
    if (openBeforeSwitch) await newer.call('workspace.open', { directory });
    await expect(newer.call('vault.forget')).rejects.toMatchObject({ details: { vaultLocked: true } });
    expect(readFileSync(join(env.settingsDir, 'vault.json'), 'utf8')).toBe(configBefore);
    await newer.call('vault.unlock', { password: 'mot de passe original' });
    await newer.call('vault.forget');
    await newer.call('vault.create', { path: join(env.settingsDir, 'nouveau.posvault'), password: 'nouveau mot de passe' });
    if (!openBeforeSwitch) await newer.call('workspace.open', { directory });
    await expect(newer.call('access.selectAccount', { accountId: ownerId })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    await expect(newer.call('access.setAccountCode', { accountId: ownerId, secret: 'nouveau-code' })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
  }, POSVAULT_TIMEOUT);
}

it('migration OS avant ouverture : le registre global conserve la protection de l’ancien espace', async () => {
  env = testEnv();
  const os = new MemorySecretStore();
  const first = new VaultManager({ settingsDir: env.settingsDir, osStore: os });
  const app = env.makeApp({ vault: first });
  const directory = join(env.workspacesDir, 'ancienne-equipe');
  await app.call('workspace.create', { directory, name: 'Ancienne équipe' });
  const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-ancien' });
  await app.call('access.leaveAccount');
  app.requireSession().db.run("DELETE FROM access_station_settings WHERE key LIKE 'pin_required.%'");
  app.dispose();
  rmSync(join(env.settingsDir, 'account-code-protections.json'));
  const newer = env.makeApp({ vault: new VaultManager({ settingsDir: env.settingsDir, osStore: os }) });
  await newer.call('vault.create', { password: 'nouveau mot de passe' });
  await newer.call('workspace.open', { directory });
  await expect(newer.call('access.selectAccount', { accountId: ownerId })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
});

it('un registre global illisible ne se transforme pas en inventaire vide', () => {
  env = testEnv();
  new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
  writeFileSync(join(env.settingsDir, 'account-code-protections.json'), '{');
  expect(() => new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() })).toThrow('registre local des protections');
});

it('un retrait autorisé est reconnu par une copie locale conservant l’ancien marqueur', async () => {
  env = testEnv();
  const os = new MemorySecretStore();
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: os });
  const app = env.makeApp({ vault });
  const directory = join(env.workspacesDir, 'equipe');
  await app.call('workspace.create', { directory, name: 'Équipe' });
  const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-retire' });
  await app.call('access.clearAccountCode', { accountId: ownerId, secret: 'code-retire' });
  // Une autre copie locale de ce même espace conserve le marqueur antérieur au retrait autorisé.
  app.requireSession().db.run('INSERT INTO access_station_settings (key, value) VALUES (?, ?)', `pin_required.${ownerId}`, '1');
  app.dispose();
  const newer = env.makeApp({ vault: new VaultManager({ settingsDir: env.settingsDir, osStore: os }) });
  await newer.call('workspace.open', { directory });
  const status = await newer.call('access.status');
  expect(status.selectableAccounts.find((a) => a.id === ownerId)?.hasCode).toBe(false);
  expect(status.canManage).toBe(true);
  await newer.call('access.leaveAccount');
  expect((await newer.call('access.selectAccount', { accountId: ownerId })).currentAccount?.id).toBe(ownerId);
});
