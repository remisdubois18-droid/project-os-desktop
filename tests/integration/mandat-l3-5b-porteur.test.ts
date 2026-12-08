/**
 * MANDAT-AUTONOMIE, tranche l3-5b (D-288 ; D-291 Q26 : « Si c'est un document prévu par la méthodologie il compte » ; L3.8-e) — sur
 * l'application réelle : Claire diffuse le point de janvier en Word et coche « Ranger comme nouvelle version de « Rapport de comité »
 * (document prévu par la méthode) ». L'édition devient la version 2 de ce porteur ; aucun document n'est ajouté ; elle compte.
 *
 * - Étapes de l'écran (`readCarriers`, `carriersFor`, `diffuseReport`, `retryAttach` de `diffuse-steps.ts`), seule la fenêtre
 *   d'enregistrement du système étant remplacée par un chemin du dossier d'essai.
 * - `report.list` : `editionDocumentIds` égal au porteur ; avancement identique ; nombre de documents identique.
 * - Méthode « visa de la version courante » : la preuve du jalon dit que le visa manque sur la version 2 (règle de j2, lot 2.4).
 * - Chemin par défaut inchangé : nouveau document, hors avancement.
 * - Pannes : porteur archivé entre l'ouverture et l'envoi (refus avant l'export) ; `documents.importVersion` en échec après l'export
 *   (fichier écrit, rien de rangé, et c'est dit) ; rattachement en échec (reprise existante).
 * - Accès limité (espace d'équipe simulé, D-291 Q25) : sans droit d'importer une version, aucun porteur proposé ; un porteur non lu
 *   n'est jamais nommé ; aucun refus inscrit par la lecture des porteurs.
 */
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DeliverableEvidence } from '../../src/core/contracts/method-v2';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { phasesMethod } from '../../src/core/methods/builtin';
import { editionIdsOf, editionsOutOfProgress } from '../../src/core/reports/edition-progress';
import { CARRIER_RIGHTS, carrierDocuments, carriersFor, carrierTitlesOf, diffuseReport, editionTarget, readCarriers, retryAttach, type Caller, type DiffuseOutcome } from '../../src/renderer/features/reports/diffuse-steps';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let env: TestEnv;
afterEach(() => env?.cleanup());

const KEY = 'essai.l35b';
const JAN = '2027-01-14';
const CHECK = 'Documents obligatoires fournis';

/** Méthode d'essai : une sorte « Compte rendu » (trait document), une étape « Cadrage » qui attend le « Rapport de comité ». */
function methode(evidence?: DeliverableEvidence): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = KEY;
  d.version = '1.0.0';
  d.name = 'Méthode du comité (l3-5b)';
  d.formatVersion = 2;
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.workflows.push({
    key: 'cr',
    label: 'Cycle des comptes rendus',
    initial: 'brouillon',
    states: [
      { key: 'brouillon', label: 'Brouillon', category: 'todo' },
      { key: 'valide', label: 'Validé', category: 'done' },
      { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
    ],
  });
  d.objectTypes.push({ key: 'cr', label: 'Compte rendu', pluralLabel: 'Comptes rendus', refPrefix: 'CR', traits: ['document'], workflow: 'cr', fields: [] });
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.deliverables = [{ id: 'doc_comite', label: 'Rapport de comité', phase: 'cadrage', typeKey: 'cr', obligation: 'required', ...(evidence ? { evidence } : {}) }];
  return d as MethodDefinition;
}

async function world(evidence?: DeliverableEvidence) {
  env = testEnv();
  const app: BackendApp = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const def = methode(evidence);
  await app.call('methods.importDefinition', { definition: def });
  const proj = await app.call('projects.create', { name: 'Tablettes', methodKey: KEY });
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele-CR.docx'), p('Rapport de comité'), 'CR'), name: 'CR', methodKey: KEY, typeKey: 'cr' });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  // Porteur du document attendu, avec un premier fichier Word (généré) : version 1, validée.
  const carrier = (await app.call('items.create', { projectId: proj.id, typeKey: 'cr', title: 'Rapport de comité', methodElement: 'doc_comite' } as never)) as Json;
  await app.call('documents.generate', { projectId: proj.id, templateId: t.id, documentId: carrier.id });
  await app.call('items.transition', { id: carrier.id, rev: (await app.call('items.get', { id: carrier.id })).rev, to: 'valide' });
  const out = mkdtempSync(join(tmpdir(), 'l3-5b-'));
  const point = await app.call('report.create', { projectId: proj.id, reportDate: JAN, weather: 'watch', weatherNote: 'Comité de janvier' });
  let n = 0;
  /** Appels de l'écran : la fenêtre d'enregistrement du système rend un chemin du dossier d'essai ; `spy` peut remplacer un appel. */
  const calls: string[] = [];
  let spy: ((m: string) => unknown) | null = null;
  const call = (async (m: string, prm: unknown) => {
    calls.push(m);
    const faked = spy?.(m);
    if (faked !== undefined) return faked instanceof Error ? Promise.reject(faked) : faked;
    if (m === 'shell.chooseSaveTarget') return { path: join(out, `edition-${++n}.docx`), replaceConfirmed: false };
    return app.call(m as never, prm as never);
  }) as unknown as Caller;
  return { app, def, proj, carrier, out, point, call, calls, setSpy: (f: typeof spy) => (spy = f) };
}
type W = Awaited<ReturnType<typeof world>>;

const db = (w: W) => w.app.requireSession().db;
const denials = (w: W) => db(w).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

/**
 * Droits de l'écran pour proposer un porteur (`CARRIER_RIGHTS`), lus comme `permissionFor` (`access.myPermissions` du projet, décision
 * « always » ou « granted ») : sans trace.
 */
async function rights(w: W): Promise<boolean> {
  const mine = await w.app.call('access.myPermissions', { projectId: w.proj.id });
  return CARRIER_RIGHTS.every((m) => ['always', 'granted'].includes(mine.capabilities.find((c) => c.method === m)?.decision ?? ''));
}

/** Porteurs que la fenêtre propose pour le Word (lecture avant tout export). */
async function proposed(w: W, canVersion = true) {
  const docs = await w.app.call('documents.list', { projectId: w.proj.id });
  return carriersFor(await readCarriers(w.call, w.def, docs, canVersion), 'word');
}

/** « Diffuser… » en Word, porteur coché (`carrier`) ou chemin par défaut. */
async function diffuse(w: W, carrier: { documentId: string; title: string } | null): Promise<DiffuseOutcome> {
  const report = await w.app.call('report.get', { id: w.point.id });
  return diffuseReport(w.call, {
    projectId: w.proj.id,
    projectName: 'Tablettes',
    report,
    kind: 'word',
    typeKey: 'cr',
    documentId: carrier?.documentId ?? null,
    ...(carrier ? { carrier: { def: w.def, title: carrier.title } } : {}),
    sections: async () => [],
  });
}

/**
 * Relance 1 (B1) : où la fenêtre rangera l'édition Word, rien de coché, telle que `DiffuseFor` et `DiffuseDialog` la calculent (annexe
 * du point, documents listés, porteurs lus avec ou sans le droit de ranger une version).
 */
async function target(w: W, canVersion = true) {
  const docs = await w.app.call('documents.list', { projectId: w.proj.id });
  const annex = (await w.app.call('report.get', { id: w.point.id })).annex;
  const versionable = new Set(docs.filter((d) => !d.archived && !d.item.deletedAt).map((d) => d.item.id));
  return editionTarget({ annex, kind: 'word', versionable, carriers: await readCarriers(w.call, w.def, docs, canVersion), carrierTitles: carrierTitlesOf(w.def, docs), chosen: null });
}

async function progress(w: W) {
  const items = await w.app.call('items.list', { projectId: w.proj.id });
  const excluded = editionsOutOfProgress(w.def, items, editionIdsOf(await w.app.call('report.list', { projectId: w.proj.id })));
  return { progress: computeCockpit(w.def, items, '2027-01-20', excluded).progress, excluded, items: items.length };
}

describe('mandat-l3-5b — l’édition rangée comme nouvelle version du porteur d’un document attendu (Q26)', () => {
  it('Word, porteur coché : version 2 du « Rapport de comité » ; `report.list` le nomme ; avancement identique ; aucun document ajouté', async () => {
    const w = await world();
    const offer = await proposed(w);
    expect(offer.proposed.map((o) => [o.documentId, o.title, o.deliverableLabel, o.extension])).toEqual([[w.carrier.id, 'Rapport de comité', 'Rapport de comité', 'docx']]);
    const before = await progress(w);
    const docsBefore = (await w.app.call('documents.list', { projectId: w.proj.id })).length;

    const outcome = await diffuse(w, offer.proposed[0]!);
    expect(outcome).toMatchObject({ kind: 'done', stored: { documentId: w.carrier.id, version: 2, title: 'Rapport de comité' } });
    expect(w.calls).not.toContain('documents.importFile');
    const detail = await w.app.call('documents.get', { documentId: w.carrier.id });
    expect(detail.currentVersion).toBe(2);
    expect(detail.versions.find((v) => v.version === 2)!.note).toBe('Édition diffusée du point du 14/01/2027');

    expect((await w.app.call('report.list', { projectId: w.proj.id }))[0]!.editionDocumentIds).toEqual([w.carrier.id]);
    const after = await progress(w);
    expect(after.excluded.size).toBe(0);
    expect(after.progress).toEqual(before.progress);
    expect(after.items).toBe(before.items);
    expect((await w.app.call('documents.list', { projectId: w.proj.id })).length).toBe(docsBefore);
    // Le porteur validé reçoit une nouvelle version : il est signalé « à examiner » (aucun état changé).
    expect((await w.app.call('documents.list', { projectId: w.proj.id })).find((d) => d.item.id === w.carrier.id)).toMatchObject({ awaitingReview: true, category: 'done' });
  }, 120_000);

  it('relance 1 (B1) : seconde diffusion du même point au même format — le porteur est repris comme coché (avertissement, relecture avant l’export) ; archivé entre-temps : refus avant l’export ; sinon version 3', async () => {
    const w = await world();
    expect((await diffuse(w, (await proposed(w)).proposed[0]!)).kind).toBe('done');
    // Rien n'est coché à la réouverture : la dernière édition Word du point est dans le porteur, la fenêtre le reprend comme coché.
    const t = await target(w);
    expect(t).toMatchObject({ documentId: w.carrier.id, locked: true, carrierWithoutRight: null, carrier: { documentId: w.carrier.id, title: 'Rapport de comité' } });
    // Porteur archivé pendant que la fenêtre est ouverte : refus avant l'export (le porteur est transmis à `diffuseReport`).
    await w.app.call('documents.setArchived', { documentId: w.carrier.id, archived: true });
    const exports = () => w.calls.filter((m) => m.startsWith('report.export')).length;
    const before = exports();
    const refused = await diffuse(w, t.carrier);
    expect(refused.kind).toBe('failed');
    expect((refused as { message: string }).message).toContain('Rien n’a été exporté');
    expect(exports()).toBe(before);
    expect((await w.app.call('documents.get', { documentId: w.carrier.id })).currentVersion).toBe(2);
    // Désarchivé : la seconde diffusion en fait la version 3, rattachée au point.
    await w.app.call('documents.setArchived', { documentId: w.carrier.id, archived: false });
    const again = await target(w);
    expect(again.locked).toBe(true);
    expect(await diffuse(w, again.carrier)).toMatchObject({ kind: 'done', stored: { documentId: w.carrier.id, version: 3 } });
    expect((await w.app.call('report.list', { projectId: w.proj.id }))[0]!.editionDocumentIds).toEqual([w.carrier.id]);
  }, 120_000);

  it('relance 1 (B1) : seconde diffusion sans le droit de ranger une version — le porteur n’est pas repris ; nouveau document, et c’est dit', async () => {
    const w = await world();
    expect((await diffuse(w, (await proposed(w)).proposed[0]!)).kind).toBe('done');
    const t = await target(w, false);
    expect(t).toEqual({ documentId: null, carrier: null, locked: false, carrierWithoutRight: 'Rapport de comité' });
    const outcome = await diffuse(w, null);
    expect(outcome.kind).toBe('done');
    expect((outcome as { stored: { documentId: string } }).stored.documentId).not.toBe(w.carrier.id);
    expect((await w.app.call('documents.get', { documentId: w.carrier.id })).currentVersion).toBe(2);
  }, 120_000);

  it('PDF ou diaporama : le porteur (fichier Word) n’est pas proposé ; il est dit « non proposé »', async () => {
    const w = await world();
    const docs = await w.app.call('documents.list', { projectId: w.proj.id });
    const options = await readCarriers(w.call, w.def, docs, true);
    expect(carriersFor(options, 'pdf')).toMatchObject({ proposed: [], other: [{ documentId: w.carrier.id }] });
    expect(carriersFor(options, 'deck').proposed).toEqual([]);
  }, 120_000);

  it('méthode « visa de la version courante » : V1 visée suffit ; après la diffusion, la preuve du jalon dit que le visa manque sur la version 2', async () => {
    const w = await world({ level: 'visa', visaRoles: ['sponsor'] });
    await w.app.call('phases.assignRole', { projectId: w.proj.id, roleKey: 'sponsor', person: 'Marie Martin' });
    const v1 = (await w.app.call('documents.get', { documentId: w.carrier.id })).versions[0]!;
    const circuit = await w.app.call('docReview.open', { documentId: w.carrier.id, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Marie Martin' }] });
    await w.app.call('docReview.inscribeVisa', { reviewerId: circuit.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 7 décembre' });
    const check = async () => ((await w.app.call('phases.overview', { projectId: w.proj.id })) as Json).checks.find((c: Json) => c.message === CHECK);
    expect(await check()).toMatchObject({ ok: true });

    expect((await diffuse(w, (await proposed(w)).proposed[0]!)).kind).toBe('done');
    const after = await check();
    expect(after.ok).toBe(false);
    expect(after.detail).toContain('visa de Marie Martin (« Sponsor ») manquant sur la version 2');
  }, 120_000);

  it('chemin par défaut inchangé : nouveau document, hors avancement ; le porteur reste en version 1', async () => {
    const w = await world();
    const before = await progress(w);
    const outcome = await diffuse(w, null);
    expect(outcome.kind).toBe('done');
    const stored = (outcome as { stored: { documentId: string; version: number } }).stored;
    expect(stored.documentId).not.toBe(w.carrier.id);
    expect(stored.version).toBe(1);
    expect(w.calls).toContain('documents.importFile');
    expect((await w.app.call('documents.get', { documentId: w.carrier.id })).currentVersion).toBe(1);
    const after = await progress(w);
    expect([...after.excluded]).toEqual([stored.documentId]);
    expect(after.progress).toEqual(before.progress);
  }, 120_000);

  it('panne : porteur archivé entre l’ouverture et l’envoi → refus avant l’export, rien d’écrit', async () => {
    const w = await world();
    const chosen = (await proposed(w)).proposed[0]!;
    await w.app.call('documents.setArchived', { documentId: w.carrier.id, archived: true });
    const outcome = await diffuse(w, chosen);
    expect(outcome.kind).toBe('failed');
    expect((outcome as { message: string }).message).toContain('« Rapport de comité » ne peut plus recevoir l’édition');
    expect((outcome as { message: string }).message).toContain('Rien n’a été exporté');
    expect(w.calls.filter((m) => m.startsWith('report.export'))).toEqual([]);
    expect(existsSync(join(w.out, 'edition-1.docx'))).toBe(false);
    expect((await w.app.call('report.get', { id: w.point.id })).annex?.editions ?? []).toEqual([]);
    // Archivé : il n'est plus proposé à la réouverture.
    expect((await proposed(w)).proposed).toEqual([]);
  }, 120_000);

  it('panne : porteur supprimé entre l’ouverture et l’envoi → refus avant l’export, rien d’écrit', async () => {
    const w = await world();
    const chosen = (await proposed(w)).proposed[0]!;
    await w.app.call('items.delete', { id: w.carrier.id, rev: (await w.app.call('items.get', { id: w.carrier.id })).rev });
    const outcome = await diffuse(w, chosen);
    expect(outcome.kind).toBe('failed');
    expect((outcome as { message: string }).message).toContain('Rien n’a été exporté');
    expect(w.calls.filter((m) => m.startsWith('report.export'))).toEqual([]);
    expect(existsSync(join(w.out, 'edition-1.docx'))).toBe(false);
  }, 120_000);

  it('panne : `documents.importVersion` en échec après l’export → le fichier est écrit, rien n’est rangé, et c’est dit', async () => {
    const w = await world();
    const chosen = (await proposed(w)).proposed[0]!;
    w.setSpy((m) => (m === 'documents.importVersion' ? new Error('Coupure du disque.') : undefined));
    const outcome = await diffuse(w, chosen);
    expect(outcome.kind).toBe('failed');
    const message = (outcome as { message: string }).message;
    expect(message).toContain('Coupure du disque.');
    expect(message).toContain(`Le fichier a été écrit (${join(w.out, 'edition-1.docx')})`);
    expect(message).toContain('« Rapport de comité » n’a pas reçu de nouvelle version');
    expect(existsSync(join(w.out, 'edition-1.docx'))).toBe(true);
    expect((await w.app.call('documents.get', { documentId: w.carrier.id })).currentVersion).toBe(1);
    expect((await w.app.call('report.get', { id: w.point.id })).annex?.editions ?? []).toEqual([]);
  }, 120_000);

  it('panne : rattachement en échec → la version 2 reste rangée ; « Réessayer le rattachement » la rattache sans second export ni second import', async () => {
    const w = await world();
    const chosen = (await proposed(w)).proposed[0]!;
    let once = true;
    w.setSpy((m) => (m === 'report.update' && once ? ((once = false), new Error('Coupure.')) : undefined));
    const outcome = await diffuse(w, chosen);
    expect(outcome.kind).toBe('attach-failed');
    const stored = (outcome as { stored: Parameters<typeof retryAttach>[2] }).stored;
    expect(stored).toMatchObject({ documentId: w.carrier.id, version: 2 });
    expect(await retryAttach(w.call, w.point.id, stored)).toMatchObject({ kind: 'done' });
    expect(w.calls.filter((m) => m === 'documents.importVersion')).toHaveLength(1);
    expect(w.calls.filter((m) => m.startsWith('report.export'))).toHaveLength(1);
    expect((await w.app.call('report.list', { projectId: w.proj.id }))[0]!.editionDocumentIds).toEqual([w.carrier.id]);
  }, 120_000);

  it('accès limité : Nina (lecture seule) — pas de droit d’importer une version, aucun porteur proposé ; Bob ne lit pas le porteur — jamais nommé ; Léa sans `documents.get` — rien proposé ; aucun refus inscrit', async () => {
    const w = await world();
    const claire = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Claire' })).currentAccount!;
    const nina = await w.app.call('access.createAccount', { name: 'Nina' });
    await w.app.call('access.shareProject', { projectId: w.proj.id, accountId: nina.id, level: 'read' });
    const scope = { kind: 'project', projectId: w.proj.id } as const;
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    const role = await w.app.call('access.createRole', {
      name: 'Points et documents sauf le porteur',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
        { grant: { kind: 'capability', method: 'documents.list' }, scope },
        { grant: { kind: 'capability', method: 'documents.importVersion' }, scope },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'document', projectId: w.proj.id } },
      ] satisfies AccessPermission[],
    });
    await w.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope });
    // Relecture l3-5b (point 2) : Léa lit les comptes rendus, les liste et peut importer une version, mais n'a pas `documents.get`.
    const lea = await w.app.call('access.createAccount', { name: 'Léa' });
    const roleLea = await w.app.call('access.createRole', {
      name: 'Comptes rendus sans relecture du document',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
        { grant: { kind: 'capability', method: 'documents.list' }, scope },
        { grant: { kind: 'capability', method: 'documents.importVersion' }, scope },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'cr', projectId: w.proj.id } },
      ] satisfies AccessPermission[],
    });
    await w.app.call('access.assign', { accountId: lea.id, roleId: roleLea.id, scope });

    await w.app.call('access.selectAccount', { accountId: nina.id });
    const canVersion = await rights(w);
    expect(canVersion).toBe(false);
    const docs = await w.app.call('documents.list', { projectId: w.proj.id });
    expect(docs.map((d) => d.item.id)).toContain(w.carrier.id);
    expect(carrierDocuments(w.def, docs, canVersion)).toEqual([]);
    expect((await proposed(w, canVersion)).proposed).toEqual([]);

    await w.app.call('access.selectAccount', { accountId: bob.id });
    const n = denials(w);
    const bobDocs = await w.app.call('documents.list', { projectId: w.proj.id });
    expect(bobDocs.map((d) => d.item.id)).not.toContain(w.carrier.id);
    const offer = await proposed(w, true);
    expect(offer).toEqual({ proposed: [], other: [] });
    expect(JSON.stringify(offer)).not.toContain('Rapport de comité');
    expect(denials(w)).toBe(n);

    // Léa : le porteur est listé, mais sans le droit de le relire aucun porteur n'est proposé, et aucun refus n'est inscrit.
    await w.app.call('access.selectAccount', { accountId: lea.id });
    expect((await w.app.call('documents.list', { projectId: w.proj.id })).map((d) => d.item.id)).toContain(w.carrier.id);
    const leaRights = await rights(w);
    expect(leaRights).toBe(false);
    const m = denials(w);
    expect((await proposed(w, leaRights)).proposed).toEqual([]);
    expect(denials(w)).toBe(m);
    // Droit à la portée d'un type : l'aperçu le dit « partiel » ; prudence de l'écran, rien n'est proposé (limite écrite dans la note).
    const mine = await w.app.call('access.myPermissions', { projectId: w.proj.id });
    expect(mine.capabilities.find((c) => c.method === 'documents.get')?.decision).not.toMatch(/^(always|granted)$/);
    await w.app.call('access.selectAccount', { accountId: claire.id });
  }, 120_000);
});
