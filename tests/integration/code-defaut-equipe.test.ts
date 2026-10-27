/**
 * UC-36, tranche C1 (D-50, D-52) — noyau du code exigé par défaut en équipe, sur les API réelles :
 * exigence dérivée (`team = 1`), dérogation tracée (`code_waiver`, avertissement acquitté, raison, preuve du
 * code), ancien `require_code = '0'` lu comme absent, poste sans coffre (O4), code oublié, jamais tous les
 * administrateurs enfermés dehors, chemin interne du point, usage individuel inchangé, journal sans secret.
 * Le harnais d'essai met `codeRequirement: 'off'` par défaut : ces essais demandent le défaut produit.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore, type SecretStore } from '../../src/backend/app/secrets';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace } from '../../src/backend/sync-server/authority';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import type { AccessStatus } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const status = (app: BackendApp) => app.call('access.status') as Promise<AccessStatus>;

async function workspace(opts: { secrets?: SecretStore; team?: boolean; codeRequirement?: 'by-team' | 'off' } = {}) {
  env = testEnv();
  const app = env.makeApp({ codeRequirement: opts.codeRequirement ?? 'by-team', ...(opts.secrets ? { secrets: opts.secrets } : {}) });
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  if (opts.team === false) return { app, dir, ownerId: '' };
  const st = (await app.call('access.enableTeam', { confirm: true })) as AccessStatus;
  return { app, dir, ownerId: st.currentAccount!.id };
}

async function err(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    return e as PosError;
  }
  throw new Error('Erreur attendue');
}
const codeOf = (e: PosError) => (e.details as { accountCode?: string } | undefined)?.accountCode;

/**
 * C5 (D-A, D-53) : l'administrateur ne choisit plus le code d'un autre compte et la première pose n'est plus libre sous
 * l'exigence — la personne prend son compte par une invitation émise sur ce poste, puis on revient à l'administrateur.
 */
async function takeAccount(app: BackendApp, ownerId: string, ownerCode: string | null, accountId: string, code: string): Promise<void> {
  const inv = (await app.call('access.issueInvitation', { accountId, ...(ownerCode ? { secret: ownerCode } : {}) })) as { invitation: string };
  await app.call('access.claimAccount', { accountId, invitationSecret: inv.invitation, secret: code });
  if (ownerCode) await app.call('access.selectAccount', { accountId: ownerId, secret: ownerCode });
}

/** Dérogation acquittée par l'administrateur `ownerId`, qui a posé son code `code`. */
const WAIVER = { requireCode: false, acknowledged: true, reason: 'poste personnel, une seule personne' } as const;

describe('exigence dérivée du code en équipe (UC-36, D-50)', () => {
  it('nouveau défaut : en équipe, l’exigence est effective sans réglage ; un compte sans code est invité à en poser un', async () => {
    const { app, ownerId } = await workspace();
    const st = await status(app);
    expect(st.codeRequirement).toEqual({ effective: true, source: 'team-default' });
    expect(st.needsOwnCode).toBe(true);
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const e = await err(app.call('access.selectAccount', { accountId: bob.id }));
    expect(codeOf(e)).toBe('setup-required');
    expect((await status(app)).currentAccount?.id).toBe(ownerId);
    // Fin du « premier arrivé » (C5) : la première pose du code d'un autre compte est refusée, il se prend par invitation.
    expect(codeOf(await err(app.call('access.setAccountCode', { accountId: bob.id, secret: 'code-bob' })))).toBe('invitation-required');
    await takeAccount(app, ownerId, null, bob.id, 'code-bob');
    const sel = (await app.call('access.selectAccount', { accountId: bob.id, secret: 'code-bob' })) as AccessStatus;
    expect(sel.currentAccount?.id).toBe(bob.id);
    // Aucune ligne de réglage écrite par la règle calculée (aucune migration, aucune ligne ajoutée).
    const rows = app.currentSession!.db.all<{ key: string }>('SELECT key FROM access_station_settings');
    expect(rows.map((r) => r.key).filter((k) => !k.startsWith('pin_required.') && !k.startsWith('invite.'))).toEqual([]);
    // Dès que le compte courant a un code, il n'a plus à en définir un.
    expect((await status(app)).needsOwnCode).toBe(false);
  });

  it('D-D (C5b) : la première pose du code de son propre compte compte 6 caractères au moins ; les codes existants ne sont pas touchés', async () => {
    const { app, ownerId } = await workspace();
    for (const court of ['abcd', 'abcde']) {
      const e = await err(app.call('access.setAccountCode', { accountId: ownerId, secret: court }));
      expect(e).toMatchObject({ code: 'VALIDATION' });
      expect(codeOf(e)).toBe('code-too-short');
      expect(e.message).toContain('6 caractères');
    }
    expect((await status(app)).selectableAccounts.find((a) => a.id === ownerId)?.hasCode).toBe(false);
    expect(await app.call('access.setAccountCode', { accountId: ownerId, secret: 'abcdef' })).toBeNull();
    expect((await status(app)).selectableAccounts.find((a) => a.id === ownerId)?.hasCode).toBe(true);
    // Le code posé reste valable tel quel : il ouvre le compte.
    await app.call('access.leaveAccount');
    expect(((await app.call('access.selectAccount', { accountId: ownerId, secret: 'abcdef' })) as AccessStatus).currentAccount?.id).toBe(ownerId);
  });

  it('usage individuel inchangé : aucune exigence, aucun besoin de code, rien à régler', async () => {
    const { app } = await workspace({ team: false });
    const st = await status(app);
    expect(st.team).toBe(false);
    expect(st.codeRequirement.effective).toBe(false);
    expect(st.needsOwnCode).toBe(false);
    await expect(app.call('access.setStationPolicy', { requireCode: true })).rejects.toBeInstanceOf(PosError);
  });

  it('option de construction « off » (harnais) : sélection libre en équipe ; le défaut produit reste « by-team »', async () => {
    const { app } = await workspace({ codeRequirement: 'off' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const sel = (await app.call('access.selectAccount', { accountId: bob.id })) as AccessStatus;
    expect(sel.currentAccount?.id).toBe(bob.id);
    expect(sel.codeRequirement.effective).toBe(false);
    // Une construction sans option se comporte comme le produit : l'exigence s'applique.
    env.cleanup();
    env = testEnv();
    const plain = new (await import('../../src/backend/app/backend-app')).BackendApp({
      settingsDir: join(env.root, 'settings'),
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Testeur',
    });
    try {
      await plain.call('workspace.create', { directory: join(env.workspacesDir, 'p'), name: 'P' });
      await plain.call('access.enableTeam', { confirm: true });
      expect((await status(plain)).codeRequirement).toEqual({ effective: true, source: 'team-default' });
    } finally {
      plain.dispose();
    }
  });

  it('chemin interne du point : le serveur du point prépare son espace sans code, l’exigence reste dérivée ailleurs', async () => {
    const { app } = await workspace();
    await app.call('access.createAccount', { name: 'Bob' });
    const archive = join(env.root, 'etat.posbak');
    await app.call('backup.create', { destination: archive });
    const point = env.makeApp({ codeRequirement: 'by-team' });
    const dataDir = join(env.root, 'point');
    mkdirSync(dataDir, { recursive: true });
    await openPointWorkspace(point, dataDir, archive);
    expect(existsSync(join(dataDir, 'espace'))).toBe(true);
    expect((await status(point)).currentAccount).not.toBeNull();
  });

  it('un compte désactivé reste refusé avant toute épreuve ; réactivé, il retombe sous l’exigence', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await app.call('access.updateAccount', { id: bob.id, rev: bob.rev, active: false });
    await expect(app.call('access.selectAccount', { accountId: bob.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    const now = (await app.call('access.accounts')).find((a) => a.id === bob.id)!;
    await app.call('access.updateAccount', { id: bob.id, rev: now.rev, active: true });
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id })))).toBe('setup-required');
  });
});

describe('dérogation : retrait de l’exigence en connaissance de cause (O6, O7)', () => {
  it('refus sans avertissement acquitté ou sans raison ; rien n’est écrit', async () => {
    const { app, ownerId } = await workspace();
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-admin' });
    await expect(app.call('access.setStationPolicy', { requireCode: false, secret: 'code-admin', reason: 'raison' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('access.setStationPolicy', { requireCode: false, acknowledged: true, secret: 'code-admin' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('access.setStationPolicy', { requireCode: false, acknowledged: true, reason: '   ', secret: 'code-admin' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await status(app)).codeRequirement.effective).toBe(true);
  });

  it('retrait avec preuve du code propre : exigence retirée, tracée, codes existants conservés ; remise tracée', async () => {
    const { app, ownerId } = await workspace();
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-admin' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await takeAccount(app, ownerId, 'code-admin', bob.id, 'code-bob');
    // Mauvais code : refus tracé, rien n'est retiré.
    const bad = await err(app.call('access.setStationPolicy', { ...WAIVER, secret: 'faux-code' }));
    expect(codeOf(bad)).toBe('invalid');
    expect((await status(app)).codeRequirement.effective).toBe(true);
    await sleep(400);
    // Sans preuve du tout : refus.
    expect(codeOf(await err(app.call('access.setStationPolicy', { ...WAIVER })))).toBe('required');
    const st = (await app.call('access.setStationPolicy', { ...WAIVER, secret: 'code-admin' })) as AccessStatus;
    expect(st.codeRequirement).toMatchObject({ effective: false, source: 'waived', waivedBy: 'Testeur', reason: 'poste personnel, une seule personne' });
    expect(typeof st.codeRequirement.waivedAt).toBe('string');
    expect(st.needsOwnCode).toBe(false);
    // Un compte sans code se choisit librement ; un code posé reste exigé.
    const carl = await app.call('access.createAccount', { name: 'Carl' });
    await app.call('access.selectAccount', { accountId: carl.id });
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id })))).toBe('required');
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    // Journal : changement codeRequirement exigé → retiré, résumé exact, raison, jamais le code.
    const events = await app.call('history.list', { limit: 200 });
    const ev = events.find((e) => e.action === 'access.station_policy_set')!;
    expect(ev.changes).toEqual([{ field: 'codeRequirement', before: 'exigé', after: 'retiré' }]);
    expect(ev.data).toMatchObject({ summary: 'Exigence de code retirée sur ce poste par « Testeur » : « poste personnel, une seule personne »', reason: 'poste personnel, une seule personne', acknowledged: true });
    expect(events.some((e) => e.action === 'access.denied')).toBe(true);
    const dump = JSON.stringify(events);
    for (const s of ['code-admin', 'faux-code', 'code-bob']) expect(dump).not.toContain(s);
    // Remise de l'exigence : libre pour tout compte, trace inverse ; la sélection redevient soumise au code.
    const back = (await app.call('access.setStationPolicy', { requireCode: true })) as AccessStatus;
    expect(back.codeRequirement.effective).toBe(true);
    expect(back.codeRequirement.source).toBe('station');
    const again = (await app.call('history.list', { limit: 200 })).filter((e) => e.action === 'access.station_policy_set');
    expect(again[0]!.changes).toEqual(expect.arrayContaining([{ field: 'codeRequirement', before: 'retiré', after: 'exigé' }]));
    const dana = await app.call('access.createAccount', { name: 'Dana' });
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: dana.id })))).toBe('setup-required');
  });

  it('retrait réservé à un compte qui peut modifier les comptes', async () => {
    const { app, ownerId } = await workspace();
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-admin' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await takeAccount(app, ownerId, 'code-admin', bob.id, 'code-bob');
    await app.call('access.selectAccount', { accountId: bob.id, secret: 'code-bob' });
    // Bob n'a aucun rôle : il ne peut pas retirer, même avec son code ; il peut en revanche renforcer.
    const e = await err(app.call('access.setStationPolicy', { ...WAIVER, secret: 'code-bob' }));
    expect(e.code).toBe('FORBIDDEN');
    expect((await status(app)).codeRequirement.effective).toBe(true);
    await app.call('access.setStationPolicy', { requireCode: true });
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    const denied = (await app.call('history.list', { limit: 200 })).filter((x) => x.action === 'access.denied');
    expect(denied.length).toBeGreaterThan(0);
  });

  it('un gestionnaire sans code sur un poste où d’autres comptes en ont : il doit d’abord définir le sien', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await takeAccount(app, ownerId, null, bob.id, 'code-bob');
    // Bob a pris son compte (il est le compte courant) : on rend le poste au gestionnaire sans code, comme à la reprise d'un poste.
    app.currentSession!.db.run('UPDATE access_local_choices SET account_id = ?', ownerId);
    const e = await err(app.call('access.setStationPolicy', { ...WAIVER, secret: 'code-bob' }));
    expect(e.code).toBe('VALIDATION');
    expect(codeOf(e)).toBe('setup-required');
    expect((await status(app)).currentAccount?.id).toBe(ownerId);
  });

  it('poste sans aucun code défini : retrait possible avec le même avertissement, sans preuve de code', async () => {
    const { app } = await workspace();
    const st = (await app.call('access.setStationPolicy', WAIVER)) as AccessStatus;
    expect(st.codeRequirement).toMatchObject({ effective: false, source: 'waived' });
  });

  it('ancien `require_code = 0` lu comme absent (exigence appliquée) ; `1` conservée', async () => {
    const { app, ownerId } = await workspace();
    const db = app.currentSession!.db;
    db.run(`INSERT INTO access_station_settings (key, value) VALUES ('require_code', '0') ON CONFLICT (key) DO UPDATE SET value = '0'`);
    expect((await status(app)).codeRequirement).toEqual({ effective: true, source: 'team-default' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id })))).toBe('setup-required');
    db.run(`UPDATE access_station_settings SET value = '1' WHERE key = 'require_code'`);
    expect((await status(app)).codeRequirement).toEqual({ effective: true, source: 'station' });
    expect((await status(app)).requireCode).toBe(true);
    expect(ownerId).toBeTruthy();
  });
});

describe('poste sans coffre (O4)', () => {
  it('passage en équipe sans coffre : dérogation tracée (qui, quand, raison), aucun secret ; sélection libre', async () => {
    const { app, ownerId } = await workspace({ secrets: new MemorySecretStore(false) });
    const st = await status(app);
    expect(st.codeRequirement).toMatchObject({ effective: false, source: 'waived', waivedBy: 'Testeur' });
    expect(st.codeRequirement.reason).toMatch(/coffre/i);
    const events = await app.call('history.list', { limit: 200 });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const sel = (await app.call('access.selectAccount', { accountId: bob.id })) as AccessStatus;
    expect(sel.currentAccount?.id).toBe(bob.id);
    const ev = events.find((e) => e.action === 'access.station_policy_set')!;
    expect(ev.changes).toEqual([{ field: 'codeRequirement', before: 'exigé', after: 'retiré' }]);
    expect((ev.data as { summary: string }).summary).toContain('Exigence de code retirée sur ce poste par « Testeur »');
    expect(ownerId).toBeTruthy();
  });

  it('avec un coffre utilisable, le passage en équipe n’écrit aucune dérogation', async () => {
    const { app } = await workspace({ secrets: new MemorySecretStore() });
    expect((await status(app)).codeRequirement.source).toBe('team-default');
    expect((await app.call('history.list', { limit: 200 })).some((e) => e.action === 'access.station_policy_set')).toBe(false);
  });
});

describe('code oublié, administrateurs sans code, journal', () => {
  it('code oublié : un second administrateur déjà en place réinitialise (conservé) ; l’intéressé en pose un neuf', async () => {
    const { app, ownerId } = await workspace();
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-admin' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await takeAccount(app, ownerId, 'code-admin', bob.id, 'code-bob');
    await app.call('access.clearAccountCode', { accountId: bob.id });
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id })))).toBe('setup-required');
    // C5 (D-A) : l'administrateur ne fixe pas le nouveau code ; il invite, Bob choisit le sien.
    expect(codeOf(await err(app.call('access.setAccountCode', { accountId: bob.id, secret: 'neuf-bob' })))).toBe('invitation-required');
    await takeAccount(app, ownerId, 'code-admin', bob.id, 'neuf-bob');
    const sel = (await app.call('access.selectAccount', { accountId: bob.id, secret: 'neuf-bob' })) as AccessStatus;
    expect(sel.currentAccount?.id).toBe(bob.id);
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    const events = await app.call('history.list', { limit: 200 });
    expect(events.some((e) => e.action === 'access.account_code_cleared')).toBe(true);
    expect(JSON.stringify(events)).not.toContain('code-bob');
  });

  it('jamais enfermer dehors : un administrateur sans code qui change de compte ne revient pas sur sa seule parole — un autre gestionnaire l’invite', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await takeAccount(app, ownerId, null, bob.id, 'code-bob');
    // Bob est le compte courant ; l'administrateur n'a jamais eu de code : plus de « premier arrivé » (C5), il faut une invitation.
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: ownerId })))).toBe('setup-required');
    expect(codeOf(await err(app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-admin' })))).toBe('invitation-required');
    // Issue : un autre compte qui gère les comptes (ici Bob, rôle d'administrateur) invite l'administrateur, qui choisit son code.
    app.currentSession!.db.run('UPDATE access_local_choices SET account_id = ?', ownerId);
    const roleId = (await app.call('access.assignments'))[0]!.roleId;
    await app.call('access.assign', { accountId: bob.id, roleId, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: bob.id, secret: 'code-bob' });
    const inv = (await app.call('access.issueInvitation', { accountId: ownerId, secret: 'code-bob' })) as { invitation: string };
    const back = (await app.call('access.claimAccount', { accountId: ownerId, invitationSecret: inv.invitation, secret: 'code-admin' })) as AccessStatus;
    expect(back.currentAccount?.id).toBe(ownerId);
    expect(back.needsOwnCode).toBe(false);
  });

  it('le compte courant sans code continue de travailler (rattrapage non bloquant) et l’administration reste ouverte', async () => {
    const { app, ownerId } = await workspace();
    const st = await status(app);
    expect(st.needsOwnCode).toBe(true);
    expect(st.canManage).toBe(true);
    expect(st.currentAccount?.id).toBe(ownerId);
    expect((await app.call('access.accounts')).length).toBe(1);
    await app.call('access.createAccount', { name: 'Bob' });
  });

  it('catalogue : retirer l’exigence est une capacité distincte de l’activation, et le motif le dit', () => {
    const rule = ACCESS_RULES.get('access.setStationPolicy')!;
    expect(rule.always ?? '').toMatch(/retrait/i);
    expect(rule.always ?? '').toMatch(/Modifier ou désactiver un compte/);
  });
});
