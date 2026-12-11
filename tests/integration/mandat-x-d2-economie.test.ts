/**
 * Mandat D-288, tranche x-d2 (EXT-D2, EXT-D5, S19, EXT-D3 ; décision D-290, Q10) — effet d'une économie approuvée, sur l'API réelle (SQLite
 * temporaire) et le vrai code de l'écran (`report-budget.ts`, `load.ts`, `permissions.ts`) branchés par un pont d'essai qui note chaque
 * méthode appelée. Données fictives écrites à la main : enveloppe 10 000 €, ligne « Licences » prévue 2 000 € ; hausse C-1 de +1 000 €
 * reportée (ligne B-2, enveloppe 11 000 €) ; économie C-2 de −500 € approuvée.
 * - Libérer : enveloppe 11 000 → 10 500 ; Licences 2 000 → 1 500 ; un seul lien `changes.released` ; budget sans ligne nouvelle ni négatif ;
 *   décisions et écarts ; « Annuler » remet tout et retire la trace ; un second effet refusé tant que la trace existe ;
 * - Réaffecter : source −500, cible +500, enveloppe et prévu total inchangés ; « Annuler » ;
 * - Constater plus tard : rien n'est écrit (aucun événement après l'approbation) ;
 * - S19 : devis augmenté, commande engagée, économie libérée : prévu 2 500, engagé 1 500, réalisé 1 200, enveloppe 10 500, sans double compte ;
 * - pannes : rev du projet périmé ; ligne changée entre l'aperçu et la confirmation ; « Annuler » après un changement de la ligne ou de
 *   l'enveloppe ; cible changée pendant une réaffectation ;
 * - accès limité (espace d'équipe) : sans `items.update` ou sans `links.create`, aucun appel d'écriture et aucun refus inscrit ; sans
 *   `projects.update`, « Libérer » non offert et « Réaffecter » offert ; un compte qui lit une partie des lignes ne se voit proposer que
 *   celles-ci ; `finance.budget` n'est jamais appelé par le code de l'écran.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import { budgetLineParams, budgetVariances, type BudgetDecision, type BudgetLineType } from '../../src/core/changes/report-budget';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { BaselineComparison, Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
/** Méthodes reçues par le pont depuis le code de l'écran (tous les appels : `call`, `callFor`, droits lus). */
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

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
type AnyFn = (...a: never[]) => unknown;
let B: Record<string, AnyFn>;
let L: Record<string, AnyFn>;
/** Phrase exportée par le code de l'écran. */
const text = (k: string) => (B as unknown as Record<string, string>)[k]!;
let call: AnyFn;
let resetExpectedAccount: () => void;
const RUNTIME = {
  budget: '../../src/renderer/features/changes/report-budget',
  load: '../../src/renderer/features/changes/load',
  client: '../../src/renderer/api/client',
};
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
type Setup = { currency: string; types: BudgetLineType[]; lineTypeKeys: Set<string>; envelopeField: string | null };
type SavingLine = { id: string; ref: string; planned: number; rev: number; canGive: boolean };
type SavingPreview = { amount: number; lines: SavingLine[]; envelope: { kind: string; before?: number; after?: number }; projectRev: number; currency: string };
type WriteOf = { ok: true; write: unknown } | { ok: false; why: string };
type Outcome = {
  why: string | null;
  stale: boolean;
  envelopeWritten: boolean;
  linesWritten: { ref: string; after: number }[];
  partialWhy: string | null;
  traceWhy: string | null;
  undo: { linkIds: string[]; lines: unknown[]; envelope: unknown } | null;
};
type UndoResult = {
  linesRestored: { ref: string; value: number }[];
  linesKept: string[];
  linesChanged: string[];
  linesWhy: string | null;
  linesNoRight: boolean;
  linksRemoved: number;
  linkKept: string | null;
  linkNoRight: boolean;
  envelope: { status: string; value?: number } | null;
};
type Rights = { effect: boolean; update: boolean; unlink: boolean; envelope: boolean };
const ALL: Rights = { effect: true, update: true, unlink: true, envelope: true };
const SAVING_KINDS = ['changes.released', 'changes.released_planned', 'changes.reallocated', 'changes.reallocated_to'];

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  current = app;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: phasesMethod.key, version: phasesMethod.version }, key: 'test.mandat_xd2', name: 'Économies' });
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

/** Hausse reportée comme l'écran (ligne nouvelle et enveloppe relevée). */
async function report(app: BackendApp, def: MethodDefinition, projectId: string, changeId: string) {
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  const items = (await app.call('items.list', { projectId })) as Item[];
  const row = computeChangeImpacts(def, CHANGES, items).rows.find((r) => r.id === changeId)!;
  const project = (await app.call('projects.get', { id: projectId })).project;
  const preview = (B.budgetPreviewOf as AnyFn)(def as never, row as never, { value: project.fields.enveloppe_budgetaire, rev: project.rev, canRaise: true } as never) as {
    amount: number;
    envelope: { kind: string; field?: string; before?: number; after?: number };
    projectRev: number;
  };
  const e = preview.envelope;
  const envelope = e.kind === 'raise' ? { field: e.field, before: e.before, after: e.after } : null;
  const params = budgetLineParams(projectId, row, s.types[0]!, preview.amount, {});
  const out = (await (B.applyBudgetReport as AnyFn)(call as never, { projectId, changeId, params, envelope, projectRev: preview.projectRev } as never)) as { line: Item | null; why: string | null };
  expect(out.why).toBeNull();
  return out.line!;
}

/** Aperçu de l'effet comme l'écran : lignes lues par le compte (`items.list`), seule valeur du champ d'enveloppe de la fiche, droit lu. */
async function savingPreview(app: BackendApp, def: MethodDefinition, projectId: string, changeId: string, canRelease = true) {
  const items = (await app.call('items.list', { projectId })) as Item[];
  const row = computeChangeImpacts(def, CHANGES, items).rows.find((r) => r.id === changeId)!;
  const project = (await app.call('projects.get', { id: projectId })).project;
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  const value = (B.envelopeValueOf as AnyFn)(s as never, project as never);
  return (B.savingPreviewOf as AnyFn)(def as never, row as never, items as never, { value, rev: project.rev, canRelease } as never) as SavingPreview;
}
const writeOf = (projectId: string, p: SavingPreview, choice: string, src: string, dst = '', lowerPlanned = false) =>
  (B.savingWriteOf as AnyFn)(projectId as never, p as never, choice as never, src as never, dst as never, lowerPlanned as never) as WriteOf;
const apply = (w: WriteOf) => {
  if (!w.ok) throw new Error(w.why);
  return (B.applySavingEffect as AnyFn)(call as never, w.write as never) as Promise<Outcome>;
};
const undo = (out: Outcome, rights: Rights = ALL) => (B.undoSavingEffect as AnyFn)(call as never, out.undo as never, rights as never) as Promise<UndoResult>;
const plain = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ');
/** Écriture d'un effet valide (l'essai échoue sinon). */
const writeIn = (w: WriteOf): never => {
  if (!w.ok) throw new Error(w.why);
  return w.write as never;
};

const plannedOf = async (app: BackendApp, id: string) => (await app.call('items.get', { id })).fields.montant_prevu;
const envelopeOf = async (app: BackendApp, id: string) => (await app.call('projects.get', { id })).project.fields.enveloppe_budgetaire;
const savingLinksOf = async (app: BackendApp, projectId: string) => {
  const out: Link[] = [];
  for (const kind of SAVING_KINDS) out.push(...((await app.call('links.list', { projectId, kind })) as Link[]));
  return out;
};
const events = (app: BackendApp) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;

/** Décisions approuvées et effet posé, par la même aide que l'écran (traces lues par `loadReportedLinks` et `loadSavingLinks`). */
async function decisionsOf(app: BackendApp, def: MethodDefinition, projectId: string): Promise<BudgetDecision[]> {
  const items = (await app.call('items.list', { projectId })) as Item[];
  const reported = await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const saving = await (L.loadSavingLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const approved = computeChangeImpacts(def, CHANGES, items).rows.filter((r) => r.status === 'approved');
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  return (B.budgetDecisionsOf as AnyFn)(s as never, approved as never, items as never, reported as never, saving as never) as BudgetDecision[];
}
/** État du bouton de l'écran pour une économie (même aide que `BudgetReportSection`). */
async function offerOf(app: BackendApp, def: MethodDefinition, projectId: string, changeId: string, rights: Rights | null) {
  const items = (await app.call('items.list', { projectId })) as Item[];
  const reported = await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const saving = await (L.loadSavingLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const p = await savingPreview(app, def, projectId, changeId, rights?.envelope ?? false);
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  return (B.savingOfferOf as AnyFn)({ setup: s, rights, writable: true, items, reported, saving, changeId, preview: p } as never) as { kind: string; text?: string };
}

async function scenario() {
  const w = await setup();
  const { app, projectId, def, approve } = w;
  await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
  const hausse = await approve('Mobilier en plus', 1000);
  const b2 = await report(app, def, projectId, hausse.id);
  const economie = await approve('Marché renégocié', -500);
  expect(await envelopeOf(app, projectId)).toBe(11000);
  return { ...w, hausse, b2, economie };
}

const done = (out: Outcome, w: WriteOf) => plain((B.savingDoneSentence as AnyFn)(out as never, writeIn(w), '€' as never) as string);
const writes = () => seen.filter((m) => !m.startsWith('access.'));
const variancesOf = async (app: BackendApp, def: MethodDefinition, projectId: string) => {
  const cmp = ((await (L.loadInitialComparison as AnyFn)(projectId as never)) as { comparison: BaselineComparison }).comparison;
  return budgetVariances(cmp.budget!, cmp.baseline.capturedAt, await decisionsOf(app, def, projectId)).map((r) => [r.measure, r.initial, r.revised, r.delta, r.byDecisions, r.unexplained]);
};

describe('Libérer (D-290) : baisse de l’enveloppe ; le prévu de la ligne seulement si la case est cochée', () => {
  it('par défaut, l’enveloppe seule : 11 000 → 10 500, Licences inchangée (ancre de la trace) ; décision et écarts justes ; second effet refusé ; Annuler', async () => {
    const { app, projectId, def, licences, b2, hausse, economie } = await scenario();
    const p = await savingPreview(app, def, projectId, economie.id);
    expect(p.amount).toBe(500);
    expect(p.envelope).toEqual({ kind: 'release', field: 'enveloppe_budgetaire', before: 11000, after: 10500 });
    expect(p.lines.map((l) => [l.ref, l.planned, l.canGive])).toEqual([
      ['B-1', 2000, true],
      ['B-2', 1000, true],
    ]);
    expect((await offerOf(app, def, projectId, economie.id, ALL)).kind).toBe('offered');
    const w = writeOf(projectId, p, 'release', licences.id);
    expect(((B.savingPreviewSentences as AnyFn)(writeIn(w), '€' as never) as string[]).map(plain)).toEqual([
      'Enveloppe : 11 000 € → 10 500 €',
      'B-1 Licences : prévu inchangé (2 000 €) ; la ligne porte la trace de l’effet.',
    ]);
    seen.length = 0;
    const out = await apply(w);
    expect(writes()).toEqual(['projects.update', 'links.create']);
    expect(out).toMatchObject({ why: null, stale: false, envelopeWritten: true, linesWritten: [], partialWhy: null, traceWhy: null });
    expect(done(out, w)).toBe('Économie libérée : enveloppe baissée à 10 500 € ; prévu de B-1 inchangé.');
    expect(await envelopeOf(app, projectId)).toBe(10500);
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect((await savingLinksOf(app, projectId)).map((l) => [l.kind, l.fromId, l.toId])).toEqual([['changes.released', economie.id, licences.id]]);
    const decisions = await decisionsOf(app, def, projectId);
    expect(decisions.map((d) => [d.ref, d.effect])).toEqual([
      [hausse.ref, expect.objectContaining({ kind: 'reported', refs: [b2.ref] })],
      [economie.ref, expect.objectContaining({ kind: 'released', refs: ['B-1'], planned: false })],
    ]);
    // Prévu 2 000 → 3 000 : la seule hausse l'explique ; l'enveloppe a baissé, le prévu non.
    expect((await variancesOf(app, def, projectId)).slice(0, 2)).toEqual([
      ['planned', 2000, 3000, 1000, 1000, 0],
      ['envelope', 10000, 10500, 500, null, null],
    ]);
    expect((await offerOf(app, def, projectId, economie.id, ALL)).kind).toBe('done');
    const u = await undo(out);
    expect(u).toEqual({
      linesRestored: [],
      linesKept: [],
      linesChanged: [],
      linesWhy: null,
      linesNoRight: false,
      linksRemoved: 1,
      linkKept: null,
      linkNoRight: false,
      envelope: { status: 'restored', value: 11000 },
    });
    expect(plain((B.savingUndoSentence as AnyFn)(u as never, '€' as never) as string)).toBe('Effet de l’économie annulé. Trace retirée. Enveloppe remise à 11 000 €.');
    expect(await envelopeOf(app, projectId)).toBe(11000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
    expect((await offerOf(app, def, projectId, economie.id, ALL)).kind).toBe('offered');
  });

  it('case cochée : enveloppe 11 000 → 10 500, Licences 2 000 → 1 500, deux traces ; budget sans ligne nouvelle ni négatif ; décisions, écarts ; Annuler remet tout', async () => {
    const { app, projectId, def, licences, b2, hausse, economie } = await scenario();
    const p = await savingPreview(app, def, projectId, economie.id);
    const w = writeOf(projectId, p, 'release', licences.id, '', true);
    expect(w.ok).toBe(true);
    expect(((B.savingPreviewSentences as AnyFn)(writeIn(w), '€' as never) as string[]).map(plain)).toEqual(['Enveloppe : 11 000 € → 10 500 €', 'B-1 Licences : prévu 2 000 € → 1 500 €']);

    seen.length = 0;
    const out = await apply(w);
    // Chaque écriture est suivie de sa trace : une panne au milieu laisse toujours la trace de ce qui a été écrit.
    expect(writes()).toEqual(['projects.update', 'links.create', 'items.update', 'links.create']);
    expect(out).toMatchObject({ why: null, stale: false, envelopeWritten: true, partialWhy: null, traceWhy: null });
    expect(done(out, w)).toBe('Économie libérée : enveloppe baissée à 10 500 € ; prévu de B-1 baissé à 1 500 €.');
    expect(await envelopeOf(app, projectId)).toBe(10500);
    expect(await plannedOf(app, licences.id)).toBe(1500);
    expect((await savingLinksOf(app, projectId)).map((l) => [l.kind, l.fromId, l.toId])).toEqual([
      ['changes.released', economie.id, licences.id],
      ['changes.released_planned', economie.id, licences.id],
    ]);

    // EXT-D3 et S19 : aucune ligne nouvelle, aucun montant négatif ; le budget compte 1 500 + 1 000 une seule fois.
    const budget = await app.call('finance.budget', { projectId });
    expect(budget.lines.map((l) => [l.ref, l.planned])).toEqual([
      ['B-1', 1500],
      ['B-2', 1000],
    ]);
    expect(budget.totals.planned).toBe(2500);
    expect(budget.envelope?.value).toBe(10500);
    for (const l of budget.lines) for (const n of [l.planned, l.committed, l.actual]) expect(n === null || n >= 0).toBe(true);

    const decisions = await decisionsOf(app, def, projectId);
    expect(decisions.map((d) => [d.ref, d.amount, d.effect.kind])).toEqual([
      [hausse.ref, 1000, 'reported'],
      [economie.ref, -500, 'released'],
    ]);
    expect(decisions[1]!.effect).toMatchObject({ refs: ['B-1'], planned: true });
    expect(decisions[0]!.effect).toMatchObject({ refs: [b2.ref] });
    expect((await variancesOf(app, def, projectId)).slice(0, 2)).toEqual([
      ['planned', 2000, 2500, 500, 500, 0],
      ['envelope', 10000, 10500, 500, null, null],
    ]);

    // Un second effet est refusé tant que la trace existe.
    const offer = await offerOf(app, def, projectId, economie.id, ALL);
    expect(offer.kind).toBe('done');
    expect(offer.text).toBe('Effet déjà posé (économie libérée : B-1) : un second effet est refusé tant que cette trace existe. Limite : deux postes peuvent poser le même effet avant synchronisation.');

    const u = await undo(out);
    expect(u).toEqual({
      linesRestored: [{ ref: 'B-1', value: 2000 }],
      linesKept: [],
      linesChanged: [],
      linesWhy: null,
      linesNoRight: false,
      linksRemoved: 2,
      linkKept: null,
      linkNoRight: false,
      envelope: { status: 'restored', value: 11000 },
    });
    expect(plain((B.savingUndoSentence as AnyFn)(u as never, '€' as never) as string)).toBe('Effet de l’économie annulé : prévu de B-1 remis à 2 000 €. Traces retirées. Enveloppe remise à 11 000 €.');
    expect(await envelopeOf(app, projectId)).toBe(11000);
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
    expect((await decisionsOf(app, def, projectId))[1]!.effect).toEqual({ kind: 'saving' });
    expect((await offerOf(app, def, projectId, economie.id, ALL)).kind).toBe('offered');
  });
});

describe('Réaffecter : de la ligne qui porte l’économie vers une autre ligne existante', () => {
  it('Licences 2 000 → 1 500, B-2 1 000 → 1 500 ; enveloppe et prévu total inchangés ; deux traces ; Annuler', async () => {
    const { app, projectId, def, licences, b2, economie } = await scenario();
    const p = await savingPreview(app, def, projectId, economie.id);
    expect(writeOf(projectId, p, 'reallocate', licences.id, licences.id).ok).toBe(false);
    const w = writeOf(projectId, p, 'reallocate', licences.id, b2.id);
    expect(((B.savingPreviewSentences as AnyFn)(writeIn(w), '€' as never) as string[]).map(plain)).toEqual([
      'B-1 Licences : prévu 2 000 € → 1 500 €',
      'B-2 Changement C-1 : Mobilier en plus : prévu 1 000 € → 1 500 €',
      'Enveloppe et prévu total inchangés.',
    ]);
    seen.length = 0;
    const out = await apply(w);
    // D'abord la source (−) et sa trace, puis la cible (+) et sa trace : interrompue, la réaffectation n'augmente jamais le prévu total.
    expect(writes()).toEqual(['items.update', 'links.create', 'items.update', 'links.create']);
    expect(out).toMatchObject({ why: null, envelopeWritten: false, partialWhy: null, traceWhy: null });
    expect(done(out, w)).toBe('Économie réaffectée : prévu de B-1 baissé à 1 500 € ; prévu de B-2 porté à 1 500 €.');
    expect(await plannedOf(app, licences.id)).toBe(1500);
    expect(await plannedOf(app, b2.id)).toBe(1500);
    expect(await envelopeOf(app, projectId)).toBe(11000);
    const budget = await app.call('finance.budget', { projectId });
    expect(budget.totals.planned).toBe(3000);
    expect(budget.lines).toHaveLength(2);
    expect((await savingLinksOf(app, projectId)).map((l) => [l.kind, l.toId])).toEqual([
      ['changes.reallocated', licences.id],
      ['changes.reallocated_to', b2.id],
    ]);
    const decisions = await decisionsOf(app, def, projectId);
    expect(decisions[1]!.effect).toMatchObject({ kind: 'reallocated', from: ['B-1'], to: ['B-2'] });
    expect((await variancesOf(app, def, projectId))[0]).toEqual(['planned', 2000, 3000, 1000, 1000, 0]);

    seen.length = 0;
    const u = await undo(out);
    // Les deux rev relus avant toute remise ; la cible baisse d'abord, la source remonte ensuite.
    expect(writes()).toEqual(['items.get', 'items.get', 'items.update', 'items.update', 'links.delete', 'links.delete']);
    expect(u.linesRestored).toEqual([
      { ref: 'B-2', value: 1000 },
      { ref: 'B-1', value: 2000 },
    ]);
    expect(u.envelope).toBeNull();
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect(await plannedOf(app, b2.id)).toBe(1000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
  });
});

describe('Constater plus tard (défaut) : aucun montant changé', () => {
  it('rien n’est écrit : aucun événement d’historique après l’approbation ; montants identiques', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const before = events(app);
    const p = await savingPreview(app, def, projectId, economie.id);
    const w = writeOf(projectId, p, 'later', licences.id, '', true);
    expect(w).toEqual({ ok: false, why: 'Rien n’est écrit : l’économie reste à constater plus tard.' });
    // Comme l'écran : seul un effet valide est écrit.
    if (w.ok) await apply(w);
    expect(events(app)).toBe(before);
    expect(await envelopeOf(app, projectId)).toBe(11000);
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
    expect((await decisionsOf(app, def, projectId))[1]!.effect).toEqual({ kind: 'saving' });
  });
});

describe('S19 : devis augmenté, commande engagée, économie libérée, sans double comptage', () => {
  it('case cochée : prévu 2 500, commandé 1 500, payé 1 200, enveloppe 10 500 ; écarts expliqués par les deux décisions', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const lic = await app.call('items.get', { id: licences.id });
    await app.call('items.update', { id: lic.id, rev: lic.rev, fields: { montant_engage: 1500, montant_realise: 1200 } });
    const out = await apply(writeOf(projectId, await savingPreview(app, def, projectId, economie.id), 'release', licences.id, '', true));
    expect(out.why).toBeNull();
    const budget = await app.call('finance.budget', { projectId });
    expect(budget.totals).toEqual({ planned: 2500, committed: 1500, actual: 1200 });
    expect(budget.envelope?.value).toBe(10500);
    expect(budget.lines.map((l) => [l.ref, l.planned, l.committed, l.actual])).toEqual([
      ['B-1', 1500, 1500, 1200],
      ['B-2', 1000, null, null],
    ]);
    expect(budget.lines.reduce((s, l) => s + (l.planned ?? 0), 0)).toBe(budget.totals.planned);
    expect(await variancesOf(app, def, projectId)).toEqual([
      ['planned', 2000, 2500, 500, 500, 0],
      ['envelope', 10000, 10500, 500, null, null],
      ['committed', 0, 1500, 1500, null, null],
      ['actual', 0, 1200, 1200, null, null],
    ]);
  });

  it('case décochée (défaut) : prévu 3 000 (la ligne garde 2 000), enveloppe 10 500 ; écart du prévu expliqué par la seule hausse', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const lic = await app.call('items.get', { id: licences.id });
    await app.call('items.update', { id: lic.id, rev: lic.rev, fields: { montant_engage: 1500, montant_realise: 1200 } });
    await apply(writeOf(projectId, await savingPreview(app, def, projectId, economie.id), 'release', licences.id));
    const budget = await app.call('finance.budget', { projectId });
    expect(budget.totals).toEqual({ planned: 3000, committed: 1500, actual: 1200 });
    expect(budget.envelope?.value).toBe(10500);
    expect((await variancesOf(app, def, projectId)).slice(0, 2)).toEqual([
      ['planned', 2000, 3000, 1000, 1000, 0],
      ['envelope', 10000, 10500, 500, null, null],
    ]);
  });
});

describe('pannes', () => {
  it('rev du projet périmé : rien n’est écrit, l’écran dit de rouvrir l’aperçu', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const p = await savingPreview(app, def, projectId, economie.id);
    const now = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.update', { id: projectId, rev: now.rev, description: 'Fiche modifiée ailleurs' });
    const out = await apply(writeOf(projectId, p, 'release', licences.id, '', true));
    expect(out).toMatchObject({ why: 'La fiche du projet a changé : rouvrez l’aperçu.', stale: true, envelopeWritten: false, undo: null });
    expect(await envelopeOf(app, projectId)).toBe(11000);
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
  });

  it('R-A : ligne changée entre l’aperçu et la confirmation : enveloppe écrite et tracée, c’est dit ; la décision dit l’effet réellement posé ; un second effet est refusé ; Annuler remet tout', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const p = await savingPreview(app, def, projectId, economie.id);
    const lic = await app.call('items.get', { id: licences.id });
    await app.call('items.update', { id: lic.id, rev: lic.rev, title: 'Licences (renommée)' });
    const w = writeOf(projectId, p, 'release', licences.id, '', true);
    seen.length = 0;
    const out = await apply(w);
    expect(writes()).toEqual(['projects.update', 'links.create', 'items.update']);
    expect(out).toMatchObject({ why: null, stale: false, envelopeWritten: true, linesWritten: [], traceWhy: null });
    expect(out.partialWhy).toBe('la ligne B-1 a changé depuis l’aperçu');
    expect(done(out, w)).toBe(
      'Enveloppe baissée à 10 500 €, mais le prévu de B-1 n’a pas été baissé (la ligne B-1 a changé depuis l’aperçu). La trace dit ce qui a été écrit ; « Annuler » le remet.',
    );
    expect(await envelopeOf(app, projectId)).toBe(10500);
    expect(await plannedOf(app, licences.id)).toBe(2000);
    // La trace de ce qui a été écrit (l'enveloppe) est posée ; celle du prévu, non écrit, ne l'est pas.
    expect((await savingLinksOf(app, projectId)).map((l) => [l.kind, l.toId])).toEqual([['changes.released', licences.id]]);
    expect((await decisionsOf(app, def, projectId))[1]!.effect).toMatchObject({ kind: 'released', refs: ['B-1'], planned: false });
    expect((await variancesOf(app, def, projectId)).slice(0, 2)).toEqual([
      ['planned', 2000, 3000, 1000, 1000, 0],
      ['envelope', 10000, 10500, 500, null, null],
    ]);
    // Second effet refusé : ni bouton, ni seconde baisse de l'enveloppe (10 500 → 10 000).
    const offer = await offerOf(app, def, projectId, economie.id, ALL);
    expect(offer).toEqual({ kind: 'done', text: expect.stringContaining('Effet déjà posé (économie libérée : B-1)') });
    expect(await envelopeOf(app, projectId)).toBe(10500);

    const u = await undo(out);
    expect(u).toMatchObject({ linesRestored: [], linksRemoved: 1, envelope: { status: 'restored', value: 11000 } });
    expect(await envelopeOf(app, projectId)).toBe(11000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
    expect((await offerOf(app, def, projectId, economie.id, ALL)).kind).toBe('offered');
  });

  it('Annuler après un changement de la ligne : ligne, traces et enveloppe gardées, c’est dit', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const out = await apply(writeOf(projectId, await savingPreview(app, def, projectId, economie.id), 'release', licences.id, '', true));
    const lic = await app.call('items.get', { id: licences.id });
    await app.call('items.update', { id: lic.id, rev: lic.rev, fields: { fournisseur: 'Éditeur Durand' } });
    const u = await undo(out);
    expect(u).toMatchObject({ linesRestored: [], linesKept: ['B-1'], linesChanged: ['B-1'], linksRemoved: 0, envelope: { status: 'kept' } });
    expect(plain((B.savingUndoSentence as AnyFn)(u as never, '€' as never) as string)).toBe('Ligne B-1 gardée : elle a changé depuis l’effet ; sa trace reste. L’enveloppe reste baissée, comme la ligne.');
    expect(await plannedOf(app, licences.id)).toBe(1500);
    expect(await envelopeOf(app, projectId)).toBe(10500);
    expect(await savingLinksOf(app, projectId)).toHaveLength(2);
  });

  it('Annuler après un changement de l’enveloppe : la ligne est remise, les traces retirées, l’enveloppe non touchée (ENVELOPE_CHANGED)', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const out = await apply(writeOf(projectId, await savingPreview(app, def, projectId, economie.id), 'release', licences.id, '', true));
    const now = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.update', { id: projectId, rev: now.rev, fields: { enveloppe_budgetaire: 12000 } });
    const u = await undo(out);
    expect(u.envelope).toEqual({ status: 'changed' });
    expect(plain((B.savingUndoSentence as AnyFn)(u as never, '€' as never) as string)).toContain(text('ENVELOPE_CHANGED'));
    expect(await envelopeOf(app, projectId)).toBe(12000);
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
  });

  it('réaffectation : source changée entre l’aperçu et la confirmation : rien n’est écrit, l’écran dit de rouvrir l’aperçu', async () => {
    const { app, projectId, def, licences, b2, economie } = await scenario();
    const p = await savingPreview(app, def, projectId, economie.id);
    const lic = await app.call('items.get', { id: licences.id });
    await app.call('items.update', { id: lic.id, rev: lic.rev, title: 'Licences (renommée)' });
    const before = events(app);
    const w = writeOf(projectId, p, 'reallocate', licences.id, b2.id);
    const out = await apply(w);
    expect(out).toMatchObject({ why: 'La ligne B-1 a changé depuis l’aperçu : rouvrez l’aperçu.', stale: true, envelopeWritten: false, undo: null });
    expect(done(out, w)).toBe('La ligne B-1 a changé depuis l’aperçu : rouvrez l’aperçu.');
    expect(events(app)).toBe(before);
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect(await plannedOf(app, b2.id)).toBe(1000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);
  });

  it('R-A : réaffectation, cible changée entre l’aperçu et la confirmation : la source écrite et tracée, c’est dit ; décision « interrompue » ; second effet refusé ; Annuler', async () => {
    const { app, projectId, def, licences, b2, economie } = await scenario();
    const p = await savingPreview(app, def, projectId, economie.id);
    const cur = await app.call('items.get', { id: b2.id });
    await app.call('items.update', { id: cur.id, rev: cur.rev, title: 'Mobilier (renommé)' });
    const w = writeOf(projectId, p, 'reallocate', licences.id, b2.id);
    const out = await apply(w);
    expect(out.partialWhy).toBe('la ligne B-2 a changé depuis l’aperçu');
    expect(done(out, w)).toBe('Prévu de B-1 baissé à 1 500 €, mais celui de B-2 n’a pas été porté à 1 500 € (la ligne B-2 a changé depuis l’aperçu). La trace dit ce qui a été écrit ; « Annuler » le remet.');
    expect(await plannedOf(app, licences.id)).toBe(1500);
    expect(await plannedOf(app, b2.id)).toBe(1000);
    expect((await savingLinksOf(app, projectId)).map((l) => [l.kind, l.toId])).toEqual([['changes.reallocated', licences.id]]);
    expect((await decisionsOf(app, def, projectId))[1]!.effect).toMatchObject({ kind: 'reallocated', from: ['B-1'], to: [] });
    // Prévu 2 000 → 2 500 : la hausse (+1 000) et la source baissée sans cible (−500) l'expliquent ; rien sans décision.
    expect((await variancesOf(app, def, projectId))[0]).toEqual(['planned', 2000, 2500, 500, 500, 0]);
    expect((await offerOf(app, def, projectId, economie.id, ALL)).kind).toBe('done');
    const u = await undo(out);
    expect(u).toMatchObject({ linesRestored: [{ ref: 'B-1', value: 2000 }], linksRemoved: 1 });
    expect(await plannedOf(app, licences.id)).toBe(2000);
    expect(await savingLinksOf(app, projectId)).toEqual([]);

    // Effet complet, puis la source change : rien n'est remis (les deux rev sont relus avant toute remise), traces gardées.
    const out2 = await apply(writeOf(projectId, await savingPreview(app, def, projectId, economie.id), 'reallocate', licences.id, b2.id));
    const lic = await app.call('items.get', { id: licences.id });
    await app.call('items.update', { id: lic.id, rev: lic.rev, fields: { fournisseur: 'Éditeur Durand' } });
    const u2 = await undo(out2);
    expect(u2).toMatchObject({ linesRestored: [], linesKept: ['B-1', 'B-2'], linesChanged: ['B-1'] });
    expect(await plannedOf(app, licences.id)).toBe(1500);
    expect(await plannedOf(app, b2.id)).toBe(1500);
    expect(await savingLinksOf(app, projectId)).toHaveLength(2);
  });
});

describe('accès limité (espace d’équipe)', () => {
  const WS = { kind: 'workspace' } as const;
  const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
  const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
  const READ = ['projects.get', 'items.get', 'items.list', 'links.list'].map(cap);

  async function team(app: BackendApp, roles: Record<string, AccessPermission[]>) {
    const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const ids: Record<string, string> = {};
    for (const [name, permissions] of Object.entries(roles)) {
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      const acc = await app.call('access.createAccount', { name });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      ids[name] = acc.id;
    }
    const as = async (name: string) => {
      await app.call('access.selectAccount', { accountId: name === 'admin' ? admin.id : ids[name]! });
      resetExpectedAccount();
    };
    return as;
  }

  it('sans items.update ou sans links.create : aucun bouton, aucun appel d’écriture, aucun refus inscrit ; sans projects.update : « Réaffecter » seul', async () => {
    const { app, projectId, def, licences, b2, economie } = await scenario();
    const as = await team(app, {
      Lou: [...READ, cap('links.create'), cap('links.delete'), cap('projects.update')],
      Max: [...READ, cap('items.update'), cap('links.delete'), cap('projects.update')],
      Paul: [...READ, cap('items.update'), cap('links.create'), cap('links.delete')],
    });
    const before = denials(app);
    for (const name of ['Lou', 'Max']) {
      await as(name);
      seen.length = 0;
      const rights = (await (B.loadSavingRights as (p: string) => Promise<Rights>)(projectId))!;
      expect(rights.effect).toBe(false);
      const offer = await offerOf(app, def, projectId, economie.id, rights);
      expect(offer).toEqual({ kind: 'blocked', text: text('SAVING_NO_RIGHTS') });
      expect(seen.filter((m) => /^(items\.update|links\.create|links\.delete|projects\.update)$/.test(m))).toEqual([]);
    }
    expect(denials(app)).toBe(before);

    // Paul : sans projects.update, « Libérer » n'est pas offert (phrase), « Réaffecter » l'est, et s'écrit.
    await as('Paul');
    const rights = (await (B.loadSavingRights as (p: string) => Promise<Rights>)(projectId))!;
    expect(rights).toEqual({ effect: true, update: true, unlink: true, envelope: false });
    expect((await offerOf(app, def, projectId, economie.id, rights)).kind).toBe('offered');
    const p = await savingPreview(app, def, projectId, economie.id, rights.envelope);
    expect(p.envelope).toEqual({ kind: 'no_right' });
    expect((B.savingChoicesOf as AnyFn)(p as never)).toEqual({ release: 'Libérer n’est pas offert : votre compte ne peut pas modifier la fiche du projet.', reallocate: null });
    expect(writeOf(projectId, p, 'release', licences.id).ok).toBe(false);
    const out = await apply(writeOf(projectId, p, 'reallocate', licences.id, b2.id));
    expect(out.why).toBeNull();
    expect(await plannedOf(app, b2.id)).toBe(1500);
    expect(denials(app)).toBe(before);
  });

  it('compte qui lit une partie des lignes : seules ses lignes sont proposées ; finance.budget jamais appelé par le code de l’écran', async () => {
    const { app, projectId, def, licences, economie } = await scenario();
    const as = await team(app, {
      Pia: [cap('projects.get'), cap('items.list'), cap('links.list'), cap('items.update'), cap('links.create'), object(licences.id), object(economie.id)],
    });
    await as('Pia');
    const before = denials(app);
    seen.length = 0;
    const items = (await app.call('items.list', { projectId })) as Item[];
    expect(items.map((i) => i.id).sort()).toEqual([licences.id, economie.id].sort());
    const p = await savingPreview(app, def, projectId, economie.id, false);
    expect(p.lines.map((l) => l.ref)).toEqual(['B-1']);
    // Une seule ligne : « Réaffecter » n'est pas offert.
    expect((B.savingChoicesOf as AnyFn)(p as never)).toMatchObject({ reallocate: text('REALLOCATE_NEEDS_TWO') });
    await (L.loadSavingLinks as AnyFn)(projectId as never);
    await (B.loadSavingRights as AnyFn)(projectId as never);
    await decisionsOf(app, def, projectId);
    expect(seen).not.toContain('finance.budget');
    expect(denials(app)).toBe(before);
  });
});
