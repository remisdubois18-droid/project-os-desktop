/**
 * Chantier CONN-M365, relance 1 (constat I3) — la **vie du compte Microsoft 365** (création, connexion, déconnexion,
 * retrait ; son résumé ne porte que le libellé du compte depuis la relance 1 de CONN-M365-2) est propre au poste : ni ses tables
 * (`connector_m365_accounts`, `connector_m365_sends`) ni ses événements d'historique (genre `m365_account`) ne quittent
 * le poste — état initial du point comme espace rejoint. Seul le **résumé d'un envoi** (genre `m365_send`, dans le
 * projet) est partagé. Même parcours que `connectors-station.test.ts` (R-48), contre le faux fournisseur d'identité et
 * le faux serveur Graph : aucun compte réel.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { stationDataOf } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let sim: SimulatedM365;
let env: TestEnv | null = null;
const servers: Server[] = [];

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env?.cleanup();
  env = null;
});

const count = (x: BackendApp, t: string) => x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n;
const events = (x: BackendApp, kind: string) => x.requireSession().db.all<{ action: string; project_id: string | null; data: string }>('SELECT action, project_id, data FROM events WHERE entity_kind = ? ORDER BY seq', kind);

describe('Microsoft 365 : la vie du compte ne quitte pas le poste', () => {
  it('déclaration : tables et genre d’historique du compte propres au poste ; le résumé d’envoi ne l’est pas', () => {
    const station = stationDataOf(BACKEND_MODULES);
    expect(station.tables).toEqual(expect.arrayContaining(['connector_m365_accounts', 'connector_m365_sends']));
    expect(station.eventKinds).toContain('m365_account');
    expect(station.eventKinds).not.toContain('m365_send');
  });

  it('point neuf et poste qui rejoint : aucun compte, aucune trace, aucun événement du compte ; le résumé de l’envoi reste dans le projet', async () => {
    sim.reset();
    env = testEnv();
    const root = env.root;
    const make = (name: string) => env!.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
    const a = make('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    // Deux comptes : l'un connecté puis employé pour un envoi, l'autre connecté, déconnecté puis retiré (toute la vie d'un compte).
    const connect = async (label: string) => {
      const acc = await a.call('connectors.m365Create', { label, clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: true, mail: true }, authority: sim.authority, graph: sim.graph });
      const pending = await a.call('connectors.m365Connect', { id: acc.id });
      await sim.approve(pending.pending!.authorizationUrl);
      for (let i = 0; i < 200; i++) {
        const now = (await a.call('connectors.m365Accounts', { includeArchived: true })).find((x) => x.id === acc.id)!;
        if (now.state !== 'pending') return now;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('attente dépassée');
    };
    const used = await connect('Compte de Camille');
    const gone = await connect('Compte retiré');
    const off = await a.call('connectors.m365Disconnect', { id: gone.id });
    await a.call('connectors.m365Archive', { id: gone.id, rev: off.rev });
    const mail = { id: used.id, projectId, to: ['alice@exemple.test'], subject: 'Compte rendu du comité', body: 'Texte du compte rendu.' };
    const preview = await a.call('connectors.m365MailPreview', mail);
    await a.call('connectors.m365MailSend', { ...mail, fingerprint: preview.fingerprint, consent: true });

    // Sur le poste d'origine : tout y est.
    expect(count(a, 'connector_m365_accounts')).toBe(2);
    expect(count(a, 'connector_m365_sends')).toBe(1);
    const life = events(a, 'm365_account');
    expect(life.map((e) => e.action)).toEqual(['created', 'secret_set', 'created', 'secret_set', 'secret_cleared', 'archived']);
    // Aucun événement du compte n'est rattaché à un projet. Depuis la relance 1 de CONN-M365-2, ils ne portent plus que
    // le libellé du compte : ni l'application, ni l'annuaire, ni l'adresse (qui restent dans la table, sur ce poste).
    expect(life.every((e) => e.project_id === null)).toBe(true);
    const lifeText = JSON.stringify(life);
    expect(lifeText).not.toContain(sim.clientId);
    expect(lifeText).not.toContain(sim.tenant);
    expect(lifeText).not.toContain('camille.essai');
    expect(JSON.stringify(a.requireSession().db.all('SELECT client_id, tenant, username FROM connector_m365_accounts'))).toContain('camille.essai@exemple.test');
    const sent = events(a, 'm365_send');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ action: 'sent', project_id: projectId });

    const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const P = make('Point');
    await openPointWorkspace(P, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(P, join(root, 'point')) });
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    const b = make('Poste-B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });

    for (const x of [P, b]) {
      expect(count(x, 'connector_m365_accounts')).toBe(0);
      expect(count(x, 'connector_m365_sends')).toBe(0);
      // Aucun événement de la vie du compte ; nulle part dans l'historique reçu l'application ni l'annuaire.
      expect(events(x, 'm365_account')).toEqual([]);
      const all = JSON.stringify(x.requireSession().db.all('SELECT * FROM events'));
      expect(all).not.toContain(sim.clientId);
      expect(all).not.toContain(sim.tenant);
      // Le résumé de l'envoi, lui, est dans le projet (auteur, destinataires, objet ; jamais le texte).
      const shared = events(x, 'm365_send');
      expect(shared).toHaveLength(1);
      expect(shared[0]).toMatchObject({ action: 'sent', project_id: projectId });
      expect(shared[0]!.data).toMatch(/Compte rendu du comité/);
      expect(shared[0]!.data).not.toContain('Texte du compte rendu');
    }
    // Le poste d'origine garde ses comptes, ses traces et son historique.
    expect(count(a, 'connector_m365_accounts')).toBe(2);
    expect(events(a, 'm365_account')).toHaveLength(6);
    // Aucun jeton dans l'historique d'aucun poste.
    for (const x of [a, P, b]) {
      const all = JSON.stringify(x.requireSession().db.all('SELECT * FROM events'));
      for (const token of sim.issued) expect(all.includes(token)).toBe(false);
    }
  });
});
