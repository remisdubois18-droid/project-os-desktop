/**
 * CH-96 (SEC-B-15 / SEC-92) — code local de sélection de compte sur un poste partagé, sur les API réelles :
 * les trois modes offerts (code par compte à la demande, politique du poste « code exigé », aucun code — le
 * défaut, comportement inchangé) ; empreinte scrypt dans le coffre du poste seul (jamais dans l'espace, le
 * journal ou les paramètres captés) ; sélection vérifiée par identifiant de compte (homonymes distincts) ;
 * invitation douce quand la politique exige un code ; temporisation progressive bornée ; code oublié retiré
 * par un compte qui peut modifier les comptes (tracé, aucune porte dérobée) ; coffre indisponible ou
 * verrouillé honnête (jamais un repli « sans vérifier »).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore, vaultLockedError, type SecretStore } from '../../src/backend/app/secrets';
import type { AccessStatus } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Coffre toujours « verrouillé » : chaque opération rend l'erreur dédiée (`details.vaultLocked`). */
const LOCKED_STORE: SecretStore = {
  available: () => true,
  set: () => {
    throw vaultLockedError();
  },
  get: () => {
    throw vaultLockedError();
  },
  delete: () => {
    throw vaultLockedError();
  },
  keys: () => {
    throw vaultLockedError();
  },
};

/** `codeRequirement: 'off'` (harnais) : ces essais décrivent le code à la demande ; le défaut produit est dans `code-defaut-equipe.test.ts`. */
async function setup(secrets?: SecretStore, codeRequirement: 'off' | 'by-team' = 'off'): Promise<{ app: BackendApp; dir: string; ownerId: string }> {
  env = testEnv();
  const app = env.makeApp({ codeRequirement, ...(secrets ? { secrets } : {}) });
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const st = (await app.call('access.enableTeam', { confirm: true })) as AccessStatus;
  return { app, dir, ownerId: st.currentAccount!.id };
}

/** Erreur API d'une épreuve de code : sous-type `details.accountCode` + temporisation éventuelle. */
async function codeErr(p: Promise<unknown>, kind: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe('VALIDATION');
    expect(((e as PosError).details as { accountCode?: string })?.accountCode).toBe(kind);
    return e as PosError;
  }
  throw new Error(`Erreur « ${kind} » attendue`);
}

describe('code local d’un compte (CH-96, SEC-B-15)', () => {
  it('harnais « off » : sans code, la sélection reste libre ; `hasCode` et `requireCode` à faux (réglage explicite du poste absent)', async () => {
    const { app } = await setup();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const status = (await app.call('access.status')) as AccessStatus;
    expect(status.requireCode).toBe(false);
    expect(status.codeRequirement.effective).toBe(false);
    expect(status.selectableAccounts.find((a) => a.id === bob.id)).toMatchObject({ hasCode: false });
    const sel = (await app.call('access.selectAccount', { accountId: bob.id })) as AccessStatus;
    expect(sel.currentAccount).toMatchObject({ id: bob.id, name: 'Bob' });
  });

  it('nouveau défaut produit (D-50) : en équipe, un compte sans code est invité à en poser un ; `requireCode` explicite reste faux', async () => {
    const { app } = await setup(undefined, 'by-team');
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const status = (await app.call('access.status')) as AccessStatus;
    expect(status.requireCode).toBe(false);
    expect(status.codeRequirement).toEqual({ effective: true, source: 'team-default' });
    await codeErr(app.call('access.selectAccount', { accountId: bob.id }), 'setup-required');
  });

  it('opt-in : code posé, exigé à la sélection ; faux refusé et temporisé ; bon accepté', async () => {
    const { app } = await setup();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    expect(await app.call('access.setAccountCode', { accountId: bob.id, secret: 'code-de-bob' })).toBeNull();
    const status = (await app.call('access.status')) as AccessStatus;
    expect(status.selectableAccounts.find((a) => a.id === bob.id)?.hasCode).toBe(true);
    // Sélection sans code : « required », aucun changement de compte n'a eu lieu.
    const req = await codeErr(app.call('access.selectAccount', { accountId: bob.id }), 'required');
    expect(req.message).toContain('protégé par un code');
    expect(((await app.call('access.status')) as AccessStatus).currentAccount?.id).not.toBe(bob.id);
    // Code faux : « invalid » + temporisation progressive ; jamais le code dans le message.
    const bad = await codeErr(app.call('access.selectAccount', { accountId: bob.id, secret: 'mauvais code' }), 'invalid');
    expect(bad.message).not.toContain('mauvais code');
    expect(((bad.details as { retryAfterMs?: number }).retryAfterMs ?? 0)).toBeGreaterThan(0);
    expect(((await app.call('access.status')) as AccessStatus).currentAccount?.id).not.toBe(bob.id);
    // Après la temporisation, le bon code sélectionne.
    await sleep(400);
    const sel = (await app.call('access.selectAccount', { accountId: bob.id, secret: 'code-de-bob' })) as AccessStatus;
    expect(sel.currentAccount).toMatchObject({ id: bob.id });
  });

  it('temporisation : essai pendant le délai → « throttled » ; le délai croît à chaque échec', async () => {
    const { app } = await setup();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'le code' });
    const first = await codeErr(app.call('access.selectAccount', { accountId: bob.id, secret: 'faux' }), 'invalid');
    const wait1 = (first.details as { retryAfterMs: number }).retryAfterMs;
    // Essai immédiat (avec un code, bon ou faux) : refus « throttled » sans consommer de tentative.
    const thr = await codeErr(app.call('access.selectAccount', { accountId: bob.id, secret: 'faux' }), 'throttled');
    expect((thr.details as { retryAfterMs: number }).retryAfterMs).toBeGreaterThan(0);
    // La demande sans code reste « required » (découverte), même pendant la temporisation.
    await codeErr(app.call('access.selectAccount', { accountId: bob.id }), 'required');
    // Une fois le délai passé, un nouvel essai compte à nouveau : délai progressif plus long.
    await sleep(wait1 + 50);
    const second = await codeErr(app.call('access.selectAccount', { accountId: bob.id, secret: 'encore faux' }), 'invalid');
    expect((second.details as { retryAfterMs: number }).retryAfterMs).toBeGreaterThan(wait1);
  });

  it('empreinte scrypt dans le coffre du poste seul : rien dans l’espace ni le journal', async () => {
    const store = new MemorySecretStore();
    const { app } = await setup(store);
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'mon-code-1234' });
    // Clé par identifiant de compte (jamais le nom — les homonymes gardent des codes distincts).
    const keys = store.keys('access/pin.');
    expect(keys).toEqual([`access/pin.${bob.id}`]);
    const verifier = store.get(`access/pin.${bob.id}`)!;
    expect(verifier).not.toContain('mon-code-1234');
    expect(JSON.parse(verifier)).toMatchObject({ v: 1, algo: 'scrypt', N: 32768, r: 8, p: 1 });
    // Ni le code ni l'empreinte dans les tables de l'espace (répliquées ou propres au poste).
    const db = app.currentSession!.db;
    const rows = db
      .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)
      .flatMap((t) => db.all<Record<string, unknown>>(`SELECT * FROM "${t.name}"`));
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain('mon-code-1234');
    expect(dump).not.toContain(verifier.slice(40));
    // Ni dans le journal (statuts, événements).
    const journal = await app.call('history.list', { limit: 200 });
    expect(JSON.stringify(journal)).not.toContain('mon-code-1234');
    // Code posé puis retiré : la clé disparaît du coffre.
    await app.call('access.clearAccountCode', { accountId: bob.id, secret: 'mon-code-1234' });
    expect(store.keys('access/pin.')).toEqual([]);
  });

  it('politique « code exigé » : invitation douce à la sélection, y compris pour le gestionnaire ; retrait libère', async () => {
    const { app, ownerId } = await setup();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    // La politique est un réglage du poste (toujours permise — elle ajoute une exigence, n'en retire jamais).
    const st = (await app.call('access.setStationPolicy', { requireCode: true })) as AccessStatus;
    expect(st.requireCode).toBe(true);
    // Bob n'a pas de code : « setup-required » — une invitation, pas un blocage ; rien n'a changé.
    await codeErr(app.call('access.selectAccount', { accountId: bob.id }), 'setup-required');
    expect(((await app.call('access.status')) as AccessStatus).currentAccount?.id).toBe(ownerId);
    // Fin du « premier arrivé » (C5, D-A) : poser le code d'un autre compte n'est plus libre sous l'exigence.
    await codeErr(app.call('access.setAccountCode', { accountId: bob.id, secret: 'pin-bob' }), 'invitation-required');
    // Le gestionnaire pose d'abord son propre code (compte courant : libre), invite Bob, qui choisit lui-même le sien.
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'pin-owner' });
    const inv = (await app.call('access.issueInvitation', { accountId: bob.id, secret: 'pin-owner' })) as { invitation: string };
    await app.call('access.claimAccount', { accountId: bob.id, invitationSecret: inv.invitation, secret: 'pin-bob' });
    expect(((await app.call('access.status')) as AccessStatus).currentAccount?.id).toBe(bob.id);
    await app.call('access.selectAccount', { accountId: ownerId, secret: 'pin-owner' });
    // Exigence retirée en connaissance de cause (avertissement, raison, preuve du code) : un compte sans code se choisit
    // de nouveau librement ; les codes posés restent exigés.
    await app.call('access.setStationPolicy', { requireCode: false, acknowledged: true, reason: 'poste personnel', secret: 'pin-owner' });
    const aline = await app.call('access.createAccount', { name: 'Aline' });
    await app.call('access.selectAccount', { accountId: aline.id });
    expect(((await app.call('access.status')) as AccessStatus).currentAccount?.id).toBe(aline.id);
    await codeErr(app.call('access.selectAccount', { accountId: bob.id }), 'required');
  });

  it('changer et retirer : preuve du code actuel ; retrait d’un code oublié par un gestionnaire, tracé', async () => {
    const { app, ownerId } = await setup();
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'ancien-code' });
    // Changer sans le code actuel : « current-required » pour Bob ; le gestionnaire peut aussi le faire (tracé).
    await app.call('access.selectAccount', { accountId: bob.id, secret: 'ancien-code' });
    await expect(app.call('access.setAccountCode', { accountId: bob.id, secret: 'nouveau-code' })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { accountCode: 'current-required' } });
    await codeErr(app.call('access.setAccountCode', { accountId: bob.id, currentSecret: 'faux-code', secret: 'nouveau-code' }), 'invalid');
    await sleep(400);
    await app.call('access.setAccountCode', { accountId: bob.id, currentSecret: 'ancien-code', secret: 'nouveau-code' });
    // L'ancien code ne vaut plus rien ; le nouveau oui. (Le gestionnaire n'a pas de code : sélection directe.)
    await app.call('access.selectAccount', { accountId: ownerId });
    await codeErr(app.call('access.selectAccount', { accountId: bob.id, secret: 'ancien-code' }), 'invalid');
    await sleep(400);
    await app.call('access.selectAccount', { accountId: bob.id, secret: 'nouveau-code' });
    // Retrait par Bob sans le code : refusé ; avec le code : retiré.
    await expect(app.call('access.clearAccountCode', { accountId: bob.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { accountCode: 'current-required' } });
    await app.call('access.clearAccountCode', { accountId: bob.id, secret: 'nouveau-code' });
    expect(((await app.call('access.status')) as AccessStatus).selectableAccounts.find((a) => a.id === bob.id)?.hasCode).toBe(false);
    // Code reposé puis « oublié » : le gestionnaire le retire SANS le connaître ; l'action est tracée.
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'code-oublie' });
    await app.call('access.selectAccount', { accountId: ownerId });
    await app.call('access.clearAccountCode', { accountId: bob.id });
    expect(((await app.call('access.status')) as AccessStatus).selectableAccounts.find((a) => a.id === bob.id)?.hasCode).toBe(false);
    const events = await app.call('history.list', { entityId: bob.id });
    const cleared = events.filter((e) => e.action === 'access.account_code_cleared');
    expect(cleared.length).toBeGreaterThanOrEqual(2);
    expect(((cleared[0]!.data as { summary?: string } | null)?.summary ?? '')).toContain('par un compte qui peut modifier les comptes');
    expect(JSON.stringify(events)).not.toContain('code-oublie');
  });

  it('homonymes : les codes sont attachés aux identifiants, jamais aux noms', async () => {
    const { app } = await setup();
    const a = await app.call('access.createAccount', { name: 'Alex D.' });
    const b = await app.call('access.createAccount', { name: 'Alex T.' });
    await app.call('access.setAccountCode', { accountId: a.id, secret: 'code-de-a' });
    // Le code de A ne dit rien de B : B se choisit librement, A demande le sien.
    await app.call('access.selectAccount', { accountId: b.id });
    expect(((await app.call('access.status')) as AccessStatus).currentAccount?.id).toBe(b.id);
    await codeErr(app.call('access.selectAccount', { accountId: a.id, secret: 'code-de-b' }), 'invalid');
    const status = (await app.call('access.status')) as AccessStatus;
    expect(status.selectableAccounts.find((x) => x.id === a.id)?.hasCode).toBe(true);
    expect(status.selectableAccounts.find((x) => x.id === b.id)?.hasCode).toBe(false);
  });

  it('persistance : le code exigé survit à la fermeture et réouverture de l’espace (coffre du poste)', async () => {
    const store = new MemorySecretStore();
    const { app, dir } = await setup(store);
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await app.call('access.setAccountCode', { accountId: bob.id, secret: 'persiste' });
    await app.call('workspace.close');
    const app2 = env.makeApp({ secrets: store });
    await app2.call('workspace.open', { directory: dir });
    await codeErr(app2.call('access.selectAccount', { accountId: bob.id }), 'required');
    const sel = (await app2.call('access.selectAccount', { accountId: bob.id, secret: 'persiste' })) as AccessStatus;
    expect(sel.currentAccount?.id).toBe(bob.id);
  });

  it('coffre indisponible ou verrouillé : honnête, jamais de repli « sans vérifier »', async () => {
    // Aucun chiffrement : poser un code est refusé (UNSUPPORTED), la sélection sans code continue.
    const { app } = await setup(new MemorySecretStore(false));
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await expect(app.call('access.setAccountCode', { accountId: bob.id, secret: 'un-code' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    await app.call('access.selectAccount', { accountId: bob.id });
    expect(((await app.call('access.status')) as AccessStatus).currentAccount?.id).toBe(bob.id);
    app.dispose();
    // Coffre verrouillé : `hasCode` indéterminé au statut, l'épreuve rend l'erreur de verrouillage
    // (l'interface déverrouille paresseusement puis réessaie — jamais « pas de code » par défaut).
    env = testEnv();
    const store = new MemorySecretStore();
    const appA = env.makeApp({ secrets: store });
    const dir = join(env.workspacesDir, 'ws2');
    await appA.call('workspace.create', { directory: dir, name: 'Équipe' });
    await appA.call('access.enableTeam', { confirm: true });
    const carl = await appA.call('access.createAccount', { name: 'Carl' });
    await appA.call('access.setAccountCode', { accountId: carl.id, secret: 'code-carl' });
    appA.dispose();
    const appB = env.makeApp({ secrets: LOCKED_STORE });
    await appB.call('workspace.open', { directory: dir });
    const st = (await appB.call('access.status')) as AccessStatus;
    expect(st.selectableAccounts.find((a) => a.id === carl.id)?.hasCode).toBeNull();
    const locked = await appB.call('access.selectAccount', { accountId: carl.id, secret: 'code-carl' }).then(() => null, (e) => e as PosError);
    expect(locked).toBeInstanceOf(PosError);
    expect((locked!.details as { vaultLocked?: boolean }).vaultLocked).toBe(true);
    // Même pour un compte sans code : l'épreuve ne peut pas affirmer « pas de code » sans lire le coffre —
    // l'erreur de verrouillage est rendue telle quelle (déverrouillage paresseux puis réessai), jamais un
    // « pas de code » par défaut qui contournerait la protection.
    const dana = await appB.call('access.createAccount', { name: 'Dana' });
    const locked2 = await appB.call('access.selectAccount', { accountId: dana.id }).then(() => null, (e) => e as PosError);
    expect((locked2!.details as { vaultLocked?: boolean }).vaultLocked).toBe(true);
  });
});
