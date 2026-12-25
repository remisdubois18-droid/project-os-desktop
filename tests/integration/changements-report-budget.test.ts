/**
 * BAO-15, étape 4 — report d'une demande approuvée au budget, par l'API réelle et le vrai code de l'écran (`report-budget.ts`, `load.ts`) branchés sur
 * l'application par un pont d'essai : ligne nouvelle créée par `items.create` (prévu = impact, aucun autre montant), trace `changes.reported`,
 * montrée par `finance.budget` ; **relance 1 (D-274, réponse 14)** : l'enveloppe est relevée du même montant par `projects.update` (10 000 → 11 000),
 * les autres lignes ne changent pas ; un seul « Annuler » (`items.delete` : corbeille, restaurable ; `links.delete` ; enveloppe remise si elle vaut
 * encore la valeur relevée) ; sans `envelopeField`, champ vide, compte sans `projects.update` : la ligne seule ; `rev` du projet périmé : rien
 * d'écrit ; impact négatif et demande non approuvée : rien ; second report refusé tant que la trace existe ; droits lus sans trace.
 * Valeurs écrites à la main : enveloppe 10 000 €, ligne existante « Licences » prévue 2 000 € ; impact de la demande 1 000 €.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import { budgetLineParams, budgetReportAmount, type BudgetLineType } from '../../src/core/changes/report-budget';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { phasesMethod_1_9_0 as phasesMethod } from '../../src/core/methods/builtin'; // version sans budget : withRecommendedFinance n'y remplace rien (C7)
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
beforeAll(async () => {
  B = (await import(RUNTIME.budget)) as typeof B;
  L = (await import(RUNTIME.load)) as typeof L;
  ({ call } = (await import(RUNTIME.client)) as { call: AnyFn });
});

let env: TestEnv;
afterEach(() => {
  current = null;
  env.cleanup();
});

const CHANGES = { types: [{ typeKey: 'changement', costField: 'impact_cout' }] };
type Setup = { currency: string; types: { typeKey: string; plannedField: string; asked: unknown[] }[]; lineTypeKeys: Set<string>; envelopeField: string | null };
type Envelope = { kind: string; field?: string; before?: number; after?: number };
type Preview = { amount: number; envelope: Envelope; projectRev: number };
type Outcome = { line: Item | null; why: string | null; stale: boolean; envelopeRaised: boolean; traceWhy: string | null; undo: unknown };
type UndoResult = {
  lineDeleted: boolean;
  lineWhy: string | null;
  linkKept: string | null;
  envelope: { status: string; value?: number; why?: string } | null;
};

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

/** Ligne proposée comme l'écran : demande lue, méthode lue, seule valeur du champ d'enveloppe du projet déjà chargé ; jamais le budget (D-267). */
function proposal(def: MethodDefinition, items: Item[], changeId: string, project: { id: string; rev: number; fields: Record<string, unknown> }) {
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  const row = computeChangeImpacts(def, CHANGES, items).rows.find((r) => r.id === changeId)!;
  const amount = budgetReportAmount(row.status === 'approved', row.cost);
  const params = amount.ok ? budgetLineParams(project.id, row, s.types[0] as BudgetLineType, amount.amount, {}) : null;
  const value = s.envelopeField ? project.fields[s.envelopeField] : undefined;
  const preview = (B.budgetPreviewOf as AnyFn)(def as never, row as never, { value, rev: project.rev } as never) as Preview | null;
  return { s, amount, params, preview };
}
const projectOf = async (app: BackendApp, id: string) => (await app.call('projects.get', { id })).project;
/** Écriture comme l'écran : la ligne et, s'il y a lieu, l'enveloppe relevée. */
const report = (projectId: string, changeId: string, p: { params: unknown; preview: Preview | null }) => {
  const e = p.preview?.envelope;
  const envelope = e?.kind === 'raise' ? { field: e.field, before: e.before, after: e.after } : null;
  return (B.applyBudgetReport as AnyFn)(call as never, { projectId, changeId, params: p.params, envelope, projectRev: p.preview?.projectRev } as never) as Promise<Outcome>;
};
const envelopeOf = async (app: BackendApp, id: string) => (await projectOf(app, id)).fields.enveloppe_budgetaire;
const budgetOf = (app: BackendApp, projectId: string) => app.call('finance.budget', { projectId });
const tracesOf = async (app: BackendApp, def: MethodDefinition, projectId: string, changeId: string) => {
  const links = await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(projectId);
  const items = (await app.call('items.list', { projectId })) as Item[];
  return (B.budgetTraces as AnyFn)(links as never, changeId as never, items as never, (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def).lineTypeKeys as never) as string[];
};

describe('report au budget', () => {
  it('impact 1 000 € : ligne nouvelle (prévu 1 000), trace, vue par finance.budget ; enveloppe 10 000 → 11 000, autres lignes inchangées ; « Annuler » : corbeille, lien retiré, enveloppe 10 000', async () => {
    const { app, project, def, other, change } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, change.id, await projectOf(app, project.id));
    expect(p.s.envelopeField).toBe('enveloppe_budgetaire');
    expect(p.preview!.envelope).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 10000, after: 11000 });
    expect((B.envelopePreviewSentence as AnyFn)(p.preview!.envelope as never, '€' as never)).toBe('Enveloppe : 10 000,00 € → 11 000,00 €');
    expect(p.s.currency).toBe('€');
    expect(p.s.types.map((t) => [t.typeKey, t.plannedField, t.asked])).toEqual([['ligne_budgetaire', 'montant_prevu', []]]);
    expect(p.amount).toEqual({ ok: true, amount: 1000 });
    expect(p.params).toEqual({ projectId: project.id, typeKey: 'ligne_budgetaire', title: `Changement ${change.ref} : Sol instable`, fields: { montant_prevu: 1000 } });

    const out = await report(project.id, change.id, p);
    expect(out.why).toBeNull();
    expect(out.stale).toBe(false);
    expect(out.envelopeRaised).toBe(true);
    expect(out.traceWhy).toBeNull();
    expect((B.budgetDoneSentence as AnyFn)(1000 as never, '€' as never, 11000 as never)).toBe('Ligne budgétaire créée : prévu 1 000,00 € ; enveloppe relevée à 11 000,00 €.');
    const line = out.line!;
    expect(line.fields).toEqual({ montant_prevu: 1000, reste_a_engager: 1000 });
    expect(await tracesOf(app, def, project.id, change.id)).toEqual([line.id]);

    const after = await budgetOf(app, project.id);
    expect(after.envelope?.value).toBe(11000);
    expect(after.lines.map((l) => [l.title, l.planned, l.committed, l.actual])).toEqual([
      ['Licences', 2000, null, null],
      [`Changement ${change.ref} : Sol instable`, 1000, null, null],
    ]);
    expect(after.totals.planned).toBe(3000);
    expect((await app.call('items.get', { id: other.id })).rev).toBe(other.rev);
    // Le report ne change ni l'état de la demande ni la demande.
    expect((await app.call('items.get', { id: change.id })).rev).toBe(change.rev);

    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never)) as UndoResult;
    expect(u).toEqual({ lineDeleted: true, lineWhy: null, linkKept: null, envelope: { status: 'restored', value: 10000 } });
    expect((B.budgetUndoSentence as AnyFn)(u as never, line.ref as never, '€' as never)).toBe(
      `Report au budget annulé : ligne ${line.ref} mise à la corbeille (restaurable). Trace du report retirée. Enveloppe remise à 10 000,00 €.`,
    );
    expect(await envelopeOf(app, project.id)).toBe(10000);
    expect((await budgetOf(app, project.id)).envelope?.value).toBe(10000);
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
    const proj = await projectOf(app, project.id);
    expect(proposal(def, items, saving.id, proj)).toMatchObject({ amount: { ok: false, status: 'negative' }, params: null, preview: null });
    expect(proposal(def, items, zero.id, proj)).toMatchObject({ amount: { ok: false, status: 'zero' }, params: null, preview: null });
    expect(proposal(def, items, pending.id, proj)).toMatchObject({ amount: { ok: false, status: 'not_approved' }, params: null, preview: null });
    expect((await budgetOf(app, project.id)).lines.map((l) => l.title)).toEqual(['Licences']);
    expect(await envelopeOf(app, project.id)).toBe(10000);
  });

  it('second report refusé tant que la trace existe ; la trace d’une ligne n’empêche pas le report au planning, et inversement', async () => {
    const { app, project, def, change } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, change.id, await projectOf(app, project.id));
    const out = await report(project.id, change.id, p);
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

  it('enveloppe changée entre le report et « Annuler » (12 000) : « Annuler » ne la touche pas et le dit', async () => {
    const { app, project, def, change } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const out = await report(project.id, change.id, proposal(def, items, change.id, await projectOf(app, project.id)));
    expect(await envelopeOf(app, project.id)).toBe(11000);
    const now = await projectOf(app, project.id);
    await app.call('projects.update', { id: project.id, rev: now.rev, fields: { enveloppe_budgetaire: 12000 } });
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never)) as UndoResult;
    expect(u.lineDeleted).toBe(true);
    expect(u.envelope).toEqual({ status: 'changed' });
    expect((B.budgetUndoSentence as AnyFn)(u as never, out.line!.ref as never, '€' as never)).toContain('L’enveloppe a changé depuis le report : elle n’est pas remise.');
    expect(await envelopeOf(app, project.id)).toBe(12000);
  });

  it('rev du projet périmé : rien n’est écrit, l’écran dit de rouvrir l’aperçu', async () => {
    const { app, project, def, change } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, change.id, await projectOf(app, project.id));
    const now = await projectOf(app, project.id);
    await app.call('projects.update', { id: project.id, rev: now.rev, description: 'Fiche modifiée ailleurs' });
    const out = await report(project.id, change.id, p);
    expect(out).toMatchObject({ line: null, stale: true, envelopeRaised: false, undo: null });
    expect(out.why).toBe('La fiche du projet a changé : rouvrez l’aperçu.');
    expect((await budgetOf(app, project.id)).lines.map((l) => l.title)).toEqual(['Licences']);
    expect(await envelopeOf(app, project.id)).toBe(10000);
    expect(await tracesOf(app, def, project.id, change.id)).toEqual([]);
  });

  it('sans envelopeField ou champ vide : la ligne seule, phrase dite ; aucun refus inscrit', async () => {
    const { app, project, def, change } = await setup();
    const denials = () => app.requireSession().db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)[0]!.n;
    const before = denials();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    // Méthode sans champ d'enveloppe dans le budget (la valeur du projet reste saisie : elle n'est pas lue).
    const noField = structuredClone(def);
    delete (noField.modules!.finance as { budget: { envelopeField?: string } }).budget.envelopeField;
    const pf = proposal(noField, items, change.id, await projectOf(app, project.id));
    expect(pf.s.envelopeField).toBeNull();
    expect(pf.preview!.envelope).toEqual({ kind: 'no_field' });
    expect((B.envelopePreviewSentence as AnyFn)(pf.preview!.envelope as never, '€' as never)).toBe('Pas d’enveloppe dans la méthode : seule la ligne est créée.');
    // Champ vide : la ligne seule, jamais 0 + impact.
    const proj = await projectOf(app, project.id);
    await app.call('projects.update', { id: project.id, rev: proj.rev, fields: { enveloppe_budgetaire: null } });
    const pe = proposal(def, items, change.id, await projectOf(app, project.id));
    expect(pe.preview!.envelope).toEqual({ kind: 'empty' });
    expect((B.envelopePreviewSentence as AnyFn)(pe.preview!.envelope as never, '€' as never)).toBe('Enveloppe non saisie : rien à relever.');
    const out = await report(project.id, change.id, pe);
    expect(out.why).toBeNull();
    expect(out.envelopeRaised).toBe(false);
    expect(out.line!.fields.montant_prevu).toBe(1000);
    expect((await envelopeOf(app, project.id)) ?? null).toBeNull();
    expect((B.budgetDoneSentence as AnyFn)(1000 as never, '€' as never, null as never)).toBe('Ligne budgétaire créée : prévu 1 000,00 €.');
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never)) as UndoResult;
    expect(u.envelope).toBeNull();
    expect((await envelopeOf(app, project.id)) ?? null).toBeNull();
    expect(denials()).toBe(before);
  });
});

/* Relecture d'ensemble, registres-12 : une demande de 1 000 € relevait l'enveloppe de 2 000 € après la suppression définitive de sa ligne. */
describe('ligne du report supprimée', () => {
  const FIELD = 'enveloppe_budgetaire';
  const already = (projectId: string, changeId: string, delta = 1000) => (L.loadEnvelopeAlready as AnyFn)(projectId as never, FIELD as never, changeId as never, delta as never) as Promise<string>;
  const setEnvelope = async (app: BackendApp, id: string, value: number) => app.call('projects.update', { id, rev: (await projectOf(app, id)).rev, fields: { [FIELD]: value } });
  const reported = async () => {
    const s = await setup();
    const items = (await s.app.call('items.list', { projectId: s.project.id })) as Item[];
    const out = await report(s.project.id, s.change.id, proposal(s.def, items, s.change.id, await projectOf(s.app, s.project.id)));
    return { ...s, out, line: out.line! };
  };

  it('à la corbeille : la ligne est nommée et ne compte plus ; supprimée définitivement : le report est offert, avec l’avertissement', async () => {
    const { app, project, def, change, line } = await reported();
    await app.call('items.delete', { id: line.id, rev: line.rev });
    const trashed = (await (L.loadTrashedTargets as AnyFn)(project.id as never)) as Item[];
    expect(trashed.map((i) => [i.ref, i.typeKey])).toEqual([[line.ref, 'ligne_budgetaire']]);
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    expect(((B.itemRefOf as AnyFn)(items as never, trashed as never) as (id: string) => string)(line.id)).toBe(`ligne supprimée ${line.ref}`);

    await app.call('trash.purge', { projectId: project.id, targets: [{ kind: 'item', id: line.id }] });
    expect(await tracesOf(app, def, project.id, change.id)).toEqual([]);
    expect(await envelopeOf(app, project.id)).toBe(11000);
    expect(await already(project.id, change.id)).toBe('yes');
    expect(((B.envelopeAlreadySentence as AnyFn)('yes' as never, 1000 as never, '€' as never) as string).replace(/\s/g, ' ')).toBe(
      'Attention : l’enveloppe a déjà été relevée de 1 000,00 € pour une ligne supprimée depuis. Vérifiez que ce n’était pas pour cette demande avant de confirmer.',
    );
    // Remise à la main : plus rien à dire.
    await setEnvelope(app, project.id, 10000);
    expect(await already(project.id, change.id)).toBe('no');
  });

  it('« Annuler » remet l’enveloppe : pas d’avertissement', async () => {
    const { project, change, out } = await reported();
    await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never);
    expect(await already(project.id, change.id)).toBe('no');
  });

  it('« Annuler » ne remet pas une enveloppe changée depuis : avertissement au report suivant', async () => {
    const { app, project, change, out } = await reported();
    await setEnvelope(app, project.id, 12500);
    await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never);
    expect(await envelopeOf(app, project.id)).toBe(12500);
    expect(await already(project.id, change.id)).toBe('yes');
  });

  it('même montant relevé à la main, ou reporté pour une autre demande : pas d’avertissement', async () => {
    const { app, project, def, change, approve } = await setup();
    await setEnvelope(app, project.id, 11000);
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Terrasser' });
    expect(await already(project.id, change.id)).toBe('no');
    const other = await approve('Grue', 1000);
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    await report(project.id, other.id, proposal(def, items, other.id, await projectOf(app, project.id)));
    expect(await already(project.id, change.id)).toBe('no');
    expect(await already(project.id, other.id)).toBe('yes');
  });

  it('historique non lu : la phrase demande de vérifier', async () => {
    const { project, change } = await setup();
    current = null;
    expect(await already(project.id, change.id)).toBe('unread');
    expect((B.envelopeAlreadySentence as AnyFn)('unread' as never, 1000 as never, '€' as never)).toBe(
      'L’historique n’a pas pu être lu : vérifiez que l’enveloppe n’a pas déjà été relevée pour cette demande.',
    );
  });
});

describe('relance 2 : « Annuler » compare la valeur de l’enveloppe, jamais le rev', () => {
  const reported = async () => {
    const { app, project, def, approve } = await setup();
    const grue = await approve('Grue', 1000);
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const out = await report(project.id, grue.id, proposal(def, items, grue.id, await projectOf(app, project.id)));
    expect(await envelopeOf(app, project.id)).toBe(11000);
    return { app, project, out };
  };
  const setEnvelope = async (app: BackendApp, id: string, fields: Record<string, unknown>) => {
    const now = await projectOf(app, id);
    return app.call('projects.update', { id, rev: now.rev, ...fields });
  };

  it('(a) Claire change la description : l’enveloppe garde 11 000, remise à 10 000 avec le rev relu (non celui de l’aperçu)', async () => {
    const { app, project, out } = await reported();
    const reportedRev = (await projectOf(app, project.id)).rev;
    await setEnvelope(app, project.id, { description: 'Description changée par Claire' });
    const fresh = await projectOf(app, project.id);
    expect(fresh.rev).toBeGreaterThan(reportedRev);
    const w: { method: string; params: unknown }[] = [];
    const fn = (m: string, p: unknown) => {
      w.push({ method: m, params: p });
      return (call as unknown as (m: string, p: unknown) => Promise<unknown>)(m, p);
    };
    const u = (await (B.undoBudgetReport as AnyFn)(fn as never, out.undo as never)) as UndoResult;
    expect(u.envelope).toEqual({ status: 'restored', value: 10000 });
    expect(w.find((x) => x.method === 'projects.update')!.params).toEqual({ id: project.id, rev: fresh.rev, fields: { enveloppe_budgetaire: 10000 } });
    expect(await envelopeOf(app, project.id)).toBe(10000);
    expect((await projectOf(app, project.id)).description).toBe('Description changée par Claire');
  });

  it('(b) Hugo met 12 000 puis remet 11 000 : la valeur seule fait foi, remise à 10 000', async () => {
    const { app, project, out } = await reported();
    await setEnvelope(app, project.id, { fields: { enveloppe_budgetaire: 12000 } });
    await setEnvelope(app, project.id, { fields: { enveloppe_budgetaire: 11000 } });
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never)) as UndoResult;
    expect(u.envelope).toEqual({ status: 'restored', value: 10000 });
    expect(await envelopeOf(app, project.id)).toBe(10000);
  });

  it('(c) enveloppe restée à 12 000 : non touchée, dite ; aucune copie de l’enveloppe', async () => {
    const { app, project, out } = await reported();
    await setEnvelope(app, project.id, { fields: { enveloppe_budgetaire: 12000 } });
    const rev = (await projectOf(app, project.id)).rev;
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never)) as UndoResult;
    expect(u.envelope).toEqual({ status: 'changed' });
    expect(await envelopeOf(app, project.id)).toBe(12000);
    expect((await projectOf(app, project.id)).rev).toBe(rev);
  });
});

