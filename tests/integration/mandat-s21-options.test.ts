/**
 * Mandat D-288, tranche s21-options (S21 ; UC-15, UC-16) — comparer deux options d'une demande urgente par l'API réelle et le vrai code de l'écran
 * (`report.ts`, `load.ts`, `report-budget.ts`) branchés sur l'application par un pont d'essai :
 * - aucune écriture avant le choix : la comparaison ne lit que (méthodes reçues par le pont), aucune ligne d'historique, aucun `rev` changé ;
 * - choix → chemin existant : l'option A est approuvée par la transition existante (geste humain), l'option B rejetée avec son motif ; le report
 *   de A (aperçu puis application) donne exactement les chiffres de la comparaison ; B reste tracée « non retenue » (statut et historique) ;
 * - accès limité (espace d'équipe simulé, D-291 Q25) : un compte sans `links.list` ne voit ni les éléments concernés ni la matrice RACI, rien
 *   n'est appelé et aucun refus n'est inscrit au Journal.
 *
 * Données fictives. Jours de l'équipe du lundi au vendredi (octobre 2031 : 13 lu, 17 ve, 20 lu, 27 lu, 31 ve ; aucun jour férié).
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeChangeImpacts, type ChangeRow } from '../../src/core/changes/impacts';
import type { OptionsComparison, ReportPlan } from '../../src/core/changes/report-plan';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { phasesMethod } from '../../src/core/methods/builtin';
import { withRecommendedStakeholders } from '../../src/core/stakeholders';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
/** Méthodes reçues par le pont depuis le code de l'écran. */
const seen: string[] = [];
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => {
    seen.push(method);
    return current!.invoke(method, params, options as never);
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

type AnyFn = (...a: never[]) => unknown;
let R: Record<string, AnyFn>;
let L: Record<string, AnyFn>;
let B: Record<string, AnyFn>;
let call: AnyFn;
let resetExpectedAccount: () => void;
let loadTeamCalendar: (projectId: string) => Promise<unknown>;
const RUNTIME = {
  report: '../../src/renderer/features/changes/report',
  load: '../../src/renderer/features/changes/load',
  budget: '../../src/renderer/features/changes/report-budget',
  client: '../../src/renderer/api/client',
  plan: '../../src/renderer/features/projects/views/use-plan-days',
};
beforeAll(async () => {
  R = (await import(RUNTIME.report)) as typeof R;
  L = (await import(RUNTIME.load)) as typeof L;
  B = (await import(RUNTIME.budget)) as typeof B;
  ({ call, resetExpectedAccount } = (await import(RUNTIME.client)) as { call: AnyFn; resetExpectedAccount: () => void });
  ({ loadTeamCalendar } = (await import(RUNTIME.plan)) as { loadTeamCalendar: typeof loadTeamCalendar });
});

let env: TestEnv;
afterEach(() => {
  current = null;
  env.cleanup();
});

const CHANGES = { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] };

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  current = app;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: phasesMethod.key, version: phasesMethod.version }, key: 'test.mandat_s21', name: 'Options' });
  const base = withRecommendedStakeholders(withRecommendedFinance(draft.definition));
  const modules = { ...(base.modules ?? {}) } as Record<string, unknown>;
  // Relance 1 (R1) : l'exemple recommandé met lui-même les demandes de changement dans la matrice RACI.
  expect((modules.stakeholders as { raci: { activityTypes: string[] } }).raci.activityTypes).toEqual(['livrable', 'action', 'changement']);
  modules.changes = CHANGES;
  const def: MethodDefinition = { ...base, modules };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const created = await app.call('projects.create', { name: 'Gymnase', methodKey: draft.key });
  const project = await app.call('projects.update', { id: created.id, rev: created.rev, fields: { enveloppe_budgetaire: 50000 } });
  const recette = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Recette', fields: { debut: '2031-10-13', echeance: '2031-10-17' } });
  const mes = await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'Mise en service', fields: { date_decision: '2031-10-20' } });
  await app.call('links.create', { projectId: project.id, fromId: mes.id, toId: recette.id, kind: 'depends_on' });
  const marie = await app.call('items.create', { projectId: project.id, typeKey: 'partie_prenante', title: 'Marie Martin', fields: { personne: 'Marie Martin' } });
  const option = async (title: string, fields: Record<string, number>) => {
    const c = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title, fields });
    return app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
  };
  const a = await option('Décaler la recette de deux semaines', { impact_delai: 10, impact_cout: 0 });
  const b = await option('Renfort externe', { impact_delai: 0, impact_cout: 8000 });
  await app.call('links.create', { projectId: project.id, fromId: a.id, toId: recette.id, kind: 'changes.affects' });
  for (const c of [a, b]) await app.call('links.create', { projectId: project.id, fromId: marie.id, toId: c.id, kind: 'stakeholders.raci_a' });
  return { app, projectId: project.id, def, recette, mes, a, b };
}

/** Comparaison comme l'écran : lectures par les chargeurs de l'écran, puis `compareOf` (aucun appel). */
async function compare(app: BackendApp, def: MethodDefinition, projectId: string, ids: [string, string]) {
  const items = (await app.call('items.list', { projectId })) as Item[];
  const affects = (await (L.loadAffectsLinks as (p: string) => Promise<Link[] | null>)(projectId))!;
  const dependencies = await (L.loadDependencyLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const approvers = await (R.loadApproverLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const team = await loadTeamCalendar(projectId);
  const rights = (await (B.loadBudgetReportRights as (p: string) => Promise<{ envelope: boolean }>)(projectId))!;
  const project = (await app.call('projects.get', { id: projectId })).project;
  const rows = computeChangeImpacts(def, CHANGES, items).rows;
  const pick = ids.map((id) => rows.find((r) => r.id === id)!) as [ChangeRow, ChangeRow];
  const data = { def, items, dependencies, team, dueDays: null, project, canRaise: rights.envelope, approvers };
  return { data, rows, affects, comparison: (R.compareOf as AnyFn)(data as never, pick as never, affects as never) as OptionsComparison };
}

const revs = async (app: BackendApp, projectId: string) => ((await app.call('items.list', { projectId })) as Item[]).map((i) => [i.id, i.rev]);
const historyCount = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 1000 })).length;
const isWrite = (m: string) => /\.(create|update|delete|transition|restore|reorder|setParent|publish|capture)$/.test(m);

describe('comparer deux options', () => {
  it('aucune écriture avant le choix : seules des lectures, aucun historique, aucun rev changé ; chiffres de la situation 21', async () => {
    const { app, projectId, def, recette, mes, a, b } = await setup();
    const before = { revs: await revs(app, projectId), history: await historyCount(app, projectId), project: (await app.call('projects.get', { id: projectId })).project.rev };
    seen.length = 0;
    const { comparison } = await compare(app, def, projectId, [a.id, b.id]);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter(isWrite)).toEqual([]);
    expect(await revs(app, projectId)).toEqual(before.revs);
    expect(await historyCount(app, projectId)).toBe(before.history);
    expect((await app.call('projects.get', { id: projectId })).project.rev).toBe(before.project);

    const [oa, ob] = comparison.options;
    expect(oa.plan.status === 'ok' && oa.plan.steps.map((s) => [s.id, s.days, s.start, s.end])).toEqual([
      [recette.id, 10, '2031-10-27', '2031-10-31'],
      [mes.id, 9, '2031-10-31', '2031-10-31'],
    ]);
    expect(oa.milestones.map((m) => m.id)).toEqual([mes.id]);
    expect(oa.end).toEqual({ before: '2031-10-20', after: '2031-10-31', days: 9 });
    expect(ob.budget).toEqual({ kind: 'raise', amount: 8000, lineTypes: 1, envelope: { kind: 'raise', field: 'enveloppe_budgetaire', before: 50000, after: 58000 } });
    expect(oa.approver).toEqual({ kind: 'named', names: ['Marie Martin'] });
    expect([oa.missing, ob.missing]).toEqual([[], []]);
    expect(comparison.decision).toEqual({ kind: 'open' });
  });

  it('choix → chemin existant : A approuvée puis reportée avec les mêmes chiffres ; B rejetée reste tracée « non retenue »', async () => {
    const { app, projectId, def, recette, mes, a, b } = await setup();
    const { comparison } = await compare(app, def, projectId, [a.id, b.id]);
    const planned = comparison.options[0].plan;

    // La décision existante, prise par la personne : A approuvée, B rejetée avec son motif.
    await app.call('items.transition', { id: a.id, rev: (await app.call('items.get', { id: a.id })).rev, to: 'approuvee', comment: 'Option A retenue en comité' });
    await app.call('items.transition', { id: b.id, rev: (await app.call('items.get', { id: b.id })).rev, to: 'rejetee', comment: 'Option B non retenue : coût' });

    const after = await compare(app, def, projectId, [a.id, b.id]);
    expect(after.comparison.decision).toEqual({ kind: 'retained', retained: a.id, other: b.id, otherTraced: true });
    expect(after.comparison.options.map((o) => o.decision)).toEqual(['retained', 'not_retained']);
    // Trace « non retenue » : le statut rejeté et son motif dans l'historique de B.
    expect((await app.call('items.get', { id: b.id })).state).toBe('rejetee');
    const hist = await app.call('history.list', { entityId: b.id });
    expect(JSON.stringify(hist)).toContain('Option B non retenue : coût');

    // Le chemin existant : aperçu seul (même entrée, demande approuvée) puis application ; mêmes chiffres que la comparaison.
    const rowDays = (R.reportRowDays as (d: unknown) => Map<string, unknown>)(after.data);
    const row = after.rows.find((r) => r.id === a.id)!;
    const single = (R.reportPlanOf as (...x: unknown[]) => ReportPlan)(after.data, { approved: row.status === 'approved', delay: row.delay }, [recette.id], rowDays);
    expect(single).toEqual(planned);
    const byId = new Map(after.data.items.map((i) => [i.id, i]));
    const w = (R.reportWrites as AnyFn)(def as never, (single.status === 'ok' ? single.steps : []) as never, ((id: string) => byId.get(id)) as never, rowDays as never, (after.data.team as { calendar: never }).calendar) as { writes: unknown[] };
    seen.length = 0;
    const out = (await (R.applyReport as AnyFn)(call as never, { projectId, changeId: a.id, writes: w.writes } as never)) as { failed: unknown; written: { ref: string; days: number }[] };
    expect(out.failed).toBeNull();
    expect(out.written.map((x) => x.days)).toEqual([10, 9]);
    expect((await app.call('items.get', { id: recette.id })).fields).toMatchObject({ debut: '2031-10-27', echeance: '2031-10-31' });
    expect((await app.call('items.get', { id: mes.id })).fields).toMatchObject({ date_decision: '2031-10-31' });
    // Budget : B n'étant pas approuvée, l'aperçu du report au budget ne propose rien pour elle (règle existante).
    const rowB = after.rows.find((r) => r.id === b.id)!;
    const project = (await app.call('projects.get', { id: projectId })).project;
    expect((B.budgetPreviewOf as AnyFn)(def as never, rowB as never, { value: project.fields.enveloppe_budgetaire, rev: project.rev, canRaise: true } as never)).toBeNull();
  });

  it('essai croisé budget : une fois B approuvée, l’aperçu seul du report au budget donne les chiffres de la comparaison', async () => {
    const { app, projectId, def, a, b } = await setup();
    const { comparison } = await compare(app, def, projectId, [a.id, b.id]);
    await app.call('items.transition', { id: b.id, rev: (await app.call('items.get', { id: b.id })).rev, to: 'approuvee', comment: 'Option B retenue' });
    const after = await compare(app, def, projectId, [a.id, b.id]);
    expect(after.comparison.decision).toEqual({ kind: 'retained', retained: b.id, other: a.id, otherTraced: false });
    // A n'est pas dite « non retenue » tant que la personne ne l'a pas rejetée (relance 1, R2).
    expect(after.comparison.options.map((o) => o.decision)).toEqual(['other_approved', 'retained']);
    const rowB = after.rows.find((r) => r.id === b.id)!;
    const project = (await app.call('projects.get', { id: projectId })).project;
    const single = (B.budgetPreviewOf as AnyFn)(def as never, rowB as never, { value: project.fields.enveloppe_budgetaire, rev: project.rev, canRaise: true } as never) as { amount: number; envelope: unknown };
    const ob = comparison.options[1].budget;
    expect(ob.kind === 'raise' && [ob.amount, ob.envelope]).toEqual([single.amount, single.envelope]);
  });

  it('accès limité (espace d’équipe simulé) : sans links.list, ni éléments concernés ni matrice lus, aucun appel, aucun refus inscrit', async () => {
    const { app, projectId } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    const scope = { kind: 'project' as const, projectId };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
    const denials = () => app.requireSession().db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)[0]!.n;
    const role = await app.call('access.createRole', { name: 'Lecteur sans liens', permissions: [cap('projects.get'), cap('items.get'), cap('items.list')] });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: lou.id });
    resetExpectedAccount();
    const before = denials();
    seen.length = 0;
    expect(await (L.loadAffectsLinks as (p: string) => Promise<unknown>)(projectId)).toBeNull();
    expect(await (R.loadApproverLinks as (p: string) => Promise<unknown>)(projectId)).toBeNull();
    expect(seen.filter((m) => m === 'links.list')).toEqual([]);
    expect(denials()).toBe(before);
  });
});
