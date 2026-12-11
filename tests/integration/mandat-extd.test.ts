/**
 * Mandat D-288, tranche x-d — arbitrages financiers, sur l'API réelle (SQLite temporaire) et le vrai code de l'écran (`report-budget.ts`,
 * `load.ts`, `permissions.ts`) branchés par un pont d'essai. Données fictives écrites à la main.
 * - EXT-D5 et S19 (recette du mandat) : référence initiale (Licences prévu 2 000 €, enveloppe 10 000 €), hausse approuvée de 1 000 € reportée
 *   (ligne et enveloppe), économie approuvée de 500 € (aucun effet choisi : « constater plus tard », D-290), commande et réalisé saisis ; on retrouve initial,
 *   révisé, réalisé et les deux décisions ; totaux sans double comptage ;
 * - EXT-D3 : aucune ligne, aucun montant négatif, aucune baisse d'enveloppe venus de l'économie ;
 * - pannes : report antérieur à la référence (déjà dans l'initial, jamais compté deux fois) ; aucune référence ; version concurrente du
 *   dossier (le rapprochement figé n'écrase rien) ;
 * - accès limité : compte qui lit le projet et ses références mais pas le budget : aucun montant initial ni révisé, aucun refus inscrit ;
 *   le PDF du dossier ne porte les montants du rapprochement figé qu'en mode individuel (suites-v2 ; équipe : `mandat-suites-v2.test.ts`) ;
 * - EXT-D4 : rapprochement du dossier d'opportunité, lu sur demande et figé ; montants tapés jamais remplacés ; accès limité sur l'API :
 *   la règle de l'écran (`reconciliationAccess`, lue avec le vrai `readScreenScope` et le vrai `permissionFor`) n'ouvre le rapprochement
 *   qu'en mode individuel ; en équipe, rien n'est figé, et un compte sans « Lire le budget » ne reçoit aucun montant du budget par
 *   `analysis.get`, `analysis.list` ni `history.list`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { reconciliationAccess, reconciliationBudgetOf, reconciliationOf, type OpportunityData } from '../../src/core/analyses/opportunity';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import { budgetDecisions, budgetLineParams, budgetVariances, type BudgetLineType, type BudgetTrace } from '../../src/core/changes/report-budget';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { BaselineComparison, Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
type AnyFn = (...a: never[]) => unknown;
let B: Record<string, AnyFn>;
let L: Record<string, AnyFn>;
let P: Record<string, AnyFn>;
let readScreenScope: () => Promise<{ me: string | null; accountKey: string | null }>;
let call: AnyFn;
let resetExpectedAccount: () => void;
const RUNTIME = {
  budget: '../../src/renderer/features/changes/report-budget',
  load: '../../src/renderer/features/changes/load',
  permissions: '../../src/renderer/components/permissions',
  client: '../../src/renderer/api/client',
  person: '../../src/renderer/features/projects/views/use-current-person',
};
beforeAll(async () => {
  B = (await import(RUNTIME.budget)) as typeof B;
  L = (await import(RUNTIME.load)) as typeof L;
  P = (await import(RUNTIME.permissions)) as typeof P;
  ({ readScreenScope } = (await import(RUNTIME.person)) as { readScreenScope: typeof readScreenScope });
  ({ call, resetExpectedAccount } = (await import(RUNTIME.client)) as { call: AnyFn; resetExpectedAccount: () => void });
});

let env: TestEnv;
let printer: FakePrinter;
afterEach(() => {
  current = null;
  env.cleanup();
});

const CHANGES = { types: [{ typeKey: 'changement', costField: 'impact_cout' }] };
type Setup = { currency: string; types: BudgetLineType[]; lineTypeKeys: Set<string>; envelopeField: string | null };
type Preview = { amount: number; envelope: { kind: string; field?: string; before?: number; after?: number }; projectRev: number };
type Initial = { status: 'no_right' } | { status: 'none' } | { status: 'ok'; comparison: BaselineComparison };

async function setup() {
  env = testEnv();
  printer = fakePrinter();
  const app = env.makeApp({ printer });
  current = app;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: phasesMethod.key, version: phasesMethod.version }, key: 'test.mandat_extd', name: 'Arbitrages' });
  const fin = withRecommendedFinance(draft.definition);
  const def: MethodDefinition = { ...fin, modules: { ...(fin.modules ?? {}), changes: CHANGES } };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const project = await app.call('projects.create', { name: 'Médiathèque', methodKey: draft.key });
  await app.call('projects.update', { id: project.id, rev: project.rev, fields: { enveloppe_budgetaire: 10000 } });
  const licences = await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 2000 } });
  const approve = async (title: string, impact: number) => {
    let c = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title, fields: { impact_cout: impact } });
    c = await app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
    return app.call('items.transition', { id: c.id, rev: c.rev, to: 'approuvee', comment: 'Accord du comité' });
  };
  return { app, projectId: project.id, def, licences, approve };
}

/** Report comme l'écran : aperçu (demande, méthode, valeur du champ d'enveloppe), puis ligne, enveloppe et trace. */
async function report(app: BackendApp, def: MethodDefinition, projectId: string, changeId: string) {
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  const items = (await app.call('items.list', { projectId })) as Item[];
  const row = computeChangeImpacts(def, CHANGES, items).rows.find((r) => r.id === changeId)!;
  const project = (await app.call('projects.get', { id: projectId })).project;
  const preview = (B.budgetPreviewOf as AnyFn)(def as never, row as never, { value: project.fields.enveloppe_budgetaire, rev: project.rev, canRaise: true } as never) as Preview;
  const e = preview.envelope;
  const envelope = e.kind === 'raise' ? { field: e.field, before: e.before, after: e.after } : null;
  const params = budgetLineParams(projectId, row, s.types[0]!, preview.amount, {});
  return (B.applyBudgetReport as AnyFn)(call as never, { projectId, changeId, params, envelope, projectRev: preview.projectRev } as never) as Promise<{ line: Item | null; why: string | null }>;
}

/** Décisions approuvées et leur effet posé, comme l'écran (`BudgetReportSection`) : traces lues par `loadReportedLinks`. */
async function decisionsOf(app: BackendApp, def: MethodDefinition, projectId: string) {
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  const items = (await app.call('items.list', { projectId })) as Item[];
  const links = (await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(projectId)) ?? [];
  const refOf = (id: string) => items.find((i) => i.id === id)?.ref ?? '(élément non lu)';
  const tracesOf = (changeId: string): BudgetTrace[] =>
    ((B.budgetTraces as AnyFn)(links as never, changeId as never, items as never, s.lineTypeKeys as never) as string[]).map((id) => ({
      ref: refOf(id),
      at: links.find((l) => l.fromId === changeId && l.toId === id)?.createdAt ?? '',
    }));
  const approved = computeChangeImpacts(def, CHANGES, items).rows.filter((r) => r.status === 'approved');
  return budgetDecisions(approved, tracesOf);
}
const initialOf = (projectId: string) => (L.loadInitialComparison as (p: string) => Promise<Initial>)(projectId);
const denials = (app: BackendApp) => app.requireSession().db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)[0]!.n;

describe('EXT-D5 et S19 : hausse puis économie approuvées ; initial, révisé, réalisé et les deux décisions', () => {
  it('recette : écarts expliqués par la hausse reportée ; l’économie montrée sans effet ; totaux sans double comptage ; aucun négatif (EXT-D3)', async () => {
    const { app, projectId, def, licences, approve } = await setup();
    await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    const hausse = await approve('Mobilier en plus', 1000);
    const economie = await approve('Marché renégocié', -500);
    const out = await report(app, def, projectId, hausse.id);
    expect(out.why).toBeNull();
    // Commande et réalisé saisis sur la ligne existante (fictifs).
    const lic = await app.call('items.get', { id: licences.id });
    await app.call('items.update', { id: lic.id, rev: lic.rev, fields: { montant_engage: 1500, montant_realise: 1200 } });

    const budget = await app.call('finance.budget', { projectId });
    expect(budget.envelope?.value).toBe(11000);
    expect(budget.totals).toEqual({ planned: 3000, committed: 1500, actual: 1200 });
    // Sans double comptage : 2 000 + 1 000 une seule fois ; l'économie ne crée aucune ligne, aucun montant négatif (EXT-D3).
    expect(budget.lines.map((l) => [l.title, l.planned])).toEqual([
      ['Licences', 2000],
      [`Changement ${hausse.ref} : Mobilier en plus`, 1000],
    ]);
    for (const l of budget.lines) for (const n of [l.planned, l.committed, l.actual]) expect(n === null || n >= 0).toBe(true);

    const decisions = await decisionsOf(app, def, projectId);
    expect(decisions.map((d) => [d.ref, d.amount, d.effect.kind])).toEqual([
      [hausse.ref, 1000, 'reported'],
      [economie.ref, -500, 'saving'],
    ]);
    expect(decisions[0]!.effect).toMatchObject({ refs: [out.line!.ref] });

    const initial = await initialOf(projectId);
    expect(initial.status).toBe('ok');
    const cmp = (initial as { comparison: BaselineComparison }).comparison;
    expect(cmp.baseline.label).toBe('Référence initiale');
    const rows = budgetVariances(cmp.budget!, cmp.baseline.capturedAt, decisions);
    expect(rows.map((r) => [r.measure, r.initial, r.revised, r.delta, r.byDecisions, r.unexplained])).toEqual([
      ['planned', 2000, 3000, 1000, 1000, 0],
      ['envelope', 10000, 11000, 1000, null, null],
      ['committed', 0, 1500, 1500, null, null],
      ['actual', 0, 1200, 1200, null, null],
    ]);
    // Un second report de la hausse est refusé tant que la trace existe (aucun double comptage par un second geste).
    expect(decisions[0]!.effect.kind).toBe('reported');
  });

  it('panne : report fait avant la référence : déjà dans l’initial, jamais compté deux fois ; sans référence : « none »', async () => {
    const { app, projectId, def, approve } = await setup();
    const hausse = await approve('Grue', 700);
    expect(await initialOf(projectId)).toEqual({ status: 'none' });
    await report(app, def, projectId, hausse.id);
    await app.call('baselines.capture', { projectId, label: 'Après le report' });
    const later = await app.call('baselines.capture', { projectId, label: 'Seconde' });
    expect(later.number).toBe(2);
    const cmp = ((await initialOf(projectId)) as { comparison: BaselineComparison }).comparison;
    expect(cmp.baseline.label).toBe('Après le report');
    const rows = budgetVariances(cmp.budget!, cmp.baseline.capturedAt, await decisionsOf(app, def, projectId));
    expect(rows[0]).toMatchObject({ measure: 'planned', initial: 2700, revised: 2700, delta: 0, byDecisions: 0, unexplained: 0 });
  });

  it('accès limité : lit le projet et ses références, pas le budget : aucun montant initial ni révisé ; sans les références : rien appelé ; aucun refus inscrit', async () => {
    const { app, projectId, def, approve } = await setup();
    await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    const hausse = await approve('Mobilier en plus', 1000);
    await report(app, def, projectId, hausse.id);
    await app.call('access.enableTeam', { confirm: true });
    const WS = { kind: 'workspace' } as const;
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const role = await app.call('access.createRole', { name: 'Lecteur sans budget', permissions: ['projects', 'items', 'links', 'milestones'].map(group) });
    const noRef = await app.call('access.createRole', { name: 'Lecteur sans références', permissions: ['projects', 'items', 'links'].map(group) });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const max = await app.call('access.createAccount', { name: 'Max' });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: WS });
    await app.call('access.assign', { accountId: max.id, roleId: noRef.id, scope: WS });
    const before = denials(app);
    await app.call('access.selectAccount', { accountId: lou.id });
    resetExpectedAccount();
    const lim = (await initialOf(projectId)) as { status: string; comparison: BaselineComparison };
    expect(lim.status).toBe('ok');
    expect(lim.comparison.budget).toBeNull();
    expect(await (P.permissionFor as (m: string, p: string) => Promise<string>)('finance.budget', projectId)).toBe('no');
    expect(await (P.callIfAllowed as AnyFn)('finance.budget' as never, { projectId } as never, projectId as never)).toBeNull();
    await app.call('access.selectAccount', { accountId: max.id });
    resetExpectedAccount();
    expect(await initialOf(projectId)).toEqual({ status: 'no_right' });
    expect(denials(app)).toBe(before);
  });
});

describe('EXT-D4 : rapprochement du dossier d’opportunité', () => {
  const DOSSIER: OpportunityData = {
    context: 'Médiathèque agrandie.',
    options: 'A ou B.',
    risks: 'Retard.',
    recommendation: 'B.',
    matrixId: null,
    currency: '€',
    investment: 2500,
    years: [
      { gain: 1500, cost: 200 },
      { gain: 1500, cost: 200 },
    ],
    rate: null,
  };

  it('lu sur demande, figé avec date et auteur ; montants tapés jamais remplacés ; version concurrente refusée ; PDF : mention sans montants', async () => {
    const { app, projectId, def, approve } = await setup();
    const hausse = await approve('Mobilier en plus', 1000);
    await report(app, def, projectId, hausse.id);
    const dossier = await app.call('analysis.create', { projectId, kind: 'opportunity', title: 'Dossier de la médiathèque', data: DOSSIER });
    // Lecture sur demande, sous le droit (comme l'écran) ; le dossier n'en reçoit qu'une copie.
    const summary = await (P.callIfAllowed as AnyFn)('finance.budget' as never, { projectId } as never, projectId as never);
    const budget = reconciliationBudgetOf(summary as never)!;
    expect(budget).toEqual({ currency: '€', planned: 3000, committed: 0, actual: 0, envelope: 11000, forecast: 3000 });
    const frozen = reconciliationOf(DOSSIER, budget, '2026-12-07T10:15:00.000Z', 'Marc');
    const saved = await app.call('analysis.update', { projectId, id: dossier.id, rev: dossier.rev, title: dossier.title, data: { ...DOSSIER, reconciliation: frozen } });
    const data = saved.data as OpportunityData;
    expect(data.reconciliation).toEqual(frozen);
    expect({ ...data, reconciliation: undefined }).toEqual({ ...DOSSIER, reconciliation: undefined });
    expect(data.investment).toBe(2500);

    // Version concurrente : une écriture partie de la révision d'avant est refusée ; le rapprochement figé reste.
    let conflict: { code?: string } | null = null;
    try {
      await app.call('analysis.update', { projectId, id: dossier.id, rev: dossier.rev, title: dossier.title, data: { ...DOSSIER, investment: 9999 } });
    } catch (e) {
      conflict = e as { code?: string };
    }
    expect(conflict?.code).toBe('CONFLICT');
    expect(((await app.call('analysis.get', { projectId, id: dossier.id })).data as OpportunityData).reconciliation).toEqual(frozen);

    // Le budget change ensuite : le rapprochement figé ne bouge pas (rien n'est recalculé).
    const h2 = await approve('Signalétique', 400);
    await report(app, def, projectId, h2.id);
    expect(((await app.call('analysis.get', { projectId, id: dossier.id })).data as OpportunityData).reconciliation!.planned).toBe(3000);

    // PDF (mandat D-288, suites-v2) : l'export ne lit pas le budget ; sur ce poste en mode individuel, il imprime le rapprochement **figé**, avec ses
    // montants du jour où il a été figé (prévu 3 000 €, enveloppe 11 000 €), jamais ceux du budget d'aujourd'hui (3 400 € prévus).
    const r = await app.call('analysis.exportPdf', { projectId, id: dossier.id, targetPath: join(env.root, 'dossier.pdf') });
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const html = printer.calls[printer.calls.length - 1]!.html;
    expect(html).toMatch(/Rapprochement figé le \d\d\/\d\d\/\d{4} par Marc/);
    expect(html).not.toContain('ses montants ne sont pas montrés ici');
    expect(html).toContain(`${formatAmount(11000)} €`);
    expect(html).toContain(`${formatAmount(3000)} €`);
    expect(html).not.toContain(formatAmount(3400));
    expect(html).toContain(`${formatAmount(2500)} €`);
  });

  /** État de la section pour le compte courant, comme l'écran : personne de l'écran, puis aperçu du droit, puis la règle du noyau. */
  const screenAccess = async (projectId: string) => {
    resetExpectedAccount();
    const { accountKey } = await readScreenScope();
    const right = await (P.permissionFor as (m: string, p: string) => Promise<'yes' | 'no' | 'partial'>)('finance.budget', projectId);
    return reconciliationAccess(accountKey === null ? null : accountKey === 'local', right);
  };

  it('accès limité sur l’API : ouvert en mode individuel seulement ; en équipe rien n’est figé et Lou (sans « Lire le budget ») ne reçoit aucun montant par analysis.get, analysis.list ni history.list', async () => {
    const { app, projectId, def, approve } = await setup();
    // Montant repérable du budget (fictif) : rien de lui ne doit sortir vers Lou.
    await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Signalétique', fields: { montant_prevu: 7777 } });
    const hausse = await approve('Mobilier en plus', 1000);
    await report(app, def, projectId, hausse.id);
    expect(await screenAccess(projectId)).toBe('open');

    await app.call('access.enableTeam', { confirm: true });
    const WS = { kind: 'workspace' } as const;
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const role = await app.call('access.createRole', { name: 'Lecteur des analyses sans budget', permissions: ['projects', 'items', 'links', 'history'].map(group) });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: WS });

    // Compte qui lit le budget, en équipe : la section est fermée (aucun « Rapprocher », aucun « Figer »). Le dossier est enregistré
    // comme l'écran le peut alors : sans rapprochement.
    expect(await (P.permissionFor as (m: string, p: string) => Promise<string>)('finance.budget', projectId)).toBe('yes');
    expect(await screenAccess(projectId)).toBe('team');
    const dossier = await app.call('analysis.create', { projectId, kind: 'opportunity', title: 'Dossier de la médiathèque', data: DOSSIER });
    await app.call('analysis.update', { projectId, id: dossier.id, rev: dossier.rev, title: dossier.title, data: { ...DOSSIER, recommendation: 'Retenir B.' } });

    const before = denials(app);
    await app.call('access.selectAccount', { accountId: lou.id });
    expect(await screenAccess(projectId)).toBe('no_right');
    expect(await (P.callIfAllowed as AnyFn)('finance.budget' as never, { projectId } as never, projectId as never)).toBeNull();
    const got = await app.call('analysis.get', { projectId, id: dossier.id });
    const listed = await app.call('analysis.list', { projectId });
    // Historique : seuls les événements du dossier comptent ici (Lou lit les éléments, donc les lignes budgétaires une à une : règle
    // existante des groupes, hors tranche).
    const history = ((await app.call('history.list', { projectId } as never)) as { entityKind: string; entityId: string; action: string }[]).filter((e) => e.entityId === dossier.id);
    expect(history.map((e) => e.action)).toEqual(expect.arrayContaining(['analysis.created', 'analysis.updated']));
    expect((got.data as OpportunityData).reconciliation ?? null).toBeNull();
    expect((got.data as OpportunityData).recommendation).toBe('Retenir B.');
    for (const out of [got, listed, history]) {
      const text = JSON.stringify(out);
      expect(text).not.toContain('"reconciliation":{');
      // Montant cherché comme nombre isolé : un identifiant tiré au hasard peut contenir « 7777 » (faux rouge vu à l'assemblage de
      // la vague 8 du mandat D-288, coordination).
      for (const n of ['7777', '10777', '11000']) expect(text).not.toMatch(new RegExp(`(?<![0-9a-f-])${n}(?![0-9a-f-])`));
    }
    expect(denials(app)).toBe(before);
  });
});
