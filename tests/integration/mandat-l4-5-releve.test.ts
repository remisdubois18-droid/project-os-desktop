/**
 * Mandat D-288, tranche l4-5 (S12-a à S12-d) contre le vrai serveur — relève d'une personne indisponible : Paul, responsable d'actions dans deux
 * écoles (« École Ferry », « École Jaurès ») et dans un projet clos (« Ancien site »), est remplacé par Marie Martin.
 *
 * Le vrai code de l'écran est branché sur l'application : lectures (`handover-load.ts`, droits lus sans trace par `callIfAllowed`) par un pont
 * d'essai (`window.projectOs`), comme `mandat-l4-4-glissement.test.ts` ; écritures (`handover-writes.ts`) avec l'appel du serveur (`app.call`,
 * contrôle d'accès compris) et un `decide` qui lit les droits comme `decisionFor`. S12-d en espace d'équipe simulé : sous le compte de Marie Martin,
 * « Mon travail » (`loadMyWork` avec `currentPerson`) montre les actions reprises dans « Ce qui me concerne ». Données fictives.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { handoverMessages } from '../../src/core/communications/handover-message';
import { REFUSED_DELETED, REFUSED_STALE, type HandoverPlan } from '../../src/core/resources/handover';
import { reassignActions, undoHandover, type HandoverCall, type HandoverDecide } from '../../src/renderer/features/portfolio/handover-writes';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { load: '../../src/renderer/features/portfolio/handover-load', myWork: '../../src/renderer/features/my-work/data', client: '../../src/renderer/api/client' };
type Load = { kind: 'ok'; plan: HandoverPlan; failed: number; partial: number } | { kind: 'failed' };
let screenHandoverReads: () => unknown;
let loadHandover: (reads: unknown, person: string) => Promise<Load>;
let loadMyWork: (resolveMe?: () => Promise<{ name: string; accountId: string | null } | null>) => Promise<{ projects: { project: { name: string }; mine?: { itemIds: string[] } }[] }>;
let currentPerson: () => Promise<{ name: string; accountId: string | null } | null>;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  ({ screenHandoverReads, loadHandover } = (await import(RUNTIME.load)) as never);
  ({ loadMyWork, currentPerson } = (await import(RUNTIME.myWork)) as never);
  ({ resetExpectedAccount } = (await import(RUNTIME.client)) as never);
});

const T0 = new Date(2026, 11, 9, 10, 0, 0);
let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  current = null;
  env?.cleanup();
  env = undefined;
  vi.useRealTimers();
});

const db = (a: BackendApp) => a.requireSession().db;
const denials = (a: BackendApp) => db(a).get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const values = (a: BackendApp) => JSON.stringify(db(a).all('SELECT id, fields FROM items ORDER BY id'));
const parts = (a: BackendApp) => JSON.stringify(db(a).all('SELECT item_id, person_id, percent FROM resources_assignments ORDER BY item_id, person_id'));
const callOf = (a: BackendApp): HandoverCall => ((method: string, params: unknown) => a.call(method as never, params as never)) as unknown as HandoverCall;
const decideOf =
  (a: BackendApp): HandoverDecide =>
  async (method, projectId) => {
    const status = await a.call('access.status');
    if (!status.team) return { permission: 'yes' };
    const d = (await a.call('access.myPermissions', { projectId })).capabilities.find((c) => c.method === method)?.decision;
    return { permission: d === 'always' || d === 'granted' ? 'yes' : d === 'partial' ? 'partial' : 'no' };
  };
const assignee = async (a: BackendApp, id: string) => (await a.call('items.get', { id })).fields.responsable;

async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  current = a;
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const create = (name: string) => a.call('projects.create', { name, methodKey: method.key, fields: {} });
  const ferry = await create('École Ferry');
  const jaures = await create('École Jaurès');
  const ancien = await create('Ancien site');
  for (const name of ['Claire', 'Paul', 'Marie Martin']) await a.call('people.add', { name });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Paul', charge: 3, echeance: '2026-12-11' });
  const recette = await action(ferry.id, 'Recette des baies', { responsable: 'Paul', charge: 1 });
  const plan = await action(ferry.id, 'Plan de prévention', { responsable: 'Claire' });
  const fibre = await action(jaures.id, 'Fibre', { responsable: 'Paul', charge: 2 });
  const termine0 = await action(jaures.id, 'Relevé', { responsable: 'Paul' });
  await a.call('items.transition', { id: termine0.id, rev: termine0.rev, to: 'terminee' });
  const reception = await action(ancien.id, 'Réception', { responsable: 'Paul' });
  const anc = await a.call('projects.get', { id: ancien.id });
  await a.call('projects.close', { id: ancien.id, rev: anc.project.rev, kind: 'approved', comment: 'Terminé' });
  return { a, ferry, jaures, ancien, baies, recette, plan, fibre, reception };
}
type Seed = Awaited<ReturnType<typeof seeded>>;
const planOf = async () => {
  const r = await loadHandover(screenHandoverReads(), 'Paul');
  if (r.kind !== 'ok') throw new Error('lecture attendue');
  return r;
};
const relieve = (s: Seed, plan: HandoverPlan, a: BackendApp = s.a) => reassignActions(callOf(a), decideOf(a), { from: 'Paul', to: 'Marie Martin', candidates: plan.candidates });

describe('mandat-l4-5 — relève sur le vrai serveur', () => {
  it('S12-a, S12-b : actions de Paul dans les deux écoles, projet clos compté ; écriture avec révision, historique ; « Annuler » remet tout', async () => {
    const s = await seeded();
    // Paul porte aussi une part de 50 % de la Recette (affectation) : dite, jamais changée par la relève (Q17).
    const paul = (await s.a.call('people.list')).people.find((p) => p.name === 'Paul')!.id;
    await s.a.call('resources.assign', { projectId: s.ferry.id, itemId: s.recette.id, parts: [{ personId: paul, percent: 50 }] });
    const partsBefore = parts(s.a);
    expect(partsBefore).toContain(paul);
    const before = values(s.a);
    const r0 = await planOf();
    expect(r0.plan.parts).toEqual([{ projectName: 'École Ferry', ref: s.recette.ref, title: 'Recette des baies', percent: 50 }]);
    expect(r0.failed).toBe(0);
    expect(r0.plan.candidates.map((c) => [c.projectName, c.ref, c.title])).toEqual([
      ['École Ferry', s.baies.ref, 'Baies'],
      ['École Ferry', s.recette.ref, 'Recette des baies'],
      ['École Jaurès', s.fibre.ref, 'Fibre'],
    ]);
    expect(r0.plan.skipped).toEqual([{ projectId: s.ancien.id, projectName: 'Ancien site', why: 'closed', refs: [s.reception.ref] }]);
    // Aucune écriture à la lecture.
    expect(values(s.a)).toBe(before);
    const r = await relieve(s, r0.plan);
    expect(r.ok && r.text).toBe('3 réaffectées à Marie Martin, aucune refusée. Un seul « Annuler » défait la relève.');
    for (const it of [s.baies, s.recette, s.fibre]) expect(await assignee(s.a, it.id)).toBe('Marie Martin');
    expect(await assignee(s.a, s.reception.id)).toBe('Paul');
    expect(await assignee(s.a, s.plan.id)).toBe('Claire');
    // Parts d'affectation identiques après la relève.
    expect(parts(s.a)).toBe(partsBefore);
    // Historique de l'élément : le responsable passe de Paul à Marie Martin, rien d'autre.
    const history = await s.a.call('history.list', { entityId: s.baies.id });
    const last = history.find((e) => e.action === 'updated' || e.action.endsWith('update') || e.action.endsWith('updated'))!;
    expect(JSON.stringify(last.changes)).toContain('Marie Martin');
    expect(last.changes).toHaveLength(1);
    // La charge partagée relue : Marie Martin porte les actions reprises.
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    const marie = shared.groups.flatMap((g) => g.resources).find((x) => x.resource === 'Marie Martin');
    expect(marie?.byProject.map((p) => p.projectName).sort()).toEqual(['École Ferry', 'École Jaurès']);
    // Plus rien à reprendre pour Paul, sauf l'action du projet clos (comptée).
    expect((await planOf()).plan.candidates).toEqual([]);
    if (!r.ok || !r.undo) throw new Error('relève attendue');
    const u = await undoHandover(callOf(s.a), r.undo);
    expect(u.kept).toEqual([]);
    expect(u.restored).toHaveLength(3);
    for (const it of [s.baies, s.recette, s.fibre]) expect(await assignee(s.a, it.id)).toBe('Paul');
    // Refaire : la relève relue part des révisions fraîches.
    const again = await relieve(s, (await planOf()).plan);
    expect(again.ok && again.written).toHaveLength(3);
  }, 60_000);

  it('révision dépassée et élément supprimé : refusés et dits, les autres écrits ; « Annuler » garde ce qui a changé depuis', async () => {
    const s = await seeded();
    const { plan } = await planOf();
    // Entre la lecture et « Réaffecter » : la Fibre change d'échéance, la Recette est supprimée.
    const fibre = await s.a.call('items.get', { id: s.fibre.id });
    await s.a.call('items.update', { id: s.fibre.id, rev: fibre.rev, fields: { echeance: '2026-12-18' } });
    const recette = await s.a.call('items.get', { id: s.recette.id });
    await s.a.call('items.delete', { id: s.recette.id, rev: recette.rev });
    const r = await relieve(s, plan);
    if (!r.ok) throw new Error(r.text);
    expect(r.written.map((c) => c.ref)).toEqual([s.baies.ref]);
    expect(r.refused.map((x) => [x.candidate.ref, x.why])).toEqual([
      [s.recette.ref, REFUSED_DELETED],
      [s.fibre.ref, REFUSED_STALE],
    ]);
    expect(r.text).toBe(`1 réaffectée à Marie Martin, 2 refusées : ${s.recette.ref} (École Ferry) — ${REFUSED_DELETED} ; ${s.fibre.ref} (École Jaurès) — ${REFUSED_STALE}. Un seul « Annuler » défait la relève.`);
    expect(await assignee(s.a, s.fibre.id)).toBe('Paul');
    // Claire change Baies à la main : « Annuler » la garde et le dit.
    const baies = await s.a.call('items.get', { id: s.baies.id });
    await s.a.call('items.update', { id: s.baies.id, rev: baies.rev, fields: { responsable: 'Claire' } });
    const u = await undoHandover(callOf(s.a), r.undo!);
    expect(u.restored).toEqual([]);
    expect(u.kept).toEqual([{ label: `${s.baies.ref} (École Ferry)`, why: 'changé depuis' }]);
    expect(await assignee(s.a, s.baies.id)).toBe('Claire');
  }, 60_000);

  it('S12-c : un message par projet, avec les seules actions réaffectées ; rien n’est écrit', async () => {
    const s = await seeded();
    const { plan } = await planOf();
    const r = await relieve(s, plan);
    if (!r.ok) throw new Error(r.text);
    const before = values(s.a);
    const messages = handoverMessages(plan, r.written.map((c) => c.itemId), { from: 'Paul', to: 'Marie Martin', date: '2026-12-09', author: 'Claire' });
    expect(messages.map((m) => m.projectName)).toEqual(['École Ferry', 'École Jaurès']);
    expect(messages[0]!.text).toContain(`- ${s.baies.ref} Baies (échéance 11/12/2026)`);
    expect(messages[0]!.text).not.toContain('Fibre');
    expect(messages[1]!.text).toContain(`- ${s.fibre.ref} Fibre`);
    expect(messages.map((m) => m.text).join('\n')).not.toContain('Réception');
    expect(values(s.a)).toBe(before);
  }, 60_000);
});

describe('mandat-l4-5 — espace d’équipe simulé : accès limité, vue du remplaçant', () => {
  const WS = { kind: 'workspace' } as const;
  const READ = { kind: 'nature', nature: 'read' } as const;
  async function team(s: Seed) {
    const claire = (await s.a.call('access.enableTeam', { confirm: true, accountName: 'Claire' })).currentAccount!;
    const member = async (name: string, permissions: AccessPermission[]) => {
      await s.a.call('access.selectAccount', { accountId: claire.id });
      const acc = await s.a.call('access.createAccount', { name });
      const role = await s.a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await s.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const as = async (id: string) => {
      await s.a.call('access.selectAccount', { accountId: id });
      resetExpectedAccount();
    };
    return { claire: claire.id, member, as };
  }

  it('écriture partielle sur « École Ferry » : refus avant toute écriture, aucun refus inscrit ; élément non lu jamais listé ni compté', async () => {
    const s = await seeded();
    const t = await team(s);
    // Basile lit les projets et les seuls éléments de Jaurès et « Baies » de Ferry ; il écrit les éléments de Jaurès et le seul « Baies » à Ferry.
    const basile = await t.member('Basile Partiel', [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
      { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
      { grant: READ, scope: { kind: 'project', projectId: s.jaures.id } },
      { grant: READ, scope: { kind: 'object', objectId: s.baies.id } },
      { grant: { kind: 'capability', method: 'items.update' }, scope: { kind: 'project', projectId: s.jaures.id } },
      { grant: { kind: 'capability', method: 'items.update' }, scope: { kind: 'object', objectId: s.baies.id } },
    ]);
    await t.as(basile);
    const before = values(s.a);
    const d0 = denials(s.a);
    const r0 = await loadHandover(screenHandoverReads(), 'Paul');
    if (r0.kind !== 'ok') throw new Error('lecture attendue');
    // Ferry, dont Basile ne lit qu'un élément, n'est pas proposé : la lecture des éléments y est « selon l'élément », rien n'est appelé (aucun
    // refus inscrit) ; le projet est compté « lu en partie », jamais nommé, et pas en échec.
    expect(r0.plan.candidates.map((c) => [c.projectName, c.title])).toEqual([['École Jaurès', 'Fibre']]);
    expect(r0.failed).toBe(0);
    // Ferry et « Ancien site » (droit de lecture des éléments « selon l'élément » dans les deux) : comptés, jamais nommés.
    expect(r0.partial).toBe(2);
    expect(JSON.stringify(r0)).not.toMatch(/École Ferry|Ancien site/);
    // Le message construit depuis cette lecture ne nomme rien de Ferry (ni « Baies », lue en partie, ni « Recette des baies », non lue).
    const text = handoverMessages(r0.plan, r0.plan.candidates.map((c) => c.itemId), { from: 'Paul', to: 'Marie Martin', date: '2026-12-09', author: 'Basile Partiel' })
      .map((m) => m.text)
      .join('\n');
    expect(text).toContain('Fibre');
    expect(text).not.toMatch(/Baies|Recette|École Ferry/);
    // « Recette des baies » (non lue) n'est ni listée ni comptée ; aucun refus inscrit par la lecture.
    expect(JSON.stringify(r0)).not.toContain('Recette des baies');
    expect(JSON.stringify(r0)).not.toContain(s.recette.id);
    expect(denials(s.a)).toBe(d0);
    // Le droit d'écrire à Ferry est partiel : rien n'est écrit, même à Jaurès, et aucun refus n'est inscrit.
    const ferryCandidate = { projectId: s.ferry.id, projectName: 'École Ferry', itemId: s.baies.id, ref: s.baies.ref, title: 'Baies', rev: s.baies.rev, field: 'responsable', due: null };
    const candidates = [...r0.plan.candidates.filter((c) => c.projectId === s.jaures.id), ferryCandidate];
    const r = await reassignActions(callOf(s.a), decideOf(s.a), { from: 'Paul', to: 'Marie Martin', candidates });
    expect(r).toEqual({ ok: false, text: 'Rien n’est écrit : votre compte ne peut pas modifier tous les éléments de ce projet (« École Ferry »).' });
    expect(values(s.a)).toBe(before);
    expect(denials(s.a)).toBe(d0);
  }, 60_000);

  it('S12-d : sous le compte de Marie Martin, « Mon travail » montre les actions reprises dans « Ce qui me concerne »', async () => {
    const s = await seeded();
    const t = await team(s);
    const marie = await t.member('Marie Martin', [{ grant: READ, scope: WS }]);
    // Claire fait la relève.
    await t.as(t.claire);
    const { plan } = await planOf();
    const r = await relieve(s, plan);
    expect(r.ok && r.written).toHaveLength(3);
    // Sur le poste (espace d'équipe simulé), Marie Martin prend la main.
    await t.as(marie);
    const w = await loadMyWork(currentPerson);
    const mine = (name: string) => w.projects.find((p) => p.project.name === name)?.mine?.itemIds ?? [];
    expect(mine('École Ferry').sort()).toEqual([s.baies.id, s.recette.id].sort());
    expect(mine('École Jaurès')).toEqual([s.fibre.id]);
    expect(w.projects.map((p) => p.project.name)).not.toContain('Ancien site');
  }, 60_000);
});
