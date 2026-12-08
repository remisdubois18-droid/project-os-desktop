/**
 * MANDAT-AUTONOMIE, tranche l3-5c (D-288 ; D-291 Q26 ; L3.7-b, S31, passage P4 de `livraisons/l3-5.md`) — sur l'application réelle :
 * Claire diffuse le point de janvier en PDF. L'« Avancement global » du Portefeuille et la ligne du projet ne baissent pas.
 *
 * - `portfolio.overview` : ligne et total inchangés après la diffusion (avant la tranche : « Documents » 1 sur 3 au lieu de 1 sur 2).
 * - Même compte que le tableau de bord (exclusion lue par `report.list`, règle unique `editionsOutOfProgress`).
 * - Point supprimé : l'édition compte de nouveau. Annexe illisible : rien n'est retiré. Port absent : rien n'est retiré.
 * - Cache : une écriture de l'annexe seule fait recalculer la synthèse.
 * - Export BAO-16 du portefeuille identique avant et après la diffusion.
 * - Accès limité (espace d'équipe simulé, D-291 Q25) : un lecteur partiel n'a d'exclusion que parmi les éléments qu'il lit ; un compte
 *   qui ne lit pas les points (`report.list`) n'a aucune exclusion, comme à son tableau de bord ; aucun refus inscrit.
 */
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { PortfolioOverview } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { etapes_2_2_0 } from '../../src/core/methods/library/etapes-2.2.0';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { readSheet } from '../../src/core/imports/xlsx';
import { editionIdsOf, editionsOutOfProgress } from '../../src/core/reports/edition-progress';
import { REPORT_EDITIONS_SERVICE } from '../../src/core/reports/edition-port';
import { attachEdition, storeExport, type Caller } from '../../src/renderer/features/reports/diffuse-steps';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

const JAN = '2027-01-14';
const TODAY = '2027-01-20';

/** `etapes` : méthode fournie « à étapes », qui attend des documents (dont une « Lettre de mission » portée par un élément `document`). */
async function world(opts: { etapes?: boolean } = {}) {
  env = testEnv();
  const app: BackendApp = env.makeApp({ printer: fakePrinter() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const def: MethodDefinition = opts.etapes
    ? ({ ...etapes_2_2_0, key: 'essai.l35c', name: 'Méthode à étapes (l3-5c)' } as MethodDefinition)
    : { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l35c', name: 'Méthode du comité (l3-5c)' };
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.l35c' });
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cadrer', fields: { responsable: 'Claire' } });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Réaliser', fields: { responsable: 'Marie Martin' } });
  await app.call('items.transition', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, to: 'terminee' });
  // Second projet, sans point : sa ligne ne change jamais.
  const q = await app.call('projects.create', { name: 'Archives', methodKey: 'essai.l35c' });
  await app.call('items.create', { projectId: q.id, typeKey: 'action', title: 'Trier', fields: {} });
  const src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
  const pdf = (name: string) => {
    const f = join(src, name);
    writeFileSync(f, makePdf(1));
    return f;
  };
  const plan = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf('plan.pdf'), title: 'Plan de déploiement' });
  await app.call('items.transition', { id: plan.item.id, rev: (await app.call('items.get', { id: plan.item.id })).rev, to: 'valide' });
  await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf('recette.pdf'), title: 'Cahier de recette' });
  const out = mkdtempSync(join(tmpdir(), 'l3-5c-portefeuille-'));
  const point = await app.call('report.create', { projectId: p.id, reportDate: JAN, weather: 'watch', weatherNote: 'Comité de janvier' });
  return { app, def, p, q, plan, out, point };
}
type W = Awaited<ReturnType<typeof world>>;

const db = (w: W) => w.app.requireSession().db;
const denials = (w: W) => db(w).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

/** « Diffuser… » en PDF, tel que l'écran l'enchaîne (étapes communes `diffuse-steps`) : export, rangement, rattachement. */
async function diffusePdf(w: W, name: string) {
  const call = ((m: never, prm: never) => w.app.call(m, prm)) as unknown as Caller;
  const report = await w.app.call('report.get', { id: w.point.id });
  const stored = await storeExport(call, { projectId: w.p.id, report, kind: 'pdf', typeKey: 'document', documentId: null, target: { path: join(w.out, name), replaceConfirmed: false }, sections: [] });
  await attachEdition(call, w.point.id, stored);
  return stored;
}

const overview = (w: W) => w.app.call('portfolio.overview', { today: TODAY });
const rowOf = (o: PortfolioOverview, id: string) => o.rows.find((r) => r.projectId === id)!;
const docsOf = (o: PortfolioOverview, id: string) => {
  const pr = rowOf(o, id).progress;
  return pr.applicable ? pr.value.byType.find((t) => t.typeKey === 'document') : undefined;
};
const global = (o: PortfolioOverview) => o.totals.find((t) => t.key === 'progress')!;

/** Avancement du tableau de bord du projet (chemin de `CockpitView`) : éditions lues par `report.list`, règle unique. */
async function dashboard(w: W) {
  const items = await w.app.call('items.list', { projectId: w.p.id });
  const excluded = editionsOutOfProgress(w.def, items, editionIdsOf(await w.app.call('report.list', { projectId: w.p.id })));
  const progress = computeCockpit(w.def, items, TODAY, excluded).progress;
  return { done: progress.reduce((n, p) => n + p.done, 0), counted: progress.reduce((n, p) => n + p.total - p.cancelled, 0), docs: progress.find((p) => p.typeKey === 'document') };
}

const sheetXml = (file: string) => zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
const rowsOf = (file: string) => readSheet(sheetXml(file), [], new Set(), false).records.map((r) => r.cells.filter((c) => c !== ''));
const exportXlsx = async (w: W, name: string) => {
  const r = await w.app.call('documents.exportPortfolio', { today: TODAY, projectIds: [w.p.id, w.q.id], format: 'xlsx', targetPath: join(w.out, name) });
  // La date d'impression du pied de page change d'un export à l'autre : elle n'est pas comparée. La « Dernière activité » suit
  // l'historique (la diffusion en est une) : elle est remplacée par une marque.
  return rowsOf(r.path)
    .filter((cells) => !cells.some((c) => /Imprimé le|imprimé le/.test(c)))
    .map((cells) => cells.map((c) => (/^\d\d\/\d\d\/\d{4} · /.test(c) ? '<dernière activité>' : c)));
};

describe('mandat-l3-5c — l’« Avancement global » du Portefeuille ne baisse pas après une diffusion (Q26)', () => {
  it('diffusion en PDF : ligne du projet et total inchangés, égaux au tableau de bord ; export BAO-16 identique', async () => {
    const w = await world();
    const before = await overview(w);
    expect(docsOf(before, w.p.id)).toMatchObject({ done: 1, counted: 2 });
    // Tablettes 2 sur 4, Archives 0 sur 1.
    expect(global(before).value).toBe('40 %');
    const xlsxBefore = await exportXlsx(w, 'avant.xlsx');

    await diffusePdf(w, 'edition-janvier.pdf');
    const after = await overview(w);
    // Avant la tranche : « Documents » 1 sur 3, « Avancement global » 2 sur 6 (33 %).
    expect(docsOf(after, w.p.id)).toMatchObject({ done: 1, counted: 2 });
    expect(rowOf(after, w.p.id).progress).toEqual(rowOf(before, w.p.id).progress);
    expect(rowOf(after, w.q.id)).toEqual(rowOf(before, w.q.id));
    expect(global(after)).toEqual(global(before));
    expect(global(after).rule).toContain('Les éditions diffusées des points ne sont pas comptées');
    // Même nombre que le tableau de bord du projet.
    const d = await dashboard(w);
    const pr = rowOf(after, w.p.id).progress;
    expect(pr.applicable && { done: pr.value.done, counted: pr.value.counted }).toEqual({ done: d.done, counted: d.counted });

    // Export BAO-16 du portefeuille : mêmes lignes qu'avant la diffusion.
    expect(await exportXlsx(w, 'apres.xlsx')).toEqual(xlsxBefore);

    // Garde : un nouveau document ordinaire compte toujours.
    await w.app.call('items.create', { projectId: w.p.id, typeKey: 'document', title: 'Note de cadrage' });
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ done: 1, counted: 3 });
  }, 120_000);

  it('cache : une écriture de l’annexe seule fait recalculer la synthèse ; annexe illisible → rien n’est retiré', async () => {
    const w = await world();
    await diffusePdf(w, 'e.pdf');
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ counted: 2 });
    const annex = db(w).get<{ annex: string }>('SELECT annex FROM progress_reports WHERE id = ?', w.point.id)!.annex;
    // Annexe abîmée (seule écriture) : la synthèse est recalculée et l'édition compte de nouveau, sans exception.
    db(w).run('UPDATE progress_reports SET annex = ? WHERE id = ?', '{abîmée', w.point.id);
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ done: 1, counted: 3 });
    // Annexe réparée (seule écriture) : l'édition est de nouveau retirée.
    db(w).run('UPDATE progress_reports SET annex = ? WHERE id = ?', annex, w.point.id);
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ done: 1, counted: 2 });
  }, 120_000);

  it('garde : une pièce ajoutée au point compte ; une édition qui porte un document attendu par la méthode compte', async () => {
    const w = await world({ etapes: true });
    const cahier = (await w.app.call('items.list', { projectId: w.p.id })).find((i) => i.title === 'Cahier de recette')!;
    const cur = await w.app.call('report.get', { id: w.point.id });
    await w.app.call('report.update', { id: w.point.id, weather: cur.weather, weatherNote: cur.weatherNote, rev: cur.rev, addedPieces: [cahier.id] });
    const stored = await diffusePdf(w, 'e.pdf');
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ done: 1, counted: 2 });
    // La méthode attend une « Lettre de mission » : l'édition rangée dans son porteur (suite l3-5b, simulée ici en base) est un document
    // prévu, elle compte (règle de `editionsOutOfProgress`, appliquée par le portefeuille comme par le tableau de bord).
    db(w).run('UPDATE items SET method_element = ? WHERE id = ?', 'doc_lettre_mission', stored.documentId);
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ done: 1, counted: 3 });
    expect((await dashboard(w)).docs).toMatchObject({ done: 1, total: 3 });
  }, 120_000);

  it('point supprimé : l’édition compte de nouveau ; port absent : rien n’est retiré', async () => {
    const w = await world();
    await diffusePdf(w, 'e.pdf');
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ counted: 2 });
    // Port retiré (aucun module des points inscrit) : rien n'est retiré, rien d'autre ne change.
    const slot = w.app.requireSession().service<{ rule: unknown }>(REPORT_EDITIONS_SERVICE, () => ({ rule: null }));
    const rule = slot.rule;
    slot.rule = null;
    db(w).run('UPDATE projects SET description = description WHERE id = ?', w.p.id);
    const sansPort = await overview(w);
    expect(docsOf(sansPort, w.p.id)).toMatchObject({ done: 1, counted: 3 });
    expect(docsOf(sansPort, w.q.id)).toBeUndefined();
    slot.rule = rule;
    // Point supprimé : ses éditions ne sont plus reconnues (choix de l3-5, repris).
    await w.app.call('report.remove', { id: w.point.id });
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ done: 1, counted: 3 });
    expect((await dashboard(w)).docs).toMatchObject({ done: 1, total: 3 });
  }, 120_000);

  it('accès limité : un lecteur partiel n’a d’exclusion que parmi les éléments qu’il lit ; aucun refus inscrit', async () => {
    const w = await world();
    const stored = await diffusePdf(w, 'e.pdf');
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const base: AccessPermission[] = [
      { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const as = async (name: string, perms: AccessPermission[]) => {
      const acc = await w.app.call('access.createAccount', { name });
      const role = await w.app.call('access.createRole', { name: `Rôle ${name}`, permissions: perms });
      await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
      await w.app.call('access.selectAccount', { accountId: acc.id });
      const n = denials(w);
      const o = await overview(w);
      expect(denials(w)).toBe(n);
      await w.app.call('access.selectAccount', { accountId: camille.id });
      return o;
    };
    // Bob lit les actions seulement : aucun document, aucune exclusion à faire.
    const bob = await as('Bob', base);
    expect(docsOf(bob, w.p.id)).toBeUndefined();
    expect(rowOf(bob, w.p.id).progress).toMatchObject({ applicable: true, value: { done: 1, counted: 2 } });
    // Marie lit les actions et le seul plan : l'édition, qu'elle ne lit pas, n'est ni comptée ni dite.
    const marie = await as('Marie Martin', [...base, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: w.plan.item.id } }]);
    expect(docsOf(marie, w.p.id)).toMatchObject({ done: 1, counted: 1 });
    expect(JSON.stringify(marie)).not.toContain(stored.documentId);
    // Véra lit aussi l'édition : elle est retirée de son compte comme de celui de Claire.
    const vera = await as('Véra', [...base, ...[w.plan.item.id, stored.documentId].map((objectId): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } }))]);
    expect(docsOf(vera, w.p.id)).toMatchObject({ done: 1, counted: 1 });
    // Relecture (constat 1) — Zoé lit le portefeuille et tous les documents, mais pas les points du projet (groupe « Projets ») : rien
    // n'est retiré, comme à son tableau de bord (`report.list` non accordé), et elle n'apprend rien des points ; aucun refus inscrit.
    const zoe = await as('Zoé', [
      { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'document', projectId: w.p.id } },
    ]);
    expect(docsOf(zoe, w.p.id)).toMatchObject({ done: 1, counted: 3 });
    // Camille (tout le projet) : l'édition est retirée.
    expect(docsOf(await overview(w), w.p.id)).toMatchObject({ done: 1, counted: 2 });
  }, 120_000);
});
