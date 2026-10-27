/**
 * UC-36 / UC-37, tranche C6 (D-52 O5, D-53 D-B, D-D, D-E) — clé de récupération d'un compte administrateur, sur les API
 * réelles : forme (25 signes, somme de contrôle), génération en deux temps (rien d'écrit avant la confirmation), empreinte
 * seule dans les réglages du poste (jamais dans le coffre), usage unique avec rotation forcée, temporisation persistante
 * sans blocage définitif, refus d'un compte non administrateur ou désactivé, coffre vidé, sauvegarde restaurée, poste qui
 * rejoint, Journal et état sans la valeur de la clé ni des saisies. Le harnais met `codeRequirement: 'off'` par défaut :
 * ces essais demandent le défaut produit (`by-team`).
 */
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, type SecretStore } from '../../src/backend/app/secrets';
import { INVITATION_ALPHABET } from '../../src/backend/modules/access/invitation';
import {
  RECOVERY_KEY_LENGTH,
  formatRecoveryKey,
  generateRecoveryKey,
  hasValidChecksum,
  isWellFormedRecoveryKey,
  normalizeRecoveryKey,
  recoveryDelayMs,
} from '../../src/backend/modules/access/recovery-key';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { removeStationData } from '../../src/backend/modules/sync/station';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import type { AccessStatus, GeneratedRecoveryKey, RecoveredAdministrator } from '../../src/core/contracts/api/access';
import { SECRET_PARAM } from '../../src/core/contracts/capture';
import { PosError } from '../../src/core/contracts/errors';
import { confirmationMatches } from '../../src/renderer/features/access/recovery-input';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
});

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const status = (app: BackendApp) => app.call('access.status') as Promise<AccessStatus>;
const codeOf = (e: PosError) => (e.details as { accountCode?: string } | undefined)?.accountCode;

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
async function workspace(opts: { secrets?: SecretStore; ownerCode?: string | null } = {}) {
  env = testEnv();
  const secrets = opts.secrets ?? new MemorySecretStore();
  const app = env.makeApp({ codeRequirement: 'by-team', secrets });
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const st = (await app.call('access.enableTeam', { confirm: true })) as AccessStatus;
  const ownerId = st.currentAccount!.id;
  const ownerCode = opts.ownerCode === undefined ? 'code-admin' : opts.ownerCode;
  if (ownerCode !== null) await app.call('access.setAccountCode', { accountId: ownerId, secret: ownerCode });
  return { app, dir, ownerId, secrets };
}

/** Génère puis confirme une clé (les deux temps), rend sa valeur affichée. */
async function confirmedKey(app: BackendApp, secret = 'code-admin'): Promise<string> {
  const g = (await app.call('access.generateRecoveryKey', { secret })) as GeneratedRecoveryKey;
  const groups = normalizeRecoveryKey(g.recoveryKey);
  await app.call('access.confirmRecoveryKey', { confirmSecret: `${groups.slice(5, 10)}-${groups.slice(15, 20)}` });
  return g.recoveryKey;
}

const recover = (app: BackendApp, accountId: string, recoverySecret: string, secret = 'nouveau-code') =>
  app.call('access.recoverAdministrator', { accountId, recoverySecret, secret }) as Promise<RecoveredAdministrator>;

/** Une clé syntaxiquement valable (somme de contrôle juste) mais fausse. */
const wrongKey = () => formatRecoveryKey(generateRecoveryKey());

const row = (app: BackendApp, key: string) => app.currentSession!.db.get<{ value: string }>('SELECT value FROM access_station_settings WHERE key = ?', key)?.value ?? null;

/** Tout ce que l'espace, le Journal, l'état et le coffre savent : sert à prouver qu'aucune valeur n'y figure. */
async function everything(app: BackendApp, secrets: SecretStore): Promise<string> {
  const db = app.currentSession!.db;
  const tables = db
    .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)
    .flatMap((t) => db.all<Record<string, unknown>>(`SELECT * FROM "${t.name}"`));
  const vault = secrets.keys('').map((k) => [k, secrets.get(k)]);
  return JSON.stringify([tables, await status(app), await app.call('history.list', { limit: 500 }), vault]);
}

describe('forme de la clé (§3.2)', () => {
  it('25 signes de l’alphabet de 31 (24 tirés + 1 de contrôle), en 5 groupes de 5', () => {
    expect(RECOVERY_KEY_LENGTH).toBe(25);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const k = generateRecoveryKey();
      expect(k).toHaveLength(25);
      for (const c of k) expect(INVITATION_ALPHABET).toContain(c);
      expect(isWellFormedRecoveryKey(k)).toBe(true);
      expect(formatRecoveryKey(k)).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/);
      seen.add(k);
    }
    expect(seen.size).toBe(200);
  });

  it('la somme de contrôle voit toute faute d’un signe et toute inversion de deux signes voisins', () => {
    for (let n = 0; n < 5; n++) {
      const k = generateRecoveryKey();
      expect(hasValidChecksum(k)).toBe(true);
      for (let i = 0; i < k.length; i++) {
        for (const c of INVITATION_ALPHABET) {
          if (c === k[i]) continue;
          expect(hasValidChecksum(k.slice(0, i) + c + k.slice(i + 1)), `${k} position ${i} → ${c}`).toBe(false);
        }
        if (i + 1 < k.length && k[i] !== k[i + 1]) {
          expect(hasValidChecksum(k.slice(0, i) + k[i + 1] + k[i] + k.slice(i + 2)), `${k} inversion ${i}`).toBe(false);
        }
      }
    }
  });

  it('saisie tolérante (casse, espaces, tirets) ; longueur et alphabet contrôlés avant tout compte', () => {
    const k = generateRecoveryKey();
    expect(normalizeRecoveryKey(` ${formatRecoveryKey(k).toLowerCase().replace(/-/g, ' ')} `)).toBe(k);
    expect(isWellFormedRecoveryKey(k.slice(1))).toBe(false);
    expect(isWellFormedRecoveryKey(`0${k.slice(1)}`)).toBe(false);
  });

  it('temporisation : 250 ms doublée, plafonnée à 15 minutes, jamais infinie', () => {
    expect(recoveryDelayMs(1)).toBe(250);
    expect(recoveryDelayMs(2)).toBe(500);
    expect(recoveryDelayMs(3)).toBe(1000);
    expect(recoveryDelayMs(13)).toBe(900_000);
    expect(recoveryDelayMs(500)).toBe(900_000);
  });

  it('tirage sans biais : la clé réutilise le tirage de l’invitation (rejet des octets ≥ 248)', () => {
    const feed = [255, 250, 248, 0, 1, 30, 31, 62, 247, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26];
    let at = 0;
    const source = (n: number) => Buffer.from(Array.from({ length: n }, () => feed[at++ % feed.length]!));
    const k = generateRecoveryKey(source);
    expect(k.slice(0, 6)).toBe('23Z22Z');
    expect(isWellFormedRecoveryKey(k)).toBe(true);
  });
});

describe('génération en deux temps (§3.2)', () => {
  it('rend la clé une fois ; rien n’est écrit tant qu’elle n’est pas confirmée (ni base, ni coffre, ni Journal)', async () => {
    const { app, secrets } = await workspace();
    const before = secrets.keys('');
    const events = (await app.call('history.list', { limit: 500 })).length;
    const g = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    expect(g.recoveryKey).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/);
    expect(g.confirmGroups).toEqual([2, 4]);
    expect(g.replacing).toBe(false);
    expect(Date.parse(g.expiresAt) - Date.now()).toBeLessThanOrEqual(10 * 60_000);
    expect(Date.parse(g.expiresAt) - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(row(app, 'recovery_key')).toBeNull();
    expect(secrets.keys('')).toEqual(before);
    expect((await app.call('history.list', { limit: 500 })).length).toBe(events);
    expect((await status(app)).recoveryKey).toEqual({ present: false, confirmed: false, createdAt: null, createdBy: null });
    expect(await everything(app, secrets)).not.toContain(normalizeRecoveryKey(g.recoveryKey));
  });

  it('abandon : aucune empreinte ; une nouvelle génération annule la précédente (l’ancienne ne peut plus être confirmée)', async () => {
    const { app } = await workspace();
    const first = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    const second = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    expect(second.recoveryKey).not.toBe(first.recoveryKey);
    const a = normalizeRecoveryKey(first.recoveryKey);
    const e = await err(app.call('access.confirmRecoveryKey', { confirmSecret: `${a.slice(5, 10)}${a.slice(15, 20)}` }));
    expect(codeOf(e)).toBe('recovery-confirm-mismatch');
    expect(row(app, 'recovery_key')).toBeNull();
    expect((await status(app)).recoveryKey.present).toBe(false);
  });

  it('dix minutes : passé ce délai, la confirmation est refusée et rien n’est écrit', async () => {
    const { app } = await workspace();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date());
    const g = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    vi.setSystemTime(Date.now() + 10 * 60_000 + 1000);
    const k = normalizeRecoveryKey(g.recoveryKey);
    const e = await err(app.call('access.confirmRecoveryKey', { confirmSecret: `${k.slice(5, 10)}${k.slice(15, 20)}` }));
    expect(codeOf(e)).toBe('recovery-nothing-pending');
    expect(row(app, 'recovery_key')).toBeNull();
  });

  it('un redémarrage entre la génération et la confirmation : rien à confirmer, rien d’écrit', async () => {
    const { app, dir, secrets } = await workspace();
    const g = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    app.dispose();
    const again = env.makeApp({ codeRequirement: 'by-team', secrets });
    await again.call('workspace.open', { directory: dir });
    const k = normalizeRecoveryKey(g.recoveryKey);
    const e = await err(again.call('access.confirmRecoveryKey', { confirmSecret: `${k.slice(5, 10)}${k.slice(15, 20)}` }));
    expect(codeOf(e)).toBe('recovery-nothing-pending');
    expect(row(again, 'recovery_key')).toBeNull();
  });

  it('un seul appel de confirmation : une saisie fausse abandonne la génération (aucune empreinte), même suivie de la bonne', async () => {
    const { app } = await workspace();
    const g = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    const k = normalizeRecoveryKey(g.recoveryKey);
    const e = await err(app.call('access.confirmRecoveryKey', { confirmSecret: `${k.slice(0, 5)}${k.slice(10, 15)}` }));
    expect(codeOf(e)).toBe('recovery-confirm-mismatch');
    const late = await err(app.call('access.confirmRecoveryKey', { confirmSecret: `${k.slice(5, 10)}${k.slice(15, 20)}` }));
    expect(codeOf(late)).toBe('recovery-nothing-pending');
    expect(row(app, 'recovery_key')).toBeNull();
  });

  it('exige le code de l’appelant (preuve) ; mauvais code : refusé, temporisé, tracé sans la valeur', async () => {
    const { app } = await workspace();
    expect(codeOf(await err(app.call('access.generateRecoveryKey', {})))).toBe('required');
    const bad = await err(app.call('access.generateRecoveryKey', { secret: 'pas-le-code' }));
    expect(codeOf(bad)).toBe('invalid');
    expect(JSON.stringify(await app.call('history.list', { limit: 100 }))).not.toContain('pas-le-code');
  });

  it('hors équipe, ou sans coffre (poste en dérogation) : refusée avec une explication claire', async () => {
    env = testEnv();
    const app = env.makeApp({ codeRequirement: 'by-team', secrets: new MemorySecretStore() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Solo' });
    expect((await err(app.call('access.generateRecoveryKey', {}))).code).toBe('VALIDATION');
    const sans = await workspace({ secrets: new MemorySecretStore(false), ownerCode: null });
    const e = await err(sans.app.call('access.generateRecoveryKey', {}));
    expect(codeOf(e)).toBe('no-vault');
  });
});

describe('confirmation et stockage (§3.3)', () => {
  it('saisie du 2ᵉ et du 4ᵉ groupe : active la clé ; empreinte seule dans les réglages du poste, jamais dans le coffre', async () => {
    const { app, secrets } = await workspace();
    const key = await confirmedKey(app);
    const st = await status(app);
    expect(st.recoveryKey).toMatchObject({ present: true, confirmed: true, createdBy: 'Testeur' });
    expect(typeof st.recoveryKey.createdAt).toBe('string');
    const stored = JSON.parse(row(app, 'recovery_key')!) as { record: string; createdAt: string; createdBy: string; confirmedAt: string };
    expect(JSON.parse(stored.record)).toMatchObject({ algo: 'scrypt' });
    expect(stored.confirmedAt).toBeTruthy();
    expect(secrets.keys('').filter((k) => /recover/i.test(k))).toEqual([]);
    const all = await everything(app, secrets);
    expect(all).not.toContain(normalizeRecoveryKey(key));
    expect(all).not.toContain(key);
    expect(all).not.toContain('code-admin');
    const created = (await app.call('history.list', { limit: 100 })).find((e) => e.action === 'access.recovery_key_created')!;
    expect(created).toBeDefined();
    // Genre d'historique propre au poste (`stationEventKinds`) : il ne compte pas dans la concordance avec le point.
    expect(created.entityKind).toBe('access_recovery');
    expect(BACKEND_MODULES.find((m) => m.id === 'access')!.replication?.stationEventKinds).toContain('access_recovery');
  });

  it('saisie des groupes tolérante (casse, espaces, tirets) mais pas d’un autre groupe', async () => {
    const { app } = await workspace();
    const g = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    const k = normalizeRecoveryKey(g.recoveryKey);
    await app.call('access.confirmRecoveryKey', { confirmSecret: ` ${k.slice(5, 10).toLowerCase()} - ${k.slice(15, 20).toLowerCase()} ` });
    expect((await status(app)).recoveryKey.confirmed).toBe(true);
  });

  it('régénération : exige la preuve ; l’ancienne clé reste valable tant que la nouvelle n’est pas confirmée ; remplacement tracé', async () => {
    const { app, ownerId } = await workspace();
    const old = await confirmedKey(app);
    const fresh = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
    expect(fresh.replacing).toBe(true);
    // Génération abandonnée (ici : pas encore confirmée) : l'ancienne fonctionne toujours.
    await app.call('access.leaveAccount');
    const used = await recover(app, ownerId, old);
    expect(used.recoveryKey.present).toBe(true);
    expect(used.recoveryKey.confirmed).toBe(false);
    // Une génération neuve, confirmée : remplace la clé et se trace « remplacée ».
    const key2 = await confirmedKey(app, 'nouveau-code');
    expect(key2).not.toBe(old);
    expect((await app.call('history.list', { limit: 200 })).filter((e) => e.action === 'access.recovery_key_replaced')).toHaveLength(0);
    const key3 = await confirmedKey(app, 'nouveau-code');
    expect(key3).not.toBe(key2);
    expect((await app.call('history.list', { limit: 200 })).filter((e) => e.action === 'access.recovery_key_replaced')).toHaveLength(1);
    await app.call('access.leaveAccount');
    expect(codeOf(await err(recover(app, ownerId, key2)))).toBe('recovery-invalid');
    await new Promise((r) => setTimeout(r, 300)); // l'échec ci-dessus a temporisé l'essai suivant (250 ms)
    expect((await recover(app, ownerId, key3)).currentAccount?.id).toBe(ownerId);
  });

  it('révocation : preuve exigée, empreinte supprimée, tracée ; ensuite aucune reprise possible', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    expect(codeOf(await err(app.call('access.revokeRecoveryKey', { secret: 'faux' })))).toBe('invalid');
    expect((await status(app)).recoveryKey.present).toBe(true);
    await sleep(300); // le code refusé ci-dessus a temporisé l'essai suivant (250 ms)
    const st = (await app.call('access.revokeRecoveryKey', { secret: 'code-admin' })) as AccessStatus;
    expect(st.recoveryKey).toEqual({ present: false, confirmed: false, createdAt: null, createdBy: null });
    expect(row(app, 'recovery_key')).toBeNull();
    expect((await app.call('history.list', { limit: 100 })).some((e) => e.action === 'access.recovery_key_revoked')).toBe(true);
    await app.call('access.leaveAccount');
    expect(codeOf(await err(recover(app, ownerId, key)))).toBe('recovery-none');
    // Rien à révoquer : l'erreur le dit.
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    expect(codeOf(await err(app.call('access.revokeRecoveryKey', { secret: 'code-admin' })))).toBe('recovery-none');
  });

  it('un compte qui ne détient pas « toutes les capacités » ne génère, ne confirme ni ne révoque rien', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await app.call('access.issueInvitation', { accountId: bob.id, secret: 'code-admin' });
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-de-bob' });
    for (const [m, p] of [
      ['access.generateRecoveryKey', { secret: 'code-de-bob' }],
      ['access.revokeRecoveryKey', { secret: 'code-de-bob' }],
    ] as const) {
      const e = await err(app.call(m, p));
      expect(e.code, m).toBe('FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' });
    expect((await status(app)).recoveryKey.present).toBe(false);
  });
});

describe('utilisation (§3.4)', () => {
  it('reprise : nouveau code choisi par le porteur, compte choisi, clé consommée, nouvelle clé émise, ancienne invalide', async () => {
    const { app, ownerId, secrets } = await workspace();
    const key = await confirmedKey(app);
    await app.call('access.leaveAccount');
    expect((await status(app)).currentAccount).toBeNull();
    const out = await recover(app, ownerId, key.toLowerCase(), 'code-choisi-par-le-porteur');
    expect(out.currentAccount?.id).toBe(ownerId);
    expect(out.newRecoveryKey.recoveryKey).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/);
    expect(out.newRecoveryKey.recoveryKey).not.toBe(key);
    // Nouvelle clé : présente mais pas encore confirmée, donc pas encore utilisable.
    expect(out.recoveryKey).toMatchObject({ present: true, confirmed: false });
    // Le code posé est celui du porteur ; l'ancien ne vaut plus.
    await app.call('access.leaveAccount');
    expect(codeOf(await err(app.call('access.selectAccount', { accountId: ownerId, secret: 'code-admin' })))).toBe('invalid');
    await sleep(300); // l'ancien code refusé a temporisé l'essai suivant (250 ms)
    expect((await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-choisi-par-le-porteur' })).currentAccount?.id).toBe(ownerId);
    // Ancienne clé : consommée.
    await app.call('access.leaveAccount');
    expect(codeOf(await err(recover(app, ownerId, key)))).toBe('recovery-none');
    // Nouvelle clé non confirmée : pas utilisable non plus.
    expect(codeOf(await err(recover(app, ownerId, out.newRecoveryKey.recoveryKey)))).toBe('recovery-none');
    // La confirmer (2ᵉ et 4ᵉ groupe) la rend utilisable.
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'code-choisi-par-le-porteur' });
    const n = normalizeRecoveryKey(out.newRecoveryKey.recoveryKey);
    await app.call('access.confirmRecoveryKey', { confirmSecret: `${n.slice(5, 10)}-${n.slice(15, 20)}` });
    expect((await status(app)).recoveryKey.confirmed).toBe(true);
    await app.call('access.leaveAccount');
    const again = await recover(app, ownerId, out.newRecoveryKey.recoveryKey, 'encore-un-code');
    expect(again.currentAccount?.id).toBe(ownerId);
    const all = await everything(app, secrets);
    for (const v of [key, normalizeRecoveryKey(key), out.newRecoveryKey.recoveryKey, normalizeRecoveryKey(out.newRecoveryKey.recoveryKey), again.newRecoveryKey.recoveryKey, 'code-choisi-par-le-porteur', 'encore-un-code']) {
      expect(all).not.toContain(v);
    }
  });

  it('Journal : « clé utilisée » (compte visé, sans valeur) et choix du compte tracés', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    await app.call('access.leaveAccount');
    await recover(app, ownerId, key);
    const events = await app.call('history.list', { limit: 200 });
    const used = events.find((e) => e.action === 'access.recovery_key_used')!;
    expect(used.entityKind).toBe('access_recovery');
    expect(used.entityId).toBe(ownerId);
    expect(JSON.stringify(used)).not.toContain(normalizeRecoveryKey(key));
    expect(JSON.stringify(used)).toMatch(/clé de récupération/i);
    expect(events.some((e) => e.action === 'access.account_selected')).toBe(true);
  });

  it('le porteur n’a pas besoin d’un compte : permise sans compte choisi, même sous un autre compte', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const inv = await app.call('access.issueInvitation', { accountId: bob.id, secret: 'code-admin' });
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'code-de-bob' });
    expect((await status(app)).currentAccount?.id).toBe(bob.id);
    expect((await recover(app, ownerId, key)).currentAccount?.id).toBe(ownerId);
  });

  it('nouveau code : 6 caractères au moins ; refus avant tout comptage et la clé reste entière', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    await app.call('access.leaveAccount');
    await expect(recover(app, ownerId, key, 'abc12')).rejects.toBeInstanceOf(PosError);
    expect(row(app, 'recovery_failures')).toBeNull();
    expect(row(app, 'recovery_key')).not.toBeNull();
    expect((await recover(app, ownerId, key, 'abc123')).currentAccount?.id).toBe(ownerId);
  });

  it('refus d’un compte non administrateur, d’un compte désactivé, d’un compte inconnu — sans compter d’échec ni consommer la clé', async () => {
    const { app, ownerId } = await workspace();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const dana = await app.call('access.createAccount', { name: 'Dana' });
    const roleId = (await app.call('access.assignments'))[0]!.roleId;
    await app.call('access.assign', { accountId: dana.id, roleId, scope: { kind: 'workspace' } });
    const key = await confirmedKey(app);
    await app.call('access.updateAccount', { id: dana.id, rev: dana.rev, active: false });
    await app.call('access.leaveAccount');
    expect(codeOf(await err(recover(app, bob.id, key)))).toBe('recovery-not-admin');
    const off = await err(recover(app, dana.id, key));
    expect(codeOf(off)).toBe('recovery-disabled');
    expect(off.message).toMatch(/désactiv/i);
    expect((await err(recover(app, 'inconnu', key))).code).toBe('NOT_FOUND');
    expect(row(app, 'recovery_failures')).toBeNull();
    expect((await recover(app, ownerId, key)).currentAccount?.id).toBe(ownerId);
  });

  it('somme de contrôle : une faute de frappe est reconnue avant tout essai et ne compte pas comme un échec', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    await app.call('access.leaveAccount');
    const k = normalizeRecoveryKey(key);
    const typo = `${k.slice(0, 7)}${k[7] === 'A' ? 'B' : 'A'}${k.slice(8)}`;
    for (const bad of [typo, k.slice(1), `${k}2`, '0'.repeat(25)]) {
      const e = await err(recover(app, ownerId, bad));
      expect(codeOf(e), bad).toBe('recovery-typo');
      expect(e.message).toMatch(/recopiez|vérifiez/i);
    }
    expect(row(app, 'recovery_failures')).toBeNull();
    // Aucune temporisation : la bonne clé passe tout de suite.
    expect((await recover(app, ownerId, key)).currentAccount?.id).toBe(ownerId);
  });

  it('clé fausse mais bien formée : refusée, comptée, temporisée (250 ms puis 500 ms…), tracée sans valeur', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    await app.call('access.leaveAccount');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date());
    const guess = wrongKey();
    const e1 = await err(recover(app, ownerId, guess));
    expect(codeOf(e1)).toBe('recovery-invalid');
    expect((e1.details as { retryAfterMs?: number }).retryAfterMs).toBe(250);
    const e2 = await err(recover(app, ownerId, wrongKey()));
    expect(codeOf(e2)).toBe('throttled');
    vi.setSystemTime(Date.now() + 251);
    const e3 = await err(recover(app, ownerId, wrongKey()));
    expect(codeOf(e3)).toBe('recovery-invalid');
    expect((e3.details as { retryAfterMs?: number }).retryAfterMs).toBe(500);
    vi.setSystemTime(Date.now() + 501);
    expect((await recover(app, ownerId, key)).currentAccount?.id).toBe(ownerId);
    expect(row(app, 'recovery_failures')).toBeNull();
    const denied = (await app.call('history.list', { limit: 200 })).filter((e) => e.action === 'access.denied');
    expect(JSON.stringify(denied)).not.toContain(normalizeRecoveryKey(guess));
  });

  it('compteur persistant : un redémarrage ne le remet pas à zéro ; jamais de blocage définitif (15 minutes au plus)', async () => {
    const { app, dir, ownerId, secrets } = await workspace();
    const key = await confirmedKey(app);
    await app.call('access.leaveAccount');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date());
    await err(recover(app, ownerId, wrongKey()));
    app.dispose();
    const again = env.makeApp({ codeRequirement: 'by-team', secrets });
    await again.call('workspace.open', { directory: dir });
    expect(codeOf(await err(recover(again, ownerId, key)))).toBe('throttled');
    // Treize échecs : le délai atteint le plafond de quinze minutes et n'augmente plus.
    for (let i = 0; i < 12; i++) {
      vi.setSystemTime(Date.now() + 16 * 60_000);
      const e = await err(recover(again, ownerId, wrongKey()));
      expect(codeOf(e)).toBe('recovery-invalid');
    }
    const persisted = JSON.parse(row(again, 'recovery_failures')!) as { count: number; notBefore: number };
    expect(persisted.count).toBe(13);
    expect(persisted.notBefore - Date.now()).toBeLessThanOrEqual(900_000);
    vi.setSystemTime(Date.now() + 16 * 60_000);
    const last = await err(recover(again, ownerId, wrongKey()));
    expect((last.details as { retryAfterMs?: number }).retryAfterMs).toBe(900_000);
    // Après l'attente, la bonne clé passe : la clé n'est jamais bloquée pour de bon.
    vi.setSystemTime(Date.now() + 16 * 60_000);
    expect((await recover(again, ownerId, key)).currentAccount?.id).toBe(ownerId);
    expect(row(again, 'recovery_failures')).toBeNull();
  }, 60_000);
});

describe('pannes que la clé rattrape (§3.1, §5)', () => {
  it('coffre vidé ou remplacé : les codes sont perdus, la clé (en base) fonctionne et rétablit un code', async () => {
    const { app, dir, ownerId } = await workspace();
    const key = await confirmedKey(app);
    app.dispose();
    const fresh = new MemorySecretStore();
    const other = env.makeApp({ codeRequirement: 'by-team', secrets: fresh });
    await other.call('workspace.open', { directory: dir });
    // L'administrateur reste protégé (repère du poste) mais son code n'est plus au coffre : plus aucune issue interne sans la clé.
    expect(codeOf(await err(other.call('access.selectAccount', { accountId: ownerId })))).toBe('missing-verifier');
    expect(row(other, 'recovery_key')).not.toBeNull();
    const out = await recover(other, ownerId, key, 'code-apres-panne');
    expect(out.currentAccount?.id).toBe(ownerId);
    expect(fresh.keys('access/pin.')).toEqual([`access/pin.${ownerId}`]);
    await other.call('access.leaveAccount');
    expect((await other.call('access.selectAccount', { accountId: ownerId, secret: 'code-apres-panne' })).currentAccount?.id).toBe(ownerId);
  });

  it('sauvegarde restaurée sur un poste neuf (coffre vide) : la clé fonctionne', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    const out = join(env.root, 'sauvegardes');
    mkdirSync(out, { recursive: true });
    const archive = join(out, 'espace.posbackup');
    await app.call('backup.create', { destination: archive, password: 'mot-de-passe-de-test' });
    const restored = env.makeApp({ codeRequirement: 'by-team', secrets: new MemorySecretStore() });
    const target = join(env.workspacesDir, 'restauree');
    await restored.call('backup.restore', { path: archive, directory: target, password: 'mot-de-passe-de-test' });
    await restored.call('workspace.open', { directory: target });
    expect((await status(restored)).recoveryKey).toMatchObject({ present: true, confirmed: true });
    expect((await recover(restored, ownerId, key, 'code-poste-neuf')).currentAccount?.id).toBe(ownerId);
  });

  it('poste qui rejoint : aucune clé (réglages du poste retirés à la jonction)', async () => {
    const { app, dir } = await workspace();
    await confirmedKey(app);
    const archive = join(env.root, 'etat.zip');
    await app.call('backup.create', { destination: archive });
    const copy = join(env.root, 'copie-jonction');
    await app.call('backup.restore', { path: archive, directory: copy });
    await removeStationData(copy, BACKEND_MODULES, 'join');
    const joined = env.makeApp({ codeRequirement: 'by-team', secrets: new MemorySecretStore() });
    await joined.call('workspace.open', { directory: copy });
    expect(row(joined, 'recovery_key')).toBeNull();
    expect((await status(joined)).recoveryKey).toEqual({ present: false, confirmed: false, createdAt: null, createdBy: null });
    // Le poste d'origine garde la sienne.
    expect((await status(app)).recoveryKey.present).toBe(true);
    expect(dir).toBeTruthy();
  });

  it('une ligne de clé illisible n’ouvre rien (jamais assimilée à « pas de code » ou à une clé valable)', async () => {
    const { app, ownerId } = await workspace();
    const key = await confirmedKey(app);
    await app.call('access.leaveAccount');
    app.currentSession!.db.run(`UPDATE access_station_settings SET value = '{"nimporte":1}' WHERE key = 'recovery_key'`);
    const e = await err(recover(app, ownerId, key));
    expect(['recovery-none', 'recovery-unreadable']).toContain(codeOf(e));
    expect((await status(app)).currentAccount).toBeNull();
  });
});

describe('écran et noyau d’accord sur la saisie de contrôle', () => {
  it('ce que l’écran juge juste, le noyau l’accepte ; ce qu’il juge faux, le noyau le refuse', async () => {
    const { app } = await workspace();
    for (const typedOf of [(g: string) => `${g.slice(5, 10)}-${g.slice(15, 20)}`, (g: string) => `${g.slice(15, 20)} ${g.slice(5, 10)}`, (g: string) => `${g.slice(0, 5)}${g.slice(10, 15)}`]) {
      const g = (await app.call('access.generateRecoveryKey', { secret: 'code-admin' })) as GeneratedRecoveryKey;
      const typed = typedOf(normalizeRecoveryKey(g.recoveryKey));
      const screen = confirmationMatches(g.recoveryKey, typed);
      let server = true;
      try {
        await app.call('access.confirmRecoveryKey', { confirmSecret: typed });
      } catch {
        server = false;
      }
      expect(server, typed).toBe(screen);
      await sleep(0);
    }
  });
});

describe('première pose du code de son propre compte (D-D)', () => {
  it('le schéma garde 4 caractères au moins (codes existants) ; le service exige 6 caractères à la première pose seulement', async () => {
    const { app, ownerId } = await workspace({ ownerCode: null });
    const shape = (API_PARAM_SCHEMAS['access.setAccountCode'] as unknown as { shape: { secret: { safeParse(v: string): { success: boolean } } } }).shape;
    expect(shape.secret.safeParse('abcd').success).toBe(true);
    expect(shape.secret.safeParse('abc').success).toBe(false);
    expect(codeOf(await err(app.call('access.setAccountCode', { accountId: ownerId, secret: 'abcde' })))).toBe('code-too-short');
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'abcdef' });
    // Un code déjà posé garde ses règles : le changer en 4 caractères reste possible (aucun code existant n'est touché).
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'abcd' });
  });
});

describe('limite écrite (LIMIT_NOTICE, demande 6 de C5b)', () => {
  it('l’état dit la clé de récupération (empreinte seule) et n’affirme plus qu’un compte sans code se prend sans preuve', async () => {
    const { app } = await workspace();
    const notice = (await status(app)).limitNotice;
    expect(notice).toMatch(/ne protège pas contre une personne qui accède directement aux fichiers/);
    expect(notice).toMatch(/Une clé de récupération, si elle a été créée, permet de reprendre un compte administrateur de ce poste ; elle n’est conservée que sous forme d’empreinte\./);
    expect(notice).toMatch(/invitation/);
    expect(notice).not.toMatch(/reste choisissable sans preuve/);
  });
});

describe('contrat et catalogue (§4.2)', () => {
  it('les paramètres secrets se nomment « …Secret » ou « secret » (jamais captés) ; les méthodes sont déclarées non captées', async () => {
    const methods = ['access.generateRecoveryKey', 'access.confirmRecoveryKey', 'access.recoverAdministrator', 'access.revokeRecoveryKey'] as const;
    const access = BACKEND_MODULES.find((m) => m.id === 'access')!;
    for (const m of methods) {
      const keys = Object.keys((API_PARAM_SCHEMAS[m] as unknown as { shape: Record<string, unknown> }).shape);
      expect(keys.length, m).toBeGreaterThan(0);
      for (const k of keys) if (k !== 'accountId') expect(SECRET_PARAM.test(k), `${m}.${k}`).toBe(true);
      expect(access.replication?.uncapturedMethods, m).toContain(m);
    }
    expect(Object.keys((API_PARAM_SCHEMAS['access.recoverAdministrator'] as unknown as { shape: Record<string, unknown> }).shape).sort()).toEqual(['accountId', 'recoverySecret', 'secret']);
    expect(Object.keys((API_PARAM_SCHEMAS['access.confirmRecoveryKey'] as unknown as { shape: Record<string, unknown> }).shape)).toEqual(['confirmSecret']);
  });

  it('la copie de l’espace ne sert jamais de passe : la copie brute du dossier n’ouvre aucun compte', async () => {
    const { app, dir, ownerId } = await workspace();
    await confirmedKey(app);
    app.dispose();
    const copy = join(env.root, 'copie-brute');
    cpSync(dir, copy, { recursive: true });
    const other = env.makeApp({ codeRequirement: 'by-team', secrets: new MemorySecretStore() });
    await other.call('workspace.open', { directory: copy });
    expect((await status(other)).recoveryKey.present).toBe(true);
    // Sans le coffre d'origine, l'administrateur reste protégé : la copie n'ouvre rien, seule la clé reprend le compte.
    await other.call('access.leaveAccount');
    expect(codeOf(await err(other.call('access.selectAccount', { accountId: ownerId })))).toBe('missing-verifier');
  });
});
