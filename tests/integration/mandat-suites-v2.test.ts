/**
 * Mandat D-288, tranche suites-v2 contre le vrai serveur (SQLite temporaire, imprimeur `fakePrinter`). Données fictives.
 *
 * - EXT-C-a (suite) : `finance.workload` marque chaque élément **en retard** de sa liste « non planifiée » (`late: true`) pour le
 *   propriétaire ; un lecteur partiel reçoit le **recalcul** sur ses seuls éléments (marques comprises), jamais la marque d'un élément
 *   qu'il ne lit pas. Lecture pure : aucun événement.
 * - EXT-D4 (suite) : `analysis.exportPdf` imprime les **montants** d'un rapprochement figé sur un poste en **mode individuel** (D-289 Q4 :
 *   V1 = un poste seul) ; en équipe, même pour l'administrateur, et pour Lou (sans « Lire le budget »), la mention seule. Le mode est lu
 *   par `access.status` **après** le contrôle de la destination, et **seulement** si le dossier porte un rapprochement ; aucun appel
 *   `finance.*`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { reconciliationOf, type OpportunityData } from '../../src/core/analyses/opportunity';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const WS = { kind: 'workspace' } as const;
let env: TestEnv | undefined;
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  env?.cleanup();
  env = undefined;
});

const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });

/* ------------------------------------------------------------------ Charge du projet : marque par élément */

describe('suites-v2 — marque « en retard » dans `finance.workload` (EXT-C-a)', () => {
  /** Mercredi 9 décembre 2026 (horloge simulée, `Date` seulement). */
  const T0 = new Date(2026, 11, 9, 10, 0, 0);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: T0 });
  });

  async function seeded() {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const method = pilotageSimpleMethod();
    await a.call('methods.importDefinition', { definition: method });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
    const action = (title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId: alpha.id, typeKey: 'action', title, fields });
    const cablage = await action('Câblage', { responsable: 'Claire', charge: 3, echeance: '2026-12-09' });
    const ancien = await action('Ancien', { responsable: 'Claire', charge: 2, echeance: '2026-11-27' });
    const vieux = await action('Vieux reste', { responsable: 'Paul', charge: 4, echeance: '2026-10-02' });
    const sansDate = await action('Sans date', { responsable: 'Claire', charge: 1 });
    return { a, alpha, cablage, ancien, vieux, sansDate };
  }
  const events = (a: BackendApp) => a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

  it('propriétaire : chaque élément en retard est marqué, la charge sans date non ; la somme par ressource redonne `late`', async () => {
    const s = await seeded();
    const before = events(s.a);
    const w = await s.a.call('finance.workload', { projectId: s.alpha.id });
    expect(w.unscheduled.map((u) => [u.title, u.load, u.late ?? false])).toEqual([
      ['Ancien', 2, true],
      ['Vieux reste', 4, true],
      ['Sans date', 1, false],
    ]);
    expect(w.resources.map((r) => [r.resource, r.late ?? 0, r.unscheduled])).toEqual([
      ['Claire', 2, 3],
      ['Paul', 4, 4],
    ]);
    // Aucune période ne porte de marque.
    expect(JSON.stringify(w.resources)).not.toContain('"late":true');
    expect(events(s.a)).toBe(before);
  }, 60_000);

  async function member(a: BackendApp, name: string, permissions: AccessPermission[]) {
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
  }

  it('lecteur partiel (« Ancien » et « Sans date » seulement) : recalcul sur ses éléments, ses marques seules ; rien de « Vieux reste »', async () => {
    const s = await seeded();
    await member(s.a, 'Basile Partiel', [group('projects'), group('finance'), object(s.ancien.id), object(s.sansDate.id)]);
    const w = await s.a.call('finance.workload', { projectId: s.alpha.id });
    expect(w.unscheduled.map((u) => [u.title, u.load, u.late ?? false])).toEqual([
      ['Ancien', 2, true],
      ['Sans date', 1, false],
    ]);
    expect(w.resources.map((r) => [r.resource, r.late ?? 0, r.unscheduled])).toEqual([['Claire', 2, 3]]);
    const text = JSON.stringify(w);
    for (const hidden of ['Vieux reste', 'Câblage', s.vieux.id, s.cablage.id, 'Paul']) expect(text, hidden).not.toContain(hidden);
  }, 60_000);

  it('lecteur partiel qui ne lit que la charge sans date : aucune marque, aucun retard', async () => {
    const s = await seeded();
    await member(s.a, 'Basile Partiel', [group('projects'), group('finance'), object(s.sansDate.id)]);
    const w = await s.a.call('finance.workload', { projectId: s.alpha.id });
    expect(w.unscheduled.map((u) => u.title)).toEqual(['Sans date']);
    expect(JSON.stringify(w)).not.toContain('"late"');
  }, 60_000);
});

/* ------------------------------------------------------------------ PDF du dossier d'opportunité : montants du rapprochement figé */

describe('suites-v2 — montants du rapprochement figé au PDF, en mode individuel seulement (EXT-D4)', () => {
  let app: BackendApp;
  let printer: FakePrinter;
  let projectId: string;
  let calls: string[];
  const DOSSIER: OpportunityData = {
    context: 'Portail des usagers.',
    options: 'A ou B.',
    risks: 'Retard.',
    recommendation: 'Retenir B.',
    matrixId: null,
    currency: '€',
    investment: 12_000,
    years: [{ gain: 6_000, cost: 500 }],
    rate: null,
  };
  /** Rapprochement figé (copie posée par l'écran d'un lecteur du budget) : montants repérables du budget. */
  const FROZEN = reconciliationOf(DOSSIER, { currency: '€', planned: 98_765, committed: 4_321, actual: 1_234, envelope: 150_000, forecast: 99_999 }, '2026-12-07T10:15:00.000Z', 'Rita');
  const AMOUNTS = [98_765, 4_321, 1_234, 150_000, 99_999].map((n) => formatAmount(n));
  const MENTION = 'par Rita : ses montants ne sont pas montrés ici, ils sont réservés aux comptes qui lisent le budget du projet.';

  beforeEach(async () => {
    env = testEnv();
    printer = fakePrinter();
    app = env.makeApp({ printer });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.suites_v2', name: 'Méthode suites-v2' });
    const def: MethodDefinition = withRecommendedFinance(draft.definition);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    projectId = (await app.call('projects.create', { name: 'Refonte du portail', methodKey: draft.key })).id;
    calls = [];
    const original = app.call.bind(app);
    vi.spyOn(app as unknown as { call: (m: string, p?: unknown) => Promise<unknown> }, 'call').mockImplementation((method: string, params?: unknown) => {
      calls.push(method);
      return (original as (m: string, p?: unknown) => Promise<unknown>)(method, params);
    });
  });

  const create = (data: OpportunityData = { ...DOSSIER, reconciliation: FROZEN }) => app.call('analysis.create', { projectId, kind: 'opportunity', title: 'Dossier du portail', data });
  const exportTo = (id: string, name: string) => app.call('analysis.exportPdf', { projectId, id, targetPath: join(env!.root, name) });
  const lastHtml = () => printer.calls[printer.calls.length - 1]!.html;
  /** Appels faits par l'export lui-même (après l'appel `analysis.exportPdf`). */
  const exportCalls = () => calls.slice(calls.lastIndexOf('analysis.exportPdf') + 1);
  const failure = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return e as { code: string };
    }
    throw new Error('un refus était attendu');
  };

  it('mode individuel : le tableau du rapprochement figé et ses montants sont imprimés ; mode lu par `access.status` après la destination ; aucun `finance.*`', async () => {
    const d = await create();
    calls = [];
    const r = await exportTo(d.id, 'individuel.pdf');
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const html = lastHtml();
    expect(html).toMatch(/Rapprochement figé le \d\d\/\d\d\/\d{4} par Rita/);
    for (const amount of AMOUNTS) expect(html, amount).toContain(amount);
    expect(html).not.toContain(MENTION);
    // Montants tapés jamais remplacés.
    expect(html).toContain(`${formatAmount(12_000)} €`);
    expect(exportCalls()).toEqual(['analysis.get', 'projects.get', 'access.status']);
    expect(calls.filter((m) => m.startsWith('finance.'))).toEqual([]);
  });

  it('administrateur en équipe (il lit tout le budget) : la mention seule, aucun montant du budget', async () => {
    const d = await create();
    await app.call('access.enableTeam', { confirm: true });
    calls = [];
    await exportTo(d.id, 'equipe-admin.pdf');
    const html = lastHtml();
    expect(html).toContain(MENTION);
    for (const amount of AMOUNTS) expect(html, amount).not.toContain(amount);
    expect(html).toContain(`${formatAmount(12_000)} €`);
    expect(exportCalls()).toContain('access.status');
    expect(calls.filter((m) => m.startsWith('finance.'))).toEqual([]);
  });

  it('Lou (équipe, lit le projet, pas le budget) : la mention seule ; aucun refus inscrit par l’export', async () => {
    const d = await create();
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture du projet', permissions: [group('projects')] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: lou.id });
    const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
    const before = denials();
    await exportTo(d.id, 'lou.pdf');
    const html = lastHtml();
    expect(html).toContain(MENTION);
    for (const amount of AMOUNTS) expect(html, amount).not.toContain(amount);
    expect(denials()).toBe(before);
  });

  it('dossier sans rapprochement : aucun `access.status`, aucun tableau du rapprochement', async () => {
    const d = await create(DOSSIER);
    calls = [];
    await exportTo(d.id, 'sans.pdf');
    expect(exportCalls()).toEqual(['analysis.get', 'projects.get']);
    expect(lastHtml()).not.toContain('Rapprochement figé');
  });

  it('panne : destination refusée (dans l’espace) — rien n’est lu, pas même `access.status` ; rien d’imprimé', async () => {
    const d = await create();
    calls = [];
    const e = await failure(app.call('analysis.exportPdf', { projectId, id: d.id, targetPath: join(env!.workspacesDir, 'ws', 'd.pdf') }));
    expect(e.code).toBe('VALIDATION');
    expect(calls).toEqual(['analysis.exportPdf']);
    expect(printer.calls).toHaveLength(0);
  });
});
