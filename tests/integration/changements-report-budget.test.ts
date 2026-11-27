/**
 * BAO-15, étape 4 — report d'une demande approuvée au budget, par l'API réelle et le vrai code de l'écran (`report-budget.ts`, `load.ts`) branchés sur
 * l'application par un pont d'essai : ligne nouvelle créée par `items.create` (prévu = impact, aucun autre montant), trace `changes.reported`,
 * montrée par `finance.budget` ; l'enveloppe et les autres lignes ne changent pas ; un seul « Annuler » (`items.delete` : corbeille, restaurable ;
 * `links.delete`) ; impact négatif et demande non approuvée : rien ; second report refusé tant que la trace existe ; droits lus sans trace.
 * Valeurs écrites à la main : enveloppe 10 000 €, ligne existante « Licences » prévue 2 000 € ; impact de la demande 1 000 €.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import { budgetLineParams, budgetReportAmount, type BudgetLineType } from '../../src/core/changes/report-budget';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = {
  budget: '../../src/renderer/features/changes/report-budget',
  load: '../../src/renderer/features/changes/load',
  client: '../../src/renderer/api/client',
};
type AnyFn = (...a: never[]) => unknown;
let B: Record<string, AnyFn>;
let L: { REPORTED_LINK: string } & Record<string, AnyFn>;
let call: AnyFn;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  B = (await import(RUNTIME.budget)) as typeof B;
  L = (await import(RUNTIME.load)) as typeof L;
  ({ call, resetExpectedAccount } = (await import(RUNTIME.client)) as { call: AnyFn; resetExpectedAccount: () => void });
});

let env: TestEnv;
afterEach(() => {
  current = null;
  env.cleanup();
});

const CHANGES = { types: [{ typeKey: 'changement', costField: 'impact_cout' }] };
type Setup = { currency: string; types: { typeKey: string; plannedField: string; asked: unknown[] }[]; lineTypeKeys: Set<string> };
type Outcome = { line: Item | null; why: string | null; traceWhy: string | null; undo: unknown };
type UndoResult = { lineDeleted: boolean; lineWhy: string | null; lineNoRight: boolean; linkKept: string | null; linkNoRight: boolean };

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  current = app;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: phasesMethod.key, version: phasesMethod.version }, key: 'test.report_budget', name: 'Report au budget' });
  const fin = withRecommendedFinance(draft.definition);
  const def: MethodDefinition = { ...fin, modules: { ...(fin.modules ?? {}), changes: CHANGES } };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: draft.key });
  await app.call('projects.update', { id: project.id, rev: project.rev, fields: { enveloppe_budgetaire: 10000 } });
  const other = await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 2000 } });
  const approve = async (title: string, impact: number) => {
    let c = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title, fields: { impact_cout: impact } });
    c = await app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
    return app.call('items.transition', { id: c.id, rev: c.rev, to: 'approuvee', comment: 'Accordé en comité' });
  };
  const change = await approve('Sol instable', 1000);
  return { app, project, def, other, change, approve };
}

/** Ligne proposée comme l'écran : demande lue, méthode lue ; jamais le budget (D-267). */
function proposal(def: MethodDefinition, items: Item[], changeId: string, projectId: string) {
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  const row = computeChangeImpacts(def, CHANGES, items).rows.find((r) => r.id === changeId)!;
  const amount = budgetReportAmount(row.status === 'approved', row.cost);
  const params = amount.ok ? budgetLineParams(projectId, row, s.types[0] as BudgetLineType, amount.amount, {}) : null;
  return { s, amount, params };
}
const budgetOf = (app: BackendApp, projectId: string) => app.call('finance.budget', { projectId });
const tracesOf = async (app: BackendApp, def: MethodDefinition, projectId: string, changeId: string) => {
  const links = await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const items = (await app.call('items.list', { projectId })) as Item[];
  return (B.budgetTraces as AnyFn)(links as never, changeId as never, items as never, (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def).lineTypeKeys as never) as string[];
};

describe('report au budget', () => {
  it('impact 1 000 € : ligne nouvelle (prévu 1 000), trace, vue par finance.budget ; enveloppe et autres lignes inchangées ; « Annuler » : corbeille et lien retiré', async () => {
    const { app, project, def, other, change } = await setup();
    const before = await budgetOf(app, project.id);
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, change.id, project.id);
    expect(p.s.currency).toBe('€');
    expect(p.s.types.map((t) => [t.typeKey, t.plannedField, t.asked])).toEqual([['ligne_budgetaire', 'montant_prevu', []]]);
    expect(p.amount).toEqual({ ok: true, amount: 1000 });
    expect(p.params).toEqual({ projectId: project.id, typeKey: 'ligne_budgetaire', title: `Changement ${change.ref} : Sol instable`, fields: { montant_prevu: 1000 } });

    const out = (await (B.applyBudgetReport as AnyFn)(call as never, { projectId: project.id, changeId: change.id, params: p.params } as never)) as Outcome;
    expect(out.why).toBeNull();
    expect(out.traceWhy).toBeNull();
    expect((B.budgetDoneSentence as (n: number, c: string) => string)(1000, '€')).toBe('Ligne budgétaire créée : prévu 1 000 €.');
    const line = out.line!;
    expect(line.fields).toEqual({ montant_prevu: 1000, reste_a_engager: 1000 });
    expect(await tracesOf(app, def, project.id, change.id)).toEqual([line.id]);

    const after = await budgetOf(app, project.id);
    expect(after.envelope).toEqual(before.envelope);
    expect(after.envelope?.value).toBe(10000);
    expect(after.lines.map((l) => [l.title, l.planned, l.committed, l.actual])).toEqual([
      ['Licences', 2000, null, null],
      [`Changement ${change.ref} : Sol instable`, 1000, null, null],
    ]);
    expect(after.totals.planned).toBe(3000);
    expect((await app.call('items.get', { id: other.id })).rev).toBe(other.rev);
    // Le report ne change ni l'état de la demande ni la demande.
    expect((await app.call('items.get', { id: change.id })).rev).toBe(change.rev);

    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, { unlink: true, remove: true } as never)) as UndoResult;
    expect(u).toEqual({ lineDeleted: true, lineWhy: null, lineNoRight: false, linkKept: null, linkNoRight: false });
    expect((await app.call('items.get', { id: line.id })).deletedAt).not.toBeNull();
    expect((await budgetOf(app, project.id)).lines.map((l) => l.title)).toEqual(['Licences']);
    expect(await tracesOf(app, def, project.id, change.id)).toEqual([]);
    // Corbeille : restaurable.
    const trashed = await app.call('items.get', { id: line.id });
    await app.call('items.restore', { id: line.id, rev: trashed.rev });
    expect((await budgetOf(app, project.id)).lines.map((l) => l.planned)).toEqual([2000, 1000]);
  });

  it('impact −500 € et demande non approuvée : rien n’est proposé ; impact nul dit', async () => {
    const { app, project, def, approve } = await setup();
    const saving = await approve('Économie', -500);
    const zero = await approve('Nul', 0);
    const pending = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title: 'En attente', fields: { impact_cout: 800 } });
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    expect(proposal(def, items, saving.id, project.id)).toMatchObject({ amount: { ok: false, status: 'negative' }, params: null });
    expect(proposal(def, items, zero.id, project.id)).toMatchObject({ amount: { ok: false, status: 'zero' }, params: null });
    expect(proposal(def, items, pending.id, project.id)).toMatchObject({ amount: { ok: false, status: 'not_approved' }, params: null });
    expect((await budgetOf(app, project.id)).lines.map((l) => l.title)).toEqual(['Licences']);
  });

  it('second report refusé tant que la trace existe ; la trace d’une ligne n’empêche pas le report au planning, et inversement', async () => {
    const { app, project, def, change } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, change.id, project.id);
    const out = (await (B.applyBudgetReport as AnyFn)(call as never, { projectId: project.id, changeId: change.id, params: p.params } as never)) as Outcome;
    const links = (await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(project.id))!;
    const now = (await app.call('items.list', { projectId: project.id })) as Item[];
    const keys = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def).lineTypeKeys;
    expect((B.budgetTraces as AnyFn)(links as never, change.id as never, now as never, keys as never)).toEqual([out.line!.id]);
    expect((B.planningTraces as AnyFn)(links as never, change.id as never, now as never, keys as never)).toEqual([]);
    // Une trace du planning (vers une action) ne compte pas pour le budget.
    const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Terrasser' });
    await app.call('links.create', { projectId: project.id, fromId: change.id, toId: action.id, kind: L.REPORTED_LINK });
    const links2 = (await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(project.id))!;
    const now2 = (await app.call('items.list', { projectId: project.id })) as Item[];
    expect((B.budgetTraces as AnyFn)(links2 as never, change.id as never, now2 as never, keys as never)).toEqual([out.line!.id]);
    expect((B.planningTraces as AnyFn)(links2 as never, change.id as never, now2 as never, keys as never)).toEqual([action.id]);
  });

  it('équipe : sans items.create, pas de bouton ; sans links.delete, « Annuler » met la ligne à la corbeille et garde la trace ; aucun refus inscrit', async () => {
    const { app, project, def, change } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, change.id, project.id);
    await app.call('access.enableTeam', { confirm: true });
    const scope = { kind: 'project' as const, projectId: project.id };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
    const denials = () => app.requireSession().db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)[0]!.n;
    const base = [cap('projects.get'), cap('items.get'), cap('items.list'), cap('links.list')];
    const noCreate = await app.call('access.createRole', { name: 'Sans création', permissions: [...base, cap('links.create'), cap('links.delete'), cap('items.delete')] });
    const noUnlink = await app.call('access.createRole', { name: 'Acheteur', permissions: [...base, cap('items.create'), cap('links.create'), cap('items.delete')] });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const max = await app.call('access.createAccount', { name: 'Max' });
    await app.call('access.assign', { accountId: lou.id, roleId: noCreate.id, scope: { kind: 'workspace' } });
    await app.call('access.assign', { accountId: max.id, roleId: noUnlink.id, scope: { kind: 'workspace' } });
    const before = denials();
    await app.call('access.selectAccount', { accountId: lou.id });
    resetExpectedAccount();
    expect(await (B.loadBudgetReportRights as (p: string) => Promise<unknown>)(project.id)).toEqual({ report: false, unlink: true, remove: true });
    await app.call('access.selectAccount', { accountId: max.id });
    resetExpectedAccount();
    const rights = (await (B.loadBudgetReportRights as (p: string) => Promise<{ report: boolean; unlink: boolean; remove: boolean }>)(project.id))!;
    expect(rights).toEqual({ report: true, unlink: false, remove: true });
    const out = (await (B.applyBudgetReport as AnyFn)(call as never, { projectId: project.id, changeId: change.id, params: p.params } as never)) as Outcome;
    expect(out.why).toBeNull();
    expect(out.traceWhy).toBeNull();
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, rights as never)) as UndoResult;
    expect(u).toEqual({ lineDeleted: true, lineWhy: null, lineNoRight: false, linkKept: null, linkNoRight: true });
    expect((B.budgetUndoSentence as (r: UndoResult, ref: string) => string)(u, out.line!.ref)).toContain('Traces gardées : votre compte ne peut pas retirer de lien.');
    expect(denials()).toBe(before);
    const links = (await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(project.id))!;
    expect(links.filter((l) => l.fromId === change.id).map((l) => l.toId)).toEqual([out.line!.id]);
  });
});
