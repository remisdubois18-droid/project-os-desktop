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
type Setup = { currency: string; types: { typeKey: string; plannedField: string; asked: unknown[] }[]; lineTypeKeys: Set<string>; envelopeField: string | null };
type Envelope = { kind: string; field?: string; before?: number; after?: number };
type Preview = { amount: number; envelope: Envelope; projectRev: number };
type Outcome = { line: Item | null; why: string | null; stale: boolean; envelopeRaised: boolean; traceWhy: string | null; undo: unknown };
type UndoResult = {
  lineDeleted: boolean;
  lineWhy: string | null;
  lineNoRight: boolean;
  linkKept: string | null;
  linkNoRight: boolean;
  envelope: { status: string; value?: number; why?: string } | null;
};
type Rights = { report: boolean; unlink: boolean; remove: boolean; envelope: boolean };
const ALL: Rights = { report: true, unlink: true, remove: true, envelope: true };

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
function proposal(def: MethodDefinition, items: Item[], changeId: string, project: { id: string; rev: number; fields: Record<string, unknown> }, canRaise = true) {
  const s = (B.budgetReportSetup as (d: MethodDefinition) => Setup)(def);
  const row = computeChangeImpacts(def, CHANGES, items).rows.find((r) => r.id === changeId)!;
  const amount = budgetReportAmount(row.status === 'approved', row.cost);
  const params = amount.ok ? budgetLineParams(project.id, row, s.types[0] as BudgetLineType, amount.amount, {}) : null;
  const value = s.envelopeField ? project.fields[s.envelopeField] : undefined;
  const preview = (B.budgetPreviewOf as AnyFn)(def as never, row as never, { value, rev: project.rev, canRaise } as never) as Preview | null;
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
    expect((B.envelopePreviewSentence as AnyFn)(p.preview!.envelope as never, '€' as never)).toBe('Enveloppe : 10 000 € → 11 000 €');
    expect(p.s.currency).toBe('€');
    expect(p.s.types.map((t) => [t.typeKey, t.plannedField, t.asked])).toEqual([['ligne_budgetaire', 'montant_prevu', []]]);
    expect(p.amount).toEqual({ ok: true, amount: 1000 });
    expect(p.params).toEqual({ projectId: project.id, typeKey: 'ligne_budgetaire', title: `Changement ${change.ref} : Sol instable`, fields: { montant_prevu: 1000 } });

    const out = await report(project.id, change.id, p);
    expect(out.why).toBeNull();
    expect(out.stale).toBe(false);
    expect(out.envelopeRaised).toBe(true);
    expect(out.traceWhy).toBeNull();
    expect((B.budgetDoneSentence as AnyFn)(1000 as never, '€' as never, 11000 as never)).toBe('Ligne budgétaire créée : prévu 1 000 € ; enveloppe relevée à 11 000 €.');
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

    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, ALL as never)) as UndoResult;
    expect(u).toEqual({ lineDeleted: true, lineWhy: null, lineNoRight: false, linkKept: null, linkNoRight: false, envelope: { status: 'restored', value: 10000 } });
    expect((B.budgetUndoSentence as AnyFn)(u as never, line.ref as never, '€' as never)).toBe(
      `Report au budget annulé : ligne ${line.ref} mise à la corbeille (restaurable). Trace du report retirée. Enveloppe remise à 10 000 €.`,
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

  it('équipe : sans items.create, pas de bouton ; sans links.delete, « Annuler » met la ligne à la corbeille et garde la trace ; aucun refus inscrit', async () => {
    const { app, project, def, change } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, change.id, await projectOf(app, project.id), false);
    expect(p.preview!.envelope).toEqual({ kind: 'no_right' });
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
    expect(await (B.loadBudgetReportRights as (p: string) => Promise<unknown>)(project.id)).toEqual({ report: false, unlink: true, remove: true, envelope: false });
    await app.call('access.selectAccount', { accountId: max.id });
    resetExpectedAccount();
    const rights = (await (B.loadBudgetReportRights as (p: string) => Promise<Rights>)(project.id))!;
    // `projects.update` est lu hors du droit qui montre le bouton : l'Acheteur reporte, sans relever l'enveloppe.
    expect(rights).toEqual({ report: true, unlink: false, remove: true, envelope: false });
    expect((B.envelopePreviewSentence as AnyFn)(p.preview!.envelope as never, '€' as never)).toBe('L’enveloppe n’est pas relevée : votre compte ne peut pas modifier la fiche du projet.');
    const out = await report(project.id, change.id, p);
    expect(out.why).toBeNull();
    expect(out.envelopeRaised).toBe(false);
    expect(out.traceWhy).toBeNull();
    expect(await envelopeOf(app, project.id)).toBe(10000);
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, rights as never)) as UndoResult;
    expect(u).toEqual({ lineDeleted: true, lineWhy: null, lineNoRight: false, linkKept: null, linkNoRight: true, envelope: null });
    expect((B.budgetUndoSentence as (r: UndoResult, ref: string) => string)(u, out.line!.ref)).toContain('Traces gardées : votre compte ne peut pas retirer de lien.');
    expect(denials()).toBe(before);
    const links = (await (L.loadReportedLinks as (p: string) => Promise<Link[] | null>)(project.id))!;
    expect(links.filter((l) => l.fromId === change.id).map((l) => l.toId)).toEqual([out.line!.id]);
  });

  it('enveloppe changée entre le report et « Annuler » (12 000) : « Annuler » ne la touche pas et le dit ; sans projects.update : gardée, dit', async () => {
    const { app, project, def, change, approve } = await setup();
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const out = await report(project.id, change.id, proposal(def, items, change.id, await projectOf(app, project.id)));
    expect(await envelopeOf(app, project.id)).toBe(11000);
    const now = await projectOf(app, project.id);
    await app.call('projects.update', { id: project.id, rev: now.rev, fields: { enveloppe_budgetaire: 12000 } });
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, ALL as never)) as UndoResult;
    expect(u.lineDeleted).toBe(true);
    expect(u.envelope).toEqual({ status: 'changed' });
    expect((B.budgetUndoSentence as AnyFn)(u as never, out.line!.ref as never, '€' as never)).toContain('L’enveloppe a changé depuis le report : elle n’est pas remise.');
    expect(await envelopeOf(app, project.id)).toBe(12000);

    // Autre demande : « Annuler » sans le droit de modifier le projet ne l'appelle pas.
    const c2 = await approve('Grue', 500);
    const items2 = (await app.call('items.list', { projectId: project.id })) as Item[];
    const out2 = await report(project.id, c2.id, proposal(def, items2, c2.id, await projectOf(app, project.id)));
    expect(await envelopeOf(app, project.id)).toBe(12500);
    const u2 = (await (B.undoBudgetReport as AnyFn)(call as never, out2.undo as never, { ...ALL, envelope: false } as never)) as UndoResult;
    expect(u2.envelope).toEqual({ status: 'no_right' });
    expect((B.budgetUndoSentence as AnyFn)(u2 as never, out2.line!.ref as never, '€' as never)).toContain('Enveloppe gardée : votre compte ne peut pas modifier le projet.');
    expect(await envelopeOf(app, project.id)).toBe(12500);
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
    expect((B.budgetDoneSentence as AnyFn)(1000 as never, '€' as never, null as never)).toBe('Ligne budgétaire créée : prévu 1 000 €.');
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, ALL as never)) as UndoResult;
    expect(u.envelope).toBeNull();
    expect((await envelopeOf(app, project.id)) ?? null).toBeNull();
    expect(denials()).toBe(before);
  });
});

/* ------------------------------------------------------------------ relance 2 (D-274) : essais des chemins restants du report */

/**
 * Compte réel de l'application : l'équipe est activée (le compte courant devient administrateur), puis un compte « Lou » reçoit un rôle de
 * droits listés ; `asLou()` et `asAdmin()` changent de compte comme l'écran (le client relit le compte attendu).
 */
async function withLou(app: BackendApp, projectId: string, methods: string[]) {
  const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const scope = { kind: 'project' as const, projectId };
  const role = await app.call('access.createRole', { name: 'Lou', permissions: methods.map((method): AccessPermission => ({ grant: { kind: 'capability', method }, scope })) });
  const lou = await app.call('access.createAccount', { name: 'Lou' });
  await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
  const as = async (id: string) => {
    await app.call('access.selectAccount', { accountId: id });
    resetExpectedAccount();
  };
  return { asLou: () => as(lou.id), asAdmin: () => as(admin.id) };
}
/** Appels de l'écran, notés (le pont d'essai les envoie à l'application réelle). */
const spied = () => {
  const methods: string[] = [];
  const fn = (m: string, p: unknown) => {
    methods.push(m);
    return (call as unknown as (m: string, p: unknown) => Promise<unknown>)(m, p);
  };
  return { methods, fn };
};
/** Espaces insécables du montant ramenés à l'espace ordinaire, pour comparer le texte dit. */
const plain = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ');
const ENV = { field: 'enveloppe_budgetaire', before: 10000, after: 11000 };

describe('relance 2 : ligne refusée après la hausse de l’enveloppe', () => {
  it('Marc approuve « Grue » à 1 000 € ; Lou n’a pas items.create : refus dit, enveloppe relevée, aucune trace ; « Annuler » remet 10 000 sans items.delete ni links.delete', async () => {
    const { app, project, def, approve } = await setup();
    const grue = await approve('Grue', 1000);
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, grue.id, await projectOf(app, project.id));
    expect(p.preview!.envelope).toEqual({ kind: 'raise', field: 'enveloppe_budgetaire', before: 10000, after: 11000 });
    const { asLou, asAdmin } = await withLou(app, project.id, ['projects.get', 'projects.update', 'links.create', 'links.delete', 'items.delete']);
    await asLou();

    const w = spied();
    const out = (await (B.applyBudgetReport as AnyFn)(w.fn as never, { projectId: project.id, changeId: grue.id, params: p.params, envelope: ENV, projectRev: p.preview!.projectRev } as never)) as Outcome;
    expect(out).toMatchObject({ line: null, stale: false, envelopeRaised: true, traceWhy: null });
    expect(out.why).toEqual(expect.stringContaining('« Créer un objet »'));
    expect(out.why).not.toContain('items.create');
    expect(out.undo).toEqual({ projectId: project.id, line: null, linkId: null, envelope: ENV });
    // Hausse écrite, création refusée, aucune trace tentée.
    expect(w.methods).toEqual(['projects.update', 'items.create']);
    await asAdmin();
    expect(await envelopeOf(app, project.id)).toBe(11000);
    expect((await budgetOf(app, project.id)).lines.map((l) => l.title)).toEqual(['Licences']);
    expect(await tracesOf(app, def, project.id, grue.id)).toEqual([]);

    // Paul voit l'enveloppe remise : sans ligne, « Annuler » saute la corbeille et le lien.
    await asLou();
    const u = spied();
    const res = (await (B.undoBudgetReport as AnyFn)(u.fn as never, out.undo as never, ALL as never)) as UndoResult;
    expect(res).toEqual({ lineDeleted: false, lineWhy: null, lineNoRight: false, linkKept: null, linkNoRight: false, envelope: { status: 'restored', value: 10000 } });
    expect(u.methods).toEqual(['projects.get', 'projects.update']);
    expect(plain((B.budgetUndoSentence as AnyFn)(res as never, '' as never, '€' as never) as string)).toBe('Report au budget annulé. Enveloppe remise à 10 000 €.');
    await asAdmin();
    expect(await envelopeOf(app, project.id)).toBe(10000);
    expect((await budgetOf(app, project.id)).envelope?.value).toBe(10000);
  });

  it('variantes : enveloppe changée entre-temps (12 000) : non touchée, dite ; compte sans projects.update : gardée sans appel, dite', async () => {
    const { app, project, def, approve } = await setup();
    const grue = await approve('Grue', 1000);
    const items = (await app.call('items.list', { projectId: project.id })) as Item[];
    const p = proposal(def, items, grue.id, await projectOf(app, project.id));
    const { asLou, asAdmin } = await withLou(app, project.id, ['projects.get', 'projects.update']);
    await asLou();
    const out = (await (B.applyBudgetReport as AnyFn)(call as never, { projectId: project.id, changeId: grue.id, params: p.params, envelope: ENV, projectRev: p.preview!.projectRev } as never)) as Outcome;
    expect(out).toMatchObject({ line: null, envelopeRaised: true });
    // Hugo change l'enveloppe à 12 000.
    const now = (await (call as unknown as (m: string, p: unknown) => Promise<{ project: { rev: number } }>)('projects.get', { id: project.id })).project;
    await (call as unknown as AnyFn)('projects.update' as never, { id: project.id, rev: now.rev, fields: { enveloppe_budgetaire: 12000 } } as never);
    const w = spied();
    const changed = (await (B.undoBudgetReport as AnyFn)(w.fn as never, out.undo as never, ALL as never)) as UndoResult;
    expect(changed).toMatchObject({ lineDeleted: false, envelope: { status: 'changed' } });
    expect(w.methods).toEqual(['projects.get']);
    expect(plain((B.budgetUndoSentence as AnyFn)(changed as never, '' as never, '€' as never) as string)).toBe('Report au budget annulé. L’enveloppe a changé depuis le report : elle n’est pas remise.');
    await asAdmin();
    expect(await envelopeOf(app, project.id)).toBe(12000);

    // Sans projects.update : aucun appel, enveloppe gardée.
    const n = spied();
    const noRight = (await (B.undoBudgetReport as AnyFn)(n.fn as never, out.undo as never, { ...ALL, envelope: false } as never)) as UndoResult;
    expect(noRight.envelope).toEqual({ status: 'no_right' });
    expect(n.methods).toEqual([]);
    expect(plain((B.budgetUndoSentence as AnyFn)(noRight as never, '' as never, '€' as never) as string)).toBe('Report au budget annulé. Enveloppe gardée : votre compte ne peut pas modifier le projet.');
    expect(await envelopeOf(app, project.id)).toBe(12000);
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
    const u = (await (B.undoBudgetReport as AnyFn)(fn as never, out.undo as never, ALL as never)) as UndoResult;
    expect(u.envelope).toEqual({ status: 'restored', value: 10000 });
    expect(w.find((x) => x.method === 'projects.update')!.params).toEqual({ id: project.id, rev: fresh.rev, fields: { enveloppe_budgetaire: 10000 } });
    expect(await envelopeOf(app, project.id)).toBe(10000);
    expect((await projectOf(app, project.id)).description).toBe('Description changée par Claire');
  });

  it('(b) Hugo met 12 000 puis remet 11 000 : la valeur seule fait foi, remise à 10 000', async () => {
    const { app, project, out } = await reported();
    await setEnvelope(app, project.id, { fields: { enveloppe_budgetaire: 12000 } });
    await setEnvelope(app, project.id, { fields: { enveloppe_budgetaire: 11000 } });
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, ALL as never)) as UndoResult;
    expect(u.envelope).toEqual({ status: 'restored', value: 10000 });
    expect(await envelopeOf(app, project.id)).toBe(10000);
  });

  it('(c) enveloppe restée à 12 000 : non touchée, dite ; aucune copie de l’enveloppe', async () => {
    const { app, project, out } = await reported();
    await setEnvelope(app, project.id, { fields: { enveloppe_budgetaire: 12000 } });
    const rev = (await projectOf(app, project.id)).rev;
    const u = (await (B.undoBudgetReport as AnyFn)(call as never, out.undo as never, ALL as never)) as UndoResult;
    expect(u.envelope).toEqual({ status: 'changed' });
    expect(await envelopeOf(app, project.id)).toBe(12000);
    expect((await projectOf(app, project.id)).rev).toBe(rev);
  });
});

