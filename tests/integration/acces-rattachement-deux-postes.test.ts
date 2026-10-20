/**
 * Tranche `uc08-E2` (sécurité en lecture ; UC-08, UC-30 ; fiche `uc08-visibilite` v14 §2.5 et §3) — deux postes et un
 * point réels, en processus (forme de `sync-source-rejeu.test.ts` et `sync-capacites-equipe.test.ts`). Les contrôles
 * d'E2 (règle 1 : genre `produced_by` réservé ; règle 2 : retrait d'un tel lien ; règle 3 : source d'une proposition)
 * sont faits **à l'origine et au point, jamais au rejeu d'une opération reçue** (« le point fait foi », MC34-M-3) : un
 * poste à jour applique une opération que le point a acceptée même si son propre état des droits diffère (changement
 * d'administration local), ou si le point ne connaissait pas E2 — sans `receivedFailed` ni réalignement.
 *
 * Les trois cases sont des **gardes** du saut au rejeu reçu : vertes à la tête (aucun contrôle d'E2) et après E2 ; une
 * mutation qui retire ce saut (`attachmentCheckedHere` toujours vrai) les fait échouer. Seule la dernière vérification de
 * la case de la règle 1 (le même appel refusé à l'origine) est rouge à la tête.
 *
 * Comptes : Camille (administratrice, poste A puis poste B), Rémi (lecture du projet Alpha, écriture du type « reunion »,
 * poste R), Rémi-L (Rémi plus les liens en écriture sur Alpha, poste RL). La lecture de tout le projet donne à Rémi et
 * Rémi-L un poste à copie entière (rejeu), ce que la portée de type de la fiche (copie partielle, en lecture seule) ne
 * permet pas sur un poste distinct.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

/** Application réelle dont on garde les contextes de modules (rejeu d'une opération reçue, comme le fait `sync`). */
function app(name: string): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const x = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules,
  });
  return { x, contexts };
}

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const copil = (await a.call('meetings.schedule', { projectId: alpha, title: 'Copil', date: '2026-10-10' })).meeting;
  // Objet produit par Copil (proposition acceptée par l'administratrice) : lien `produced_by` à retirer (règle 2).
  const prop = await a.call('meetings.createProposal', { meetingId: copil.id, targetTypeKey: 'action', title: 'Produite par Copil' });
  const produced = (await a.call('meetings.acceptProposal', { id: prop.proposal.id })).item;
  const link = (await a.call('links.list', { projectId: alpha, itemId: produced.id, kind: 'produced_by' }))[0]!;
  const loose = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action libre' });

  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const role = async (name: string, permissions: AccessPermission[]) => a.call('access.createRole', { name, permissions });
  const readAlpha = await role('Lecture d’Alpha', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha } }]);
  const writeMeetings = await role('Écriture des réunions', [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'reunion' } }]);
  const links = await role('Liens d’Alpha', [{ grant: { kind: 'group', group: 'links', nature: 'write' }, scope: { kind: 'project', projectId: alpha } }]);
  const remi = await a.call('access.createAccount', { name: 'Rémi' });
  const remiL = await a.call('access.createAccount', { name: 'Rémi-L' });
  await a.call('access.assign', { accountId: remi.id, roleId: readAlpha.id, scope: WS });
  const remiWrite = await a.call('access.assign', { accountId: remi.id, roleId: writeMeetings.id, scope: WS });
  await a.call('access.assign', { accountId: remiL.id, roleId: readAlpha.id, scope: WS });
  const remiLWrite = await a.call('access.assign', { accountId: remiL.id, roleId: writeMeetings.id, scope: WS });
  await a.call('access.assign', { accountId: remiL.id, roleId: links.id, scope: WS });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');

  /** Poste joint sous le jeton du compte, compte choisi. */
  const station = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const s = app(name);
    await s.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await s.x.call('access.selectAccount', { accountId });
    return s;
  };
  const b = await station('B', camille.id);
  return { a, b, p, alpha, copil, produced, link, loose, camille, remi, remiL, remiWrite, remiLWrite, station };
}

/** Opérations reçues non appliquées et réalignements consignés au journal du poste. */
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

describe('E2 : contrôles à l’origine et au point, jamais au rejeu d’une opération reçue', () => {
  it('règle 3 : proposition de Rémi depuis Copil acceptée au point, appliquée sur B où l’administratrice lui a retiré localement l’écriture de Copil', async () => {
    const w = await world();
    const r = await w.station('R', w.remi.id);
    const made = await r.x.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: 'Proposée par Rémi' });
    expect(await r.x.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    // Acceptée au point (règle 3 faite au point pour Rémi, qui y peut proposer depuis Copil).
    expect(w.p.requireSession().db.get<{ source_id: string }>('SELECT source_id FROM proposals WHERE id = ?', made.proposal.id)).toEqual({ source_id: w.copil.id });
    // Poste B : l'administratrice retire localement à Rémi l'écriture des réunions (changement local).
    await w.b.x.call('access.unassign', { id: w.remiWrite.id });
    const run = await w.b.x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(run.realigned ?? false).toBe(false);
    expect(failedHere(w.b.x)).toEqual([]);
    expect(w.b.x.requireSession().db.get<{ source_id: string; created_by: string }>('SELECT source_id, created_by FROM proposals WHERE id = ?', made.proposal.id)).toEqual({
      source_id: w.copil.id,
      created_by: 'Rémi',
    });
  }, 120_000);

  it('règle 1 : links.create de genre produced_by rejoué comme reçu (accepté par un point ancien) — appliqué sur B, sans échec', async () => {
    const w = await world();
    const linkId = newId();
    const res = await w.b.contexts.get('sync')!.capture.replay({
      id: newId(),
      method: 'links.create',
      params: { projectId: w.alpha, fromId: w.loose.id, toId: w.copil.id, kind: 'produced_by' },
      createdIds: [linkId],
      accountId: w.remi.id,
      accountName: 'Rémi',
      source: 'received',
      scopes: [{ kind: 'project', projectId: w.alpha }],
    });
    expect(res).toMatchObject({ ok: true });
    expect(w.b.x.requireSession().db.get<{ kind: string; to_id: string }>('SELECT kind, to_id FROM links WHERE id = ?', linkId)).toEqual({ kind: 'produced_by', to_id: w.copil.id });
    // À l'origine, le même appel est refusé (règle 1) : la différence tient au seul rejeu reçu.
    await expect(w.b.x.call('links.create', { projectId: w.alpha, fromId: w.produced.id, toId: w.loose.id, kind: 'produced_by' })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 120_000);

  it('règle 2 : retrait par Rémi-L d’un lien produced_by vers Copil accepté au point, appliqué sur B où son écriture de Copil est retirée localement', async () => {
    const w = await world();
    const rl = await w.station('RL', w.remiL.id);
    expect(await rl.x.call('links.delete', { id: w.link.id })).toBeNull();
    expect(await rl.x.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(w.p.requireSession().db.get('SELECT 1 AS x FROM links WHERE id = ?', w.link.id)).toBeUndefined();
    await w.b.x.call('access.unassign', { id: w.remiLWrite.id });
    const run = await w.b.x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(run.realigned ?? false).toBe(false);
    expect(failedHere(w.b.x)).toEqual([]);
    expect(w.b.x.requireSession().db.get('SELECT 1 AS x FROM links WHERE id = ?', w.link.id)).toBeUndefined();
  }, 120_000);
});
