/**
 * EC-56 (demande K-16 de K) : au rejeu d'une opération, le contrôle d'accès est fait pour le compte auteur
 * (`ReplayRequest.accountId`), mais l'historique peut inscrire un autre auteur (`actorId`/`actorName`) : cas du
 * réalignement d'un poste sur le point sans droit d'écriture (« garder celle du point »), où l'historique doit nommer le
 * compte qui arbitre, pas le compte emprunté pour le seul contrôle d'accès.
 *
 * Sur l'application réelle (SQLite temporaire, modules réels, mode équipe) :
 * (a) sans `actorId` : historique au nom du compte de rejeu (non-régression) ;
 * (b) avec `actorId`/`actorName` : historique (table `events`) au nom de l'auteur distinct ; identifiants imposés, heure
 *     d'origine, compte signalé à la capture et colonnes d'auteur du contenu inchangés ;
 * (c) contrôle d'accès sur `accountId` : un `actorId` aux droits plus larges ne donne aucun droit ;
 * (d) un appel ordinaire ne peut pas imposer d'auteur (paramètres refusés, port de rejeu réservé à `sync`, appel
 *     concurrent d'un rejeu inscrit au nom du compte du poste) ;
 * plus le garde-fou de forme : `actorId`/`actorName` incomplets, vides ou non textuels → refus `VALIDATION`, rien écrit.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, ModuleContext, ReplayRequest } from '../../src/backend/modules/types';
import { runInCall } from '../../src/backend/workspace/call-context';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
const contexts = new Map<string, ModuleContext>();
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const WRITE: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
const AT = '2026-09-30T08:15:00.000Z';
const REALIGN = (name: string) => `${name} — réalignement sur le point (sans droit d’écriture)`;

/** Modules réels, dont on garde le contexte (port de rejeu réservé à `sync`), comme `access-service-writes.test.ts`. */
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

/** Espace d'équipe : propriétaire (tous droits), Lou (écrit dans Alpha), Max et Zoé (lisent seulement Alpha). */
async function setup() {
  env = testEnv();
  contexts.clear();
  const app = env.makeApp({
    settingsDir: join(env.root, 'settings'),
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Camille',
    modules: withContexts(),
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const make = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    return acc;
  };
  const lou = await make('Lou', [READ, WRITE]);
  const max = await make('Max', [READ]);
  const zoe = await make('Zoé', [READ]);
  const sync = contexts.get('sync')!;
  return { app, alpha, owner, lou, max, zoe, sync, s: app.requireSession() };
}

/** Événements d'historique d'une entité, lus dans la table du noyau. */
function eventsOf(app: BackendApp, entityId: string) {
  return app
    .requireSession()
    .db.all<{ actor_id: string | null; actor_name: string | null; action: string; at: string }>(
      'SELECT actor_id, actor_name, action, at FROM events WHERE entity_id = ? ORDER BY seq',
      entityId,
    );
}

function createReq(projectId: string, title: string, extra: Partial<ReplayRequest> & Pick<ReplayRequest, 'accountId' | 'accountName'>): ReplayRequest {
  return { id: newId(), method: 'items.create', params: { projectId, typeKey: 'action', title }, createdIds: [newId()], ...extra };
}

describe('EC-56 : auteur inscrit à l’historique distinct du compte contrôlé au rejeu', () => {
  it('(a) sans actorId : historique au nom du compte de rejeu, comme avant', async () => {
    const { app, alpha, lou, max, sync } = await setup();
    // Poste : Max (lecture seule) ; le rejeu d'une création par Lou passe avec les droits de Lou.
    await app.call('access.selectAccount', { accountId: max.id });
    const req = createReq(alpha.id, 'Rejouée pour Lou', { accountId: lou.id, accountName: 'Lou', at: AT });
    const res = await sync.capture.replay(req);
    expect(res).toMatchObject({ ok: true, data: { id: req.createdIds[0] } });
    const events = eventsOf(app, req.createdIds[0]!);
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) expect(e).toMatchObject({ actor_id: lou.id, actor_name: 'Lou', at: AT });
    // Champs explicitement absents (`undefined`) : même comportement.
    const req2 = createReq(alpha.id, 'Rejouée encore', { accountId: lou.id, accountName: 'Lou', actorId: undefined, actorName: undefined });
    expect(await sync.capture.replay(req2)).toMatchObject({ ok: true });
    const events2 = eventsOf(app, req2.createdIds[0]!);
    expect(events2.length).toBeGreaterThan(0);
    for (const e of events2) expect(e).toMatchObject({ actor_id: lou.id, actor_name: 'Lou' });
  });

  it('(b) avec actorId/actorName : historique au nom de l’auteur distinct ; identifiants, heure, capture et contenu inchangés', async () => {
    const { app, alpha, owner, lou, max, sync } = await setup();
    // Cas de K : Max arbitre sur ce poste sans droit d'écriture ; le rejeu emprunte le compte Lou pour le contrôle d'accès.
    await app.call('access.selectAccount', { accountId: max.id });
    const txs: CaptureTransaction[] = [];
    const ends: CaptureCallEnd[] = [];
    sync.capture.setHook({ onTransaction: (t) => txs.push(t), onCallEnd: (e) => ends.push(e) });

    const req = createReq(alpha.id, 'Valeur du point', { accountId: lou.id, accountName: 'Lou', actorId: max.id, actorName: REALIGN('Max'), at: AT });
    const res = await sync.capture.replay(req);
    const id = req.createdIds[0]!;
    expect(res).toMatchObject({ ok: true, data: { id, title: 'Valeur du point' } });
    // Historique : auteur distinct, heure d'origine.
    const created = eventsOf(app, id);
    expect(created.length).toBeGreaterThan(0);
    for (const e of created) expect(e).toEqual(expect.objectContaining({ actor_id: max.id, actor_name: REALIGN('Max'), at: AT }));
    // Contenu : colonnes d'auteur du compte de rejeu (`session.actor`), inchangées par EC-56.
    expect(await app.call('items.get', { id })).toMatchObject({ createdBy: 'Lou', updatedBy: 'Lou' });
    // Capture : rejeu signalé sous le compte de rejeu, identifiants imposés (contrat inchangé).
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ operationId: req.id, replayed: true, createdIds: [id], actor: { id: lou.id, name: 'Lou' }, at: AT });
    expect(ends).toEqual([expect.objectContaining({ operationId: req.id, replayed: true, ok: true, createdIds: [id], actor: { id: lou.id, name: 'Lou' } })]);

    // Modification rejouée (« garder celle du point ») : même séparation.
    const item = await app.call('items.get', { id });
    const upd: ReplayRequest = { id: newId(), method: 'items.update', params: { id, rev: item.rev, title: 'Valeur du point (2)' }, createdIds: [], accountId: lou.id, accountName: 'Lou', actorId: max.id, actorName: REALIGN('Max') };
    expect(await sync.capture.replay(upd)).toMatchObject({ ok: true, data: { title: 'Valeur du point (2)' } });
    const all = eventsOf(app, id);
    expect(all.length).toBeGreaterThan(created.length);
    for (const e of all.slice(created.length)) expect(e).toMatchObject({ actor_id: max.id, actor_name: REALIGN('Max') });
    expect(await app.call('items.get', { id })).toMatchObject({ updatedBy: 'Lou' });

    // Identifiant imposé manquant : divergence rendue comme avant (CONFLICT), auteur distinct ou non.
    const short: ReplayRequest = { ...createReq(alpha.id, 'Sans identifiant imposé', { accountId: lou.id, accountName: 'Lou', actorId: max.id, actorName: REALIGN('Max') }), createdIds: [] };
    expect(await sync.capture.replay(short)).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });

    // Après le rejeu, un appel ordinaire du poste est inscrit au compte du poste (Max lit seulement : on revient au
    // propriétaire pour écrire).
    sync.capture.setHook(null);
    await app.call('access.selectAccount', { accountId: owner.id });
    // Même chose par l'API d'historique du noyau (lue par le propriétaire : Max ne lit pas l'historique de l'espace).
    const listed = (await app.call('history.list', { limit: 50 })).filter((e) => e.entityId === id);
    expect(listed.length).toBe(eventsOf(app, id).length);
    for (const e of listed) expect(e).toMatchObject({ actorId: max.id, actorName: REALIGN('Max') });
    const after = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Après le rejeu' });
    const afterEvents = eventsOf(app, after.id);
    expect(afterEvents.length).toBeGreaterThan(0);
    for (const e of afterEvents) expect(e).toMatchObject({ actor_id: owner.id, actor_name: owner.name });
  });

  it('(c) contrôle d’accès sur accountId : un actorId aux droits plus larges ne donne aucun droit', async () => {
    const { app, alpha, owner, max, sync } = await setup();
    await app.call('access.selectAccount', { accountId: owner.id });
    // Max lit seulement ; l'auteur d'historique demandé (propriétaire) a tous les droits : le refus de Max reste un refus.
    const req = createReq(alpha.id, 'Refusée', { accountId: max.id, accountName: 'Max', actorId: owner.id, actorName: owner.name });
    const res = await sync.capture.replay(req);
    expect(res).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', message: expect.stringContaining('le compte « Max »') } });
    const id = req.createdIds[0]!;
    await expect(app.call('items.get', { id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(eventsOf(app, id)).toEqual([]);
    expect((await app.call('items.list', { projectId: alpha.id })).map((i) => i.title)).not.toContain('Refusée');
    // Trace du refus : décidée et inscrite pour le compte contrôlé (Max) ; auteur d'historique : celui du rejeu.
    const denial = (await app.call('history.list', { limit: 50 })).find((e) => e.action === 'access.denied');
    expect(denial).toMatchObject({ actorId: owner.id, data: expect.objectContaining({ accountId: max.id }) });
    // Compte de rejeu inconnu de l'espace, auteur d'historique connu : refus prudent, comme avant.
    const ghost = createReq(alpha.id, 'Fantôme', { accountId: newId(), accountName: 'Fantôme', actorId: owner.id, actorName: owner.name });
    expect(await sync.capture.replay(ghost)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
  });

  it('forme : actorId/actorName incomplets, vides ou non textuels → VALIDATION, rien n’est écrit', async () => {
    const { app, alpha, lou, max, sync } = await setup();
    await app.call('access.selectAccount', { accountId: max.id });
    const bad: Partial<ReplayRequest>[] = [
      { actorId: '', actorName: 'Max' },
      { actorId: '   ', actorName: 'Max' },
      { actorId: max.id, actorName: '' },
      { actorId: max.id, actorName: '  ' },
      { actorId: max.id },
      { actorName: 'Max' },
      { actorId: 42 as unknown as string, actorName: 'Max' },
      { actorId: null as unknown as string, actorName: 'Max' },
      { actorId: max.id, actorName: { name: 'Max' } as unknown as string },
      // Bornes du fil de synchronisation (EC56-5) : identifiant ≤ 64, nom ≤ 200.
      { actorId: 'i'.repeat(65), actorName: 'Max' },
      { actorId: max.id, actorName: 'n'.repeat(201) },
    ];
    for (const extra of bad) {
      const req = createReq(alpha.id, 'Auteur invalide', { accountId: lou.id, accountName: 'Lou', ...extra });
      const res = await sync.capture.replay(req);
      expect(res, JSON.stringify(extra)).toMatchObject({ ok: false, error: { code: 'VALIDATION', details: { operationId: req.id } } });
      expect(eventsOf(app, req.createdIds[0]!)).toEqual([]);
    }
    expect((await app.call('items.list', { projectId: alpha.id })).map((i) => i.title)).not.toContain('Auteur invalide');
    // Aux bornes exactes : accepté, inscrit tel quel.
    const edge = createReq(alpha.id, 'Aux bornes', { accountId: lou.id, accountName: 'Lou', actorId: 'i'.repeat(64), actorName: 'n'.repeat(200) });
    expect(await sync.capture.replay(edge)).toMatchObject({ ok: true });
    expect(eventsOf(app, edge.createdIds[0]!)[0]).toMatchObject({ actor_id: 'i'.repeat(64), actor_name: 'n'.repeat(200) });
  });

  it('(d) un appel ordinaire ne peut pas imposer d’auteur', async () => {
    const { app, alpha, owner, lou, sync, s } = await setup();
    await app.call('access.selectAccount', { accountId: owner.id });
    // 1. Champs d'auteur dans les paramètres d'un appel ordinaire : refusés par la validation, rien n'est écrit.
    await expect(
      app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Usurpée', actorId: lou.id, actorName: 'Lou' } as never),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.list', { projectId: alpha.id })).map((i) => i.title)).not.toContain('Usurpée');

    // 2. Le rejeu (seul porteur de ces champs) reste réservé au module `sync`.
    const other = contexts.get('access')!;
    expect(() => other.capture.replay(createReq(alpha.id, 'Hors sync', { accountId: lou.id, accountName: 'Lou', actorId: lou.id, actorName: 'Lou' }))).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );

    // 3. Appel ordinaire concurrent d'un rejeu à auteur distinct : propre à chaque appel, inscrit au compte du poste.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const marker = newId();
    const replaying = runInCall(
      {
        method: 'items.create',
        depth: 0,
        service: null,
        operation: {
          id: newId(),
          method: 'items.create',
          params: {},
          uncaptured: null,
          createdIds: [],
          transactions: 0,
          replay: { actor: { id: lou.id, name: 'Lou' }, historyActor: { id: 'arbitre', name: 'Arbitre' }, imposedIds: [], at: null, next: 0, diverged: false },
          ended: false,
          session: null,
        },
        phase: 'handler',
      },
      async () => {
        await gate;
        s.tx(() => s.record({ projectId: alpha.id, entityKind: 'item', entityId: marker, action: 'essai' }));
        return s.actor;
      },
    );
    const concurrent = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Concurrente' });
    release();
    // Pendant le rejeu, `session.actor` (droits) reste le compte de rejeu ; l'historique nomme l'auteur distinct.
    expect(await replaying).toEqual({ id: lou.id, name: 'Lou' });
    expect(eventsOf(app, marker)).toEqual([expect.objectContaining({ actor_id: 'arbitre', actor_name: 'Arbitre' })]);
    const concurrentEvents = eventsOf(app, concurrent.id);
    expect(concurrentEvents.length).toBeGreaterThan(0);
    for (const e of concurrentEvents) expect(e).toMatchObject({ actor_id: owner.id, actor_name: owner.name });
    expect(s.actor).toEqual({ id: owner.id, name: owner.name });
  });

  it('(e) refus pendant le rejeu, trois comptes distincts : trace au nom de l’auteur distinct, compte contrôlé dans data (EC56-2, EC56-3)', async () => {
    const { app, alpha, owner, max, zoe, sync, s } = await setup();
    await app.call('access.selectAccount', { accountId: owner.id });
    // Poste : propriétaire ; compte contrôlé : Max (lecture seule) ; auteur d'historique : Zoé.
    const req = createReq(alpha.id, 'Refusée (e)', { accountId: max.id, accountName: 'Max', actorId: zoe.id, actorName: 'Zoé — arbitre' });
    expect(await sync.capture.replay(req)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', message: expect.stringContaining('le compte « Max »') } });
    const denial = s.db
      .all<{ actor_id: string; actor_name: string; data: string }>(`SELECT actor_id, actor_name, data FROM events WHERE action = 'access.denied' ORDER BY seq`)
      .at(-1)!;
    expect(denial).toMatchObject({ actor_id: zoe.id, actor_name: 'Zoé — arbitre' });
    expect(JSON.parse(denial.data)).toMatchObject({ accountId: max.id });
  });

  it('(f) écriture tardive après la fin d’un rejeu à auteur distinct : compte du poste (EC56-4)', async () => {
    const { app, alpha, owner, lou, s } = await setup();
    await app.call('access.selectAccount', { accountId: owner.id });
    const marker = newId();
    const operation = {
      id: newId(),
      method: 'items.create',
      params: {},
      uncaptured: null,
      createdIds: [] as string[],
      transactions: 0,
      replay: { actor: { id: lou.id, name: 'Lou' }, historyActor: { id: 'arbitre', name: 'Arbitre' }, imposedIds: [], at: null, next: 0, diverged: false },
      ended: false,
      session: null,
    };
    let late!: Promise<void>;
    runInCall({ method: 'items.create', depth: 0, service: null, operation, phase: 'handler' }, () => {
      late = new Promise<void>((resolve) =>
        setTimeout(() => {
          s.tx(() => s.record({ projectId: alpha.id, entityKind: 'item', entityId: marker, action: 'tardif' }));
          resolve();
        }, 5),
      );
    });
    operation.ended = true;
    await late;
    expect(eventsOf(app, marker)).toEqual([expect.objectContaining({ actor_id: owner.id, actor_name: owner.name })]);
  });

  it('(g) recordedAs reste prioritaire pendant un rejeu à auteur distinct (EC56-2)', async () => {
    const { app, alpha, lou, s } = await setup();
    const marker = newId();
    const operation = {
      id: newId(),
      method: 'items.create',
      params: {},
      uncaptured: null,
      createdIds: [] as string[],
      transactions: 0,
      replay: { actor: { id: lou.id, name: 'Lou' }, historyActor: { id: 'arbitre', name: 'Arbitre' }, imposedIds: [], at: AT, next: 0, diverged: false },
      ended: false,
      session: null,
    };
    runInCall({ method: 'items.create', depth: 0, service: null, operation, phase: 'handler' }, () =>
      s.tx(() =>
        s.record({
          projectId: alpha.id,
          entityKind: 'item',
          entityId: marker,
          action: 'decision',
          recordedAs: { at: '2026-09-01T00:00:00.000Z', actorId: 'point', actorName: 'Point — décision' },
        }),
      ),
    );
    expect(eventsOf(app, marker)).toEqual([expect.objectContaining({ actor_id: 'point', actor_name: 'Point — décision', at: '2026-09-01T00:00:00.000Z' })]);
  });
});
