/**
 * Chantier CONN-M365-2 — qui relie un compte Microsoft 365 et envoie (réponse du propriétaire du 2026-11-18, D-255 :
 * « Aussi les chefs de projet »), par l'API réelle du backend, contre le faux fournisseur d'identité et le faux serveur
 * Graph (aucun compte réel).
 *
 * Vérifie, un essai par refus : un Responsable de projet relie **son propre** compte et envoie dans **son** projet ;
 * il ne voit que ses comptes ; il ne se sert pas du compte d'un autre ; il ne déconnecte ni ne retire le compte d'un
 * autre ; il n'envoie pas pour un projet qui n'est pas le sien ; l'Administrateur garde ce qu'il avait (il voit tout,
 * déconnecte et retire, ne se sert jamais du compte d'un autre) ; Contributeur, Valideur et Observateur restent refusés
 * par le contrôle d'accès lui-même (message exigé), sur leur propre compte ; le Journal ne porte que le libellé du compte.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { M365Account } from '../../src/core/contracts/api/connectors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

let sim: SimulatedM365;
let env: TestEnv;
let app: BackendApp;
let store: MemorySecretStore;
let projectA: string;
let projectB: string;
/** Comptes Project OS de l'équipe, par clé de préréglage (deux Responsables : `responsable-projet` et `second`). */
let accounts: Record<string, string>;
/** Rôles copiés des préréglages, par clé de préréglage. */
let roles: Record<string, string>;

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());

const WS = { kind: 'workspace' } as const;
const as = async (key: string) => void (await app.call('access.selectAccount', { accountId: accounts[key]! }));

beforeEach(async () => {
  sim.reset();
  env = testEnv();
  store = new MemorySecretStore();
  app = env.makeApp({ secrets: store });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectA = (await app.call('projects.create', { name: 'Projet A', methodKey: 'builtin.simple' })).id;
  projectB = (await app.call('projects.create', { name: 'Projet B', methodKey: 'builtin.simple' })).id;
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  accounts = { administrateur: owner.id };
  roles = {};
  // Chaque préréglage copié dans un rôle, attribué sur le projet A seulement (l'Administrateur a l'espace).
  for (const p of await app.call('access.presets')) {
    if (p.key === 'administrateur') continue;
    const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
    const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: projectA } });
    accounts[p.key] = acc.id;
    roles[p.key] = role.id;
    if (p.key === 'responsable-projet') {
      const second = await app.call('access.createAccount', { name: 'Second responsable' });
      await app.call('access.assign', { accountId: second.id, roleId: role.id, scope: { kind: 'project', projectId: projectA } });
      accounts.second = second.id;
    }
  }
});
afterEach(async () => {
  await as('administrateur');
  for (const a of await app.call('connectors.m365Accounts').catch(() => [] as M365Account[])) if (a.state === 'pending') await app.call('connectors.m365Disconnect', { id: a.id }).catch(() => undefined);
  env.cleanup();
});

const create = (label: string) => app.call('connectors.m365Create', { label, clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: true, mail: true }, authority: sim.authority, graph: sim.graph });
const listed = async () => (await app.call('connectors.m365Accounts')).map((a) => a.label).sort();

async function connected(label: string): Promise<M365Account> {
  const a = await create(label);
  const pending = await app.call('connectors.m365Connect', { id: a.id });
  expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
  for (let i = 0; i < 200; i++) {
    const now = (await app.call('connectors.m365Accounts')).find((x) => x.id === a.id)!;
    if (now.state !== 'pending') return now;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}

const mail = (id: string, projectId: string) => ({ id, projectId, to: ['alice@exemple.test'], subject: 'Point du projet', body: 'Bonjour,\nvoici le point.' });
const invite = (id: string, projectId: string) => ({ id, projectId, subject: 'Comité', body: '', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', attendees: ['alice@exemple.test'] });
const denied = { code: 'FORBIDDEN' };
const network = () => [sim.idpLog.length, sim.graphLog.length];

describe('Microsoft 365 : un Responsable de projet relie son propre compte et envoie dans son projet', () => {
  it('crée, connecte, teste, envoie un courriel et une invitation dans son projet ; déconnecte et retire son propre compte', async () => {
    await as('responsable-projet');
    const a = await connected('Compte du responsable');
    expect(a).toMatchObject({ state: 'connected', mine: true, username: 'camille.essai@exemple.test' });
    expect((await app.call('connectors.m365Test', { id: a.id })).ok).toBe(true);
    const preview = await app.call('connectors.m365MailPreview', mail(a.id, projectA));
    const sent = await app.call('connectors.m365MailSend', { ...mail(a.id, projectA), fingerprint: preview.fingerprint, consent: true });
    expect(sent).toMatchObject({ outcome: 'sent', by: 'Compte Responsable de projet', projectId: projectA });
    expect(sim.mails).toHaveLength(1);
    const ip = await app.call('connectors.m365InvitePreview', invite(a.id, projectA));
    expect(await app.call('connectors.m365InviteSend', { ...invite(a.id, projectA), fingerprint: ip.fingerprint, consent: true })).toMatchObject({ outcome: 'sent', kind: 'invitation' });
    expect(sim.created).toHaveLength(1);
    expect((await app.call('connectors.m365Sends', { projectId: projectA })).map((s) => s.kind).sort()).toEqual(['invitation', 'mail']);
    // Son propre compte : il le déconnecte, puis le retire.
    expect(await app.call('connectors.m365Disconnect', { id: a.id })).toMatchObject({ state: 'disconnected', mine: true });
    expect(store.keys()).toEqual([]);
    const now = (await app.call('connectors.m365Accounts')).find((x) => x.id === a.id)!;
    expect((await app.call('connectors.m365Archive', { id: a.id, rev: now.rev })).archivedAt).not.toBeNull();
  });

  it('relève son agenda pour son projet', async () => {
    await as('responsable-projet');
    const a = await connected('Compte du responsable');
    sim.events.push({ id: 'AAMk-1', iCalUId: 'uid-1', subject: 'Comité fictif', start: { dateTime: '2026-11-20T09:30:00.0000000' }, end: { dateTime: '2026-11-20T10:30:00.0000000' } });
    const r = await app.call('connectors.m365Agenda', { id: a.id, projectId: projectA, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'agenda.ics') });
    expect(r).toMatchObject({ events: 1, withheld: 0 });
  });
});

describe('Microsoft 365 : refus pour un Responsable de projet (un essai par refus)', () => {
  it('ne voit que ses propres comptes dans la liste (adresses comprises) ; l’Administrateur les voit tous', async () => {
    await as('administrateur');
    await connected('Compte de l’administrateur');
    await as('responsable-projet');
    expect(await listed()).toEqual([]);
    await connected('Compte du responsable');
    expect(await listed()).toEqual(['Compte du responsable']);
    expect(JSON.stringify(await app.call('connectors.m365Accounts', { includeArchived: true }))).not.toContain('Compte de l’administrateur');
    await as('second');
    expect(await listed()).toEqual([]);
    await as('administrateur');
    expect(await listed()).toEqual(['Compte de l’administrateur', 'Compte du responsable']);
  });

  it('ne se sert pas du compte relié par un autre (connexion, test, agenda, aperçus, envois) : rien ne part', async () => {
    await as('administrateur');
    const other = await connected('Compte de l’administrateur');
    await as('responsable-projet');
    const before = network();
    const refused = { code: 'FORBIDDEN', message: expect.stringMatching(/Rien n’a été lu ni envoyé/) };
    await expect(app.call('connectors.m365Connect', { id: other.id })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailPreview', mail(other.id, projectA))).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailSend', { ...mail(other.id, projectA), fingerprint: 'x', consent: true })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365InvitePreview', invite(other.id, projectA))).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365InviteSend', { ...invite(other.id, projectA), fingerprint: 'x', consent: true })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365Agenda', { id: other.id, projectId: projectA, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'a.ics') })).rejects.toMatchObject(refused);
    expect(await app.call('connectors.m365Test', { id: other.id })).toMatchObject({ ok: false });
    expect(network()).toEqual(before);
    expect(sim.mails).toHaveLength(0);
  });

  it('ne déconnecte pas le compte relié par l’Administrateur : jetons gardés, compte toujours connecté', async () => {
    await as('administrateur');
    const other = await connected('Compte de l’administrateur');
    await as('responsable-projet');
    await expect(app.call('connectors.m365Disconnect', { id: other.id })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/Rien n’a été modifié/) });
    expect(store.keys()).toEqual([`connectors/m365-${other.id}`]);
    await as('administrateur');
    expect((await app.call('connectors.m365Accounts')).find((x) => x.id === other.id)).toMatchObject({ state: 'connected' });
    expect((await app.call('connectors.m365Test', { id: other.id })).ok).toBe(true);
  });

  it('ne retire pas le compte relié par l’Administrateur', async () => {
    await as('administrateur');
    const other = await connected('Compte de l’administrateur');
    await as('responsable-projet');
    await expect(app.call('connectors.m365Archive', { id: other.id, rev: other.rev })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/Rien n’a été modifié/) });
    expect(store.keys()).toEqual([`connectors/m365-${other.id}`]);
    await as('administrateur');
    expect((await app.call('connectors.m365Accounts')).find((x) => x.id === other.id)).toMatchObject({ state: 'connected', archivedAt: null });
  });

  it('ne déconnecte ni ne retire le compte d’un autre Responsable du même projet ; ne ferme pas sa connexion en attente', async () => {
    await as('second');
    const other = await connected('Compte du second');
    const waiting = await create('En attente du second');
    await app.call('connectors.m365Connect', { id: waiting.id });
    await as('responsable-projet');
    await expect(app.call('connectors.m365Disconnect', { id: other.id })).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365Archive', { id: other.id, rev: other.rev })).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365Disconnect', { id: waiting.id })).rejects.toMatchObject(denied);
    expect(store.keys()).toEqual([`connectors/m365-${other.id}`]);
    await as('second');
    expect((await app.call('connectors.m365Accounts')).map((x) => [x.label, x.state]).sort()).toEqual([
      ['Compte du second', 'connected'],
      ['En attente du second', 'pending'],
    ]);
  });

  it('n’envoie ni ne prépare rien pour un projet qui n’est pas le sien (courriel, invitation, agenda, traces)', async () => {
    await as('responsable-projet');
    const a = await connected('Compte du responsable');
    const graph = sim.graphLog.length;
    await expect(app.call('connectors.m365MailPreview', mail(a.id, projectB))).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365MailSend', { ...mail(a.id, projectB), fingerprint: 'x', consent: true })).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365InvitePreview', invite(a.id, projectB))).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365InviteSend', { ...invite(a.id, projectB), fingerprint: 'x', consent: true })).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365Agenda', { id: a.id, projectId: projectB, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'b.ics') })).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365Sends', { projectId: projectB })).rejects.toMatchObject(denied);
    expect(sim.graphLog).toHaveLength(graph);
    expect(sim.mails).toHaveLength(0);
  });
});

describe('Microsoft 365 : le Journal ne contourne pas « Seulement le sien » (relance 1)', () => {
  const PERSONAL = () => ['camille.essai@exemple.test', 'camille.essai', 'Camille Essai', sim.clientId, sim.tenant];

  /** Vie complète d'un compte relié par l'Administrateur : créé, connecté, déconnecté, retiré. */
  async function lifeOfAdministratorAccount(): Promise<void> {
    await as('administrateur');
    const other = await connected('Compte de l’administrateur');
    // L'adresse reste dans la table : l'Administrateur la lit toujours dans sa liste.
    expect(other.username).toBe('camille.essai@exemple.test');
    await app.call('connectors.m365Disconnect', { id: other.id });
    const again = (await app.call('connectors.m365Accounts')).find((x) => x.id === other.id)!;
    expect(again.username).toBe('camille.essai@exemple.test');
    await app.call('connectors.m365Archive', { id: other.id, rev: again.rev });
  }

  it('la vie du compte écrite au Journal ne porte que son libellé : ni adresse, ni nom, ni application, ni annuaire (lu par l’Administrateur, seul lecteur de ces événements)', async () => {
    await lifeOfAdministratorAccount();
    const page = await app.call('backup.auditQuery', { limit: 200, elementTypes: ['m365_account'] });
    expect(page.events.map((e) => e.action).sort()).toEqual(['archived', 'created', 'secret_cleared', 'secret_set']);
    for (const e of page.events) expect(JSON.stringify(e.data)).toContain('Compte de l’administrateur');
    const all = JSON.stringify((await app.call('backup.auditQuery', { limit: 200 })).events);
    for (const clear of PERSONAL()) expect(all).not.toContain(clear);
  });

  it('un Responsable attribué sur l’espace lit le Journal : aucun événement de la vie du compte de l’Administrateur, donc ni son adresse ni son libellé', async () => {
    await lifeOfAdministratorAccount();
    const wide = await app.call('access.createAccount', { name: 'Responsable de l’espace' });
    await app.call('access.assign', { accountId: wide.id, roleId: roles['responsable-projet']!, scope: WS });
    await app.call('access.selectAccount', { accountId: wide.id });
    // La liste des comptes lui cache celui de l'Administrateur…
    expect(await app.call('connectors.m365Accounts', { includeArchived: true })).toEqual([]);
    // … et le Journal de l'espace, qu'il a le droit de lire, ne le lui apprend pas : un événement sans projet n'est
    // rendu qu'à l'administrateur (SEC-5, `backup/audit.ts`), filtres compris.
    for (const filters of [{}, { projectId: null }, { elementTypes: ['m365_account'] }, { text: 'camille' }, { text: 'Compte de l’administrateur' }]) {
      const page = await app.call('backup.auditQuery', { limit: 200, ...filters });
      expect(page.events.filter((e) => e.entityKind === 'm365_account')).toEqual([]);
      const text = JSON.stringify(page.events);
      for (const clear of [...PERSONAL(), 'Compte de l’administrateur']) expect(text).not.toContain(clear);
    }
    // Témoin : il lit bien le Journal (la création du projet A y est).
    expect((await app.call('backup.auditQuery', { limit: 200 })).events.some((e) => e.entityKind === 'project')).toBe(true);
    expect(JSON.stringify(await app.call('history.list', {}))).not.toContain('camille.essai');
  });
});

describe('Microsoft 365 : la liste ne relit les permissions que si la réponse en dépend (relance 1)', () => {
  it('seulement ses propres comptes : aucune lecture des droits ; dès qu’un compte d’un autre existe : lecture, et il reste caché', async () => {
    await as('responsable-projet');
    await connected('Compte du responsable');
    const spy = vi.spyOn(app, 'call');
    // Appels imbriqués du service vers le module des droits (ils passent par cette même `app.call`).
    const nested = () => spy.mock.calls.map((c) => c[0] as string).filter((m) => m.startsWith('access.'));
    expect(await listed()).toEqual(['Compte du responsable']);
    expect(nested()).toEqual([]);
    await as('administrateur');
    await create('Compte de l’administrateur');
    await as('responsable-projet');
    spy.mockClear();
    expect(await listed()).toEqual(['Compte du responsable']);
    expect(nested()).toContain('access.myPermissions');
    spy.mockRestore();
  });
});

describe('Microsoft 365 : l’Administrateur garde ce qu’il avait', () => {
  it('déconnecte et retire le compte d’un Responsable, sans jamais s’en servir', async () => {
    await as('responsable-projet');
    const theirs = await connected('Compte du responsable');
    const second = await connected('Second compte du responsable');
    await as('administrateur');
    await expect(app.call('connectors.m365MailPreview', mail(theirs.id, projectA))).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/lui seul peut s’en servir/) });
    expect(await app.call('connectors.m365Disconnect', { id: theirs.id })).toMatchObject({ state: 'disconnected', mine: false });
    expect((await app.call('connectors.m365Archive', { id: second.id, rev: second.rev })).archivedAt).not.toBeNull();
    expect(store.keys()).toEqual([]);
  });
});

describe('Microsoft 365 : l’administration d’un seul projet n’est pas celle des comptes du poste', () => {
  it('toutes les capacités accordées sur le projet A seulement : ne voit, ne déconnecte ni ne retire le compte d’un autre', async () => {
    await as('administrateur');
    const other = await connected('Compte de l’administrateur');
    const local = await app.call('access.createAccount', { name: 'Administrateur du projet A' });
    const role = await app.call('access.createRole', { name: 'Tout, sur un projet', permissions: [{ grant: { kind: 'all' }, scope: WS }] });
    await app.call('access.assign', { accountId: local.id, roleId: role.id, scope: { kind: 'project', projectId: projectA } });
    await app.call('access.selectAccount', { accountId: local.id });
    expect(await listed()).toEqual([]);
    await expect(app.call('connectors.m365Disconnect', { id: other.id })).rejects.toMatchObject(denied);
    await expect(app.call('connectors.m365Archive', { id: other.id, rev: other.rev })).rejects.toMatchObject(denied);
    expect(store.keys()).toEqual([`connectors/m365-${other.id}`]);
    // Il relie le sien, comme un Responsable.
    expect(await connected('Son propre compte')).toMatchObject({ state: 'connected', mine: true });
    expect(await listed()).toEqual(['Son propre compte']);
  });
});

describe('Microsoft 365 : Contributeur, Valideur et Observateur restent refusés par le contrôle d’accès', () => {
  /** Refus du contrôle d'accès lui-même (`core/access/decision.ts`), jamais celui du service (« relié par … »). */
  const byAccessControl = { code: 'FORBIDDEN', message: expect.stringMatching(/n’a pas la permission/) };

  for (const key of ['contributeur', 'valideur', 'observateur']) {
    it(`${key} : sur son propre compte Microsoft 365 (relié quand il était Responsable) et sans compte, chaque méthode est refusée par le contrôle d’accès`, async () => {
      // Le compte a été Responsable du projet A, a relié son compte Microsoft 365, puis a perdu ce rôle : le service
      // n'a aucune raison de refuser (c'est son compte, connecté, dans son projet) ; seul le contrôle d'accès le peut.
      await as('administrateur');
      const temporary = await app.call('access.assign', { accountId: accounts[key]!, roleId: roles['responsable-projet']!, scope: { kind: 'project', projectId: projectA } });
      await as(key);
      const own = await connected('Son ancien compte');
      expect(own).toMatchObject({ state: 'connected', mine: true });
      await as('administrateur');
      await app.call('access.unassign', { id: temporary.id });
      await as(key);
      const before = network();
      const calls: [string, () => Promise<unknown>][] = [
        ['m365Create', () => create('Refusé')],
        ['m365Connect', () => app.call('connectors.m365Connect', { id: own.id })],
        ['m365Test', () => app.call('connectors.m365Test', { id: own.id })],
        ['m365Disconnect', () => app.call('connectors.m365Disconnect', { id: own.id })],
        ['m365Archive', () => app.call('connectors.m365Archive', { id: own.id, rev: own.rev })],
        ['m365Agenda', () => app.call('connectors.m365Agenda', { id: own.id, projectId: projectA, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'c.ics') })],
        ['m365MailPreview', () => app.call('connectors.m365MailPreview', mail(own.id, projectA))],
        ['m365MailSend', () => app.call('connectors.m365MailSend', { ...mail(own.id, projectA), fingerprint: 'x', consent: true })],
        ['m365InvitePreview', () => app.call('connectors.m365InvitePreview', invite(own.id, projectA))],
        ['m365InviteSend', () => app.call('connectors.m365InviteSend', { ...invite(own.id, projectA), fingerprint: 'x', consent: true })],
      ];
      for (const [name, call] of calls) await expect(call(), name).rejects.toMatchObject(byAccessControl);
      expect(network()).toEqual(before);
      expect(sim.mails).toHaveLength(0);
      expect(sim.created).toHaveLength(0);
      expect(store.keys()).toEqual([`connectors/m365-${own.id}`]);
      // `m365Accounts` est une lecture : ces trois préréglages ont la lecture des connecteurs, le contrôle d'accès la leur
      // accorde. Le service ne leur rend que leur propre compte, toujours connecté (rien n'a été modifié ci-dessus).
      expect((await app.call('connectors.m365Accounts', { includeArchived: true })).map((x) => [x.label, x.state, x.mine])).toEqual([['Son ancien compte', 'connected', true]]);
    });

    it(`${key} : ne voit jamais le compte d’un autre dans la liste`, async () => {
      await as('responsable-projet');
      await connected('Compte du responsable');
      await as(key);
      expect(await app.call('connectors.m365Accounts', { includeArchived: true })).toEqual([]);
    });
  }

  it('sans la lecture des connecteurs, la liste des comptes et les traces d’envoi sont refusées par le contrôle d’accès', async () => {
    await as('administrateur');
    const narrow = await app.call('access.createAccount', { name: 'Lecteur des objets seulement' });
    const role = await app.call('access.createRole', { name: 'Objets en lecture', permissions: [{ grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS }] });
    await app.call('access.assign', { accountId: narrow.id, roleId: role.id, scope: { kind: 'project', projectId: projectA } });
    await app.call('access.selectAccount', { accountId: narrow.id });
    await expect(app.call('connectors.m365Accounts'), 'm365Accounts').rejects.toMatchObject(byAccessControl);
    await expect(app.call('connectors.m365Sends', { projectId: projectA }), 'm365Sends').rejects.toMatchObject(byAccessControl);
  });
});
