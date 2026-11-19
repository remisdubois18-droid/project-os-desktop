/**
 * Chantier CONN-M365-2 — qui relie un compte Microsoft 365 et envoie (réponse du propriétaire du 2026-11-18, D-255 :
 * « Aussi les chefs de projet »), par l'API réelle du backend, contre le faux fournisseur d'identité et le faux serveur
 * Graph (aucun compte réel).
 *
 * Vérifie, un essai par refus : un Responsable de projet relie **son propre** compte et envoie dans **son** projet ;
 * il ne voit que ses comptes ; il ne se sert pas du compte d'un autre ; il ne déconnecte ni ne retire le compte d'un
 * autre ; il n'envoie pas pour un projet qui n'est pas le sien ; l'Administrateur garde ce qu'il avait (il voit tout,
 * déconnecte et retire, ne se sert jamais du compte d'un autre) ; Contributeur, Valideur et Observateur restent refusés.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
  // Chaque préréglage copié dans un rôle, attribué sur le projet A seulement (l'Administrateur a l'espace).
  for (const p of await app.call('access.presets')) {
    if (p.key === 'administrateur') continue;
    const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
    const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: projectA } });
    accounts[p.key] = acc.id;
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

describe('Microsoft 365 : Contributeur, Valideur et Observateur restent refusés', () => {
  for (const key of ['contributeur', 'valideur', 'observateur']) {
    it(`${key} : ne crée, ne connecte, ne déconnecte, ne retire, ne relève ni n’envoie ; ne voit aucun compte`, async () => {
      await as('responsable-projet');
      const other = await connected('Compte du responsable');
      await as(key);
      const before = network();
      await expect(create('Refusé')).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365Connect', { id: other.id })).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365Test', { id: other.id })).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365Disconnect', { id: other.id })).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365Archive', { id: other.id, rev: other.rev })).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365MailPreview', mail(other.id, projectA))).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365MailSend', { ...mail(other.id, projectA), fingerprint: 'x', consent: true })).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365InvitePreview', invite(other.id, projectA))).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365InviteSend', { ...invite(other.id, projectA), fingerprint: 'x', consent: true })).rejects.toMatchObject(denied);
      await expect(app.call('connectors.m365Agenda', { id: other.id, projectId: projectA, from: '2026-11-01', to: '2026-11-30', filePath: join(env.root, 'c.ics') })).rejects.toMatchObject(denied);
      // La liste ne rend jamais le compte d'un autre (qu'elle soit refusée ou vide selon les lectures du rôle).
      const list = await app.call('connectors.m365Accounts').catch(() => [] as M365Account[]);
      expect(list).toEqual([]);
      expect(network()).toEqual(before);
      expect(store.keys()).toEqual([`connectors/m365-${other.id}`]);
    });
  }
});
