/**
 * Mandat D-288, tranche X-Q (CH-RA, CH-TR, S22, S23) — chaînes sur une application réelle (base temporaire), par un pont
 * d'essai (comme `raid-droits`) : le vrai client de l'interface, le vrai geste commun (`linked-create`), les vrais chargeurs
 * de l'onglet RAID et de l'onglet Recette.
 *
 * - risque → action de traitement : un élément, un lien `relates`, inscrits à l'historique du projet ;
 * - risque réalisé → problème, puis « Annuler » : corbeille et lien retiré ; un élément modifié depuis sa création est gardé ;
 * - panne de `links.create` : un seul élément, un seul lien après « Relier à nouveau » ;
 * - exécution en échec → réserve (état initial, campagne remplie), rendue bloquante par la personne → procès-verbal refusé ;
 *   réserve levée → procès-verbal ouvert ; matrice : la réserve reliée à l'exécution est comptée dans son exigence ;
 * - accès limité : Observateur (aucun droit d'écrire, aucun refus inscrit) ; compte sans le groupe « Liens » (rien lu, rien
 *   appelé, la phrase).
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findPreset } from '../../src/core/access/presets';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { failedExecutions, pvBlockingReserves, reserveDraft } from '../../src/core/quality/chains';
import { traceabilityMatrix } from '../../src/core/quality/traceability';
import { resolveRaidConfig, withProblemExample } from '../../src/core/raid';
import { actionDraft, computeTreatments, problemDraft } from '../../src/core/raid/treatments';
import { withRecommendedRisks } from '../../src/core/risks';
import { methodeRecette } from '../fixtures/bao14/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM (comme `raid-droits`). */
const RUNTIME = {
  client: '../../src/renderer/api/client',
  raid: '../../src/renderer/features/raid/raid-data',
  linked: '../../src/renderer/components/linked-create',
  recette: '../../src/renderer/features/quality/RecetteTab',
  failed: '../../src/renderer/features/quality/FailedExecutions',
  permissions: '../../src/renderer/components/permissions',
};
type Snapshot = { phase: string; item: Item | null; link: Link | null; error: string | null; removedLinks: number };
type Creation = { create(i: unknown): Promise<Snapshot>; relink(): Promise<Snapshot>; undo(): Promise<Snapshot>; snapshot: Snapshot };
let call: (m: string, p?: unknown) => Promise<never>;
let resetExpectedAccount: () => void;
let newCreation: () => Creation;
let loadTreatments: (projectId: string, writable: boolean) => Promise<{ links: Link[] | null; create: boolean; undo: boolean }>;
let readChainRights: (projectId: string) => Promise<{ link: string; unlink: string }>;
let requestProcesVerbal: (p: unknown) => Promise<'opened' | 'refused'>;
let callIfAllowed: unknown;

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
const withoutGroup = (key: string, group: string): AccessPermission[] => findPreset(key)!.permissions.filter((p) => !(p.grant.kind === 'group' && p.grant.group === group));

describe('chaînes X-Q sur une application réelle', () => {
  let env: TestEnv;
  let app: BackendApp;
  let raidDef: MethodDefinition;
  let raidProject: string;
  let qProject: string;
  const qdef = methodeRecette('test.xq');
  const qconfig = resolveQualityConfig(qdef).config!;
  const ownerAccount: { id: string | null } = { id: null };
  const denials = () => app.requireSession().db.all<{ seq: number }>(`SELECT seq FROM events WHERE action = 'access.denied'`).length;
  const items = (projectId: string) => app.call('items.list', { projectId }) as Promise<Item[]>;
  const relates = async (projectId: string) => (await app.call('links.list', { projectId })).filter((l) => l.kind === 'relates');

  beforeAll(async () => {
    const client = (await import(RUNTIME.client)) as { call: typeof call; resetExpectedAccount: () => void };
    ({ call, resetExpectedAccount } = client);
    const linked = (await import(RUNTIME.linked)) as { LinkedCreation: new (c: unknown) => Creation };
    newCreation = () => new linked.LinkedCreation(call);
    ({ loadTreatments } = (await import(RUNTIME.raid)) as never);
    ({ readChainRights } = (await import(RUNTIME.failed)) as never);
    ({ requestProcesVerbal } = (await import(RUNTIME.recette)) as never);
    ({ callIfAllowed } = (await import(RUNTIME.permissions)) as never);
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.xq.raid', name: 'RAID X-Q' });
    raidDef = withProblemExample(withRecommendedRisks(draft.definition)).definition!;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: raidDef });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    raidProject = (await app.call('projects.create', { name: 'Chantier fictif', methodKey: draft.key })).id;
    await app.call('methods.importDefinition', { definition: qdef });
    qProject = (await app.call('projects.create', { name: 'Recette fictive', methodKey: 'test.xq' })).id;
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

  it('risque → action de traitement : un élément, un lien `relates`, l’historique ; vue RAID dans les deux sens', async () => {
    const risk = (await app.call('items.create', { projectId: raidProject, typeKey: 'risque', title: 'Retard de livraison', fields: { plan_traitement: 'Commander plus tôt.' } })) as Item;
    const g = newCreation();
    const s = await g.create({ projectId: raidProject, sourceId: risk.id, draft: actionDraft(raidDef, risk, 'action') });
    expect(s.phase).toBe('linked');
    const action = (await items(raidProject)).find((i) => i.id === s.item!.id)!;
    expect(action).toMatchObject({ typeKey: 'action', title: `Traitement du risque ${risk.ref} : Retard de livraison`, state: 'a_faire' });
    expect(action.fields.responsable ?? null).toBeNull();
    expect(action.fields.echeance ?? null).toBeNull();
    const links = await relates(raidProject);
    expect(links.map((l) => [l.fromId, l.toId])).toEqual([[action.id, risk.id]]);
    const history = await app.call('history.list', { projectId: raidProject });
    expect(history.some((e) => e.entityKind === 'item' && e.entityId === action.id && e.action === 'created')).toBe(true);
    expect(history.some((e) => e.entityKind === 'link' && e.entityId === links[0]!.id && e.action === 'created')).toBe(true);
    const t = computeTreatments(raidDef, resolveRaidConfig(raidDef), await items(raidProject), (await loadTreatments(raidProject, true)).links!);
    expect(t.byRisk.get(risk.id)!.actions.map((a) => a.id)).toEqual([action.id]);
    expect(t.risksOf.get(action.id)!.map((r) => r.id)).toEqual([risk.id]);
  }, 60_000);

  it('risque réalisé → problème ; « Annuler » : corbeille puis lien retiré ; le risque garde son état', async () => {
    const risk = (await app.call('items.create', { projectId: raidProject, typeKey: 'risque', title: 'Grue indisponible' })) as Item;
    const g = newCreation();
    const s = await g.create({ projectId: raidProject, sourceId: risk.id, draft: problemDraft(raidDef, risk, 'probleme') });
    expect(s.phase).toBe('linked');
    expect(((await app.call('items.get', { id: risk.id })) as Item).state).toBe(risk.state);
    const u = await g.undo();
    expect(u).toMatchObject({ phase: 'undone', removedLinks: 1 });
    expect(((await app.call('items.get', { id: s.item!.id })) as Item).deletedAt).not.toBeNull();
    expect((await relates(raidProject)).some((l) => l.fromId === s.item!.id)).toBe(false);
    expect(sent.filter((m) => m === 'items.delete' || m === 'links.delete')).toEqual(['items.delete', 'links.delete']);
  }, 60_000);

  it('« Annuler » d’un élément modifié depuis sa création : gardé, avec son lien', async () => {
    const risk = (await app.call('items.create', { projectId: raidProject, typeKey: 'risque', title: 'Accès au site' })) as Item;
    const g = newCreation();
    const s = await g.create({ projectId: raidProject, sourceId: risk.id, draft: actionDraft(raidDef, risk, 'action') });
    await app.call('items.update', { id: s.item!.id, rev: s.item!.rev, fields: { responsable: 'Bob' } });
    const u = await g.undo();
    expect(u.phase).toBe('kept');
    expect(((await app.call('items.get', { id: s.item!.id })) as Item).deletedAt).toBeNull();
    expect((await relates(raidProject)).filter((l) => l.fromId === s.item!.id)).toHaveLength(1);
  }, 60_000);

  it('panne de `links.create` : un seul élément ; « Relier à nouveau » pose un seul lien ; reprise sans second élément', async () => {
    const risk = (await app.call('items.create', { projectId: raidProject, typeKey: 'risque', title: 'Coupure réseau' })) as Item;
    const draft = actionDraft(raidDef, risk, 'action');
    const g = newCreation();
    failNext = 'links.create';
    const s = await g.create({ projectId: raidProject, sourceId: risk.id, draft });
    expect(s.phase).toBe('unlinked');
    expect(s.error).toContain('Coupure simulée.');
    expect((await items(raidProject)).filter((i) => i.title === draft.title)).toHaveLength(1);
    expect((await relates(raidProject)).filter((l) => l.toId === risk.id)).toHaveLength(0);
    expect((await g.relink()).phase).toBe('linked');
    await g.create({ projectId: raidProject, sourceId: risk.id, draft });
    expect((await items(raidProject)).filter((i) => i.title === draft.title)).toHaveLength(1);
    expect((await relates(raidProject)).filter((l) => l.toId === risk.id)).toHaveLength(1);
    expect(sent.filter((m) => m === 'items.create')).toEqual(['items.create']);
  }, 60_000);

  it('exécution en échec → réserve (état initial, campagne) → bloquante : procès-verbal refusé ; levée : procès-verbal ouvert ; matrice', async () => {
    const mk = async (typeKey: string, title: string, fields: Record<string, unknown> = {}) => (await app.call('items.create', { projectId: qProject, typeKey, title, fields: fields as never })) as Item;
    const e1 = await mk('exigence', 'Connexion des agents');
    const c1 = await mk('campagne', 'Recette 1', { debut: '2031-10-01', fin: '2031-10-31' });
    const t1 = await mk('cas_test', 'Connexion valide', { exigence: e1.id, niveau: 'validation' });
    const x1 = await mk('execution', 'Contre-test connexion', { cas_test: t1.id, campagne: c1.id });
    await app.call('items.transition', { id: x1.id, rev: x1.rev, to: 'en_echec' });
    let all = await items(qProject);
    const failed = failedExecutions(qdef, qconfig, all, await relates(qProject));
    expect(failed.map((f) => f.id)).toEqual([x1.id]);
    const execution = all.find((i) => i.id === x1.id)!;
    const s = await newCreation().create({ projectId: qProject, sourceId: x1.id, draft: reserveDraft(qdef, qconfig, execution)! });
    expect(s.phase).toBe('linked');
    const reserve = (await app.call('items.get', { id: s.item!.id })) as Item;
    expect(reserve).toMatchObject({ typeKey: 'reserve', state: 'ouverte', fields: { campagne: c1.id } });
    all = await items(qProject);
    let links = await relates(qProject);
    expect(failedExecutions(qdef, qconfig, all, links)[0]!.reserves.map((r) => r.id)).toEqual([reserve.id]);
    expect(pvBlockingReserves(qdef, qconfig, all, c1.id, links)).toEqual([]);

    // La personne rend la réserve bloquante (dans sa fiche) : le procès-verbal favorable est refusé au point d'entrée.
    await app.call('items.transition', { id: reserve.id, rev: reserve.rev, to: 'bloquante' });
    all = await items(qProject);
    const ctx = { project: { id: qProject, status: 'active' }, method: { definition: qdef }, items: all };
    const generated: unknown[] = [];
    const refused: unknown[] = [];
    const out1 = await requestProcesVerbal({ ctx, config: qconfig, campaign: all.find((i) => i.id === c1.id), links, read: callIfAllowed, generate: (r: unknown) => generated.push(r), refuse: (_c: unknown, b: Item[]) => refused.push(b.map((x) => x.id)) });
    expect(out1).toBe('refused');
    expect(refused).toEqual([[reserve.id]]);
    expect(generated).toEqual([]);
    expect(sent.filter((m) => m.startsWith('documents.'))).toEqual([]);

    // Réserve levée par la personne : le procès-verbal s'ouvre.
    const blocked = (await app.call('items.get', { id: reserve.id })) as Item;
    await app.call('items.transition', { id: reserve.id, rev: blocked.rev, to: 'levee' });
    all = await items(qProject);
    links = await relates(qProject);
    const out2 = await requestProcesVerbal({ ctx: { ...ctx, items: all }, config: qconfig, campaign: all.find((i) => i.id === c1.id), links, read: callIfAllowed, generate: (r: unknown) => generated.push(r), refuse: () => refused.push('encore') });
    expect(out2).toBe('opened');
    expect(generated).toHaveLength(1);
    expect(refused).toHaveLength(1);

    // Matrice étendue : la réserve reliée à l'exécution compte dans la ligne de l'exigence.
    const m = traceabilityMatrix(qdef, qconfig, all, links);
    expect(m.rows.find((r) => r.id === e1.id)!.reserveIds).toEqual([reserve.id]);
  }, 60_000);

  describe('accès limité', () => {
    const accounts: Record<string, string> = {};
    beforeAll(async () => {
      ownerAccount.id = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
      for (const [name, perms] of [
        ['Observateur', findPreset('observateur')!.permissions],
        ['Contributeur sans liens', withoutGroup('contributeur', 'links')],
      ] as const) {
        await app.call('access.selectAccount', { accountId: ownerAccount.id });
        const acc = await app.call('access.createAccount', { name });
        const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: [...perms] });
        await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
        accounts[name] = acc.id;
      }
    }, 120_000);

    it('Observateur : liens lus, aucun droit d’écrire, aucun appel d’écriture, aucun refus inscrit', async () => {
      await app.call('access.selectAccount', { accountId: accounts.Observateur! });
      const before = denials();
      const t = await loadTreatments(raidProject, true);
      expect(Array.isArray(t.links)).toBe(true);
      expect(t).toMatchObject({ create: false, undo: false });
      expect(await readChainRights(qProject)).toEqual({ link: 'no', unlink: 'no' });
      expect(sent.filter((m) => /\.(create|update|delete|transition)$/.test(m))).toEqual([]);
      expect(denials()).toBe(before);
    }, 60_000);

    it('compte sans le groupe « Liens » : liens non lus (rien appelé), aucun bouton, aucun refus inscrit', async () => {
      await app.call('access.selectAccount', { accountId: accounts['Contributeur sans liens']! });
      const before = denials();
      expect(await loadTreatments(raidProject, true)).toEqual({ links: null, create: false, undo: false });
      expect(sent).not.toContain('links.list');
      expect(denials()).toBe(before);
    }, 60_000);
  });
});
