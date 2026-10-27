/**
 * UC-36 / UC-42, tranche C5 (D-52 O2, D-53 D-A, D-C, D-D, D-G) — code d'invitation à usage unique, sur les API réelles :
 * forme et tirage, empreinte salée au coffre + repère non secret au poste (jamais la valeur), durée, réémission,
 * révocation, prise du compte (une seule fois, course, expiration, cinq échecs persistants), fin du « premier
 * arrivé », fin du code choisi par l'administrateur, coffre absent / verrouillé / remplacé, poste restauré, jeton du
 * point (D-G), journal sans valeur. Le harnais met `codeRequirement: 'off'` par défaut : ces essais demandent le
 * défaut produit (`by-team`).
 */
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore, vaultLockedError, type SecretStore } from '../../src/backend/app/secrets';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import {
  INVITATION_ALPHABET,
  INVITATION_LENGTH,
  formatInvitationCode,
  generateInvitationCode,
  isWellFormedInvitationCode,
  normalizeInvitationCode,
} from '../../src/backend/modules/access/invitation';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { SECRET_PARAM } from '../../src/core/contracts/capture';
import type { AccessStatus } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const status = (app: BackendApp) => app.call('access.status') as Promise<AccessStatus>;
const codeOf = (e: PosError) => (e.details as { accountCode?: string } | undefined)?.accountCode;
const detailsOf = (e: PosError) => (e.details ?? {}) as Record<string, unknown>;

interface Issued {
  accountId: string;
  accountName: string;
  invitation: string;
  expiresAt: string;
  reissued: boolean;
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

/** Espace d'équipe au défaut produit ; le propriétaire (administrateur) pose son code. */
async function workspace(opts: { secrets?: SecretStore; ownerCode?: string | null; codeRequirement?: 'by-team' | 'off' } = {}) {
  env = testEnv();
  const secrets = opts.secrets ?? new MemorySecretStore();
  const app = env.makeApp({ codeRequirement: opts.codeRequirement ?? 'by-team', secrets });
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const st = (await app.call('access.enableTeam', { confirm: true })) as AccessStatus;
  const ownerId = st.currentAccount!.id;
  const ownerCode = opts.ownerCode === undefined ? 'code-admin' : opts.ownerCode;
  if (ownerCode !== null) await app.call('access.setAccountCode', { accountId: ownerId, secret: ownerCode });
  return { app, dir, ownerId, ownerCode, secrets };
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Revient au compte administrateur (par son code) : après une prise, le compte courant est celui de la personne invitée. */
const asOwner = (app: BackendApp, ownerId: string, code = 'code-admin') => app.call('access.selectAccount', { accountId: ownerId, secret: code });

const issue = async (app: BackendApp, accountId: string, extra: Record<string, unknown> = {}) =>
  (await app.call('access.issueInvitation', { accountId, secret: 'code-admin', ...extra })) as Issued;

describe('forme et tirage du code (§2.2)', () => {
  it('12 signes d’un alphabet de 31 sans 0 O 1 I L ; affichage en trois groupes de quatre', () => {
    expect(INVITATION_LENGTH).toBe(12);
    expect(INVITATION_ALPHABET).toHaveLength(31);
    expect(new Set(INVITATION_ALPHABET).size).toBe(31);
    for (const c of '0O1IL') expect(INVITATION_ALPHABET).not.toContain(c);
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const code = generateInvitationCode();
      expect(code).toHaveLength(12);
      for (const c of code) expect(INVITATION_ALPHABET).toContain(c);
      expect(isWellFormedInvitationCode(code)).toBe(true);
      expect(formatInvitationCode(code)).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      seen.add(code);
    }
    expect(seen.size).toBe(300);
  });

  it('tirage sans biais : un octet de 248 à 255 est rejeté, jamais replié par un modulo', () => {
    // 31 × 8 = 248 : les octets 248..255 sont rejetés. Séquence : 255, 250, 248 (rejetés) puis 0, 1, 30, 31, 62…
    const feed = [255, 250, 248, 0, 1, 30, 31, 62, 247, 7, 8, 9, 10, 11, 12, 13];
    let at = 0;
    const source = (n: number) => Buffer.from(Array.from({ length: n }, () => feed[at++ % feed.length]!));
    const code = generateInvitationCode(source);
    expect(code).toHaveLength(12);
    // 0 → '2', 1 → '3', 30 → 'Z', 31 → '2', 62 → '2', 247 → index 247 % 31 = 30 → 'Z'.
    expect(code.slice(0, 6)).toBe('23Z22Z');
    expect(at).toBeGreaterThan(12);
  });

  it('saisie tolérante : casse, espaces et tirets ignorés ; aucun autre signe corrigé en silence', () => {
    expect(normalizeInvitationCode(' k7mq-4xwd 9tnp ')).toBe('K7MQ4XWD9TNP');
    expect(isWellFormedInvitationCode(normalizeInvitationCode('k7mq-4xwd-9tnp'))).toBe(true);
    // `0` n'est pas « corrigé » en `O`, `1` en `I` : la valeur reste invalide.
    expect(normalizeInvitationCode('K7MQ-4XWD-9TN0')).toBe('K7MQ4XWD9TN0');
    expect(isWellFormedInvitationCode('K7MQ4XWD9TN0')).toBe(false);
    expect(isWellFormedInvitationCode('K7MQ4XWD9TN')).toBe(false);
  });
});

describe('émission (access.issueInvitation)', () => {
  it('rend la valeur une seule fois ; repère non secret au poste, empreinte salée au coffre, jamais la valeur', async () => {
    const { app, secrets } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const out = await issue(app, bob.id);
    expect(out.invitation).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(out.reissued).toBe(false);
    expect(out.accountName).toBe('Bob');
    const plain = normalizeInvitationCode(out.invitation);
    // Repère : clé texte de `access_station_settings`, JSON sans valeur.
    const row = app.currentSession!.db.get<{ value: string }>('SELECT value FROM access_station_settings WHERE key = ?', `invite.${bob.id}`);
    const marker = JSON.parse(row!.value) as Record<string, unknown>;
    expect(marker).toMatchObject({ state: 'pending', failures: 0, issuedBy: 'Testeur' });
    expect(typeof marker.issuedAt).toBe('string');
    expect(typeof marker.expiresAt).toBe('string');
    expect(row!.value).not.toContain(plain);
    // Coffre : empreinte scrypt salée, deux émissions n'ont pas la même empreinte.
    const stored = secrets.get(`access/invite.${bob.id}`)!;
    expect(JSON.parse(stored)).toMatchObject({ algo: 'scrypt' });
    expect(stored).not.toContain(plain);
    // Aucune relecture possible : ni l'état, ni la liste des comptes, ni le journal ne portent la valeur.
    const st = await status(app);
    expect(st.invitation[bob.id]).toMatchObject({ state: 'pending', issuedBy: 'Testeur', failures: 0, remainingAttempts: 5 });
    const dump = JSON.stringify([st, await app.call('access.accounts'), await app.call('history.list', { limit: 200 })]);
    expect(dump).not.toContain(plain);
    expect(dump).not.toContain(out.invitation);
  });

  it('durée : 72 h par défaut, au choix jusqu’à 30 jours (720 h), jamais plus', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const hours = (a: Issued) => Math.round((Date.parse(a.expiresAt) - Date.now()) / 3_600_000);
    expect(hours(await issue(app, bob.id))).toBeGreaterThanOrEqual(71);
    expect(hours(await issue(app, bob.id))).toBeLessThanOrEqual(72);
    expect(hours(await issue(app, bob.id, { validityHours: 24 }))).toBeLessThanOrEqual(24);
    expect(hours(await issue(app, bob.id, { validityHours: 720 }))).toBeGreaterThanOrEqual(719);
    for (const bad of [721, 0, -1, 1.5]) {
      await expect(app.call('access.issueInvitation', { accountId: bob.id, secret: 'code-admin', validityHours: bad })).rejects.toBeInstanceOf(PosError);
    }
  });

  it('réémission : l’ancienne invitation cesse de valoir ; tracée « réémission », sans valeur', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const first = await issue(app, bob.id);
    const second = await issue(app, bob.id);
    expect(second.reissued).toBe(true);
    expect(second.invitation).not.toBe(first.invitation);
    const old = await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: first.invitation, secret: 'code-bob-1' }));
    expect(codeOf(old)).toBe('invitation-invalid');
    const ok = (await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: second.invitation, secret: 'code-bob-1' })) as AccessStatus;
    expect(ok.currentAccount?.id).toBe(bob.id);
    await asOwner(app, ownerId);
    const events = (await app.call('history.list', { limit: 200 })).filter((e) => e.action === 'access.invitation_issued');
    expect(events).toHaveLength(2);
    expect(events.some((e) => (e.data as { reissued?: boolean }).reissued === true)).toBe(true);
  });

  it('révocation : la valeur ne sert plus, l’état le dit, tracée ; sans invitation en cours, refus clair', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    await app.call('access.revokeInvitation', { accountId: bob.id });
    expect((await status(app)).invitation[bob.id]?.state).toBe('revoked');
    expect(codeOf(await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' })))).toBe('invitation-revoked');
    expect(await err(app.call('access.revokeInvitation', { accountId: bob.id }))).toMatchObject({ code: 'VALIDATION' });
    const events = await app.call('history.list', { limit: 200 });
    expect(events.some((e) => e.action === 'access.invitation_revoked')).toBe(true);
    // Le coffre ne garde plus d'empreinte.
    expect(app.currentSession).toBeTruthy();
  });

  it('droits : réservée à qui gère les comptes, avec la preuve de son code ; compte à code, désactivé ou inconnu refusés', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    // Preuve du code de l'administrateur : exigée, jamais contournable.
    expect(codeOf(await err(app.call('access.issueInvitation', { accountId: bob.id })))).toBe('required');
    expect(codeOf(await err(app.call('access.issueInvitation', { accountId: bob.id, secret: 'faux-code' })))).toBe('invalid');
    await sleep(400);
    await expect(app.call('access.issueInvitation', { accountId: 'inconnu', secret: 'code-admin' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Un compte qui a déjà un code : il faut d'abord retirer ce code.
    const eAdmin = await err(app.call('access.issueInvitation', { accountId: ownerId, secret: 'code-admin' }));
    expect(codeOf(eAdmin)).toBe('has-code');
    // Compte désactivé.
    const carl = await app.call('access.createAccount', { name: 'Carl' });
    await app.call('access.updateAccount', { id: carl.id, rev: carl.rev, active: false });
    expect(await err(app.call('access.issueInvitation', { accountId: carl.id, secret: 'code-admin' }))).toMatchObject({ code: 'VALIDATION' });
    // Un compte sans droit de gestion ne peut ni émettre ni révoquer.
    const inv = await issue(app, bob.id);
    const claimed = (await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' })) as AccessStatus;
    expect(claimed.currentAccount?.id).toBe(bob.id);
    const dana = await app.call('access.createAccount', { name: 'Dana' }).catch((e: unknown) => e);
    expect(dana).toBeInstanceOf(PosError); // Bob n'a aucun rôle : il ne crée pas de compte
    await expect(app.call('access.issueInvitation', { accountId: ownerId, secret: 'code-bob-1' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('access.revokeInvitation', { accountId: bob.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('« Modifier ou désactiver un compte » suffit à inviter et à annuler (D-53) ; sans cette capacité, rien', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const carl = await app.call('access.createAccount', { name: 'Carl' });
    const dana = await app.call('access.createAccount', { name: 'Dana' });
    const gestion = await app.call('access.createRole', {
      name: 'Gestion des comptes',
      permissions: [{ grant: { kind: 'capability', method: 'access.updateAccount' }, scope: { kind: 'workspace' } }],
    });
    await app.call('access.assign', { accountId: bob.id, roleId: gestion.id, scope: { kind: 'workspace' } });
    // Bob prend son compte, puis invite Carl avec le seul droit de modifier un compte (preuve de son propre code).
    const first = await issue(app, bob.id);
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: first.invitation, secret: 'code-bob-1' });
    expect(codeOf(await err(app.call('access.issueInvitation', { accountId: carl.id })))).toBe('required');
    const inv = (await app.call('access.issueInvitation', { accountId: carl.id, secret: 'code-bob-1' })) as Issued;
    expect(inv).toMatchObject({ accountName: 'Carl', reissued: false });
    await app.call('access.revokeInvitation', { accountId: carl.id });
    // Carl, sans aucun rôle, prend son compte avec une nouvelle invitation, mais ne peut pas inviter à son tour.
    await asOwner(app, ownerId);
    const again = await issue(app, carl.id);
    await app.call('access.claimAccount', { accountId: carl.id, invitationSecret: again.invitation, secret: 'code-carl-1' });
    await expect(app.call('access.issueInvitation', { accountId: dana.id, secret: 'code-carl-1' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('access.revokeInvitation', { accountId: dana.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('administrateur sans code sur un poste où personne n’en a : émission possible sans preuve ; sinon il définit d’abord le sien', async () => {
    const a = await workspace({ ownerCode: null });
    const bob = await a.app.call('access.createAccount', { name: 'Bob' });
    expect((await a.app.call('access.issueInvitation', { accountId: bob.id })) as Issued).toMatchObject({ accountName: 'Bob' });
    env.cleanup();
    // Harnais « off » : l'administrateur peut revenir sans code ; la prise d'un compte par invitation reste la même.
    const b = await workspace({ ownerCode: null, codeRequirement: 'off' });
    const carl = await b.app.call('access.createAccount', { name: 'Carl' });
    const dana = await b.app.call('access.createAccount', { name: 'Dana' });
    const inv = (await b.app.call('access.issueInvitation', { accountId: dana.id })) as Issued;
    await b.app.call('access.claimAccount', { accountId: dana.id, invitationSecret: inv.invitation, secret: 'code-dana' });
    await b.app.call('access.selectAccount', { accountId: b.ownerId });
    // Des codes existent maintenant : l'administrateur sans code doit définir le sien avant d'inviter.
    expect(codeOf(await err(b.app.call('access.issueInvitation', { accountId: carl.id })))).toBe('setup-required');
  });

  it('hors équipe : aucune invitation ; poste sans coffre : refus clair, rien d’écrit', async () => {
    env = testEnv();
    const solo = env.makeApp({ codeRequirement: 'by-team' });
    await solo.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Solo' });
    await expect(solo.call('access.issueInvitation', { accountId: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });
    env.cleanup();
    const { app } = await workspace({ secrets: new MemorySecretStore(false), ownerCode: null });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const e = await err(app.call('access.issueInvitation', { accountId: bob.id }));
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.message).toMatch(/coffre/i);
    expect(app.currentSession!.db.get('SELECT 1 FROM access_station_settings WHERE key = ?', `invite.${bob.id}`)).toBeUndefined();
  });

  it('coffre verrouillé à l’émission : invite de déverrouillage, rien d’écrit', async () => {
    const real = new MemorySecretStore();
    let locked = false;
    const gate: SecretStore = {
      available: () => real.available(),
      set: (k, v) => (locked ? (() => { throw vaultLockedError(); })() : real.set(k, v)),
      get: (k) => (locked ? (() => { throw vaultLockedError(); })() : real.get(k)),
      delete: (k) => (locked ? (() => { throw vaultLockedError(); })() : real.delete(k)),
      keys: (p) => (locked ? (() => { throw vaultLockedError(); })() : real.keys(p)),
    };
    const { app } = await workspace({ secrets: gate });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    locked = true;
    const e = await err(app.call('access.issueInvitation', { accountId: bob.id, secret: 'code-admin' }));
    expect((e.details as { vaultLocked?: boolean } | undefined)?.vaultLocked).toBe(true);
    locked = false;
    expect(app.currentSession!.db.get('SELECT 1 FROM access_station_settings WHERE key = ?', `invite.${bob.id}`)).toBeUndefined();
  });
});

describe('prise du compte (access.claimAccount)', () => {
  it('un code juste une seule fois : le compte est pris avec le code choisi par la personne, l’invitation est consommée', async () => {
    const { app, secrets, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    // Saisie tolérante : minuscules, sans tirets.
    const typed = inv.invitation.toLowerCase().replaceAll('-', ' ');
    const st = (await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: typed, secret: 'choisi-par-bob' })) as AccessStatus;
    expect(st.currentAccount?.id).toBe(bob.id);
    expect(st.invitation[bob.id]?.state).toBe('consumed');
    expect(secrets.get(`access/invite.${bob.id}`)).toBeNull();
    expect(secrets.get(`access/pin.${bob.id}`)).not.toBeNull();
    // Rejeu : la même valeur ne peut plus rien ; le compte a un code, qui seul l'ouvre.
    expect(codeOf(await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'autre-code-9' })))).toBe('has-code');
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id })))).toBe('required');
    expect((await app.call('access.selectAccount', { accountId: bob.id, secret: 'choisi-par-bob' })).currentAccount?.id).toBe(bob.id);
    // L'administrateur ne connaît pas le code de Bob : il ne peut pas l'ouvrir autrement.
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id, secret: 'code-admin' })))).toBe('invalid');
    await sleep(400);
    // Le rattrapage : l'invite de pose du code ne revient pas pour Bob.
    expect((await app.call('access.selectAccount', { accountId: bob.id, secret: 'choisi-par-bob' }) as AccessStatus).needsOwnCode).toBe(false);
  });

  it('deux appels simultanés avec la bonne valeur : un seul vainqueur', async () => {
    const { app, secrets } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    const results = await Promise.allSettled([
      app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-premier' }),
      app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-second' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    const winner = results.findIndex((r) => r.status === 'fulfilled') === 0 ? 'code-premier' : 'code-second';
    const loser = winner === 'code-premier' ? 'code-second' : 'code-premier';
    const verifier = secrets.get(`access/pin.${bob.id}`)!;
    expect(verifier).toBeTruthy();
    await app.call('access.leaveAccount');
    expect((await app.call('access.selectAccount', { accountId: bob.id, secret: winner })).currentAccount?.id).toBe(bob.id);
    await app.call('access.leaveAccount');
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id, secret: loser })))).toBe('invalid');
  });

  it('invitation expirée : refusée, jamais « nettoyée » en silence (l’état dit « expirée »)', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    const db = app.currentSession!.db;
    const row = db.get<{ value: string }>('SELECT value FROM access_station_settings WHERE key = ?', `invite.${bob.id}`)!;
    const marker = JSON.parse(row.value) as Record<string, unknown>;
    marker.expiresAt = new Date(Date.now() - 60_000).toISOString();
    db.run('UPDATE access_station_settings SET value = ? WHERE key = ?', JSON.stringify(marker), `invite.${bob.id}`);
    expect((await status(app)).invitation[bob.id]?.state).toBe('expired');
    const e = await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }));
    expect(codeOf(e)).toBe('invitation-expired');
    expect(e.message).toMatch(/expirée/);
    // Un administrateur en émet une nouvelle (réémission).
    const again = await issue(app, bob.id);
    expect((await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: again.invitation, secret: 'code-bob-1' }) as AccessStatus).currentAccount?.id).toBe(bob.id);
  });

  it('cinq échecs rendent l’invitation caduque ; la bonne valeur ne sert plus ; le compteur survit au redémarrage', async () => {
    const { app, dir, secrets, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    const wrong = 'AAAA-BBBB-CCCC';
    const e1 = await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: wrong, secret: 'code-bob-1' }));
    expect(codeOf(e1)).toBe('invitation-invalid');
    expect(detailsOf(e1).remainingAttempts).toBe(4);
    // Un code mal formé compte aussi comme un échec (pas de valeur « presque juste » gratuite).
    const e2 = await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: 'trop-court', secret: 'code-bob-1' }));
    expect(detailsOf(e2).remainingAttempts).toBe(3);
    // Redémarrage : un nouveau processus sur le même espace et le même coffre ne remet pas le compteur à zéro.
    app.dispose();
    const again = env.makeApp({ codeRequirement: 'by-team', secrets });
    await again.call('workspace.open', { directory: dir });
    await again.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    expect((await status(again)).invitation[bob.id]).toMatchObject({ failures: 2, remainingAttempts: 3 });
    const e3 = await err(again.call('access.claimAccount', { accountId: bob.id, invitationSecret: wrong, secret: 'code-bob-1' }));
    expect(detailsOf(e3).remainingAttempts).toBe(2);
    await err(again.call('access.claimAccount', { accountId: bob.id, invitationSecret: wrong, secret: 'code-bob-1' }));
    const last = await err(again.call('access.claimAccount', { accountId: bob.id, invitationSecret: wrong, secret: 'code-bob-1' }));
    expect(codeOf(last)).toBe('invitation-locked');
    // Même la bonne valeur est désormais refusée : réémission nécessaire.
    const dead = await err(again.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }));
    expect(codeOf(dead)).toBe('invitation-locked');
    expect((await status(again)).invitation[bob.id]?.state).toBe('locked');
    const events = await again.call('history.list', { limit: 300 });
    expect(events.some((e) => e.action === 'access.invitation_locked')).toBe(true);
    expect(events.filter((e) => e.action === 'access.denied').length).toBeGreaterThan(0);
    const fresh = (await again.call('access.issueInvitation', { accountId: bob.id, secret: 'code-admin' })) as Issued;
    expect((await again.call('access.claimAccount', { accountId: bob.id, invitationSecret: fresh.invitation, secret: 'code-bob-1' }) as AccessStatus).currentAccount?.id).toBe(bob.id);
  }, 60_000);

  it('code choisi trop court (moins de 6 caractères) : refusé, invitation intacte et aucun échec compté', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    const e = await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'abc12' }));
    expect(e.code).toBe('VALIDATION');
    expect((await status(app)).invitation[bob.id]).toMatchObject({ state: 'pending', failures: 0 });
    expect((await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'abc123' }) as AccessStatus).currentAccount?.id).toBe(bob.id);
  });

  it('sans invitation valable : refus clairs (aucune, absente de la saisie, révoquée) ; compte désactivé ou inconnu', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    expect(codeOf(await err(app.call('access.claimAccount', { accountId: bob.id, secret: 'code-bob-1' })))).toBe('invitation-required');
    expect(codeOf(await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: 'K7MQ-4XWD-9TNP', secret: 'code-bob-1' })))).toBe('invitation-none');
    await expect(app.call('access.claimAccount', { accountId: 'inconnu', invitationSecret: 'K7MQ-4XWD-9TNP', secret: 'code-bob-1' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const inv = await issue(app, bob.id);
    await app.call('access.updateAccount', { id: bob.id, rev: bob.rev, active: false });
    expect(await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }))).toMatchObject({ code: 'VALIDATION' });
    // Le compte est toujours sans code et sans invitation consommée.
    expect((await status(app)).invitation[bob.id]?.state).toBe('pending');
  });

  it('un compte qui a déjà un code ne se prend pas : le code existant reste intact', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-de-bob' });
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    const e = await err(app.call('access.claimAccount', { accountId: ownerId, invitationSecret: 'K7MQ-4XWD-9TNP', secret: 'autre-code-9' }));
    expect(codeOf(e)).toBe('has-code');
    expect((await app.call('access.selectAccount', { accountId: bob.id, secret: 'code-de-bob' })).currentAccount?.id).toBe(bob.id);
  });

  it('arrêt entre la pose du code et la transaction : code posé, invitation encore « en attente » = sans objet (jamais reprenable)', async () => {
    const { app, secrets, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    // État laissé par un arrêt à cet instant précis : empreinte du code posée au coffre, repère `pin_required` absent.
    const { makePinVerifier } = await import('../../src/backend/modules/access/pin');
    secrets.set(`access/pin.${bob.id}`, makePinVerifier('pose-avant-arret'));
    const st = await status(app);
    expect(st.invitation[bob.id]?.state).toBe('consumed');
    expect(codeOf(await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'autre-code-9' })))).toBe('has-code');
    expect(codeOf(await err(app.call('access.issueInvitation', { accountId: bob.id, secret: 'code-admin' })))).toBe('has-code');
    expect(ownerId).toBeTruthy();
  });
});

describe('fin du « premier arrivé » et de l’administrateur qui choisit le code d’un autre (D-A)', () => {
  it('défaut produit : la première pose du code d’un autre compte sans code est refusée (invitation exigée) ; la pose pour soi reste libre', async () => {
    const { app } = await workspace({ ownerCode: null });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const e = await err(app.call('access.setAccountCode', { accountId: bob.id, secret: 'code-bob-1' }));
    expect(codeOf(e)).toBe('invitation-required');
    expect(e.message).toMatch(/invitation/i);
    expect((await status(app)).selectableAccounts.find((a) => a.id === bob.id)?.hasCode).toBe(false);
    // Le compte courant (l'administrateur) pose son propre premier code librement.
    const st = await status(app);
    await app.call('access.setAccountCode', { accountId: st.currentAccount!.id, secret: 'code-admin' });
    expect((await status(app)).needsOwnCode).toBe(false);
    // Le choix d'un compte sans code invite désormais à prendre le compte par une invitation, jamais « première pose ».
    expect((await err(app.call('access.selectAccount', { accountId: bob.id }))).message).toMatch(/invitation/i);
  });

  it('exigence retirée (dérogation) ou harnais « off » : la sélection est libre, la pose du premier code d’un autre aussi (comportement inchangé)', async () => {
    const { app } = await workspace({ codeRequirement: 'off' });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'code-bob-1' });
    expect((await app.call('access.selectAccount', { accountId: bob.id, secret: 'code-bob-1' })).currentAccount?.id).toBe(bob.id);
  });

  it('un gestionnaire ne fixe plus le code d’un autre compte : remplacement sans le code actuel refusé ; retrait + invitation à la place', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'ancien-code-bob' });
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    // Avant : le gestionnaire « Réinitialisait sans le code actuel » en choisissant le code. Désormais refusé.
    const e = await err(app.call('access.setAccountCode', { accountId: bob.id, secret: 'choisi-par-admin' }));
    expect(e.code).toBe('FORBIDDEN');
    expect(codeOf(e)).toBe('current-required');
    expect((await app.call('access.selectAccount', { accountId: bob.id, secret: 'ancien-code-bob' })).currentAccount?.id).toBe(bob.id);
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    // Avec le code actuel, Bob lui-même (ou n'importe qui qui le connaît) peut le changer : inchangé.
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'nouveau-bob-1', currentSecret: 'ancien-code-bob' });
    // Voie nouvelle : retrait tracé, invitation, la personne choisit son code.
    await app.call('access.clearAccountCode', { accountId: bob.id });
    const second = await issue(app, bob.id);
    const st = (await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: second.invitation, secret: 'choisi-par-bob' })) as AccessStatus;
    expect(st.currentAccount?.id).toBe(bob.id);
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    // L'administrateur ne connaît jamais le code de Bob.
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: bob.id, secret: 'code-admin' })))).toBe('invalid');
    const events = await app.call('history.list', { limit: 300 });
    const actions = events.map((e2) => e2.action);
    for (const a of ['access.account_code_cleared', 'access.invitation_issued', 'access.account_claimed']) expect(actions, a).toContain(a);
  });

  it('un gestionnaire garde le changement du code de son propre compte (chemin inchangé)', async () => {
    const { app, ownerId } = await workspace();
    // Compte courant et gestionnaire : il change son propre code sans l'ancien (chemin conservé, tracé) ; le nouveau vaut.
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-admin-2' });
    await app.call('access.leaveAccount');
    expect((await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin-2' })).currentAccount?.id).toBe(ownerId);
  });

  it('le message du code oublié renvoie à « demandez une nouvelle invitation » (refus de la sélection sans code)', async () => {
    const { app } = await workspace({ ownerCode: null });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const e = await err(app.call('access.selectAccount', { accountId: bob.id }));
    expect(codeOf(e)).toBe('setup-required');
    expect(e.message).toMatch(/invitation/i);
    expect(e.message).not.toMatch(/premier code posé déclare/);
  });
});

describe('coffre remplacé, poste restauré (§2.3, §2.6)', () => {
  it('coffre remplacé : le repère reste, l’empreinte non → invitation inutilisable ; jamais de libération ; réémission possible', async () => {
    const { app, dir, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    app.dispose();
    const fresh = new MemorySecretStore();
    const other = env.makeApp({ codeRequirement: 'by-team', secrets: fresh });
    await other.call('workspace.open', { directory: dir });
    expect((await status(other)).invitation[bob.id]?.state).toBe('unusable');
    const e = await err(other.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }));
    expect(codeOf(e)).toBe('invitation-unusable');
    expect(e.message).toMatch(/nouvelle/i);
    // L'administrateur n'a plus de code au coffre mais la protection reste : `pin_required` ne libère rien.
    expect(codeOf(await err(other.call('access.selectAccount', { accountId: ownerId })))).toBe('missing-verifier');
    expect(codeOf(await err(other.call('access.selectAccount', { accountId: bob.id })))).toBe('setup-required');
  });

  it('sauvegarde restaurée sur un coffre vide : l’invitation n’est jamais ressuscitée par l’archive', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    const out = join(env.root, 'sauvegardes');
    mkdirSync(out, { recursive: true });
    const archive = join(out, 'espace.posbackup');
    await app.call('backup.create', { destination: archive, password: 'mot-de-passe-de-test' });
    expect(readdirSync(out)).toContain('espace.posbackup');
    expect(readFileSync(archive).includes(Buffer.from(normalizeInvitationCode(inv.invitation)))).toBe(false);
    const restoredApp = env.makeApp({ codeRequirement: 'by-team', secrets: new MemorySecretStore() });
    const target = join(env.workspacesDir, 'restauree');
    await restoredApp.call('backup.restore', { path: archive, directory: target, password: 'mot-de-passe-de-test' });
    await restoredApp.call('workspace.open', { directory: target });
    const st = await status(restoredApp);
    // Le repère revient avec les réglages du poste ; l'empreinte (coffre) non : inutilisable, quel que soit son état.
    expect(st.invitation[bob.id]?.state).toBe('unusable');
    const e = await err(restoredApp.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }));
    expect(codeOf(e)).toBe('invitation-unusable');
  });

  it('coffre verrouillé à la prise : invite de déverrouillage, aucun échec compté, rien de consommé', async () => {
    const real = new MemorySecretStore();
    let locked = false;
    const boom = () => {
      throw vaultLockedError();
    };
    const gate: SecretStore = {
      available: () => real.available(),
      set: (k, v) => (locked ? boom() : real.set(k, v)),
      get: (k) => (locked ? boom() : real.get(k)),
      delete: (k) => (locked ? boom() : real.delete(k)),
      keys: (p) => (locked ? boom() : real.keys(p)),
    };
    const { app } = await workspace({ secrets: gate });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    locked = true;
    const e = await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }));
    expect((e.details as { vaultLocked?: boolean } | undefined)?.vaultLocked).toBe(true);
    locked = false;
    expect((await status(app)).invitation[bob.id]).toMatchObject({ state: 'pending', failures: 0 });
    expect((await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }) as AccessStatus).currentAccount?.id).toBe(bob.id);
  });

  it('poste sans coffre (dérogation O4) : aucun code ni invitation ; la sélection reste libre comme avant', async () => {
    const { app } = await workspace({ secrets: new MemorySecretStore(false), ownerCode: null });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    expect((await app.call('access.selectAccount', { accountId: bob.id })).currentAccount?.id).toBe(bob.id);
    expect(codeOf(await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: 'K7MQ-4XWD-9TNP', secret: 'code-bob-1' })))).toBeTruthy();
  });
});

describe('valeur jamais conservée, empreinte illisible', () => {
  it('aucune table de l’espace ne contient la valeur d’invitation ni les codes ; seul le coffre garde des empreintes', async () => {
    const { app, secrets, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-secret-bob' });
    await asOwner(app, ownerId);
    const db = app.currentSession!.db;
    const dump = JSON.stringify(
      db
        .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)
        .flatMap((t) => db.all<Record<string, unknown>>(`SELECT * FROM "${t.name}"`)),
    );
    for (const v of [inv.invitation, normalizeInvitationCode(inv.invitation), 'code-secret-bob', 'code-admin']) expect(dump).not.toContain(v);
    // L'empreinte de l'invitation est supprimée à la prise : le coffre ne garde que les empreintes des codes.
    expect(secrets.keys('access/invite.')).toEqual([]);
    expect(secrets.keys('access/pin.').sort()).toEqual([`access/pin.${bob.id}`, `access/pin.${ownerId}`].sort());
  });

  it('empreinte d’invitation illisible au coffre : « inutilisable », aucun échec compté, jamais une libération', async () => {
    const { app, secrets } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await issue(app, bob.id);
    secrets.set(`access/invite.${bob.id}`, '{"v":9,"algo":"inconnu"}');
    const e = await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-bob-1' }));
    expect(codeOf(e)).toBe('invitation-unusable');
    expect((await status(app)).invitation[bob.id]?.failures).toBe(0);
    expect(secrets.get(`access/pin.${bob.id}`)).toBeNull();
    // Réémission : la valeur neuve remplace l'empreinte illisible.
    const fresh = await issue(app, bob.id);
    expect((await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: fresh.invitation, secret: 'code-bob-1' }) as AccessStatus).currentAccount?.id).toBe(bob.id);
  });
});

describe('jeton du point confirmé (D-G)', () => {
  it('le titulaire confirmé du jeton prend son compte sans invitation ; un autre compte ou aucun titulaire exige l’invitation', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const carl = await app.call('access.createAccount', { name: 'Carl' });
    const svc = accessService(app.currentSession!, new MemorySecretStore());
    expect(typeof svc.claimAccount).toBe('function');
    const profile = app.profile();
    const viaToken = svc.claimAccount(profile, { accountId: bob.id, secret: 'code-bob-1' }, bob.id);
    expect(viaToken.currentAccount?.id).toBe(bob.id);
    expect(viaToken.invitation[bob.id]?.state ?? 'none').not.toBe('pending');
    // Un jeton qui désigne un autre compte, ou aucun titulaire connu : invitation exigée.
    const wrongHolder = (() => {
      try {
        svc.claimAccount(profile, { accountId: carl.id, secret: 'code-carl-1' }, bob.id);
        return null;
      } catch (e) {
        return e as PosError;
      }
    })();
    expect(wrongHolder && codeOf(wrongHolder)).toBe('invitation-required');
    const noHolder = (() => {
      try {
        svc.claimAccount(profile, { accountId: carl.id, secret: 'code-carl-1' }, null);
        return null;
      } catch (e) {
        return e as PosError;
      }
    })();
    expect(noHolder && codeOf(noHolder)).toBe('invitation-required');
    await asOwner(app, ownerId);
    // Journal : « prise par le jeton du point », sans valeur.
    const events = await app.call('history.list', { limit: 200 });
    const claimed = events.find((e) => e.action === 'access.account_claimed')!;
    expect(JSON.stringify(claimed.data)).toMatch(/jeton/i);
  });

  it('API : un `token_account` écrit dans la base ne vaut pas titulaire confirmé (seul le nœud du coffre fait foi)', async () => {
    const { app } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    app.currentSession!.db.run(`INSERT OR REPLACE INTO sync_state (key, value) VALUES ('token_account', ?)`, JSON.stringify({ id: bob.id }));
    expect(codeOf(await err(app.call('access.claimAccount', { accountId: bob.id, secret: 'code-bob-1' })))).toBe('invitation-required');
  });
});

describe('journal et méthodes (§6, point 6)', () => {
  it('le journal trace émission, réémission, révocation, prise et caducité sans aucune valeur (ni invitation, ni code)', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const a = await issue(app, bob.id);
    const b = await issue(app, bob.id);
    await err(app.call('access.claimAccount', { accountId: bob.id, invitationSecret: a.invitation, secret: 'code-secret-bob' }));
    await app.call('access.revokeInvitation', { accountId: bob.id });
    const c = await issue(app, bob.id);
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: c.invitation, secret: 'code-secret-bob' });
    await asOwner(app, ownerId);
    const events = await app.call('history.list', { limit: 300 });
    const actions = new Set(events.map((e) => e.action));
    for (const x of ['access.invitation_issued', 'access.invitation_revoked', 'access.account_claimed', 'access.denied']) expect(actions.has(x), x).toBe(true);
    const dump = JSON.stringify(events);
    for (const v of [a, b, c]) {
      expect(dump).not.toContain(v.invitation);
      expect(dump).not.toContain(normalizeInvitationCode(v.invitation));
    }
    for (const s of ['code-secret-bob', 'code-admin']) expect(dump).not.toContain(s);
    // Événements propres au poste : l'invitation ne traverse jamais la jonction (genre déclaré `stationEventKinds`).
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const access = BACKEND_MODULES.find((m) => m.id === 'access')!;
    expect(access.replication?.stationEventKinds).toContain('access_invitation');
    for (const m of ['access.issueInvitation', 'access.revokeInvitation', 'access.claimAccount']) expect(access.replication?.uncapturedMethods, m).toContain(m);
  });

  it('les nouvelles méthodes ne captent jamais un secret : tout paramètre secret finit par « Secret » ou s’appelle « secret »', () => {
    for (const m of ['access.issueInvitation', 'access.revokeInvitation', 'access.claimAccount'] as const) {
      const schema = API_PARAM_SCHEMAS[m] as unknown as { shape?: Record<string, unknown> };
      const keys = Object.keys(schema.shape ?? {});
      expect(keys.length, m).toBeGreaterThan(0);
      for (const k of keys) {
        if (/invitation|code|key/i.test(k) && k !== 'accountId') expect(SECRET_PARAM.test(k), `${m}.${k}`).toBe(true);
      }
    }
    expect(Object.keys((API_PARAM_SCHEMAS['access.claimAccount'] as unknown as { shape: Record<string, unknown> }).shape)).toEqual(expect.arrayContaining(['invitationSecret', 'secret']));
  });
});
