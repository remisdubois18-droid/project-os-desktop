/**
 * BAO-22, étape 3 — dossier d'opportunité et `analysis.exportPdf` sur l'API réelle (SQLite temporaire). Imprimeur
 * `fakePrinter` (PDF factice ; l'essai lit le HTML reçu ; le PDF réel est prouvé par l'e2e `bao22-dossier.spec.ts`).
 * - le dossier se crée, se modifie, s'archive ; une matrice citée doit être une matrice de décision du projet ;
 * - PDF : `%PDF-` écrit, A4 portrait, montants par `formatAmount` avec la devise, définitions, cumul ; texte échappé ;
 * - destination contrôlée **avant toute lecture** ; existant sans `overwrite` : `CONFLICT` ; autre sorte refusée ; compte
 *   sans lecture du projet refusé ; sans imprimeur : `UNSUPPORTED` ;
 * - **aucun appel `finance.*`** pendant la création, la modification et l'export (espion sur les appels) ; un compte qui lit
 *   les analyses sans « Lire le budget » lit le dossier et son PDF, qui ne contiennent que les montants tapés.
 * - mandat D-288, tranche x-d (EXT-D4) : un rapprochement figé (copie datée et signée, posée par l'écran d'un compte qui lit le
 *   budget) s'enregistre sans toucher aux montants tapés ; l'export ne lit toujours pas le budget et n'imprime que sa mention ;
 *   l'export anonymisé donne un pseudonyme à son auteur.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import { opportunityPrintDocument } from '../../src/core/analyses/opportunity-print';
import { OPPORTUNITY_MATRIX_PROBLEM, reconciliationOf, type OpportunityData } from '../../src/core/analyses/opportunity';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { printHtml, PRINT_HTML_LIMITS } from '../../src/core/documents/print-html';
import { withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const WS = { kind: 'workspace' } as const;
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let calls: string[];

const DOSSIER: OpportunityData = {
  context: 'Le service <script>alert(1)</script> attend un portail & une messagerie.',
  options: 'A : développement interne ; B : achat d’un progiciel.',
  risks: 'Retard du prestataire.',
  recommendation: 'Retenir B après la comparaison.',
  matrixId: null,
  currency: '€',
  investment: 12_000,
  years: [
    { gain: 6_000, cost: 0 },
    { gain: 6_000, cost: 0 },
    { gain: 6_000, cost: 0 },
  ],
  rate: null,
};
const MATRIX = {
  criteria: [{ id: 'c1', label: 'Coût', weight: 2, direction: 'higher_worse' as const }],
  options: [
    { id: 'o1', label: 'Développement', scores: { c1: 4 } },
    { id: 'o2', label: 'Progiciel', scores: { c1: 2 } },
  ],
};

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  // Méthode avec budget : une ligne prévue à 98 765, que le dossier ne doit jamais reprendre.
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.bao22', name: 'Méthode BAO-22' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key })).id;
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 98_765 } } as never);
  calls = [];
  const original = app.call.bind(app);
  vi.spyOn(app as unknown as { call: (m: string, p?: unknown) => Promise<unknown> }, 'call').mockImplementation((method: string, params?: unknown) => {
    calls.push(method);
    return (original as (m: string, p?: unknown) => Promise<unknown>)(method, params);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

const create = (data: unknown = DOSSIER, title = 'Dossier du portail') => app.call('analysis.create', { projectId, kind: 'opportunity', title, data });
const exportTo = (id: string, name: string, extra: { overwrite?: boolean } = {}) => app.call('analysis.exportPdf', { projectId, id, targetPath: join(env.root, name), ...extra });
const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('un refus était attendu');
};
const lastHtml = () => printer.calls[printer.calls.length - 1]!.html;
const euros = (n: number) => `${formatAmount(n)} €`;

async function member(name: string, permissions: AccessPermission[]) {
  await app.call('access.enableTeam', { confirm: true });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
}
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });

describe('catalogue', () => {
  it('`analysis.exportPdf` : lecture du groupe `projects`, au périmètre du projet (comme `analysis.get`)', () => {
    const entry = CAPABILITY_PRECISIONS['analysis.exportPdf'];
    expect(entry).toBeDefined();
    expect(entry!.nature).toBe('read');
    expect(entry!.group).toBe('projects');
    expect(entry!.target).toEqual(CAPABILITY_PRECISIONS['analysis.get']!.target);
  });
});

describe('dossier d’opportunité : création, modification, matrice citée', () => {
  it('se crée vide puis se modifie ; aucun appel `finance.*`', async () => {
    const empty = await app.call('analysis.create', { projectId, kind: 'opportunity', title: 'Dossier' });
    expect(empty.data).toMatchObject({ currency: '€', investment: 0, rate: null, matrixId: null });
    const updated = await app.call('analysis.update', { projectId, id: empty.id, rev: empty.rev, title: 'Dossier', data: DOSSIER });
    expect(updated.data).toEqual(DOSSIER);
    expect(calls.filter((m) => m.startsWith('finance.'))).toEqual([]);
  });

  it('matrice citée : une matrice de décision du projet ; une SWOT ou une analyse inconnue refusées avec une phrase', async () => {
    const matrix = await app.call('analysis.create', { projectId, kind: 'decision_matrix', title: 'Comparaison', data: MATRIX });
    const swot = await app.call('analysis.create', { projectId, kind: 'swot', title: 'SWOT' });
    expect((await create({ ...DOSSIER, matrixId: matrix.id })).data).toMatchObject({ matrixId: matrix.id });
    for (const matrixId of [swot.id, 'inconnue']) {
      const e = await failure(create({ ...DOSSIER, matrixId }));
      expect(e.code).toBe('VALIDATION');
      expect(e.message).toBe(OPPORTUNITY_MATRIX_PROBLEM);
    }
  });
});

describe('export PDF du dossier', () => {
  it('`%PDF-` écrit, A4 portrait ; montants mis en forme avec la devise ; définitions et délai ; aucune valeur actuelle nette sans taux', async () => {
    const d = await create();
    const r = await exportTo(d.id, 'dossier.pdf');
    expect(r.path.endsWith('dossier.pdf')).toBe(true);
    expect(r.replaced).toBe(false);
    expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.tables).toBeGreaterThan(0);
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(printer.calls).toHaveLength(1);
    expect(printer.calls[0]!.options).toEqual({ orientation: 'portrait', pageSize: 'A4' });
    const html = lastHtml();
    expect(html).toContain('Dossier du portail');
    expect(html).toContain('PRJ — Refonte intranet');
    for (const s of ['Contexte et enjeux', 'Options étudiées', 'Risques principaux', 'Recommandation', 'Retenir B après la comparaison.']) expect(html).toContain(s);
    expect(html).toContain(euros(12_000));
    expect(html).toContain(euros(18_000));
    expect(html).toContain(euros(6_000));
    expect(html).toContain('remboursé au 24ᵉ mois');
    expect(html).toContain('50 %');
    expect(html).toContain('non calculée : aucun taux saisi');
    expect(html).toContain('Exemple : dépense 12 000 €, gain 6 000 € par an → remboursé au 24ᵉ mois.');
    expect(html).not.toContain('archivée');
  });

  it('taux saisi : la valeur actuelle nette est imprimée', async () => {
    const d = await create({ ...DOSSIER, investment: 10_000, years: [{ gain: 6_000, cost: 0 }, { gain: 6_000, cost: 0 }], rate: 5 });
    await exportTo(d.id, 'taux.pdf');
    expect(lastHtml()).toContain(euros(1_156.46));
    expect(lastHtml()).toContain('5 %');
  });

  it('texte échappé : `<script>` et `&` saisis ne deviennent jamais du HTML', async () => {
    const d = await create(DOSSIER, 'Titre <b>gras</b> & co');
    await exportTo(d.id, 'echappe.pdf');
    const html = lastHtml();
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain('<b>gras</b>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('portail &amp; une messagerie');
    expect(html).toContain('Titre &lt;b&gt;gras&lt;/b&gt; &amp; co');
  });

  it('matrice citée imprimée avec ses scores et la phrase de l’aide ; archivée ou absente : une phrase', async () => {
    const matrix = await app.call('analysis.create', { projectId, kind: 'decision_matrix', title: 'Comparaison des options', data: MATRIX });
    const d = await create({ ...DOSSIER, matrixId: matrix.id });
    await exportTo(d.id, 'matrice.pdf');
    let html = lastHtml();
    expect(html).toContain('Comparaison des options');
    expect(html).toContain('Progiciel');
    expect(html).toContain('Ce score aide à comparer ; il ne décide pas.');
    await app.call('analysis.archive', { projectId, id: matrix.id });
    await exportTo(d.id, 'matrice-archivee.pdf');
    html = lastHtml();
    expect(html).toContain('La matrice de décision citée (« Comparaison des options ») est archivée ; ses scores ne sont pas repris ici.');
    expect(html).not.toContain('Progiciel');
  });

  it('dossier archivé : exporté, sous-titre « archivée »', async () => {
    const d = await create();
    await app.call('analysis.archive', { projectId, id: d.id });
    await exportTo(d.id, 'archive.pdf');
    expect(lastHtml()).toMatch(/<p class="sub">[^<]*archivée/);
  });

  it('autre sorte refusée avec une phrase, rien d’imprimé ni d’écrit', async () => {
    const swot = await app.call('analysis.create', { projectId, kind: 'swot', title: 'SWOT' });
    const e = await failure(exportTo(swot.id, 'swot.pdf'));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toBe('Seul un dossier d’opportunité s’exporte en PDF ; cette analyse est une SWOT.');
    expect(printer.calls).toHaveLength(0);
    expect(existsSync(join(env.root, 'swot.pdf'))).toBe(false);
  });

  it('destination dans l’espace refusée **avant toute lecture** ; existant sans confirmation : CONFLICT ; confirmé : remplacé', async () => {
    const d = await create();
    calls = [];
    const inside = await failure(app.call('analysis.exportPdf', { projectId, id: d.id, targetPath: join(env.workspacesDir, 'ws', 'd.pdf') }));
    expect(inside.code).toBe('VALIDATION');
    // Même refus pour une analyse qui n'existe pas : la destination est jugée d'abord.
    expect((await failure(app.call('analysis.exportPdf', { projectId, id: 'inconnue', targetPath: join(env.workspacesDir, 'ws', 'd.pdf') }))).code).toBe('VALIDATION');
    expect(calls.filter((m) => m !== 'analysis.exportPdf')).toEqual([]);
    expect(printer.calls).toHaveLength(0);
    const existing = join(env.root, 'deja.pdf');
    writeFileSync(existing, 'ancien');
    expect((await failure(exportTo(d.id, 'deja.pdf'))).code).toBe('CONFLICT');
    expect(readFileSync(existing, 'utf8')).toBe('ancien');
    expect((await exportTo(d.id, 'deja.pdf', { overwrite: true })).replaced).toBe(true);
    expect(readFileSync(existing).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('aucun appel `finance.*` pendant la création, la modification et l’export', async () => {
    const d = await create();
    await app.call('analysis.update', { projectId, id: d.id, rev: d.rev, title: 'Dossier modifié', data: { ...DOSSIER, investment: 1_000 } });
    await exportTo(d.id, 'sans-finance.pdf');
    expect(calls).toContain('analysis.exportPdf');
    expect(calls.filter((m) => m.startsWith('finance.'))).toEqual([]);
    expect(lastHtml()).not.toContain(formatAmount(98_765));
  });

  it('sans imprimeur : UNSUPPORTED, rien d’écrit', async () => {
    const env2 = testEnv();
    try {
      const bare = env2.makeApp();
      await bare.call('workspace.create', { directory: join(env2.workspacesDir, 'ws'), name: 'WS' });
      const p2 = (await bare.call('projects.create', { name: 'Sans imprimeur', methodKey: 'builtin.simple' })).id;
      const d = await bare.call('analysis.create', { projectId: p2, kind: 'opportunity', title: 'Dossier', data: DOSSIER });
      const target = join(env2.root, 'sans.pdf');
      await expect(bare.call('analysis.exportPdf', { projectId: p2, id: d.id, targetPath: target })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
      expect(existsSync(target)).toBe(false);
    } finally {
      env2.cleanup();
    }
  });

  it('bornes de `PRINT_HTML_LIMITS` : un dossier au maximum s’imprime ; au-delà, refus expliqué par l’impression', async () => {
    const full: OpportunityData = {
      ...DOSSIER,
      context: 'x'.repeat(4_000),
      options: 'y'.repeat(4_000),
      risks: 'z'.repeat(4_000),
      recommendation: 'w'.repeat(4_000),
      years: Array.from({ length: 30 }, () => ({ gain: 1_000_000_000, cost: 1_000_000_000 })),
      investment: 1_000_000_000,
      rate: 100,
    };
    const d = await create(full);
    await exportTo(d.id, 'plein.pdf');
    expect(new TextEncoder().encode(lastHtml()).length).toBeLessThan(PRINT_HTML_LIMITS.maxBytes);
    // Au-delà (contenu forgé hors du schéma) : le document imprimable refuse avec sa phrase, avant tout appel au port.
    const forged = opportunityPrintDocument({
      title: 'Forgé',
      archived: false,
      data: { ...full, context: 'x'.repeat(PRINT_HTML_LIMITS.maxCellChars + 1) },
      projectName: 'P',
      projectCode: null,
      matrix: { status: 'none' },
      footer: 'pied',
    });
    expect(() => printHtml(forged)).toThrow(/Impression impossible : une cellule dépasse/);
  });
});

describe('droits', () => {
  it('compte qui lit les analyses **sans** « Lire le budget » : lit le dossier et son PDF, qui ne portent que les montants tapés', async () => {
    const d = await create();
    await member('Lou', [group('projects')]);
    expect((await failure(app.call('finance.budget', { projectId }))).code).toBe('FORBIDDEN');
    expect((await app.call('analysis.get', { projectId, id: d.id })).data).toEqual(DOSSIER);
    const r = await exportTo(d.id, 'lou.pdf');
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(lastHtml()).toContain(euros(12_000));
    expect(lastHtml()).not.toContain(formatAmount(98_765));
  });

  it('EXT-D4 : rapprochement figé enregistré sans toucher aux montants tapés ; aucun appel `finance.*` du serveur ; PDF de Lou : la mention seule', async () => {
    const frozen = reconciliationOf(DOSSIER, { currency: '€', planned: 98_765, committed: 0, actual: 0, envelope: null, forecast: 98_765 }, '2026-12-07T10:15:00.000Z', 'Rita');
    const d = await create({ ...DOSSIER, reconciliation: frozen });
    expect(d.data).toEqual({ ...DOSSIER, reconciliation: frozen });
    expect(calls.filter((m) => m.startsWith('finance.'))).toEqual([]);
    await member('Lou', [group('projects')]);
    const r = await exportTo(d.id, 'lou-rapprochement.pdf');
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(lastHtml()).toContain('par Rita : ses montants ne sont pas montrés ici, ils sont réservés aux comptes qui lisent le budget du projet.');
    expect(lastHtml()).not.toContain(formatAmount(98_765));
    expect(lastHtml()).toContain(euros(12_000));
    expect(calls.filter((m) => m.startsWith('finance.'))).toEqual([]);
  });

  it('compte sans lecture du projet : refusé, rien d’écrit', async () => {
    const d = await create();
    await member('Max', [group('finance')]);
    expect((await failure(exportTo(d.id, 'max.pdf'))).code).toBe('FORBIDDEN');
    expect(existsSync(join(env.root, 'max.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });
});

describe('export anonymisé', () => {
  it('un dossier qui cite un autre compte : son nom et ses colonnes de nom reçoivent un pseudonyme', async () => {
    const status = await app.call('access.enableTeam', { confirm: true });
    const other = await app.call('access.createAccount', { name: 'Bernadette' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: other.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: other.id });
    await create({ ...DOSSIER, recommendation: 'Bernadette porte la recommandation.' }, 'Dossier de Bernadette');
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const dest = join(env.root, 'anonyme.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const raw = readFileSync(dest, 'utf8');
    const table = (JSON.parse(raw).tables as { name: string; rows: Record<string, string>[] }[]).find((t) => t.name === 'analyses')!;
    expect(table.rows).toHaveLength(1);
    for (const col of ['created_by', 'updated_by']) expect(table.rows[0]![col]).toMatch(/^Personne \d+$/);
    expect(String(table.rows[0]!.data)).toContain('porte la recommandation.');
    expect(raw).not.toContain('Bernadette');
  });

  it('EXT-D4 : l’auteur d’un rapprochement figé reçoit aussi un pseudonyme', async () => {
    const status = await app.call('access.enableTeam', { confirm: true });
    const other = await app.call('access.createAccount', { name: 'Bernadette' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: other.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: other.id });
    const frozen = reconciliationOf(DOSSIER, { currency: '€', planned: 98_765, committed: 0, actual: 0, envelope: null, forecast: 98_765 }, '2026-12-07T10:15:00.000Z', 'Bernadette');
    await create({ ...DOSSIER, reconciliation: frozen }, 'Dossier rapproché');
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const dest = join(env.root, 'anonyme-rapprochement.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const raw = readFileSync(dest, 'utf8');
    expect(raw).toContain('frozenBy');
    expect(raw).not.toContain('Bernadette');
  });
});
