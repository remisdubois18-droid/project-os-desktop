/**
 * MANDAT-AUTONOMIE, tranche l3-4 (D-288 ; L3.7-b, L3.8-d, S31, L2bis-B9) — application réelle.
 * - L3.7-b et S31 : un point de janvier garde ses indicateurs de comité (quatre mesures de l'encart « Avancement » : valeur, unité,
 *   date d'arrêté = jour du point, règle, exclusions, sources) ; après correction des données (temps saisis, charge corrigée, action
 *   terminée, nouvelle version d'une pièce), sa photographie, son Word et son diaporama sont identiques ; le pilotage du jour, lui,
 *   a changé (mêmes mesures recalculées).
 * - L3.8-d : pièces du point liées par identifiant à la création (référence, titre, version au jour du point), rappelées dans les
 *   exports ; panne : pièce inconnue, supprimée ou qui n'est pas un document → refus, rien n'est écrit.
 * - L2bis-B9 : diaporama d'un point, diapositive « décision » reliée aux objets décision figés du point ; aucune colonne
 *   « Responsable ».
 * - Accès limité : un compte qui ne lit que les actions n'obtient ni les sommes de charge et de temps, ni la pièce, ni la décision ;
 *   aucun refus inscrit au Journal.
 * - Rejeu (deux postes simulés) : mesures et pièces reçues gardées telles quelles ; mesures abîmées refusées.
 * - Reprise après relecture (R2, R3, R5) : un élément et la pièce supprimés après le point ne changent pas la photographie du
 *   lecteur qui lit tout le projet, supprimés compris (comptes sur le cliché entier ; « 1 pièce supprimée depuis le point ») ;
 *   un lecteur qui lit chaque élément vivant mais pas les supprimés n'obtient pas les sommes ; un auteur partiel laisse les
 *   valeurs « à compléter » (`report.get` et Word), pour tout lecteur.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { computeProgressMeasures } from '../../src/core/domain/cockpit';
import { newId } from '../../src/core/domain/ids';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { INDICATOR_AUTHOR_PARTIAL, INDICATOR_MEASURES_NOT_KEPT, INDICATOR_MEASURES_WITHHELD } from '../../src/core/reports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const contexts = new Map<string, ModuleContext>();
const withContexts = (): BackendModule[] => BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));

const JAN = '2027-01-14';
const ALL = ['risks', 'budget', 'baseline'] as const;

async function world() {
  env = testEnv();
  contexts.clear();
  const app: BackendApp = env.makeApp({ modules: withContexts() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const def = { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l34', name: 'Méthode du comité (charge et documents)' };
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.l34' });
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cadrer', fields: { responsable: 'Claire', charge: 1 } });
  const a2 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Réaliser', fields: { responsable: 'Claire', charge: 9 } });
  const d1 = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Choisir le modèle de tablette', fields: { decideur: 'Diane', date_decision: '2027-01-20' } });
  const src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
  const pdf = join(src, 'plan.pdf');
  writeFileSync(pdf, makePdf(1));
  const doc = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf, title: 'Plan de déploiement' });
  const it1 = await app.call('items.get', { id: a1.id });
  await app.call('items.transition', { id: a1.id, rev: it1.rev, to: 'terminee' });
  const out = mkdtempSync(join(tmpdir(), 'l3-4-comite-'));
  return { app, p, a1, a2, d1, doc, src, pdf, out };
}
type W = Awaited<ReturnType<typeof world>>;
const word = async (w: W, reportId: string, name: string) => docxAdapter.read((await w.app.call('report.exportWord', { projectId: w.p.id, reportId, targetPath: join(w.out, name), sections: [...ALL] })).written.path).text;
const deck = async (w: W, reportId: string, name: string) => pptxAdapter.read((await w.app.call('report.exportDeck', { projectId: w.p.id, reportId, targetPath: join(w.out, name), sections: [...ALL] })).written.path).text;
const rows = (w: W) => w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM progress_reports')!.n;

describe('mandat-l3-4 — indicateur de comité figé, pièces, situation 31', () => {
  it('S31 : le point de janvier garde indicateurs et pièces ; corrigé ensuite, il est identique (photographie, Word, diaporama) ; le jour a changé', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'watch', weatherNote: 'Comité de janvier', pieces: [w.doc.item.id] });
    const set = point.indicators!;
    expect(set.asOf).toBe(JAN);
    const byKey = Object.fromEntries(set.indicators.map((i) => [i.key, i]));
    expect(byKey['termines:action']).toMatchObject({ value: '50 %', detail: '1 sur 2', asOf: JAN });
    expect(byKey['part-charge']).toMatchObject({ value: '10 %', detail: '1 j sur 10 j prévus', unit: '% de la charge prévue (j)', asOf: JAN });
    expect(byKey['charge-realisee']).toMatchObject({ value: 'Aucun temps saisi', unit: 'j' });
    expect(byKey['reste']).toMatchObject({ value: '9 j' });
    expect(point.frozen?.pieces).toEqual([{ id: w.doc.item.id, ref: w.doc.item.ref, title: 'Plan de déploiement', version: 1 }]);
    const before = { get: await w.app.call('report.get', { id: point.id }), word: await word(w, point.id, 'janvier.docx'), deck: await deck(w, point.id, 'janvier.pptx') };
    expect(before.get.indicators).toEqual(set);
    for (const t of ['Indicateurs du comité — photographie du 14/01/2027', '10 % (1 j sur 10 j prévus)', 'arrêté au 14/01/2027', 'Pièces du point', 'Plan de déploiement (version 1)']) expect(before.word, t).toContain(t);
    for (const t of ['Indicateurs du comité', '10 % (1 j sur 10 j prévus)', 'Pièces du point', 'Plan de déploiement (version 1)', 'Choisir le modèle de tablette']) expect(before.deck, t).toContain(t);

    // Correction des données en mars : temps saisis, charge corrigée, l'autre action terminée, nouvelle version de la pièce.
    const claire = (await w.app.call('people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
    await w.app.call('timesheets.setFor', { projectId: w.p.id, personId: claire, entries: [{ itemId: w.a2.id, day: '2027-03-01', quantity: 3 }] });
    const a2 = await w.app.call('items.get', { id: w.a2.id });
    await w.app.call('items.update', { id: a2.id, rev: a2.rev, fields: { charge: 4 } });
    const a2b = await w.app.call('items.get', { id: w.a2.id });
    await w.app.call('items.transition', { id: a2b.id, rev: a2b.rev, to: 'terminee' });
    const pdf2 = join(w.src, 'plan-v2.pdf');
    writeFileSync(pdf2, makePdf(2));
    await w.app.call('documents.importVersion', { documentId: w.doc.item.id, sourcePath: pdf2 });

    const after = { get: await w.app.call('report.get', { id: point.id }), word: await word(w, point.id, 'mars.docx'), deck: await deck(w, point.id, 'mars.pptx') };
    expect(after.get.indicators).toEqual(before.get.indicators);
    expect(after.get.frozen).toEqual(before.get.frozen);
    expect(after.word).toBe(before.word);
    expect(after.deck).toBe(before.deck);
    expect(after.word).not.toContain('version 2');
    // Pilotage du jour : mêmes règles, données d'aujourd'hui — il a changé.
    const today = computeProgressMeasures((await w.app.call('projects.get', { id: w.p.id })).method.definition, await w.app.call('items.list', { projectId: w.p.id }), await w.app.call('timesheets.summary', { projectId: w.p.id }));
    expect(today.loadShare).toMatchObject({ status: 'ok', ratio: 1 });
    expect(today.actual).toMatchObject({ status: 'ok', value: 3 });
  }, 90_000);

  it('L2bis-B9 : diapositive « décision » reliée à l’objet décision figé du point (référence, statut, date) ; aucune colonne « Responsable »', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'watch', weatherNote: '' });
    // Après le point : la décision est prise et une autre apparaît ; le diaporama du point garde celle du jour du point, telle qu'elle était.
    const d = await w.app.call('items.get', { id: w.d1.id });
    await w.app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise' });
    await w.app.call('items.create', { projectId: w.p.id, typeKey: 'decision', title: 'Décision apparue après le point', fields: { decideur: 'Diane', date_decision: '2027-02-10' } });
    const text = await deck(w, point.id, 'b9.pptx');
    expect(text).toContain('Décisions attendues');
    expect(text).toContain(w.d1.ref);
    expect(text).toContain('Choisir le modèle de tablette');
    expect(text).toContain('À instruire');
    expect(text).toContain('20/01/2027');
    expect(text).not.toContain('Prise');
    expect(text).not.toContain('Décision apparue après le point');
    expect(text).not.toContain('Responsable');
    // Aucun nom : ni le responsable d'une action, ni le décideur (le point n'en garde aucun ; décideur « à compléter »).
    expect(text).not.toContain('Claire');
    expect(text).not.toContain('Diane');
  }, 90_000);

  it('panne : pièce inconnue, qui n’est pas un document, ou supprimée → refus clair, aucun point écrit', async () => {
    const w = await world();
    const n = rows(w);
    for (const pieces of [[newId()], [w.a2.id]]) {
      await expect(w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'good', weatherNote: '', pieces })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    const doc = await w.app.call('items.get', { id: w.doc.item.id });
    await w.app.call('items.delete', { id: doc.id, rev: doc.rev });
    await expect(w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'good', weatherNote: '', pieces: [w.doc.item.id] })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Contrat : une pièce en double est refusée par le schéma.
    await expect(w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'good', weatherNote: '', pieces: [w.a1.id, w.a1.id] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(rows(w)).toBe(n);
  }, 90_000);

  it('accès limité : Bob (actions seulement) n’obtient ni sommes de charge et de temps, ni pièce, ni décision ; aucun refus inscrit', async () => {
    const w = await world();
    const claire = (await w.app.call('people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
    await w.app.call('timesheets.setFor', { projectId: w.p.id, personId: claire, entries: [{ itemId: w.a2.id, day: '2027-01-11', quantity: 7 }] });
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'watch', weatherNote: '', pieces: [w.doc.item.id] });
    expect(point.indicators!.indicators.find((i) => i.key === 'charge-realisee')!.value).toBe('7 j');
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'project', projectId: w.p.id } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const role = await w.app.call('access.createRole', { name: 'Actions seulement', permissions: perms });
    await w.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: w.p.id } });
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const denied = () => w.app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    const n = denied();
    const got = await w.app.call('report.get', { id: point.id });
    expect(got.indicators!.indicators.map((i) => i.key)).toEqual(['termines:action']);
    expect(got.indicators!.indicators[0]!.sources).toEqual(['éléments « Actions » que votre compte lit (2)']);
    expect(got.indicators!.notes).toEqual([INDICATOR_MEASURES_WITHHELD]);
    expect(got.frozen?.measures).toBeNull();
    expect(got.frozen?.pieces).toEqual([]);
    const all = JSON.stringify(got);
    for (const t of ['10 j', '7 j', 'Plan de déploiement', 'Choisir le modèle de tablette']) expect(all, t).not.toContain(t);
    const text = await word(w, point.id, 'bob.docx');
    const slides = await deck(w, point.id, 'bob.pptx');
    for (const t of ['10 j prévus', '7 j', 'Plan de déploiement', 'Choisir le modèle de tablette', 'Pièces du point']) {
      expect(text, t).not.toContain(t);
      expect(slides, t).not.toContain(t);
    }
    expect(text).toContain(INDICATOR_MEASURES_WITHHELD);
    expect(denied()).toBe(n);
    // Basile fait des points mais ne lit pas les documents : il ne peut lier aucune pièce (refus clair, rien d'écrit, aucun refus inscrit).
    await w.app.call('access.selectAccount', { accountId: camille.id });
    const basile = await w.app.call('access.createAccount', { name: 'Basile' });
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const withPoints = await w.app.call('access.createRole', { name: 'Actions et points', permissions: [...perms, { grant: { kind: 'capability', method: 'report.create' }, scope }] });
    await w.app.call('access.assign', { accountId: basile.id, roleId: withPoints.id, scope });
    await w.app.call('access.selectAccount', { accountId: basile.id });
    const count = rows(w);
    await expect(w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'good', weatherNote: '', pieces: [w.doc.item.id] })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('ne lit pas les documents'),
    });
    expect(rows(w)).toBe(count);
    // Chloé a le groupe « Documents » en lecture mais, parmi les éléments, seulement les actions : la pièce doit être un document
    // qu'elle lit, sinon refus (jamais un titre de document lié par un compte qui ne lit pas l'élément).
    await w.app.call('access.selectAccount', { accountId: camille.id });
    const chloe = await w.app.call('access.createAccount', { name: 'Chloé' });
    const docsRole = await w.app.call('access.createRole', {
      name: 'Documents (liste) et points',
      permissions: [...perms, { grant: { kind: 'group', group: 'documents', nature: 'read' }, scope }, { grant: { kind: 'capability', method: 'report.create' }, scope }],
    });
    await w.app.call('access.assign', { accountId: chloe.id, roleId: docsRole.id, scope });
    await w.app.call('access.selectAccount', { accountId: chloe.id });
    const listed = (await w.app.call('documents.list', { projectId: w.p.id })).map((d) => d.item.id);
    // La liste des documents est déjà réduite aux éléments qu'elle lit : le document n'y est pas, la pièce est refusée.
    expect(listed).toEqual([]);
    await expect(w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'good', weatherNote: '', pieces: [w.doc.item.id] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(denied()).toBe(n);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  }, 90_000);

  it('point enregistré avant la conservation des mesures : dit « non conservées », jamais remplacées par le jour', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'good', weatherNote: '' });
    const db = w.app.requireSession().db;
    const env0 = JSON.parse(db.get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', point.id)!.snapshot) as { frozen: Record<string, unknown> };
    delete env0.frozen['measures'];
    db.run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify(env0), point.id);
    const got = await w.app.call('report.get', { id: point.id });
    expect(got.historyIncomplete).toBeUndefined();
    expect(got.indicators!.indicators.every((i) => i.key.startsWith('termines:'))).toBe(true);
    expect(got.indicators!.notes).toEqual([INDICATOR_MEASURES_NOT_KEPT]);
    const text = await word(w, point.id, 'ancien.docx');
    expect(text).toContain(INDICATOR_MEASURES_NOT_KEPT);
    expect(text).not.toContain('10 j prévus');
  }, 90_000);

  it('rejeu (deux postes simulés) : mesures et pièces reçues gardées telles quelles ; mesures abîmées refusées, rien n’est écrit', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'watch', weatherNote: 'Reçu', pieces: [w.doc.item.id] });
    const row = w.app.requireSession().db.get<{ snapshot: string; baseline_id: string | null }>('SELECT snapshot, baseline_id FROM progress_reports WHERE id = ?', point.id)!;
    const env0 = JSON.parse(row.snapshot) as { scope: string[] | null; items: unknown[]; frozen: Record<string, unknown> };
    // Ce poste a d'autres données (l'autre action terminée) : rien de cela n'entre au point reçu.
    const a2 = await w.app.call('items.get', { id: w.a2.id });
    await w.app.call('items.transition', { id: a2.id, rev: a2.rev, to: 'terminee' });
    const replay = (params: Record<string, unknown>) =>
      contexts.get('sync')!.capture.replay({ id: newId(), method: 'report.record', params, createdIds: [newId()], accountId: null, accountName: 'Camille', at: new Date().toISOString(), source: 'received', scopes: [{ kind: 'project', projectId: w.p.id }] } as never);
    const base = { projectId: w.p.id, reportDate: '2027-01-15', weather: 'watch', weatherNote: 'Reçu', snapshot: env0.items, snapshotScope: env0.scope, baselineId: row.baseline_id, budget: null };
    const n = rows(w);
    const bad = await replay({ ...base, frozen: { ...env0.frozen, measures: { unit: 'j' } } });
    expect(bad).toMatchObject({ ok: false });
    expect(rows(w)).toBe(n);
    const ok = await replay({ ...base, frozen: env0.frozen });
    expect(ok).toMatchObject({ ok: true });
    const list = await w.app.call('report.list', { projectId: w.p.id });
    const received = await w.app.call('report.get', { id: list.find((r) => r.reportDate === '2027-01-15')!.id });
    expect(received.frozen?.measures).toEqual(env0.frozen['measures']);
    expect(received.frozen?.pieces).toEqual(env0.frozen['pieces']);
    expect(received.indicators!.indicators.find((i) => i.key === 'part-charge')!.value).toBe('10 %');
  }, 90_000);

  it('R2, R3 (S31) : action et pièce supprimées après le point — pour le lecteur de tout le projet (supprimés compris), photographie, Word et diaporama gardent les comptes ; la pièce est dite supprimée, sans titre', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'watch', weatherNote: '', pieces: [w.doc.item.id] });
    const line = `${w.doc.item.ref} — Plan de déploiement (version 1)`;
    const before = { get: await w.app.call('report.get', { id: point.id }), word: await word(w, point.id, 'avant.docx'), deck: await deck(w, point.id, 'avant.pptx') };
    const byKey = (g: typeof before.get) => Object.fromEntries(g.indicators!.indicators.map((i) => [i.key, `${i.value} (${i.detail}) ${i.sources.join(' ; ')}`]));
    expect(byKey(before.get)['termines:action']).toBe('50 % (1 sur 2) éléments « Actions » du projet (2)');
    expect(before.word).toContain(line);
    // Après le point : l'action à 9 j et le document sont supprimés.
    for (const id of [w.a2.id, w.doc.item.id]) await w.app.call('items.delete', { id, rev: (await w.app.call('items.get', { id })).rev });
    const after = { get: await w.app.call('report.get', { id: point.id }), word: await word(w, point.id, 'apres.docx'), deck: await deck(w, point.id, 'apres.pptx') };
    // Plus jamais « 100 % (1 sur 1) » à côté de « 10 % (1 j sur 10 j prévus) » : les deux chiffres restent ceux du jour du point.
    expect(after.get.indicators).toEqual(before.get.indicators);
    const gone = '1 pièce supprimée depuis le point';
    expect(after.get.frozen?.pieces).toEqual([]);
    expect(after.get.frozen?.piecesRemoved).toBe(1);
    for (const text of [after.word, after.deck]) {
      expect(text).toContain(gone);
      expect(text).not.toContain('Plan de déploiement');
      expect(text).not.toContain('100 %');
    }
    expect(after.word).toContain('50 % (1 sur 2)');
    expect(after.deck).toContain('50 % (1 sur 2)');
    // Ce qui ne dépend que des comptes et de la pièce est identique, au mot près.
    const annex = (t: string) => t.slice(t.indexOf('Indicateurs du comité — '));
    expect(annex(after.word)).toBe(annex(before.word).replace(line, gone));
  }, 90_000);

  it('R5 : lecteur qui lit chaque élément vivant mais pas les supprimés — sommes non communiquées, sources « que votre compte lit » ; aucun refus inscrit', async () => {
    const w = await world();
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'watch', weatherNote: '' });
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const others = (await w.app.call('items.list', { projectId: w.p.id })).map((i) => i.id).filter((id) => id !== w.a2.id);
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'capability', method: 'items.list' }, scope },
      ...others.map((objectId): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } })),
    ];
    const vivants = await w.app.call('access.createAccount', { name: 'Véra' });
    const role = await w.app.call('access.createRole', { name: 'Chaque élément vivant', permissions: perms });
    await w.app.call('access.assign', { accountId: vivants.id, roleId: role.id, scope });
    // L'action à 9 j, la seule qu'elle ne lit pas, est supprimée : Véra lit désormais chaque élément vivant du projet.
    await w.app.call('items.delete', { id: w.a2.id, rev: (await w.app.call('items.get', { id: w.a2.id })).rev });
    await w.app.call('access.selectAccount', { accountId: vivants.id });
    const denied = () => w.app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    const n = denied();
    expect((await w.app.call('items.list', { projectId: w.p.id })).map((i) => i.id).sort()).toEqual([...others].sort());
    const got = await w.app.call('report.get', { id: point.id });
    expect(got.frozen?.measures).toBeNull();
    expect(got.indicators!.notes).toEqual([INDICATOR_MEASURES_WITHHELD]);
    expect(got.indicators!.indicators.map((i) => i.key)).toEqual(expect.not.arrayContaining(['part-charge', 'charge-realisee', 'reste']));
    expect(got.indicators!.indicators.find((i) => i.key === 'termines:action')!.sources).toEqual(['éléments « Actions » que votre compte lit (1)']);
    const text = await word(w, point.id, 'vera.docx');
    expect(text).toContain(INDICATOR_MEASURES_WITHHELD);
    for (const t of ['10 j prévus', '9 j']) expect(text, t).not.toContain(t);
    expect(denied()).toBe(n);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  }, 90_000);

  it('R5 : auteur partiel — valeurs « à compléter » dans `report.get` et dans le Word, pour lui comme pour un lecteur de tout le projet', async () => {
    const w = await world();
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
      { grant: { kind: 'capability', method: 'report.create' }, scope },
    ];
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    const role = await w.app.call('access.createRole', { name: 'Actions et points', permissions: perms });
    await w.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope });
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const point = await w.app.call('report.create', { projectId: w.p.id, reportDate: JAN, weather: 'watch', weatherNote: '' });
    for (const who of [bob.id, camille.id]) {
      await w.app.call('access.selectAccount', { accountId: who });
      const got = await w.app.call('report.get', { id: point.id });
      expect(got.frozen?.incompleteParts, who).toContain('progress');
      const termines = got.indicators!.indicators.find((i) => i.key === 'termines:action')!;
      expect(termines, who).toMatchObject({ value: null, detail: null, missing: INDICATOR_AUTHOR_PARTIAL });
      for (const i of got.indicators!.indicators) expect(i.value, `${who} ${i.key}`).toBeNull();
      const text = await word(w, point.id, `auteur-partiel-${who}.docx`);
      expect(text, who).toContain(INDICATOR_AUTHOR_PARTIAL);
      for (const t of ['50 %', '1 sur 2', '10 %', '1 j sur 10 j prévus']) expect(text, `${who} ${t}`).not.toContain(t);
    }
  }, 90_000);
});
