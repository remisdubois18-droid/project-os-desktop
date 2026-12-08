/**
 * Mandat D-288, tranche CH-RD (D-293 Q27) — réserves suivies sur une application réelle (base temporaire), par un pont d'essai
 * (comme `mandat-x-q-chaines`) : le vrai client de l'interface, le vrai déroulé (`ReserveFollowRun`), la vraie lecture des droits.
 *
 * - décision « Validé avec réserves » enregistrée par `phases.decide` ; décision retrouvée (`latestDecision`) ; réserve et action à
 *   l'état initial ; lien `relates` action → réserve ; provenance retrouvée par la règle unique (`followedFrom`) ;
 * - « Annuler » : éléments à la corbeille, liens retirés ;
 * - tableau (`board.get`) : l'action n'a aucun rangement (colonne des cartes nouvelles) ;
 * - panne de `links.create` : « Relier à nouveau » donne un seul élément de chaque et un seul lien ;
 * - espace d'équipe simulé : Observatrice (aucun droit d'écrire, aucun appel d'écriture, aucun refus inscrit) ; compte sans
 *   `items.create` sur le type réserve (rien créé, motif dit) ; compte sans `links.create` (non offert ; si l'appel part quand même,
 *   réserve et action gardées, « Relier à nouveau »).
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link, MilestoneDecision } from '../../src/core/contracts/entities';
import { findPreset } from '../../src/core/access/presets';
import { decisionOrigin, decisionPlace, followedFrom, followTypes, latestDecision, reserveLines } from '../../src/core/quality/reserve-follow';
import { methodeSuivi } from '../fixtures/mandat-ch-rd/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM (comme `mandat-x-q-chaines`). */
const RUNTIME = { client: '../../src/renderer/api/client', follow: '../../src/renderer/components/reserve-follow' };
type Row = { line: string; reserve: Item | null; action: Item | null; link: Link | null };
type Snapshot = {
  phase: string;
  rows: Row[];
  failed: { index: number; step: string; error: string } | null;
  undo: { removed: Item[]; kept: { item: Item; why: string }[]; removedLinks: number } | null;
};
type Run = { create(i: unknown): Promise<Snapshot>; resume(): Promise<Snapshot>; undo(): Promise<Snapshot> };
type Rights = { create: string; link: string; remove: string; unlink: string };
let call: (m: string, p?: unknown) => Promise<never>;
let resetExpectedAccount: () => void;
let newRun: () => Run;
let readFollowRights: (projectId: string) => Promise<Rights>;
let canFollow: (r: Rights | null) => boolean;

let current: BackendApp | null = null;
const sent: string[] = [];
let failNext: string | null = null;
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => {
    sent.push(method);
    if (failNext === method) {
      failNext = null;
      return { ok: false, error: { code: 'INTERNAL', message: 'Coupure simulée.' } };
    }
    return current!.invoke(method, params, options);
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

const WS = { kind: 'workspace' } as const;
const reads = (): AccessPermission[] => findPreset('observateur')!.permissions;
const withoutGroup = (key: string, group: string): AccessPermission[] =>
  findPreset(key)!.permissions.filter((p) => !(p.grant.kind === 'group' && p.grant.group === group));

describe('réserves suivies sur une application réelle', () => {
  let env: TestEnv;
  let app: BackendApp;
  const def = methodeSuivi('test.chrd');
  const types = followTypes(def);
  if (!types.ok) throw new Error(types.reason);
  let projectId: string;
  const ownerAccount: { id: string | null } = { id: null };
  const denials = () => app.requireSession().db.all<{ seq: number }>(`SELECT seq FROM events WHERE action = 'access.denied'`).length;
  const items = async (includeDeleted = false) => (await app.call('items.list', { projectId, ...(includeDeleted ? { includeDeleted: true } : {}) })) as Item[];
  const relates = async () => (await app.call('links.list', { projectId })).filter((l) => l.kind === 'relates');
  const rev = async () => (await app.call('projects.get', { id: projectId })).project.rev;

  /** Décide le point « Go MEP » avec réserves et rend la décision retrouvée comme l'écran la retrouve. */
  async function decide(reserves: string): Promise<{ d: MilestoneDecision; input: (lines?: string[]) => unknown }> {
    const view = await app.call('phases.decide', {
      projectId,
      rev: await rev(),
      phaseKey: 'exigences',
      pointKey: 'go_mep',
      kind: 'approved_with_reserves',
      reserves,
    });
    const d = latestDecision(view.decisions, { phaseKey: 'exigences', pointKey: 'go_mep', kind: 'approved_with_reserves' })!;
    if (!types.ok) throw new Error();
    const origin = decisionOrigin(d, decisionPlace(def, d));
    const input = (lines = reserveLines(d.reserves!).lines) => ({
      projectId,
      reserveType: types.reserveType,
      actionType: types.actionTypes[0]!,
      origin,
      lines,
    });
    return { d, input };
  }

  beforeAll(async () => {
    const client = (await import(RUNTIME.client)) as { call: typeof call; resetExpectedAccount: () => void };
    ({ call, resetExpectedAccount } = client);
    const f = (await import(RUNTIME.follow)) as {
      ReserveFollowRun: new (c: unknown) => Run;
      readFollowRights: typeof readFollowRights;
      canFollow: typeof canFollow;
    };
    newRun = () => new f.ReserveFollowRun(call);
    ({ readFollowRights, canFollow } = f);
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    await app.call('methods.importDefinition', { definition: def });
    projectId = (await app.call('projects.create', { name: 'Recette fictive', methodKey: 'test.chrd' })).id;
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });
  beforeEach(() => {
    sent.length = 0;
    failNext = null;
    resetExpectedAccount();
  });

  it('décision → réserves et actions à l’état initial, reliées ; provenance retrouvée ; tableau sans rangement ; « Annuler »', async () => {
    const { d, input } = await decide('- Former les agents\n- Corriger le libellé\n- Mettre à jour la doc');
    expect(sent.filter((m) => /^(items|links)\./.test(m))).toEqual([]);
    const run = newRun();
    const s = await run.create(input(['Former les agents', 'Mettre à jour la doc']));
    expect(s.phase).toBe('done');
    const all = await items();
    const reserves = all.filter((i) => i.typeKey === 'reserve');
    const actions = all.filter((i) => i.typeKey === 'action');
    expect(reserves.map((r) => [r.title, r.state])).toEqual([
      ['Former les agents', 'ouverte'],
      ['Mettre à jour la doc', 'ouverte'],
    ]);
    expect(actions.map((a) => [a.title, a.state, a.fields.responsable ?? null, a.fields.echeance ?? null])).toEqual([
      ['Lever la réserve : Former les agents', 'a_faire', null, null],
      ['Lever la réserve : Mettre à jour la doc', 'a_faire', null, null],
    ]);
    expect(String(actions[0]!.fields.description)).toContain(`Action pour lever la réserve ${reserves[0]!.ref} « Former les agents ».`);
    expect((await relates()).map((l) => [l.fromId, l.toId]).sort()).toEqual(s.rows.map((r) => [r.action!.id, r.reserve!.id]).sort());
    // Règle unique : les deux réserves sont retrouvées pour cette décision, la ligne non cochée reste à suivre.
    expect(followedFrom(def, d, all).map((f) => [f.item.ref, f.status])).toEqual(reserves.map((r) => [r.ref, 'open']));
    // Tableau : aucune carte rangée (colonne des cartes nouvelles).
    const board = await app.call('board.get', { projectId, viewKey: 'kanban' });
    expect(board.placements.filter((p) => actions.some((a) => a.id === p.itemId))).toEqual([]);
    // Historique du projet : créations inscrites.
    const history = await app.call('history.list', { projectId });
    expect(actions.every((a) => history.some((e) => e.entityKind === 'item' && e.entityId === a.id && e.action === 'created'))).toBe(true);

    const u = await run.undo();
    expect(u.phase).toBe('undone');
    expect(u.undo!.removed).toHaveLength(4);
    expect(u.undo!.removedLinks).toBe(2);
    const after = await items(true);
    expect(after.filter((i) => s.rows.some((r) => r.reserve!.id === i.id || r.action!.id === i.id)).every((i) => i.deletedAt !== null)).toBe(true);
    expect(await relates()).toEqual([]);
    expect(followedFrom(def, d, await items())).toEqual([]);
  }, 60_000);

  it('panne de `links.create` : réserve et action gardées ; « Relier à nouveau » : un seul de chaque, un seul lien', async () => {
    const { input } = await decide('Prévoir un retour arrière');
    const before = (await items()).length;
    failNext = 'links.create';
    const run = newRun();
    let s = await run.create(input());
    expect(s).toMatchObject({ phase: 'stopped', failed: { index: 0, step: 'link', error: 'Coupure simulée.' } });
    s = await run.resume();
    expect(s.phase).toBe('done');
    expect((await items()).length).toBe(before + 2);
    const links = (await relates()).filter((l) => l.toId === s.rows[0]!.reserve!.id);
    expect(links).toHaveLength(1);
    expect(sent.filter((m) => m === 'items.create')).toHaveLength(2);
  }, 60_000);

  describe('espace d’équipe simulé', () => {
    const accounts: Record<string, string> = {};
    beforeAll(async () => {
      ownerAccount.id = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
      const actionsOnly: AccessPermission[] = [
        ...withoutGroup('contributeur', 'items'),
        ...reads(),
        { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } },
      ];
      for (const [name, perms] of [
        ['Observatrice', findPreset('observateur')!.permissions],
        ['Sans réserves', actionsOnly],
        ['Sans liens', withoutGroup('contributeur', 'links')],
      ] as const) {
        await app.call('access.selectAccount', { accountId: ownerAccount.id });
        const acc = await app.call('access.createAccount', { name });
        const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: [...perms] });
        await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
        accounts[name] = acc.id;
      }
      await app.call('access.selectAccount', { accountId: ownerAccount.id });
    }, 120_000);

    let decided: Awaited<ReturnType<typeof decide>>;
    beforeAll(async () => {
      decided = await decide('Former les agents ; Vérifier les droits');
    }, 60_000);

    it('Observatrice : aucun droit d’écrire, le geste n’est pas offert, aucun appel d’écriture, aucun refus inscrit', async () => {
      await app.call('access.selectAccount', { accountId: accounts.Observatrice! });
      const before = denials();
      const r = await readFollowRights(projectId);
      expect(r).toMatchObject({ create: 'no', link: 'no', remove: 'no', unlink: 'no' });
      expect(canFollow(r)).toBe(false);
      expect(sent.filter((m) => /\.(create|update|delete|transition)$/.test(m))).toEqual([]);
      expect(denials()).toBe(before);
    }, 60_000);

    it('compte sans `items.create` sur le type réserve : offert selon le type, rien créé, motif dit', async () => {
      await app.call('access.selectAccount', { accountId: accounts['Sans réserves']! });
      const r = await readFollowRights(projectId);
      expect(r.create).toBe('partial');
      expect(canFollow(r)).toBe(true);
      const before = (await app.call('items.list', { projectId })).length;
      const s = await newRun().create(decided.input());
      expect(s).toMatchObject({ phase: 'stopped', failed: { index: 0, step: 'reserve' } });
      expect(s.failed!.error).not.toBe('');
      expect(s.rows.every((x) => !x.reserve && !x.action)).toBe(true);
      expect((await app.call('items.list', { projectId })).length).toBe(before);
    }, 60_000);

    it('compte sans `links.create` : non offert ; appel parti quand même : réserve et action gardées, « Relier à nouveau » au retour du droit', async () => {
      await app.call('access.selectAccount', { accountId: accounts['Sans liens']! });
      const r = await readFollowRights(projectId);
      expect(r.link).toBe('no');
      expect(canFollow(r)).toBe(false);
      const run = newRun();
      let s = await run.create(decided.input(['Vérifier les droits']));
      expect(s).toMatchObject({ phase: 'stopped', failed: { index: 0, step: 'link' } });
      const kept = s.rows[0]!;
      expect(kept.reserve && kept.action).toBeTruthy();
      // Le droit revient (propriétaire) : « Relier à nouveau » pose le seul lien manquant.
      await app.call('access.selectAccount', { accountId: ownerAccount.id! });
      resetExpectedAccount();
      sent.length = 0;
      s = await run.resume();
      expect(s.phase).toBe('done');
      expect(sent.filter((m) => /^(items|links)\.create$/.test(m))).toEqual(['links.create']);
      expect((await relates()).filter((l) => l.toId === kept.reserve!.id)).toHaveLength(1);
    }, 60_000);
  });
});
