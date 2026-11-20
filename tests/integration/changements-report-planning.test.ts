/**
 * BAO-15, étape 3 — report d'une demande approuvée au planning, par l'API réelle et le vrai code de l'écran (`report.ts`, `load.ts`, aides du Gantt)
 * branchés sur l'application par un pont d'essai : aperçu, écritures par `items.update` (avec `rev`), trace `changes.reported`, un seul « Annuler »
 * (dates remises et traces retirées) ; élément changé entre l'aperçu et la confirmation → arrêt dit, « Annuler » remet la partie écrite ; droits du
 * bouton (`items.update` **et** `links.create`) lus sans trace.
 *
 * Valeurs comptées à la main, jours de l'équipe du lundi au vendredi (octobre 2031 : 13 lu, 17 ve, 20 lu, 24 ve, 27 lu ; aucun jour férié).
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import type { ReportPlan } from '../../src/core/changes/report-plan';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link } from '../../src/core/contracts/entities';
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
  report: '../../src/renderer/features/changes/report',
  load: '../../src/renderer/features/changes/load',
  client: '../../src/renderer/api/client',
  plan: '../../src/renderer/features/projects/views/use-plan-days',
};
type AnyFn = (...a: never[]) => unknown;
let R: Record<string, AnyFn>;
let L: { AFFECTS_LINK: string; REPORTED_LINK: string } & Record<string, AnyFn>;
let call: AnyFn;
let resetExpectedAccount: () => void;
let loadTeamCalendar: (projectId: string) => Promise<unknown>;
beforeAll(async () => {
  R = (await import(RUNTIME.report)) as typeof R;
  L = (await import(RUNTIME.load)) as typeof L;
  ({ call, resetExpectedAccount } = (await import(RUNTIME.client)) as { call: AnyFn; resetExpectedAccount: () => void });
  ({ loadTeamCalendar } = (await import(RUNTIME.plan)) as { loadTeamCalendar: typeof loadTeamCalendar });
});

let env: TestEnv;
afterEach(() => {
  current = null;
  env.cleanup();
});

const CONFIG = { types: [{ typeKey: 'changement', delayField: 'impact_delai' }] };

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  current = app;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
  const a = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Terrasser', fields: { debut: '2031-10-13', echeance: '2031-10-17' } });
  const b = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Couler', fields: { debut: '2031-10-20', echeance: '2031-10-21' } });
  const c = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Sécher', fields: { debut: '2031-10-27', echeance: '2031-10-28' } });
  await app.call('links.create', { projectId: project.id, fromId: b.id, toId: a.id, kind: 'depends_on' });
  await app.call('links.create', { projectId: project.id, fromId: c.id, toId: b.id, kind: 'depends_on' });
  let change = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title: 'Sol instable', fields: { impact_delai: 3 } });
  change = await app.call('items.transition', { id: change.id, rev: change.rev, to: 'en_instruction' });
  change = await app.call('items.transition', { id: change.id, rev: change.rev, to: 'approuvee', comment: 'Accordé en comité' });
  await app.call('links.create', { projectId: project.id, fromId: change.id, toId: a.id, kind: L.AFFECTS_LINK });
  return { app, project, a, b, c, change };
}

/** Aperçu comme l'écran : éléments lus, dépendances, jours de l'équipe, plan, écritures. */
async function preview(app: BackendApp, projectId: string, changeId: string) {
  const items = (await app.call('items.list', { projectId })) as Item[];
  const dependencies = (await (L.loadDependencyLinks as (p: string) => Promise<Link[] | null>)(projectId))!;
  const affects = (await (L.loadAffectsLinks as (p: string) => Promise<Link[] | null>)(projectId))!;
  const team = (await loadTeamCalendar(projectId)) as { calendar: never; origin: never } | null;
  const data = { def: phasesMethod, items, dependencies, team, dueDays: null };
  const rowDays = (R.reportRowDays as (d: unknown) => Map<string, unknown>)(data);
  const row = computeChangeImpacts(phasesMethod, CONFIG, items).rows.find((r) => r.id === changeId)!;
  const plan = (R.reportPlanOf as (...a: unknown[]) => ReportPlan)(data, { approved: row.status === 'approved', delay: row.delay }, affects.filter((l) => l.fromId === changeId).map((l) => l.toId), rowDays);
  const byId = new Map(items.map((i) => [i.id, i]));
  const w = plan.status === 'ok' ? (R.reportWrites as (...a: unknown[]) => { writes: { ref: string; days: number; item: Item }[] })(phasesMethod, plan.steps, (id: string) => byId.get(id), rowDays, team!.calendar) : { writes: [] };
  return { plan, writes: w.writes };
}
const datesOf = async (app: BackendApp, id: string) => {
  const it = await app.call('items.get', { id });
  return [it.fields.debut, it.fields.echeance];
};
const reportedOf = async (projectId: string, changeId: string) => (R.reportedTargets as (l: Link[] | null, c: string) => string[])(await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(projectId), changeId);

describe('report au planning', () => {
  it('aperçu, écriture, trace, puis un seul « Annuler » remet les dates et retire les traces', async () => {
    const { app, project, a, b, c, change } = await setup();
    const p = await preview(app, project.id, change.id);
    // A 13-17 + 3 j → 16-22 ; B (après A) 20-21 → 23-24 ; C (après B, lundi 27) ne bouge pas.
    expect(p.plan.status === 'ok' && p.plan.steps.map((s) => [s.id, s.days, s.start, s.end, s.direct])).toEqual([
      [a.id, 3, '2031-10-16', '2031-10-22', true],
      [b.id, 3, '2031-10-23', '2031-10-24', false],
    ]);
    const out = (await (R.applyReport as AnyFn)(call as never, { projectId: project.id, changeId: change.id, writes: p.writes } as never)) as {
      undo: unknown;
      written: { ref: string; days: number }[];
      failed: unknown;
      traceFailed: unknown[];
    };
    expect(out.failed).toBeNull();
    expect(out.traceFailed).toEqual([]);
    expect(out.written).toEqual([
      { ref: a.ref, days: 3 },
      { ref: b.ref, days: 3 },
    ]);
    expect(await datesOf(app, a.id)).toEqual(['2031-10-16', '2031-10-22']);
    expect(await datesOf(app, b.id)).toEqual(['2031-10-23', '2031-10-24']);
    expect(await datesOf(app, c.id)).toEqual(['2031-10-27', '2031-10-28']);
    expect(await reportedOf(project.id, change.id)).toEqual([a.id, b.id]);
    // Le report ne change pas l'état de la demande.
    expect((await app.call('items.get', { id: change.id })).state).toBe('approuvee');

    const u = (await (R.undoReport as AnyFn)(call as never, out.undo as never, { unlink: true } as never)) as { restored: number; kept: unknown[]; datesWhy: string | null; linksKept: unknown[] };
    expect(u).toEqual({ restored: 2, kept: [], datesWhy: null, linksKept: [], linksNoRight: 0 });
    expect(await datesOf(app, a.id)).toEqual(['2031-10-13', '2031-10-17']);
    expect(await datesOf(app, b.id)).toEqual(['2031-10-20', '2031-10-21']);
    expect(await reportedOf(project.id, change.id)).toEqual([]);
  });

  it('élément changé entre l’aperçu et la confirmation (`rev`) : arrêt dit, partie écrite tracée, « Annuler » la remet', async () => {
    const { app, project, a, b, change } = await setup();
    const p = await preview(app, project.id, change.id);
    const fresh = await app.call('items.get', { id: b.id });
    await app.call('items.update', { id: b.id, rev: fresh.rev, fields: { echeance: '2031-10-22' } });
    const out = (await (R.applyReport as AnyFn)(call as never, { projectId: project.id, changeId: change.id, writes: p.writes } as never)) as {
      undo: unknown;
      written: unknown[];
      failed: { ref: string; why: string; notWritten: string[] } | null;
    };
    expect(out.written).toEqual([{ ref: a.ref, days: 3 }]);
    expect(out.failed?.ref).toBe(b.ref);
    expect(out.failed?.notWritten).toEqual([b.ref]);
    expect(out.failed?.why).not.toBe('');
    expect(await datesOf(app, b.id)).toEqual(['2031-10-20', '2031-10-22']);
    expect(await reportedOf(project.id, change.id)).toEqual([a.id]);
    const u = (await (R.undoReport as AnyFn)(call as never, out.undo as never, { unlink: true } as never)) as { restored: number };
    expect(u.restored).toBe(1);
    expect(await datesOf(app, a.id)).toEqual(['2031-10-13', '2031-10-17']);
    expect(await reportedOf(project.id, change.id)).toEqual([]);
  });

  it('demande non approuvée : aucun plan ; « Annuler » garde un élément changé à la main depuis le report', async () => {
    const { app, project, a, change } = await setup();
    const pending = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title: 'En attente', fields: { impact_delai: 2 } });
    await app.call('links.create', { projectId: project.id, fromId: pending.id, toId: a.id, kind: L.AFFECTS_LINK });
    expect((await preview(app, project.id, pending.id)).plan).toEqual({ status: 'not_approved' });

    const p = await preview(app, project.id, change.id);
    const out = (await (R.applyReport as AnyFn)(call as never, { projectId: project.id, changeId: change.id, writes: p.writes } as never)) as { undo: unknown };
    const moved = await app.call('items.get', { id: a.id });
    await app.call('items.update', { id: a.id, rev: moved.rev, fields: { echeance: '2031-10-30' } });
    const u = (await (R.undoReport as AnyFn)(call as never, out.undo as never, { unlink: true } as never)) as { restored: number; kept: { itemId: string; why: string }[] };
    expect(u.restored).toBe(1);
    expect(u.kept).toEqual([{ itemId: a.id, why: 'changé à la main depuis' }]);
    expect(await datesOf(app, a.id)).toEqual(['2031-10-16', '2031-10-30']);
  });

  it('équipe : le bouton n’existe qu’avec items.update et links.create ; droits lus sans refus inscrit', async () => {
    const { app, project } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    const scope = { kind: 'project' as const, projectId: project.id };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
    const denials = () => app.requireSession().db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)[0]!.n;
    const base = [cap('projects.get'), cap('items.get'), cap('items.list'), cap('links.list')];
    const noLink = await app.call('access.createRole', { name: 'Sans lien', permissions: [...base, cap('items.update')] });
    const both = await app.call('access.createRole', { name: 'Planificateur', permissions: [...base, cap('items.update'), cap('links.create')] });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const max = await app.call('access.createAccount', { name: 'Max' });
    await app.call('access.assign', { accountId: lou.id, roleId: noLink.id, scope: { kind: 'workspace' } });
    await app.call('access.assign', { accountId: max.id, roleId: both.id, scope: { kind: 'workspace' } });
    const before = denials();
    await app.call('access.selectAccount', { accountId: lou.id });
    resetExpectedAccount();
    expect(await (L.loadReportRights as (p: string) => Promise<unknown>)(project.id)).toEqual({ report: false, unlink: false });
    await app.call('access.selectAccount', { accountId: max.id });
    resetExpectedAccount();
    expect(await (L.loadReportRights as (p: string) => Promise<unknown>)(project.id)).toEqual({ report: true, unlink: false });
    expect(denials()).toBe(before);
  });

  it('relance 1 : « Planificateur » sans links.delete reporte puis annule ; dates remises, traces gardées et dites, zéro refus au Journal', async () => {
    const { app, project, a, b, change } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    const scope = { kind: 'project' as const, projectId: project.id };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
    const denials = () => app.requireSession().db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)[0]!.n;
    const base = [cap('projects.get'), cap('items.get'), cap('items.list'), cap('links.list')];
    const planner = await app.call('access.createRole', { name: 'Planificateur', permissions: [...base, cap('items.update'), cap('links.create')] });
    const max = await app.call('access.createAccount', { name: 'Max' });
    await app.call('access.assign', { accountId: max.id, roleId: planner.id, scope: { kind: 'workspace' } });
    const p = await preview(app, project.id, change.id);
    await app.call('access.selectAccount', { accountId: max.id });
    resetExpectedAccount();
    const before = denials();
    const rights = (await (L.loadReportRights as (p: string) => Promise<{ report: boolean; unlink: boolean }>)(project.id))!;
    expect(rights).toEqual({ report: true, unlink: false });
    const out = (await (R.applyReport as AnyFn)(call as never, { projectId: project.id, changeId: change.id, writes: p.writes } as never)) as { undo: unknown; failed: unknown; traceFailed: unknown[] };
    expect(out.failed).toBeNull();
    expect(out.traceFailed).toEqual([]);
    const u = (await (R.undoReport as AnyFn)(call as never, out.undo as never, { unlink: rights.unlink } as never)) as { restored: number; linksKept: unknown[]; linksNoRight: number };
    expect(u.restored).toBe(2);
    expect(u.linksKept).toEqual([]);
    expect(u.linksNoRight).toBe(2);
    expect(await datesOf(app, a.id)).toEqual(['2031-10-13', '2031-10-17']);
    expect(await datesOf(app, b.id)).toEqual(['2031-10-20', '2031-10-21']);
    expect(await reportedOf(project.id, change.id)).toEqual([a.id, b.id]);
    expect(denials()).toBe(before);
  });
});
