/**
 * Mandat D-288, tranche CH-RD-M (décision D-294, suite de D-293 Q27) — type « Réserve » dans les méthodes fournies, sur une
 * application réelle (base temporaire), par clé :
 *
 * - ajout par `methods.importDefinition` (bibliothèque, jamais installée d'office) ou présence d'office (`builtin.phases` 1.4.0 dans
 *   un espace neuf ; espace existant : la 1.3.0 reste intacte et la 1.4.0 s'ajoute à la réouverture) ;
 * - projet neuf : décision « Validé avec réserves » par `phases.decide`, réserve et action créées par le vrai déroulé de CH-RD
 *   (`ReserveFollowRun`, vrai client de l'interface par un pont d'essai, comme `mandat-ch-rd-reserves`), lien posé, provenance
 *   retrouvée (`followedFrom`) ;
 * - projet en version précédente migré : plan sans bloquant ni perte, puis le même geste marche ;
 * - projet existant non migré : garde sa version, ses éléments, et la méthode reste non éligible.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link, MilestoneDecision } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { decisionOrigin, decisionPlace, followedFrom, followTypes, latestDecision, NO_RESERVE_TYPE, reserveLines } from '../../src/core/quality/reserve-follow';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM (comme `mandat-ch-rd-reserves`). */
const RUNTIME = { client: '../../src/renderer/api/client', follow: '../../src/renderer/components/reserve-follow' };
type Row = { line: string; reserve: Item | null; action: Item | null; link: Link | null };
type Snapshot = { phase: string; rows: Row[]; failed: { index: number; step: string; error: string } | null };
type Run = { create(i: unknown): Promise<Snapshot> };

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => current!.invoke(method, params, options),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

let newRun: () => Run;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  const client = (await import(RUNTIME.client)) as { call: unknown; resetExpectedAccount: () => void };
  resetExpectedAccount = client.resetExpectedAccount;
  const f = (await import(RUNTIME.follow)) as { ReserveFollowRun: new (c: unknown) => Run };
  newRun = () => new f.ReserveFollowRun(client.call);
});

/** [clé, version précédente, version nouvelle]. */
const ONZE = [
  ['pret.etapes', '2.2.0', '2.3.0'],
  ['pret.cinq_temps', '2.2.0', '2.3.0'],
  ['pret.iterations_courtes', '2.2.0', '2.3.0'],
  ['pret.flux', '2.2.0', '2.3.0'],
  ['pret.cycle_v', '2.2.0', '2.3.0'],
  ['pret.services', '2.2.0', '2.3.0'],
  ['pret.agile', '1.2.0', '1.3.0'],
  ['pret.agilepm', '1.2.0', '1.3.0'],
  ['pret.safe', '1.2.0', '1.3.0'],
  ['pret.hybride', '1.2.0', '1.3.0'],
  ['builtin.phases', '1.3.0', '1.4.0'],
] as const;

const fournie = (key: string, version: string): MethodDefinition | undefined =>
  [...METHOD_LIBRARY.map((e) => e.definition), ...BUILTIN_METHODS].find((d) => d.key === key && d.version === version);

/**
 * Décide « Validé avec réserves » sur la première étape : un point de validation de l'étape d'abord (format 2), sinon sa sortie.
 * Les prérequis non remplis d'une sortie sont satisfaits en terminant les éléments de l'étape qu'ils citent (les livrables de
 * `builtin.phases`), comme le ferait le chef de projet.
 */
async function decideWithReserves(app: BackendApp, projectId: string, def: MethodDefinition, reserves: string): Promise<{ d: MilestoneDecision; at: string }> {
  const phase = def.phases[0]!;
  const rev = async () => (await app.call('projects.get', { id: projectId })).project.rev;
  const candidates: { pointKey?: string }[] = [...(phase.points ?? []).map((p) => ({ pointKey: p.id })), {}];
  const errors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    for (const c of candidates) {
      try {
        const view = await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: phase.key, ...c, kind: 'approved_with_reserves', reserves });
        const d = latestDecision(view.decisions, { phaseKey: phase.key, pointKey: c.pointKey ?? null, kind: 'approved_with_reserves' })!;
        return { d, at: c.pointKey ? `point ${c.pointKey}` : 'sortie' };
      } catch (e) {
        errors.push(String((e as Error).message));
      }
    }
    // Seconde passe : un élément terminé de chaque type livrable de l'étape (prérequis « au moins un … validé »).
    for (const typeKey of phase.deliverableTypes ?? []) {
      const it = await app.call('items.create', { projectId, typeKey, title: `Élément ${typeKey}` });
      const wf = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === typeKey)!.workflow)!;
      const done = wf.states.find((s) => s.category === 'done')!.key;
      await app.call('items.transition', { id: it.id, rev: it.rev, to: done, comment: 'Terminé (essai)' }).catch(() => undefined);
    }
  }
  throw new Error(`Aucune décision « Validé avec réserves » possible : ${errors.join(' | ')}`);
}

describe.each(ONZE)('%s : %s → %s', (key, vAvant, vNouv) => {
  let env: TestEnv;
  let app: BackendApp;
  const bibliotheque = key.startsWith('pret.');

  beforeAll(async () => {
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });

  const ids = async () => (await app.call('methods.list')).map((m) => `${m.key}@${m.version}`);

  it('la version neuve est fournie : ajoutée depuis la bibliothèque (jamais d’office) ou présente d’office (méthode par phases)', async () => {
    current = app;
    const neuve = fournie(key, vNouv);
    expect(neuve, `${key}@${vNouv}`).toBeDefined();
    if (bibliotheque) {
      expect(await ids()).not.toContain(`${key}@${vNouv}`);
      await app.call('methods.importDefinition', { definition: fournie(key, vAvant)! });
      await app.call('methods.importDefinition', { definition: neuve! });
    }
    const liste = await ids();
    expect(liste).toContain(`${key}@${vAvant}`);
    expect(liste).toContain(`${key}@${vNouv}`);
    const rec = await app.call('methods.get', { key, version: vNouv });
    expect(rec.status).toBe('published');
    expect(followTypes(rec.definition).ok).toBe(true);
  }, 60_000);

  it('projet neuf : « Validé avec réserves », réserve et action créées par le déroulé, liées, provenance retrouvée', async () => {
    current = app;
    resetExpectedAccount();
    const p = await app.call('projects.create', { name: 'Projet neuf', methodKey: key, ...(bibliotheque ? { methodVersion: vNouv } : {}) });
    expect(p.methodVersion).toBe(vNouv); // `builtin.phases` sans version : la plus récente, d'office
    const def = (await app.call('methods.get', { key, version: vNouv })).definition;
    const types = followTypes(def);
    if (!types.ok) throw new Error(types.reason);
    const { d } = await decideWithReserves(app, p.id, def, '- Former les agents\n- Corriger le libellé');
    const origin = decisionOrigin(d, decisionPlace(def, d));
    const s = await newRun().create({ projectId: p.id, reserveType: types.reserveType, actionType: types.actionTypes[0]!, origin, lines: reserveLines(d.reserves!).lines });
    expect(s.failed).toBeNull();
    expect(s.phase).toBe('done');
    const items = await app.call('items.list', { projectId: p.id });
    const reserves = items.filter((i) => i.typeKey === 'reserve');
    expect(reserves.map((r) => [r.ref, r.title, r.state])).toEqual([
      ['RS-1', 'Former les agents', 'ouverte'],
      ['RS-2', 'Corriger le libellé', 'ouverte'],
    ]);
    const actions = items.filter((i) => i.typeKey === types.actionTypes[0]!.key && i.title.startsWith('Lever la réserve'));
    expect(actions).toHaveLength(2);
    const initial = def.workflows.find((w) => w.key === types.actionTypes[0]!.workflow)!.initial;
    expect(actions.every((a) => a.state === initial)).toBe(true);
    const links = (await app.call('links.list', { projectId: p.id })).filter((l) => l.kind === 'relates');
    expect(links.map((l) => [l.fromId, l.toId]).sort()).toEqual(s.rows.map((r) => [r.action!.id, r.reserve!.id]).sort());
    expect(followedFrom(def, d, items).map((f) => [f.item.ref, f.status])).toEqual([
      ['RS-1', 'open'],
      ['RS-2', 'open'],
    ]);
  }, 60_000);

  it('projet en version précédente : non éligible, migré sans bloquant ni perte, puis le geste marche ; un autre resté en arrière ne change pas', async () => {
    current = app;
    resetExpectedAccount();
    const ancien = await app.call('projects.create', { name: 'Projet ancien', methodKey: key, methodVersion: vAvant });
    const reste = await app.call('projects.create', { name: 'Projet resté', methodKey: key, methodVersion: vAvant });
    const avantDef = (await app.call('methods.get', { key, version: vAvant })).definition;
    expect(followTypes(avantDef)).toEqual({ ok: false, reason: NO_RESERVE_TYPE });
    const action = followTypes((await app.call('methods.get', { key, version: vNouv })).definition);
    if (!action.ok) throw new Error(action.reason);
    await app.call('items.create', { projectId: ancien.id, typeKey: action.actionTypes[0]!.key, title: 'Action d’avant' });
    const garde = await app.call('items.create', { projectId: reste.id, typeKey: action.actionTypes[0]!.key, title: 'Action restée' });
    const avant = (await app.call('items.list', { projectId: ancien.id })).map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields }));

    const plan = await app.call('projects.migrationPlan', { id: ancien.id, toVersion: vNouv });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toEqual([]);
    expect(plan.stateMappings).toEqual([]);
    expect(plan.types.find((t) => t.typeKey === 'reserve')).toMatchObject({ change: 'added', itemCount: 0 });
    expect(plan.types.filter((t) => t.change === 'removed')).toEqual([]);
    const fresh = (await app.call('projects.get', { id: ancien.id })).project;
    const { project } = await app.call('projects.migrate', { id: ancien.id, rev: fresh.rev, toVersion: vNouv });
    expect(project.methodVersion).toBe(vNouv);
    expect((await app.call('items.list', { projectId: ancien.id })).map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields }))).toEqual(avant);

    const def = (await app.call('methods.get', { key, version: vNouv })).definition;
    const types = followTypes(def);
    if (!types.ok) throw new Error(types.reason);
    const { d } = await decideWithReserves(app, ancien.id, def, 'Vérifier les droits');
    const s = await newRun().create({ projectId: ancien.id, reserveType: types.reserveType, actionType: types.actionTypes[0]!, origin: decisionOrigin(d, decisionPlace(def, d)), lines: ['Vérifier les droits'] });
    expect(s.phase).toBe('done');
    expect(followedFrom(def, d, await app.call('items.list', { projectId: ancien.id })).map((f) => f.item.title)).toEqual(['Vérifier les droits']);

    // Le projet resté en arrière : même version, mêmes éléments, aucune réserve.
    const r = (await app.call('projects.get', { id: reste.id })).project;
    expect(r.methodVersion).toBe(vAvant);
    const restes = await app.call('items.list', { projectId: reste.id });
    expect(restes.map((i) => [i.id, i.rev, i.title])).toEqual([[garde.id, garde.rev, 'Action restée']]);
  }, 120_000);

  if (!bibliotheque) {
    it('espace existant (sans la 1.4.0) : à la réouverture, la 1.4.0 s’ajoute, la 1.3.0 reste intacte, le projet existant ne change pas', async () => {
      const e2 = testEnv();
      try {
        let a = e2.makeApp();
        await a.call('workspace.create', { directory: join(e2.workspacesDir, 'ws'), name: 'Espace d’avant' });
        // Espace d'avant cette tranche : la 1.4.0 n'y est pas encore (retirée avant tout projet qui l'emploierait).
        a.requireSession().db.run('DELETE FROM method_versions WHERE method_key = ? AND version = ?', key, vNouv);
        const liste = async () => (await a.call('methods.list')).map((m) => `${m.key}@${m.version}`);
        expect(await liste()).not.toContain(`${key}@${vNouv}`);
        const before = await a.call('methods.get', { key, version: vAvant });
        const p = await a.call('projects.create', { name: 'Projet d’avant', methodKey: key });
        expect(p.methodVersion).toBe(vAvant);
        const items = await a.call('items.list', { projectId: p.id });
        a.dispose();
        a = e2.makeApp();
        await a.reopenLast();
        expect(await liste()).toContain(`${key}@${vNouv}`);
        expect((await a.call('methods.get', { key, version: vAvant })).checksum).toBe(before.checksum);
        const after = (await a.call('projects.get', { id: p.id })).project;
        expect([after.methodVersion, after.rev]).toEqual([vAvant, p.rev]);
        expect(await a.call('items.list', { projectId: p.id })).toEqual(items);
        a.dispose();
      } finally {
        e2.cleanup();
      }
    }, 120_000);
  }
});
