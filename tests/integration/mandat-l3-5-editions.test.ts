/**
 * MANDAT-AUTONOMIE, tranche l3-5 (D-288 ; D-291 Q26 ; V3-l3-4b, L3.8-e, L3.7-b, S31) — sur l'application réelle : Claire diffuse le point
 * de janvier en PDF ; cette édition n'est pas un document prévu par la méthode, elle ne fait baisser ni l'avancement ni les indicateurs.
 *
 * - `report.list` rend les documents des éditions (`editionDocumentIds`), réduits aux documents que le lecteur lit.
 * - Avancement inchangé : à l'écran (même calcul que `CockpitView`), dans l'export du tableau de bord (BAO-16), dans les valeurs figées et
 *   les indicateurs du point suivant ; un point plus ancien, sans `progressExcluded`, garde ses comptes.
 * - Garde : les autres documents comptent toujours.
 * - Pannes : annexe illisible (rien n'est retiré, aucune exception) ; point supprimé (ses éditions ne sont plus reconnues).
 * - Accès limité : Bob (actions seulement) n'a aucune édition dans `report.list`, aucun refus inscrit.
 */
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { computeCockpit, computeProgressMeasures } from '../../src/core/domain/cockpit';
import { readSheet } from '../../src/core/imports/xlsx';
import { frozenCockpit } from '../../src/core/reports';
import { editionIdsOf, editionsExcludedText, editionsOutOfProgress } from '../../src/core/reports/edition-progress';
import { attachEdition, storeExport, type Caller } from '../../src/renderer/features/reports/diffuse-steps';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

const JAN = '2027-01-14';

async function world() {
  env = testEnv();
  const printer = fakePrinter();
  const app: BackendApp = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const def: MethodDefinition = { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l35', name: 'Méthode du comité (l3-5)' };
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.l35' });
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cadrer', fields: { responsable: 'Claire', charge: 1 } });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Réaliser', fields: { responsable: 'Claire', charge: 9 } });
  await app.call('items.transition', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, to: 'terminee' });
  const src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
  const pdf = (name: string) => {
    const f = join(src, name);
    writeFileSync(f, makePdf(1));
    return f;
  };
  const plan = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf('plan.pdf'), title: 'Plan de déploiement' });
  // Le plan est validé : « Documents » 1 terminé sur 2 (50 %).
  await app.call('items.transition', { id: plan.item.id, rev: (await app.call('items.get', { id: plan.item.id })).rev, to: 'valide' });
  await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf('recette.pdf'), title: 'Cahier de recette' });
  const out = mkdtempSync(join(tmpdir(), 'l3-5-editions-'));
  const point = await app.call('report.create', { projectId: p.id, reportDate: JAN, weather: 'watch', weatherNote: 'Comité de janvier' });
  return { app, printer, def, p, plan, out, point };
}
type W = Awaited<ReturnType<typeof world>>;

const db = (w: W) => w.app.requireSession().db;
const denials = (w: W) => db(w).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

/** « Diffuser… » en PDF, tel que l'écran l'enchaîne (étapes communes `diffuse-steps`) : export, rangement, rattachement. */
async function diffusePdf(w: W, reportId: string, name: string) {
  const call = ((m: never, prm: never) => w.app.call(m, prm)) as unknown as Caller;
  const report = await w.app.call('report.get', { id: reportId });
  const stored = await storeExport(call, { projectId: w.p.id, report, kind: 'pdf', typeKey: 'document', documentId: null, target: { path: join(w.out, name), replaceConfirmed: false }, sections: [] });
  await attachEdition(call, reportId, stored);
  return stored;
}

/** Avancement du jour tel que le calcule le tableau de bord (`CockpitView`) : éditions lues par `report.list`, règle unique. */
async function screen(w: W) {
  const items = await w.app.call('items.list', { projectId: w.p.id });
  const excluded = editionsOutOfProgress(w.def, items, editionIdsOf(await w.app.call('report.list', { projectId: w.p.id })));
  return { progress: computeCockpit(w.def, items, '2027-01-20', excluded).progress, measures: computeProgressMeasures(w.def, items, await w.app.call('timesheets.summary', { projectId: w.p.id }), excluded), excluded };
}
const docs = <T extends { typeKey: string }>(l: readonly T[]) => l.find((x) => x.typeKey === 'document');

const sheetXml = (file: string) => zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
const rowsOf = (file: string) => readSheet(sheetXml(file), [], new Set(), false).records.map((r) => r.cells.filter((c) => c !== ''));
const exportXlsx = async (w: W, name: string) => {
  const r = await w.app.call('documents.exportDashboard', { projectId: w.p.id, today: '2027-01-20', sections: [], format: 'xlsx', targetPath: join(w.out, name) });
  return rowsOf(r.path);
};

describe('mandat-l3-5 — une édition diffusée hors de la méthode ne compte pas dans l’avancement (Q26)', () => {
  it('relance 1 : Véra lit chaque élément vivant, pas les supprimés — édition supprimée absente de `report.list`, aucun refus inscrit', async () => {
    const w = await world();
    const stored = await diffusePdf(w, w.point.id, 'e.pdf');
    await w.app.call('items.delete', { id: stored.documentId, rev: (await w.app.call('items.get', { id: stored.documentId })).rev });
    // Lecteur de tout le projet, supprimés compris : l'identifiant lui est rendu, sans effet sur les comptes (élément supprimé).
    expect((await w.app.call('report.list', { projectId: w.p.id }))[0]!.editionDocumentIds).toEqual([stored.documentId]);
    expect((await screen(w)).excluded.size).toBe(0);
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const vivants = (await w.app.call('items.list', { projectId: w.p.id })).map((i) => i.id);
    const vera = await w.app.call('access.createAccount', { name: 'Véra' });
    const role = await w.app.call('access.createRole', {
      name: 'Chaque élément vivant',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
        { grant: { kind: 'capability', method: 'items.list' }, scope },
        ...vivants.map((objectId): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } })),
      ],
    });
    await w.app.call('access.assign', { accountId: vera.id, roleId: role.id, scope });
    await w.app.call('access.selectAccount', { accountId: vera.id });
    const n = denials(w);
    const list = await w.app.call('report.list', { projectId: w.p.id });
    expect(list).toHaveLength(1);
    expect(list[0]!.editionDocumentIds).toBeUndefined();
    expect(JSON.stringify(list)).not.toContain(stored.documentId);
    expect(denials(w)).toBe(n);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  }, 120_000);

  it('diffusion en PDF : `report.list` la nomme ; écran, indicateurs et point suivant inchangés ; export BAO-16 : lignes inchangées, phrase ajoutée ; les autres documents comptent', async () => {
    const w = await world();
    const before = await screen(w);
    expect(docs(before.progress)).toMatchObject({ total: 2, done: 1, open: 1 });
    const xlsxBefore = await exportXlsx(w, 'avant.xlsx');

    const stored = await diffusePdf(w, w.point.id, 'edition-janvier.pdf');
    const list = await w.app.call('report.list', { projectId: w.p.id });
    expect(list.find((r) => r.id === w.point.id)?.editionDocumentIds).toEqual([stored.documentId]);

    // Écran : avancement et indicateurs (nombre de terminés) inchangés ; l'édition est la seule exclue.
    const after = await screen(w);
    expect([...after.excluded]).toEqual([stored.documentId]);
    expect(after.progress).toEqual(before.progress);
    expect(after.measures.done).toEqual(before.measures.done);
    // Sans la règle (chemin d'avant) : l'édition aurait compté (1 sur 3).
    expect(docs(computeCockpit(w.def, await w.app.call('items.list', { projectId: w.p.id }), '2027-01-20').progress)).toMatchObject({ total: 3, done: 1 });

    // Export du tableau de bord : les mêmes lignes qu'avant la diffusion, plus la phrase de l'écran sous « Avancement » (v4-suites E).
    const xlsxAfter = await exportXlsx(w, 'apres.xlsx');
    const phrase = editionsExcludedText(1);
    expect(xlsxAfter).toContainEqual([phrase]);
    const sansPhrase = (rows: string[][]) => rows.filter((r) => !(r.length === 1 && (r[0] === phrase || r[0] === 'Remarques')));
    expect(sansPhrase(xlsxAfter)).toEqual(sansPhrase(xlsxBefore));

    // Point suivant : valeurs figées, comptes et indicateurs sans l'édition.
    const fev = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2027-02-11', weather: 'good', weatherNote: '' });
    const got = await w.app.call('report.get', { id: fev.id });
    expect(got.frozen?.progressExcluded).toEqual([stored.documentId]);
    expect(got.snapshot.some((s) => s.id === stored.documentId)).toBe(true);
    expect(docs(frozenCockpit(got.frozen!, got.snapshot).progress)).toMatchObject({ total: 2, done: 1 });
    expect(got.indicators?.indicators.find((i) => i.key === 'termines:document')).toMatchObject({ value: '50 %', detail: '1 sur 2' });

    // Garde : un nouveau document ordinaire du projet (non diffusé) compte toujours.
    await w.app.call('items.create', { projectId: w.p.id, typeKey: 'document', title: 'Note de cadrage' });
    expect(docs((await screen(w)).progress)).toMatchObject({ total: 3, done: 1, open: 2 });
  }, 120_000);

  it('S31 : un point plus ancien, sans `progressExcluded`, garde ses comptes (photographie historique)', async () => {
    const w = await world();
    const stored = await diffusePdf(w, w.point.id, 'e.pdf');
    const fev = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2027-02-11', weather: 'good', weatherNote: '' });
    // Point enregistré par un poste d'avant la tranche : valeurs figées sans le membre.
    const row = db(w).get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', fev.id)!;
    const env2 = JSON.parse(row.snapshot) as { frozen: Record<string, unknown> };
    delete env2.frozen.progressExcluded;
    db(w).run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify(env2), fev.id);
    const got = await w.app.call('report.get', { id: fev.id });
    expect(got.frozen?.progressExcluded).toBeUndefined();
    expect(got.snapshot.some((s) => s.id === stored.documentId)).toBe(true);
    expect(docs(frozenCockpit(got.frozen!, got.snapshot).progress)).toMatchObject({ total: 3, done: 1 });
    expect(got.historyIncomplete).toBeUndefined();
  }, 120_000);

  it('pannes : annexe illisible → rien n’est retiré, aucune exception ; point supprimé → ses éditions ne sont plus reconnues', async () => {
    const w = await world();
    const stored = await diffusePdf(w, w.point.id, 'e.pdf');
    db(w).run('UPDATE progress_reports SET annex = ? WHERE id = ?', '{abîmée', w.point.id);
    const list = await w.app.call('report.list', { projectId: w.p.id });
    expect(list[0]!.editionDocumentIds).toBeUndefined();
    expect(docs((await screen(w)).progress)).toMatchObject({ total: 3 });
    // Annexe réparée, puis point supprimé : l'édition redevient un document ordinaire (choix de la session, à confirmer).
    db(w).run('UPDATE progress_reports SET annex = ? WHERE id = ?', JSON.stringify({ editions: [], addedPieces: [] }), w.point.id);
    await diffusePdf(w, w.point.id, 'e2.pdf');
    expect([...(await screen(w)).excluded]).toHaveLength(1);
    await w.app.call('report.remove', { id: w.point.id });
    expect(await w.app.call('report.list', { projectId: w.p.id })).toEqual([]);
    expect((await screen(w)).excluded.size).toBe(0);
    void stored;
  }, 120_000);

  it('accès limité : Bob (actions seulement) — aucune édition dans `report.list`, aucun refus inscrit ; export BAO-16 d’un compte sans la lecture des points : `report.list` non lu, aucun refus', async () => {
    const w = await world();
    await diffusePdf(w, w.point.id, 'e.pdf');
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const actions: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
      { grant: { kind: 'capability', method: 'report.list' }, scope },
    ];
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    await w.app.call('access.assign', { accountId: bob.id, roleId: (await w.app.call('access.createRole', { name: 'Actions seulement', permissions: actions })).id, scope });
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const n = denials(w);
    const list = await w.app.call('report.list', { projectId: w.p.id });
    expect(list).toHaveLength(1);
    expect(list[0]!.editionDocumentIds).toBeUndefined();
    expect(denials(w)).toBe(n);
    // Relecture, constat 10 — compte qui lit les éléments sans la lecture des points : l'export ne lit pas `report.list` (aperçu des droits d'abord), aucun refus inscrit.
    await w.app.call('access.selectAccount', { accountId: camille.id });
    const sans = await w.app.call('access.createAccount', { name: 'Sans points' });
    const sansRole = await w.app.call('access.createRole', {
      name: 'Éléments sans points',
      // `report.list` est du groupe « Projets » : ce compte n'a que la lecture du projet lui-même.
      permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope }, { grant: { kind: 'group', group: 'items', nature: 'read' }, scope }, { grant: { kind: 'capability', method: 'documents.exportDashboard' }, scope }],
    });
    await w.app.call('access.assign', { accountId: sans.id, roleId: sansRole.id, scope });
    await w.app.call('access.selectAccount', { accountId: sans.id });
    const calls: string[] = [];
    const real = w.app.call.bind(w.app);
    (w.app as { call: unknown }).call = (m: string, prm: unknown) => {
      calls.push(m);
      return (real as (m: string, p: unknown) => Promise<unknown>)(m, prm);
    };
    const n2 = denials(w);
    await w.app.call('documents.exportDashboard', { projectId: w.p.id, today: '2027-01-20', sections: [], format: 'xlsx', targetPath: join(w.out, 'sans.xlsx') });
    (w.app as { call: unknown }).call = real;
    expect(calls).toContain('items.list');
    expect(calls).not.toContain('report.list');
    expect(denials(w)).toBe(n2);
    await w.app.call('access.selectAccount', { accountId: camille.id });
    // Lecteur de tout le projet : l'édition est nommée.
    expect((await w.app.call('report.list', { projectId: w.p.id }))[0]!.editionDocumentIds).toHaveLength(1);
  }, 120_000);
});
