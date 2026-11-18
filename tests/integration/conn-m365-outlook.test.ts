/**
 * Chantier CONN-M365 — Outlook et Microsoft 365 par Microsoft Graph (UC-39, UC-29, UC-32), par l'API réelle du backend,
 * contre un **faux fournisseur d'identité** et un **faux serveur Graph** locaux (aucun compte réel ; R-26 : jamais
 * « vérifié » sans compte réel). Preuve à citer pour l'état « testé sur serveur simulé » de l'entrée `microsoft-graph`
 * (demande M365-D4 de la fiche du chantier).
 *
 * Vérifie : création contrôlée (identifiant d'application saisi, jamais fourni), refus nets sans connexion, connexion
 * OAuth avec PKCE (adresse montrée avant, navigateur derrière une interface injectée et bornée), jetons dans le coffre
 * du poste seulement (ni espace, ni historique, ni réponse d'API, ni message d'erreur), renouvellement avec rotation
 * écrit avant usage, coffre en échec ou verrouillé, jeton refusé, déconnexion ; agenda d'une période proposé par
 * l'agenda entrant existant (rien n'entre sans `connectors.apply`) ; invitation et courriel avec aperçu exact, accord,
 * empreinte, accord à usage unique et trace sans le texte.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, vaultLockedError, type SecretStore } from '../../src/backend/app/secrets';
import { setOAuthBrowser } from '../../src/backend/modules/connectors/oauth-browser';
import type { M365Account } from '../../src/core/contracts/api/connectors';
import { parseIcs } from '../../src/core/connectors/ics';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedM365, type SimulatedEvent, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

let sim: SimulatedM365;
let env: TestEnv;
let app: BackendApp;
let store: MemorySecretStore;
let wsDir: string;
let projectId: string;
let clockAt: string | undefined;
/** Pannes du coffre commandées par un essai. */
let vault: { failSet: boolean; locked: boolean };

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());

function faultyStore(inner: SecretStore): SecretStore {
  return {
    available: () => inner.available(),
    set: (k, v) => {
      if (vault.locked) throw vaultLockedError();
      if (vault.failSet) throw new Error('disque plein');
      inner.set(k, v);
    },
    get: (k) => {
      if (vault.locked) throw vaultLockedError();
      return inner.get(k);
    },
    delete: (k) => inner.delete(k),
    keys: (p) => inner.keys(p),
  };
}

beforeEach(async () => {
  sim.reset();
  vault = { failSet: false, locked: false };
  clockAt = undefined;
  env = testEnv();
  store = new MemorySecretStore();
  app = env.makeApp({ secrets: faultyStore(store), clock: () => new Date(clockAt ?? Date.now()) });
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  setOAuthBrowser(null);
  // Ferme les écoutes locales encore ouvertes.
  for (const a of await app.call('connectors.m365Accounts').catch(() => [] as M365Account[])) if (a.state === 'pending') await app.call('connectors.m365Disconnect', { id: a.id }).catch(() => undefined);
  env.cleanup();
});

const create = (over: Partial<{ label: string; clientId: string; tenant: string; uses: { invitation: boolean; mail: boolean }; authority: string; graph: string }> = {}) =>
  app.call('connectors.m365Create', { label: 'Compte de Camille', clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: true, mail: true }, authority: sim.authority, graph: sim.graph, ...over });

const account = async (id: string) => (await app.call('connectors.m365Accounts')).find((a) => a.id === id)!;

async function waitFor(id: string, done: (a: M365Account) => boolean): Promise<M365Account> {
  for (let i = 0; i < 200; i++) {
    const a = await account(id);
    if (done(a)) return a;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}

async function connected(over: Parameters<typeof create>[0] = {}): Promise<M365Account> {
  const a = await create(over);
  const pending = await app.call('connectors.m365Connect', { id: a.id });
  expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
  return waitFor(a.id, (x) => x.state !== 'pending');
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

/** Aucun jeton émis par le faux fournisseur dans les fichiers de l'espace ni dans le texte donné. */
function expectNoTokenIn(...texts: string[]): void {
  expect(sim.issued.length).toBeGreaterThan(0);
  const haystacks = [...texts, ...filesUnder(env.root).map((f) => readFileSync(f).toString('latin1'))];
  for (const token of sim.issued) for (const h of haystacks) expect(h.includes(token)).toBe(false);
}

const event = (n: number, over: Partial<SimulatedEvent> = {}): SimulatedEvent => ({
  id: `AAMk-${n}`,
  iCalUId: `uid-outlook-${n}`,
  subject: `Réunion fictive ${n}`,
  bodyPreview: `Ordre du jour ${n}`,
  start: { dateTime: `2026-11-${String(19 + n).padStart(2, '0')}T09:30:00.0000000` },
  end: { dateTime: `2026-11-${String(19 + n).padStart(2, '0')}T10:30:00.0000000` },
  location: { displayName: 'Salle B' },
  ...over,
});

const graphCalls = (method: string, path: string) => sim.graphLog.filter((l) => l.method === method && l.path.startsWith(path));

describe('Microsoft 365 : compte, refus sans connexion', () => {
  it('catalogue jamais « vérifié » ; création contrôlée ; aucun réseau à la création', async () => {
    // État du catalogue laissé « conçu » jusqu'à l'intégration (demande M365-D4 de la fiche) ; jamais « vérifié » sans compte réel.
    const cat = await app.call('connectors.catalog');
    expect(cat.find((c) => c.id === 'microsoft-graph')!.statusLabel).not.toMatch(/vérifié/);
    await expect(create({ clientId: 'pas-un-guid' })).rejects.toMatchObject({ code: 'VALIDATION', details: [expect.objectContaining({ message: expect.stringMatching(/Identifiant d’application invalide/) })] });
    await expect(create({ authority: 'http://login.exemple.test' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(create({ graph: 'https://graph.exemple.test/v1.0' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const a = await create({ uses: { invitation: false, mail: false } });
    expect(a).toMatchObject({ state: 'disconnected', username: null, pending: null, lastError: null, scopes: ['offline_access', 'User.Read', 'Calendars.Read'], clientId: sim.clientId, tenant: sim.tenant, rev: 1 });
    // Adresses de Microsoft par défaut.
    const d = await app.call('connectors.m365Create', { label: 'Défaut', clientId: sim.clientId, tenant: 'exemple.onmicrosoft.com', uses: { invitation: true, mail: false } });
    expect(d).toMatchObject({ authority: 'https://login.microsoftonline.com', graph: 'https://graph.microsoft.com' });
    expect(sim.idpLog).toHaveLength(0);
    expect(sim.graphLog).toHaveLength(0);
  });

  it('refus nets sans connexion : test, agenda, aperçus et envois ; rien ne part', async () => {
    const a = await create();
    const refused = { code: 'VALIDATION', message: expect.stringMatching(/n’est pas connecté.*Rien n’a été lu ni envoyé/) };
    const mail = { id: a.id, projectId, to: ['alice@exemple.test'], subject: 'Compte rendu', body: 'Texte' };
    const invite = { id: a.id, projectId, subject: 'Comité', body: '', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', attendees: ['alice@exemple.test'] };
    expect(await app.call('connectors.m365Test', { id: a.id })).toMatchObject({ ok: false, error: expect.stringMatching(/n’est pas connecté/) });
    await expect(app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'agenda.ics') })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailPreview', mail)).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailSend', { ...mail, fingerprint: 'x', consent: true })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365InvitePreview', invite)).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365InviteSend', { ...invite, fingerprint: 'x', consent: true })).rejects.toMatchObject(refused);
    expect(sim.idpLog).toHaveLength(0);
    expect(sim.graphLog).toHaveLength(0);
    expect(existsSync(join(env.root, 'agenda.ics'))).toBe(false);
    expect(await app.call('connectors.m365Sends', { projectId })).toEqual([]);
  });
});

describe('Microsoft 365 : connexion OAuth', () => {
  it('adresse montrée avant ; PKCE ; jetons au coffre seulement ; profil lu ; rien dans l’espace ni l’historique', async () => {
    const a = await create();
    const pending = await app.call('connectors.m365Connect', { id: a.id });
    expect(pending).toMatchObject({ state: 'pending', pending: { opened: false, redirectUri: expect.stringMatching(/^http:\/\/localhost:\d+$/) } });
    const url = new URL(pending.pending!.authorizationUrl);
    expect(url.origin + url.pathname).toBe(`${sim.authority}/${sim.tenant}/oauth2/v2.0/authorize`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: sim.clientId, response_type: 'code', code_challenge_method: 'S256', scope: 'offline_access User.Read Calendars.ReadWrite Mail.Send', prompt: 'select_account' });
    expect(sim.idpLog).toHaveLength(0);
    await sim.approve(pending.pending!.authorizationUrl);
    const done = await waitFor(a.id, (x) => x.state !== 'pending');
    expect(done).toMatchObject({ state: 'connected', username: 'camille.essai@exemple.test', displayName: 'Camille Essai', pending: null, lastError: null });
    // Coffre du poste : une clé, liée à l'application et aux origines.
    expect(store.keys()).toEqual([`connectors/m365-${a.id}`]);
    const rec = JSON.parse(store.get(`connectors/m365-${a.id}`)!) as Record<string, unknown>;
    expect(rec).toMatchObject({ v: 2, kind: 'oauth2', clientId: sim.clientId, apiOrigin: sim.graph, tokenOrigin: sim.authority, account: 'camille.essai@exemple.test', accessToken: sim.issued[0], refreshToken: sim.issued[1] });
    const history = await app.call('history.list', {});
    expectNoTokenIn(JSON.stringify(done), JSON.stringify(history), JSON.stringify(await app.call('connectors.m365Accounts')));
    expect(JSON.stringify(history)).toMatch(/connecté/);
    const t = await app.call('connectors.m365Test', { id: a.id });
    expect(t).toMatchObject({ ok: true, error: null });
    expect(t.steps.map((s) => s.label)).toEqual(['Jeton', 'Profil']);
    // Persistance : l'état connecté tient au coffre et à l'espace, pas au processus.
    app.dispose();
    app = env.makeApp({ secrets: faultyStore(store) });
    await app.call('workspace.open', { directory: wsDir });
    expect(await account(a.id)).toMatchObject({ state: 'connected', username: 'camille.essai@exemple.test' });
  });

  it('navigateur ouvert par l’interface injectée, sur l’hôte du point de connexion seulement', async () => {
    const opened: string[] = [];
    setOAuthBrowser({ open: async (u) => void opened.push(u) });
    const a = await create();
    const pending = await app.call('connectors.m365Connect', { id: a.id });
    expect(pending.pending).toMatchObject({ opened: true });
    expect(opened).toEqual([pending.pending!.authorizationUrl]);
    // Une seconde demande remplace la première (l'ancienne écoute est fermée).
    const again = await app.call('connectors.m365Connect', { id: a.id });
    expect(again.pending!.redirectUri).not.toBe(pending.pending!.redirectUri);
    expect((await sim.approve(pending.pending!.authorizationUrl).catch(() => ({ status: 0 }))).status).not.toBe(200);
    await sim.approve(again.pending!.authorizationUrl);
    expect((await waitFor(a.id, (x) => x.state !== 'pending')).state).toBe('connected');
  });

  it('refus de la personne ou échange refusé : non connecté, cause lisible sans secret, coffre vide', async () => {
    const a = await create();
    const p = await app.call('connectors.m365Connect', { id: a.id });
    await sim.approve(p.pending!.authorizationUrl, { deny: true });
    const denied = await waitFor(a.id, (x) => x.state !== 'pending');
    expect(denied).toMatchObject({ state: 'disconnected', lastError: expect.stringMatching(/access_denied/) });
    const q = await app.call('connectors.m365Connect', { id: a.id });
    sim.options.tokenError = { status: 400, body: { error: 'invalid_client', error_description: 'AADSTS7000218: secret requis' } };
    const page = await sim.approve(q.pending!.authorizationUrl);
    const failed = await waitFor(a.id, (x) => x.state !== 'pending');
    expect(failed).toMatchObject({ state: 'disconnected', lastError: expect.stringMatching(/invalid_client.*AADSTS7000218/) });
    expect(failed.lastError).not.toContain(new URL(page.location).searchParams.get('code')!);
    expect(store.keys()).toEqual([]);
  });

  it('sans coffre utilisable, la connexion est refusée avant toute ouverture', async () => {
    app.dispose();
    app = env.makeApp({ secrets: new MemorySecretStore(false) });
    await app.call('workspace.open', { directory: wsDir });
    const a = await create();
    await expect(app.call('connectors.m365Connect', { id: a.id })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/jamais conservés en clair/) });
    expect((await account(a.id)).state).toBe('disconnected');
  });

  it('déconnexion : jetons effacés, appels refusés ensuite ; retrait : idem, révision contrôlée', async () => {
    const a = await connected();
    const off = await app.call('connectors.m365Disconnect', { id: a.id });
    expect(off).toMatchObject({ state: 'disconnected', username: 'camille.essai@exemple.test' });
    expect(store.keys()).toEqual([]);
    const before = sim.graphLog.length;
    await expect(app.call('connectors.m365MailPreview', { id: a.id, projectId, to: ['a@exemple.test'], subject: 's', body: 'b' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.graphLog).toHaveLength(before);
    const b = await connected({ label: 'Second' });
    await expect(app.call('connectors.m365Archive', { id: b.id, rev: b.rev + 5 })).rejects.toMatchObject({ code: 'CONFLICT' });
    const gone = await app.call('connectors.m365Archive', { id: b.id, rev: b.rev });
    expect(gone.archivedAt).not.toBeNull();
    expect(store.keys()).toEqual([]);
    expect((await app.call('connectors.m365Accounts')).map((x) => x.id)).toEqual([a.id]);
    expect((await app.call('connectors.m365Accounts', { includeArchived: true })).map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
    await expect(app.call('connectors.m365Connect', { id: b.id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });
});

describe('Microsoft 365 : compte personnel sur un poste partagé', () => {
  it('seul le compte Project OS qui a relié le compte Microsoft 365 s’en sert ; un autre administrateur ne peut que le déconnecter', async () => {
    const a = await connected();
    expect(a.mine).toBe(true);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Le passage en équipe ne retire pas le compte à la personne qui l'a relié.
    expect((await account(a.id)).mine).toBe(true);
    const other = await app.call('access.createAccount', { name: 'Rémi' });
    const role = await app.call('access.createRole', {
      name: 'Tout',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'admin' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: other.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: other.id });
    const before = [sim.idpLog.length, sim.graphLog.length];
    expect(await account(a.id)).toMatchObject({ mine: false, state: 'connected' });
    const refused = { code: 'FORBIDDEN', message: expect.stringMatching(/lui seul peut s’en servir.*Rien n’a été lu ni envoyé/) };
    await expect(app.call('connectors.m365Connect', { id: a.id })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailPreview', { id: a.id, projectId, to: ['x@exemple.test'], subject: 's', body: 'b' })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailSend', { id: a.id, projectId, to: ['x@exemple.test'], subject: 's', body: 'b', fingerprint: 'x', consent: true })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365InvitePreview', { id: a.id, projectId, subject: 's', body: '', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', attendees: ['x@exemple.test'] })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'a.ics') })).rejects.toMatchObject(refused);
    expect(await app.call('connectors.m365Test', { id: a.id })).toMatchObject({ ok: false, error: expect.stringMatching(/lui seul peut s’en servir/) });
    expect([sim.idpLog.length, sim.graphLog.length]).toEqual(before);
    expect(existsSync(join(env.root, 'a.ics'))).toBe(false);
    // Le propriétaire s'en sert toujours.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
    // Un autre administrateur peut effacer les jetons (sens sûr), jamais s'en servir.
    await app.call('access.selectAccount', { accountId: other.id });
    expect(await app.call('connectors.m365Disconnect', { id: a.id })).toMatchObject({ state: 'disconnected', mine: false });
    expect(store.keys()).toEqual([]);
    // Connexion ouverte par le propriétaire : son adresse d'autorisation (qui porte le `state`) n'est rendue qu'à lui.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('connectors.m365Connect', { id: a.id })).pending).not.toBeNull();
    await app.call('access.selectAccount', { accountId: other.id });
    expect(await account(a.id)).toMatchObject({ state: 'pending', mine: false, pending: null });
  });
});

describe('Microsoft 365 : jetons renouvelés', () => {
  it('jeton proche de l’échéance : renouvelé avant l’appel, rotation écrite au coffre avant usage, ancien jamais renvoyé', async () => {
    sim.options.expiresIn = 30;
    const a = await connected();
    const [access1, refresh1] = sim.issued;
    sim.graphLog.length = 0;
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
    const [, , access2, refresh2] = sim.issued;
    expect(sim.graphLog.map((l) => l.authorization)).toEqual([`Bearer ${access2}`]);
    expect(JSON.parse(store.get(`connectors/m365-${a.id}`)!)).toMatchObject({ accessToken: access2, refreshToken: refresh2 });
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
    const refreshes = sim.idpLog.filter((l) => l.params.grant_type === 'refresh_token').map((l) => l.params.refresh_token);
    expect(refreshes).toEqual([refresh1, refresh2]);
    expect(sim.graphLog.some((l) => l.authorization === `Bearer ${access1}`)).toBe(false);
  });

  it('appels simultanés : un seul renouvellement', async () => {
    sim.options.expiresIn = 30;
    const a = await connected();
    sim.options.expiresIn = 3600;
    await Promise.all([app.call('connectors.m365Test', { id: a.id }), app.call('connectors.m365Test', { id: a.id }), app.call('connectors.m365Test', { id: a.id })]);
    expect(sim.idpLog.filter((l) => l.params.grant_type === 'refresh_token')).toHaveLength(1);
  });

  it('jeton d’accès refusé par Graph (401) : un renouvellement, une reprise ; jeton de rafraîchissement refusé : reconnexion, rien d’autre ne part', async () => {
    const a = await connected();
    sim.validAccess.clear();
    sim.graphLog.length = 0;
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
    expect(sim.graphLog.map((l) => l.authorization)).toEqual([`Bearer ${sim.issued[0]}`, `Bearer ${sim.issued[2]}`]);
    // Le faux fournisseur refuse maintenant le jeton de rafraîchissement.
    sim.validAccess.clear();
    sim.options.tokenError = { status: 400, body: { error: 'invalid_grant', error_description: `AADSTS700082: jeton expiré ${sim.issued[3]}` } };
    const t = await app.call('connectors.m365Test', { id: a.id });
    expect(t).toMatchObject({ ok: false, error: expect.stringMatching(/Reconnexion nécessaire/) });
    for (const token of sim.issued) expect(JSON.stringify(t)).not.toContain(token);
    expect((await account(a.id)).state).toBe('reconnect');
    const [idp, graph] = [sim.idpLog.length, sim.graphLog.length];
    await expect(app.call('connectors.m365MailPreview', { id: a.id, projectId, to: ['a@exemple.test'], subject: 's', body: 'b' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Reconnexion nécessaire/) });
    expect([sim.idpLog.length, sim.graphLog.length]).toEqual([idp, graph]);
    // Une reconnexion rétablit le compte.
    const p = await app.call('connectors.m365Connect', { id: a.id });
    await sim.approve(p.pending!.authorizationUrl);
    expect((await waitFor(a.id, (x) => x.state !== 'pending')).state).toBe('connected');
  });

  it('coffre en échec après la rotation : jetons gardés en mémoire pour la session, reconnexion ensuite ; l’ancien jeton n’est jamais renvoyé, même après redémarrage', async () => {
    sim.options.expiresIn = 30;
    const a = await connected();
    const refresh1 = sim.issued[1]!;
    vault.failSet = true;
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
    const sent = () => sim.idpLog.filter((l) => l.params.grant_type === 'refresh_token').map((l) => l.params.refresh_token);
    expect(sent().filter((r) => r === refresh1)).toHaveLength(1);
    expect((await account(a.id)).state).toBe('reconnect');
    // Redémarrage : le coffre porte encore l'ancien jeton, qui ne doit plus jamais partir.
    vault.failSet = false;
    app.dispose();
    app = env.makeApp({ secrets: faultyStore(store) });
    await app.call('workspace.open', { directory: wsDir });
    expect(JSON.parse(store.get(`connectors/m365-${a.id}`)!)).toMatchObject({ refreshToken: refresh1 });
    const before = [sim.idpLog.length, sim.graphLog.length];
    expect(await app.call('connectors.m365Test', { id: a.id })).toMatchObject({ ok: false, error: expect.stringMatching(/Reconnexion nécessaire/) });
    expect([sim.idpLog.length, sim.graphLog.length]).toEqual(before);
    expect(sent().filter((r) => r === refresh1)).toHaveLength(1);
  });

  it('déconnexion ou reconnexion pendant un renouvellement : les jetons du renouvellement ne sont écrits nulle part', async () => {
    sim.options.expiresIn = 30;
    const a = await connected();
    sim.options.tokenDelayMs = 150;
    const running = app.call('connectors.m365Test', { id: a.id });
    await new Promise((r) => setTimeout(r, 40));
    await app.call('connectors.m365Disconnect', { id: a.id });
    expect(await running).toMatchObject({ ok: false, error: expect.stringMatching(/n’est pas connecté/) });
    expect(store.keys()).toEqual([]);
    expect(await account(a.id)).toMatchObject({ state: 'disconnected' });
    expect(sim.graphLog.filter((l) => l.authorization === `Bearer ${sim.issued[2]}`)).toHaveLength(0);
    // Reconnexion pendant un renouvellement : le coffre garde les jetons du nouveau consentement.
    sim.options.tokenDelayMs = 0;
    const p = await app.call('connectors.m365Connect', { id: a.id });
    await sim.approve(p.pending!.authorizationUrl);
    await waitFor(a.id, (x) => x.state !== 'pending');
    sim.options.tokenDelayMs = 150;
    const second = app.call('connectors.m365Test', { id: a.id });
    await new Promise((r) => setTimeout(r, 40));
    sim.options.tokenDelayMs = 0;
    const q = await app.call('connectors.m365Connect', { id: a.id });
    await sim.approve(q.pending!.authorizationUrl);
    const fresh = sim.issued.slice(-2);
    await second;
    await new Promise((r) => setTimeout(r, 200));
    expect(JSON.parse(store.get(`connectors/m365-${a.id}`)!)).toMatchObject({ accessToken: fresh[0], refreshToken: fresh[1] });
    expect(await account(a.id)).toMatchObject({ state: 'connected' });
  });

  it('aperçu ou relevé demandé pendant un renouvellement : il attend sa fin au lieu de refuser « Reconnexion nécessaire »', async () => {
    sim.options.expiresIn = 30;
    const a = await connected();
    sim.options.expiresIn = 3600;
    sim.options.tokenDelayMs = 150;
    const running = app.call('connectors.m365Test', { id: a.id });
    await new Promise((r) => setTimeout(r, 40));
    // Le renouvellement est parti (compte marqué « à reconnecter » dans l'espace le temps de l'échange).
    const preview = await app.call('connectors.m365MailPreview', { id: a.id, projectId, to: ['a@exemple.test'], subject: 's', body: 'b' });
    expect(preview.from).toBe('camille.essai@exemple.test');
    const reading = app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'pendant.ics') });
    expect((await running).ok).toBe(true);
    expect(await reading).toMatchObject({ events: 0 });
    expect(sim.idpLog.filter((l) => l.params.grant_type === 'refresh_token')).toHaveLength(1);
    // Renouvellement qui échoue pour de bon : l'appel qui attendait reçoit le refus, sans rien envoyer.
    sim.validAccess.clear();
    sim.options.tokenError = { status: 400, body: { error: 'invalid_grant' } };
    const failing = app.call('connectors.m365Test', { id: a.id });
    await new Promise((r) => setTimeout(r, 40));
    await expect(app.call('connectors.m365MailPreview', { id: a.id, projectId, to: ['a@exemple.test'], subject: 's', body: 'b' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Reconnexion nécessaire/) });
    expect((await failing).ok).toBe(false);
  });

  it('renouvellement non abouti (erreur du service de connexion) : le compte reste connecté, l’appel suivant aboutit', async () => {
    sim.options.expiresIn = 30;
    const a = await connected();
    sim.options.tokenError = { status: 500, body: { error: 'server_error' } };
    expect(await app.call('connectors.m365Test', { id: a.id })).toMatchObject({ ok: false, error: expect.stringMatching(/server_error.*Rien n’a été lu ni envoyé/) });
    expect((await account(a.id)).state).toBe('connected');
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
  });

  it('coffre verrouillé : invite de déverrouillage, aucun renouvellement, aucun appel', async () => {
    const a = await connected();
    vault.locked = true;
    const before = [sim.idpLog.length, sim.graphLog.length];
    expect((await account(a.id)).state).toBe('locked');
    await expect(app.call('connectors.m365MailPreview', { id: a.id, projectId, to: ['a@exemple.test'], subject: 's', body: 'b' })).rejects.toMatchObject({ code: 'VALIDATION', details: { vaultLocked: true } });
    await expect(app.call('connectors.m365Connect', { id: a.id })).rejects.toMatchObject({ details: { vaultLocked: true } });
    expect([sim.idpLog.length, sim.graphLog.length]).toEqual(before);
    vault.locked = false;
    expect((await account(a.id)).state).toBe('connected');
  });
});

describe('Microsoft 365 : agenda d’une période → réunions proposées', () => {
  it('relevé paginé écrit en .ics, proposé par l’agenda entrant ; rien n’entre avant l’accord ; relecture sans doublon', async () => {
    sim.events.push(event(1), event(2), event(3, { isCancelled: true }), event(20, { start: { dateTime: '2026-12-09T09:00:00.0000000' }, end: { dateTime: '2026-12-09T10:00:00.0000000' } }));
    sim.options.pageSize = 2;
    const a = await connected();
    const file = join(env.root, 'agenda-outlook.ics');
    sim.graphLog.length = 0;
    const r = await app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file });
    expect(r).toMatchObject({ filePath: file, from: '2026-11-01', to: '2026-11-30', events: 3, skipped: 0, withheld: 0, alreadyInProject: 0, problems: [], created: true });
    const views = graphCalls('GET', '/v1.0/me/calendarView');
    expect(views).toHaveLength(2);
    const q = new URL(`http://x${views[0]!.path}`).searchParams;
    expect([q.get('startDateTime'), q.get('endDateTime')]).toEqual(['2026-11-01T00:00:00', '2026-12-01T00:00:00']);
    expect(views[0]!.prefer).toBe(`outlook.timezone="${r.timeZone}"`);
    expect(sim.graphLog.every((l) => l.method === 'GET')).toBe(true);
    // Le fichier est un agenda iCalendar ordinaire, relu par le lecteur existant.
    const parsed = parseIcs(readFileSync(file, 'utf8'));
    expect(parsed.problems).toEqual([]);
    expect(parsed.events.map((e) => [e.uid, e.summary, e.date, e.time, e.status])).toEqual([
      ['uid-outlook-1', 'Réunion fictive 1', '2026-11-20', '09:30', null],
      ['uid-outlook-2', 'Réunion fictive 2', '2026-11-21', '09:30', null],
      ['uid-outlook-3', 'Réunion fictive 3', '2026-11-22', '09:30', 'CANCELLED'],
    ]);
    // Connexion d'agenda entrant existante, type « réunion », analyse rendue ; aucun objet créé.
    const conn = await app.call('connectors.get', { id: r.connectionId });
    expect(conn).toMatchObject({ kind: 'calendar', transport: 'file', filePath: file, typeKey: 'reunion', calendar: { direction: 'incoming' } });
    expect(r.analysis.problems).toEqual([]);
    // Par défaut **aucun** événement n'est retenu : chaque ligne nouvelle est proposée « ne pas ajouter » (choix ligne à ligne).
    // (L'agenda entrant compte en « signalés » l'événement annulé et les deux lignes laissées de côté.)
    expect(r.analysis.counts).toMatchObject({ toProject: 0, toFile: 0, signals: 3, errors: 0 });
    const proposed = r.entries.filter((e) => e.rowId && r.choices.rows?.[e.rowId] === 'skip');
    expect(proposed.map((e) => [e.subject, e.start, e.end, e.allDay])).toEqual([
      ['Réunion fictive 1', '2026-11-20T09:30:00', '2026-11-20T10:30:00', false],
      ['Réunion fictive 2', '2026-11-21T09:30:00', '2026-11-21T10:30:00', false],
    ]);
    expect(r.entries.find((e) => e.subject === 'Réunion fictive 3')).toMatchObject({ cancelled: true });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    // Accord : l'application confirmée de l'agenda entrant, inchangée.
    await expect(app.call('connectors.apply', { id: r.connectionId, fingerprint: 'autre' })).rejects.toMatchObject({ code: 'CONFLICT' });
    // L'empreinte du relevé ne vaut qu'avec ses choix (rien de retenu) : sans eux, refus ; avec eux, rien n'entre.
    await expect(app.call('connectors.apply', { id: r.connectionId, fingerprint: r.analysis.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    // La personne retient les deux lignes, une à une ; l'analyse refaite donne l'empreinte de son choix.
    const all = { rows: Object.fromEntries(proposed.map((e) => [e.rowId!, 'create' as const])) };
    const chosen = await app.call('connectors.analyse', { id: r.connectionId, choices: all });
    expect(chosen.counts).toMatchObject({ toProject: 2 });
    await app.call('connectors.apply', { id: r.connectionId, fingerprint: chosen.fingerprint, choices: all });
    const items = await app.call('items.list', { projectId });
    expect(items.map((i) => ({ type: i.typeKey, title: i.title, date: i.fields.date_reunion, origin: i.origin.kind })).sort((x, y) => x.title.localeCompare(y.title))).toEqual([
      { type: 'reunion', title: 'Réunion fictive 1', date: '2026-11-20', origin: 'connector' },
      { type: 'reunion', title: 'Réunion fictive 2', date: '2026-11-21', origin: 'connector' },
    ]);
    expect(String(items[0]!.fields.description)).toMatch(/Ordre du jour \d\nLieu : Salle B/);
    // Second relevé de la même période : même connexion, rien à faire.
    const again = await app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file });
    // L'événement annulé reste signalé par l'agenda entrant, jamais créé ni supprimé.
    expect(again).toMatchObject({ connectionId: r.connectionId, created: false, analysis: { problems: [], counts: { toProject: 0, toFile: 0, unchanged: 2, signals: 1, errors: 0 } } });
    expect(await app.call('items.list', { projectId })).toHaveLength(items.length);
    expectNoTokenIn(readFileSync(file, 'utf8'), JSON.stringify(r));
  });

  it('I1 — événements privés, personnels ou confidentiels écartés par défaut et dits ; date et heure rendues ; une seule ligne retenue n’ajoute qu’elle', async () => {
    sim.events.push(
      event(1),
      event(2, { subject: 'Rendez-vous médical', bodyPreview: 'Cabinet du docteur', sensitivity: 'private' }),
      event(3, { subject: 'Anniversaire', sensitivity: 'personal' }),
      event(4, { subject: 'Entretien annuel', sensitivity: 'confidential' }),
      event(5, { subject: 'Point budget', sensitivity: 'normal' }),
      event(6, { subject: 'Valeur inconnue', sensitivity: 'autreChose' }),
    );
    const a = await connected();
    const file = join(env.root, 'agenda.ics');
    sim.graphLog.length = 0;
    const r = await app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file });
    // La confidentialité est demandée à Graph.
    expect(new URL(`http://x${graphCalls('GET', '/v1.0/me/calendarView')[0]!.path}`).searchParams.get('$select')!.split(',')).toContain('sensitivity');
    // Écartés : ni dans le fichier, ni dans la réponse, ni dans l'analyse ; leur nombre est dit, jamais leur objet.
    expect(r).toMatchObject({ events: 2, withheld: 4, skipped: 0 });
    const ics = readFileSync(file, 'utf8');
    const answer = JSON.stringify(r);
    for (const secret of ['Rendez-vous médical', 'Cabinet du docteur', 'Anniversaire', 'Entretien annuel', 'Valeur inconnue']) {
      expect(ics).not.toContain(secret);
      expect(answer).not.toContain(secret);
    }
    expect(r.entries.map((e) => [e.subject, e.start, e.end, e.sensitivity])).toEqual([
      ['Réunion fictive 1', '2026-11-20T09:30:00', '2026-11-20T10:30:00', 'normal'],
      ['Point budget', '2026-11-24T09:30:00', '2026-11-24T10:30:00', 'normal'],
    ]);
    expect(r.analysis.rows.map((x) => x.title).sort()).toEqual(['Point budget', 'Réunion fictive 1']);
    // Rien n'est retenu d'office ; la personne ne retient que « Point budget ».
    expect(r.analysis.counts.toProject).toBe(0);
    const row = r.entries.find((e) => e.subject === 'Point budget')!.rowId!;
    const choices = { rows: { ...r.choices.rows, [row]: 'create' as const } };
    const chosen = await app.call('connectors.analyse', { id: r.connectionId, choices });
    await app.call('connectors.apply', { id: r.connectionId, fingerprint: chosen.fingerprint, choices });
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Point budget']);
    // Sur demande explicite, les événements marqués sont lus — toujours sans être retenus d'office — et leur marque est rendue.
    const file2 = join(env.root, 'agenda-complet.ics');
    const full = await app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file2, includeSensitive: true });
    expect(full).toMatchObject({ events: 6, withheld: 0 });
    expect(full.entries.map((e) => e.sensitivity)).toEqual(['normal', 'private', 'personal', 'confidential', 'normal', 'private']);
    expect(full.analysis.counts.toProject).toBe(0);
    expect(await app.call('items.list', { projectId })).toHaveLength(1);
  });

  it('I2 — invitation envoyée depuis une réunion du projet : identifiants de l’événement gardés dans la trace ; au relevé, cet événement n’est pas proposé en doublon', async () => {
    const a = await connected();
    const meeting = await app.call('items.create', { projectId, typeKey: 'reunion', title: 'Comité de pilotage', fields: { date_reunion: '2026-11-20' } });
    const input = { id: a.id, projectId, meetingId: meeting.id, subject: 'Comité de pilotage', body: 'Ordre du jour.', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', attendees: ['alice@exemple.test'] };
    const preview = await app.call('connectors.m365InvitePreview', input);
    const trace = await app.call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    expect(trace).toMatchObject({ outcome: 'sent', eventId: 'evenement-1', eventICalUId: 'uid-cree-1' });
    // Une invitation hors de toute réunion du projet : son événement, lui, reste proposable.
    const free = { ...input, meetingId: undefined, subject: 'Atelier libre', start: '2026-11-21T14:00', end: '2026-11-21T15:00' };
    const freeTrace = await app.call('connectors.m365InviteSend', { ...free, fingerprint: (await app.call('connectors.m365InvitePreview', free)).fingerprint, consent: true });
    expect(freeTrace).toMatchObject({ meetingId: null, eventICalUId: 'uid-cree-2' });
    sim.events.push(event(7));
    const r = await app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'agenda.ics') });
    expect(r).toMatchObject({ events: 2, alreadyInProject: 1 });
    expect(r.entries.map((e) => e.subject).sort()).toEqual(['Atelier libre', 'Réunion fictive 7']);
    expect(r.analysis.rows.map((x) => x.title)).not.toContain('Comité de pilotage');
    expect(readFileSync(join(env.root, 'agenda.ics'), 'utf8')).not.toContain('uid-cree-1');
    // Même en retenant tout ce qui est proposé, la réunion du projet n'est pas doublée.
    const all = { rows: Object.fromEntries(r.entries.filter((e) => e.rowId).map((e) => [e.rowId!, 'create' as const])) };
    const chosen = await app.call('connectors.analyse', { id: r.connectionId, choices: all });
    await app.call('connectors.apply', { id: r.connectionId, fingerprint: chosen.fingerprint, choices: all });
    expect((await app.call('items.list', { projectId })).filter((i) => i.title === 'Comité de pilotage')).toHaveLength(1);
    // Réponse de Graph sans identifiants : la trace le dit (aucun lien), l'envoi reste tracé comme abouti.
    sim.options.omitEventIds = true;
    const other = { ...input, subject: 'Sans identifiants', start: '2026-11-25T09:00', end: '2026-11-25T10:00' };
    const noIds = await app.call('connectors.m365InviteSend', { ...other, fingerprint: (await app.call('connectors.m365InvitePreview', other)).fingerprint, consent: true });
    expect(noIds).toMatchObject({ outcome: 'sent', eventId: null, eventICalUId: null });
  });

  it('refus avant tout réseau : période, fichier dans l’espace, fichier étranger existant, projet sans type réunion', async () => {
    const a = await connected();
    sim.graphLog.length = 0;
    const base = { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30' };
    await expect(app.call('connectors.m365Agenda', { ...base, to: '2026-10-01', filePath: join(env.root, 'a.ics') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/période/i) });
    await expect(app.call('connectors.m365Agenda', { ...base, to: '2028-01-01', filePath: join(env.root, 'a.ics') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/366 jours/) });
    await expect(app.call('connectors.m365Agenda', { ...base, filePath: join(env.root, 'a.txt') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/\.ics/) });
    await expect(app.call('connectors.m365Agenda', { ...base, filePath: 'relatif.ics' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('connectors.m365Agenda', { ...base, filePath: join(wsDir, 'a.ics') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/hors du dossier de l’espace/) });
    const foreign = join(env.root, 'mon-agenda.ics');
    writeFileSync(foreign, 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Autre//FR\r\nEND:VCALENDAR\r\n');
    await expect(app.call('connectors.m365Agenda', { ...base, filePath: foreign })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/n’a pas été écrit par Project OS/) });
    expect(readFileSync(foreign, 'utf8')).toContain('-//Autre//FR');
    await expect(app.call('connectors.m365Agenda', { ...base, typeKey: 'action', filePath: join(env.root, 'a.ics') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/réunion/) });
    expect(sim.graphLog).toHaveLength(0);
    expect(existsSync(join(env.root, 'a.ics'))).toBe(false);
  });

  it('lien suivant vers une autre origine ou hors de l’API : refusé, le jeton n’y part jamais, aucun fichier écrit', async () => {
    sim.events.push(event(1), event(2), event(3));
    sim.options.pageSize = 2;
    const a = await connected();
    const file = join(env.root, 'a.ics');
    for (const next of [`${sim.authority}/v1.0/me/calendarView?$skip=2`, `${sim.graph}/v2.0/ailleurs`, `${sim.graph}/v1.0evil/me`]) {
      sim.options.nextLink = next;
      sim.idpLog.length = 0;
      await expect(app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/adresse refusée/) });
      expect(sim.idpLog).toHaveLength(0);
      expect(sim.graphLog.some((l) => l.path.startsWith('/v2.0') || l.path.startsWith('/v1.0evil'))).toBe(false);
    }
    expect(existsSync(file)).toBe(false);
  });

  it('erreur de Graph : cause lisible, jeton masqué même si le serveur le renvoie ; événement illisible ignoré et dit', async () => {
    const a = await connected();
    const file = join(env.root, 'a.ics');
    sim.options.graphRespond.push({ status: 403, body: JSON.stringify({ error: { code: 'ErrorAccessDenied', message: `Accès refusé pour le jeton ${sim.issued[0]}` } }) });
    const e = (await app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file }).catch((x: unknown) => x)) as { code: string; message: string };
    expect(e).toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/ErrorAccessDenied.*permission/s) });
    expect((e as { message: string }).message).not.toContain(sim.issued[0]!);
    sim.options.graphRespond.push({ status: 429, headers: { 'retry-after': '17' }, body: '{}' });
    await expect(app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file })).rejects.toMatchObject({ message: expect.stringMatching(/17 s/) });
    expect(existsSync(file)).toBe(false);
    sim.events.push(event(1), { ...event(2), end: { dateTime: 'illisible' } });
    const r = await app.call('connectors.m365Agenda', { id: a.id, projectId, from: '2026-11-01', to: '2026-11-30', filePath: file });
    expect(r).toMatchObject({ events: 1, skipped: 1, problems: [expect.stringMatching(/Réunion fictive 2.*date illisible/)] });
  });
});

describe('Microsoft 365 : invitation Outlook', () => {
  const invite = (id: string, over: Record<string, unknown> = {}) => ({ id, projectId, subject: 'Comité de pilotage', body: 'Bonjour,\nordre du jour : budget.', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', location: 'Salle B', attendees: ['alice@exemple.test', 'bob@exemple.test'], ...over });

  it('aperçu exact sans envoi ; envoi avec accord et empreinte ; corps reçu identique ; trace sans le texte ; accord à usage unique', async () => {
    const a = await connected();
    const meeting = await app.call('items.create', { projectId, typeKey: 'reunion', title: 'Comité de pilotage', fields: { date_reunion: '2026-11-20' } });
    clockAt = '2026-11-18T10:00:20.000Z';
    sim.graphLog.length = 0;
    const input = invite(a.id, { meetingId: meeting.id });
    const preview = await app.call('connectors.m365InvitePreview', input);
    expect(preview).toMatchObject({ destination: new URL(sim.graph).host, from: 'camille.essai@exemple.test', attendees: ['alice@exemple.test', 'bob@exemple.test'], subject: 'Comité de pilotage', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris' });
    expect(preview.size).toBe(Buffer.byteLength(preview.request, 'utf8'));
    expect(sim.graphLog).toHaveLength(0);
    // Sans accord (contrat), ou avec une autre empreinte : rien ne part.
    await expect(app.call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: false } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('connectors.m365InviteSend', { ...input, subject: 'Autre objet', fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Rien n’a été envoyé/) });
    expect(sim.graphLog).toHaveLength(0);
    const trace = await app.call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    const posts = graphCalls('POST', '/v1.0/me/events');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.body).toBe(preview.request);
    expect(posts[0]!.contentType).toMatch(/^application\/json/);
    expect(sim.created).toHaveLength(1);
    expect(trace).toMatchObject({ kind: 'invitation', projectId, meetingId: meeting.id, accountId: a.id, recipients: ['alice@exemple.test', 'bob@exemple.test'], subject: 'Comité de pilotage', outcome: 'sent', error: null, size: preview.size });
    expect(JSON.stringify(trace)).not.toContain('ordre du jour : budget');
    // Même accord rejoué : refusé, rien ne repart.
    await expect(app.call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/un accord ne sert qu’une fois/) });
    expect(graphCalls('POST', '/v1.0/me/events')).toHaveLength(1);
    // Une minute plus tard, un nouvel aperçu donne un nouvel accord.
    clockAt = '2026-11-18T10:01:20.000Z';
    expect((await app.call('connectors.m365InvitePreview', input)).fingerprint).not.toBe(preview.fingerprint);
    expect(await app.call('connectors.m365Sends', { projectId })).toEqual([trace]);
    const history = JSON.stringify(await app.call('history.list', { projectId }));
    expect(history).toMatch(/Invitation « Comité de pilotage » envoyée/);
    expect(history).not.toContain('ordre du jour : budget');
    expectNoTokenIn(history, JSON.stringify(trace), JSON.stringify(preview));
  });

  it('refus : usage non coché, invité invalide, réunion d’un autre projet ; rien ne part', async () => {
    const off = await connected({ uses: { invitation: false, mail: true } });
    sim.graphLog.length = 0;
    await expect(app.call('connectors.m365InvitePreview', invite(off.id))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’a pas été connecté pour les invitations/) });
    const a = await connected({ label: 'Autre' });
    sim.graphLog.length = 0;
    await expect(app.call('connectors.m365InvitePreview', invite(a.id, { attendees: ['pas une adresse'] }))).rejects.toMatchObject({ code: 'VALIDATION' });
    const other = (await app.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' })).id;
    const elsewhere = await app.call('items.create', { projectId: other, typeKey: 'reunion', title: 'Ailleurs', fields: { date_reunion: '2026-11-20' } });
    await expect(app.call('connectors.m365InvitePreview', invite(a.id, { meetingId: elsewhere.id }))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’appartient pas à ce projet/) });
    expect(sim.graphLog).toHaveLength(0);
  });

  it('échec net (4xx) : trace d’échec, accord rendu ; issue inconnue (coupure) : accord consommé', async () => {
    const a = await connected();
    clockAt = '2026-11-18T10:00:20.000Z';
    const input = invite(a.id);
    const preview = await app.call('connectors.m365InvitePreview', input);
    sim.options.graphRespond.push({ status: 400, body: JSON.stringify({ error: { code: 'ErrorInvalidRequest', message: 'Fuseau inconnu' } }) });
    await expect(app.call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/ErrorInvalidRequest/) });
    expect((await app.call('connectors.m365Sends', { projectId }))[0]).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/ErrorInvalidRequest/) });
    // Le résumé partagé dans l'historique du projet ne recopie jamais la cause (elle peut citer l'application ou l'annuaire) :
    // elle reste dans la trace de ce poste.
    const shared = JSON.stringify(await app.call('history.list', { projectId }));
    expect(shared).toMatch(/échec \(cause gardée dans la trace de ce poste\)/);
    expect(shared).not.toMatch(/ErrorInvalidRequest|Fuseau inconnu/);
    // Échec net : le même accord peut resservir.
    sim.options.graphCut = '/v1.0/me/events';
    await expect(app.call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/^Issue inconnue/) });
    await expect(app.call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Accord déjà consommé/) });
    expect(sim.created).toHaveLength(0);
    expect((await app.call('connectors.m365Sends', { projectId })).map((s) => s.outcome)).toEqual(['failed', 'failed']);
  });
});

describe('Microsoft 365 : courriel depuis le compte de la personne', () => {
  const mail = (id: string, over: Record<string, unknown> = {}) => ({ id, projectId, to: ['alice@exemple.test', 'bob@exemple.test'], subject: 'Compte rendu du comité', body: 'Bonjour,\r\nvoici le compte rendu : décision B retenue.\r\n', ...over });

  it('aperçu exact (message tel que remis), envoi avec accord, message reçu identique, trace sans le texte, accord à usage unique', async () => {
    const a = await connected();
    clockAt = '2026-11-18T10:00:20.000Z';
    sim.graphLog.length = 0;
    const input = mail(a.id);
    const preview = await app.call('connectors.m365MailPreview', input);
    expect(preview).toMatchObject({ destination: new URL(sim.graph).host, from: 'camille.essai@exemple.test', to: ['alice@exemple.test', 'bob@exemple.test'], subject: 'Compte rendu du comité' });
    expect(preview.message).toMatch(/^From: camille\.essai@exemple\.test\r\n/m);
    expect(preview.message).toMatch(/To: alice@exemple\.test, bob@exemple\.test/);
    expect(sim.graphLog).toHaveLength(0);
    await expect(app.call('connectors.m365MailSend', { ...input, body: 'autre texte', fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.graphLog).toHaveLength(0);
    const trace = await app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    const posts = graphCalls('POST', '/v1.0/me/sendMail');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.contentType).toMatch(/^text\/plain/);
    expect(sim.mails).toEqual([preview.message]);
    expect(trace).toMatchObject({ kind: 'mail', projectId, meetingId: null, accountId: a.id, recipients: ['alice@exemple.test', 'bob@exemple.test'], subject: 'Compte rendu du comité', outcome: 'sent', size: preview.size });
    expect(trace.bodySha256).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(trace)).not.toContain('décision B retenue');
    await expect(app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/un accord ne sert qu’une fois/) });
    expect(sim.mails).toHaveLength(1);
    // La trace ne se modifie ni ne se supprime.
    const history = JSON.stringify(await app.call('history.list', { projectId }));
    expect(history).toMatch(/Courriel « Compte rendu du comité » envoyé/);
    expect(history).not.toContain('décision B retenue');
    expectNoTokenIn(history, JSON.stringify(trace), preview.message);
  });

  it('refus : usage non coché, adresse invalide, objet sur deux lignes ; échec de Graph tracé sans jeton', async () => {
    const off = await connected({ uses: { invitation: true, mail: false } });
    sim.graphLog.length = 0;
    await expect(app.call('connectors.m365MailPreview', mail(off.id))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’a pas été connecté pour l’envoi de courriels/) });
    const a = await connected({ label: 'Autre' });
    sim.graphLog.length = 0;
    await expect(app.call('connectors.m365MailPreview', mail(a.id, { to: ['alice@exemple.test', 'x@y\r\nBcc: z@exemple.test'] }))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Adresse invalide/) });
    await expect(app.call('connectors.m365MailPreview', mail(a.id, { subject: 'a\nb' }))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.graphLog).toHaveLength(0);
    clockAt = '2026-11-18T10:00:20.000Z';
    const input = mail(a.id);
    const preview = await app.call('connectors.m365MailPreview', input);
    sim.options.graphRespond.push({ status: 403, body: JSON.stringify({ error: { code: 'ErrorAccessDenied', message: `refus ${sim.issued.at(-2)}` } }) });
    const e = (await app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true }).catch((x: unknown) => x)) as { message: string };
    expect(e.message).toMatch(/ErrorAccessDenied/);
    const [failed] = await app.call('connectors.m365Sends', { projectId });
    expect(failed).toMatchObject({ kind: 'mail', outcome: 'failed' });
    for (const token of sim.issued) expect(`${e.message} ${failed!.error}`).not.toContain(token);
    expect(sim.mails).toHaveLength(0);
  });
});
