/**
 * Mandat D-288, tranche j4b (S04-c ; D-297, D-298, D-301 ; UC-20, UC-27) : visa par délégation accepté par le jalon, rôle gardé au
 * moment du visa, date déclarée d'un visa reçu — sur l'application réelle (backend sur un dossier temporaire, horloge fixée, poste seul).
 *
 * Méthode à la manière de s05 : point « Arbitrage budgétaire » réservé au « Responsable du budget », délégataire prévu « Suppléant » ;
 * « Délibération budgétaire » à visa du « Responsable du budget », contrôlée à ce point. Marie Martin tient « Responsable du budget »,
 * Luc Petit « Suppléant » ; Marie est absente du 10/12 au 20/12 (j4a). Le 21/12, Claire inscrit le visa reçu de Luc, donné par
 * courriel le 19/12. L'écran envoie le relevé de ce que tient Luc (même règle, `visaStandingOf`) : il est simulé ici de la même façon.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { visaDayOf, visaStandingOf } from '../../src/core/domain/obligations';
import { phasesMethod } from '../../src/core/methods/builtin';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string };

const KEY = 'user.j4b_delegation';
const POINT = 'pt_arbitrage';
const CHECK = 'Documents obligatoires fournis';
const clock = { at: 0 };
const jour = (d: number, m = 12, y = 2026, h = 10) => new Date(y, m - 1, d, h, 0, 0).getTime();
let env: TestEnv;
let app: BackendApp;
let dir: string;
beforeEach(async () => {
  env = testEnv();
  clock.at = jour(5);
  app = env.makeApp({ clock: () => new Date(clock.at) });
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Quartiers' });
});
afterEach(() => env.cleanup());

function methode(approval: 'reserved' | 'indicative' = 'reserved'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: KEY, version: '1.0.0', name: 'Aménagement (délégation)', formatVersion: 2 });
  d.projectRoles = [
    { key: 'resp_budget', label: 'Responsable du budget' },
    { key: 'suppleant', label: 'Suppléant' },
  ];
  d.workflows.push({ key: 'delib', label: 'Cycle des délibérations', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'adoptee', label: 'Adoptée', category: 'done' }] });
  d.objectTypes.push({ key: 'delib', label: 'Délibération', pluralLabel: 'Délibérations', refPrefix: 'DEL', traits: ['document'], workflow: 'delib', fields: [] });
  const point = { id: POINT, label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', ...(approval === 'reserved' ? { approval, delegateRoles: ['suppleant'] } : {}), checks: [] };
  d.phases = d.phases.map((ph: Souple, i: number) => (i === 0 ? { ...ph, points: [point] } : ph));
  d.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: d.phases[0].key, point: POINT, typeKey: 'delib', obligation: 'required', evidence: { level: 'visa', visaRoles: ['resp_budget'] } }];
  return d as MethodDefinition;
}

const ABS = { from: '2026-12-10', to: '2026-12-20' };
const RELEVE = { holder: { person: 'Marie Martin', accountId: null }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }] };

/** Projet, rôles, absence de Marie ; délibération en versions 1 et 2, version 2 adoptée ; circuit ouvert le 05/12 sur la version 2. */
async function preparer(opts: { approval?: 'reserved' | 'indicative'; absence?: boolean; reviewer?: string } = {}): Promise<{ id: string; doc: Json; reviewerId: string; circuitId: string }> {
  await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Aménagement (délégation)', definition: methode(opts.approval) });
  await app.call('methods.publish', { key: KEY, version: '1.0.0' });
  const id = (await app.call('projects.create', { name: 'Square des Tilleuls', methodKey: KEY })).id;
  await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin' });
  await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: 'Luc Petit' });
  if (opts.absence !== false) await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...ABS, ...RELEVE, ...(opts.approval === 'indicative' ? { delegates: [] } : {}) } } as never);
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele.docx'), p('Délibération'), 'DEL'), name: 'Délibération', methodKey: KEY, typeKey: 'delib' });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const doc = (await app.call('items.create', { projectId: id, typeKey: 'delib', title: 'Délibération budgétaire', methodElement: 'doc_delib' } as never)) as Json;
  await app.call('documents.generate', { projectId: id, templateId: t.id, documentId: doc.id });
  await app.call('documents.importVersion', { documentId: doc.id, sourcePath: writeDocx(join(env.root, 'V2.docx'), p('Délibération corrigée'), 'DEL') });
  const it = (await app.call('items.get', { id: doc.id })) as Json;
  await app.call('items.transition', { id: doc.id, rev: it.rev, to: 'adoptee' });
  const v2 = (await app.call('documents.get', { documentId: doc.id })).versions.find((v) => v.version === 2)!;
  const list = await app.call('docReview.open', { documentId: doc.id, versionId: v2.id, version: 2, reviewers: [{ accountId: null, name: opts.reviewer ?? 'Luc Petit' }] });
  const c = list.circuits.find((x) => x.state === 'open')!;
  return { id, doc, reviewerId: c.reviewers[0]!.id, circuitId: c.id };
}

const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const pointCheck = async (id: string): Promise<Json> => ((await vue(id)).points as Json[]).find((x) => x.key === POINT)!.checks.find((c: Json) => c.message === CHECK);
/** Relevé que l'écran envoie (règle unique), d'après les rôles qu'il lit au jour donné. */
const releve = async (id: string, name: string, day: string) => visaStandingOf({ accountId: null, name }, (await vue(id)).roles, day);
const reviewerOf = async (documentId: string): Promise<Json> => (await app.call('docReview.list', { documentId })).circuits[0]!.reviewers[0]! as Json;
const refus = (x: Promise<unknown>): Promise<Refus> => x.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const rows = () => app.requireSession().db.all<Json>('SELECT verdict, given_as, received_on, given_at FROM doc_review_reviewers ORDER BY id');
const lastEvent = (id: string, action: string): Json => {
  const row = app.requireSession().db.get<{ data: string; entity_kind: string }>(`SELECT data, entity_kind FROM events WHERE project_id = ? AND action = ? ORDER BY seq DESC LIMIT 1`, id, action)!;
  return { ...JSON.parse(row.data), entityKind: row.entity_kind };
};

const NOTE = 'visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12';
const LUC_RELEVE = {
  roles: [{ key: 'suppleant', label: 'Suppléant' }],
  delegations: [{ roleKey: 'resp_budget', label: 'Responsable du budget', holder: 'Marie Martin', from: '2026-12-10', to: '2026-12-20', asKey: 'suppleant', asLabel: 'Suppléant' }],
};

describe('j4b — visa reçu de Luc, inscrit le 21/12, daté du 19/12 (geste du chef de projet)', () => {
  it('le jalon accepte ; relevé et deux dates gardés ; décision : la note dans `document_proof` seulement', async () => {
    const w = await preparer();
    clock.at = jour(21);
    expect((await pointCheck(w.id)).ok).toBe(false);
    const givenAs = await releve(w.id, 'Luc Petit', '2026-12-19');
    expect(givenAs).toEqual(LUC_RELEVE);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel du 19/12', receivedOn: '2026-12-19', givenAs });
    const r = await reviewerOf(w.doc.id);
    expect(r).toMatchObject({ verdict: 'favorable', inscribed: true, source: 'courriel du 19/12', receivedOn: '2026-12-19', givenAs: LUC_RELEVE });
    expect(new Date(r.givenAt).getDate()).toBe(21);
    expect(await pointCheck(w.id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    // Historique du geste : les deux dates (la date d'inscription est celle de l'événement) et le relevé.
    const inscrit = lastEvent(w.id, 'docReview.visaInscribed');
    expect(inscrit.summary).toBe('Visa reçu de Luc Petit inscrit (version 2) : Favorable — source : courriel du 19/12 — visa donné le 19/12/2026');
    expect(inscrit).toMatchObject({ receivedOn: '2026-12-19', givenAs: LUC_RELEVE });
    // Décision du point : la ligne de décision ne dit rien de la délégation (D-267) ; la ligne `document_proof` la garde.
    const rev = (await app.call('projects.get', { id: w.id })).project.rev;
    await app.call('phases.decide', { projectId: w.id, rev, phaseKey: phasesMethod.phases[0]!.key, pointKey: POINT, kind: 'approved' });
    const decision = lastEvent(w.id, 'milestone_decided');
    for (const mot of ['Luc Petit', 'visé par', 'absence du 10/12']) expect(JSON.stringify(decision)).not.toContain(mot);
    const preuve = lastEvent(w.id, 'milestone_proof');
    expect(preuve.entityKind).toBe('document_proof');
    expect(preuve.summary).toBe(`Preuve gardée avec la décision : « Délibération budgétaire » version 2 (${NOTE})`);
  });

  it('un mois plus tard, « Suppléant » passe de Luc à Paul : le relevé gardé dit toujours Luc, et le visa compte encore (A+)', async () => {
    const w = await preparer();
    clock.at = jour(21);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel du 19/12', receivedOn: '2026-12-19', givenAs: await releve(w.id, 'Luc Petit', '2026-12-19') });
    clock.at = jour(21, 1, 2027);
    await app.call('phases.assignRole', { projectId: w.id, roleKey: 'suppleant', person: 'Paul Durand' });
    expect((await reviewerOf(w.doc.id)).givenAs).toEqual(LUC_RELEVE);
    expect((await pointCheck(w.id)).ok).toBe(true);
    // Rouvert : même lecture.
    await app.call('workspace.close');
    app = env.makeApp({ clock: () => new Date(clock.at) });
    await app.call('workspace.open', { directory: dir });
    expect((await reviewerOf(w.doc.id)).givenAs).toEqual(LUC_RELEVE);
  });
});

describe('j4b — refus dits (cadrage § 2.2 ; D-301)', () => {
  it('date déclarée dans le futur, ou avant l’ouverture du circuit : refus, rien n’est écrit', async () => {
    const w = await preparer();
    clock.at = jour(21);
    const avant = rows();
    const futur = await refus(app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel', receivedOn: '2026-12-22' }));
    expect(futur).toMatchObject({ code: 'VALIDATION', message: 'La date du visa reçu (22/12/2026) est dans le futur : saisissez le jour où le visa a été donné.' });
    const tot = await refus(app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel', receivedOn: '2026-12-04' }));
    expect(tot.message).toBe('La date du visa reçu (04/12/2026) est avant l’ouverture du circuit (05/12/2026) : un visa ne peut pas précéder le circuit.');
    expect(rows()).toEqual(avant);
  });

  it('visa daté hors de l’absence (le 21/12, sans date déclarée) : refus dit au jalon', async () => {
    const w = await preparer();
    clock.at = jour(21);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel du 21/12', givenAs: await releve(w.id, 'Luc Petit', '2026-12-21') });
    const c = await pointCheck(w.id);
    expect(c.ok).toBe(false);
    expect(c.detail).toContain('visa de Luc Petit (« Suppléant ») du 21/12, hors de l’absence de Marie Martin (du 10/12 au 20/12) : il ne vaut pas pour « Responsable du budget » ; visa de Marie Martin (« Responsable du budget ») manquant sur la version 2');
    // Le relevé du 21/12 : Luc ne tenait plus que « Suppléant ».
    expect((await reviewerOf(w.doc.id)).givenAs).toEqual({ roles: [{ key: 'suppleant', label: 'Suppléant' }], delegations: [] });
  });

  it('aucune absence déclarée ; délégataire non prévu ; méthode sans délégataire : refus dits', async () => {
    let w = await preparer({ absence: false });
    clock.at = jour(15);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel' });
    expect((await pointCheck(w.id)).detail).toContain('visa de Luc Petit (« Suppléant ») : aucune absence de Marie Martin déclarée à cette date dans « Rôles du projet »');
    env.cleanup();
    env = testEnv();
    app = env.makeApp({ clock: () => new Date(clock.at) });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Quartiers' });
    clock.at = jour(5);
    w = await preparer({ reviewer: 'Paul Durand' });
    clock.at = jour(15);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel' });
    expect((await pointCheck(w.id)).detail).toContain('visa de Paul Durand : cette personne ne tient aucun rôle délégataire prévu par la méthode pour « Responsable du budget »');
    env.cleanup();
    env = testEnv();
    app = env.makeApp({ clock: () => new Date(clock.at) });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Quartiers' });
    clock.at = jour(5);
    w = await preparer({ approval: 'indicative' });
    clock.at = jour(15);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel' });
    expect((await pointCheck(w.id)).detail).toContain('la méthode ne prévoit aucun délégataire pour le visa du rôle « Responsable du budget » sur ce document');
  });

  it('relevé périmé (le Suppléant a changé depuis l’affichage) : refus CONFLICT, rien n’est écrit', async () => {
    const w = await preparer();
    clock.at = jour(15);
    const vu = await releve(w.id, 'Luc Petit', '2026-12-15');
    await app.call('phases.assignRole', { projectId: w.id, roleKey: 'suppleant', person: 'Paul Durand' });
    const avant = rows();
    const r = await refus(app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel', givenAs: vu }));
    expect(r.code).toBe('CONFLICT');
    expect(r.message).toContain('rouvrez la fiche du document');
    expect(rows()).toEqual(avant);
  });

  it('absence retirée : le visa de Luc ne compte plus (D-64 : l’absence reste, marquée)', async () => {
    const w = await preparer();
    clock.at = jour(15);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel', givenAs: await releve(w.id, 'Luc Petit', '2026-12-15') });
    expect((await pointCheck(w.id)).ok).toBe(true);
    const absId = ((await vue(w.id)).roles as Json[]).find((x) => x.key === 'resp_budget')!.absences[0].id;
    await app.call('phases.assignRole', { projectId: w.id, roleKey: 'resp_budget', person: 'Marie Martin', absence: { withdraw: absId } } as never);
    expect((await pointCheck(w.id)).ok).toBe(false);
  });
});

describe('j4b — visa d’avant, changement de visa, appel sans relevé', () => {
  it('appel sans `givenAs` (relance 1, R1) : le service range le rôle qu’il calcule ; visa d’avant (colonne nulle) : ni `givenAs` ni `receivedOn`', async () => {
    const w = await preparer();
    clock.at = jour(15);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel' });
    const r = await reviewerOf(w.doc.id);
    expect(r.givenAs).toEqual(LUC_RELEVE);
    expect('receivedOn' in r).toBe(false);
    // La règle de preuve lit la date du visa en place : le 15/12, dans l'absence, le visa compte.
    expect((await pointCheck(w.id)).ok).toBe(true);
    // Visa d'avant cette tranche : colonne nulle, réponse d'avant.
    app.requireSession().db.run('UPDATE doc_review_reviewers SET given_as = NULL');
    const ancien = await reviewerOf(w.doc.id);
    expect('givenAs' in ancien).toBe(false);
    expect(rows()[0]).toMatchObject({ given_as: null, received_on: null });
  });

  it('visa reçu inscrit le 20/12 sans date (jour même), source corrigée le 22/12 par l’écran : reste daté du 20/12, jalon inchangé (relance 2, R1)', async () => {
    const w = await preparer();
    clock.at = jour(20);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courrel du 20/12' });
    expect((await pointCheck(w.id)).ok).toBe(true);
    clock.at = jour(22);
    // L'écran part du jour du visa reçu en place (même règle que le jalon, `visaDayOf`) et l'envoie, autre qu'aujourd'hui (unit-web).
    const jourDuVisa = visaDayOf((await reviewerOf(w.doc.id)) as never);
    expect(jourDuVisa).toBe('2026-12-20');
    await app.call('docReview.changeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', cause: 'Faute dans la source', source: 'courriel du 20/12', receivedOn: jourDuVisa! });
    expect(await reviewerOf(w.doc.id)).toMatchObject({ receivedOn: '2026-12-20', source: 'courriel du 20/12' });
    expect((await pointCheck(w.id)).ok).toBe(true);
  });

  it('changer un visa reçu daté pour corriger sa source (relance 1, R2) : la date déclarée reste, le jalon ne change pas', async () => {
    const w = await preparer();
    clock.at = jour(21);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courrel du 19/12', receivedOn: '2026-12-19' });
    expect((await pointCheck(w.id)).ok).toBe(true);
    clock.at = jour(22);
    // L'écran renvoie la date déclarée en place (champ prérempli).
    await app.call('docReview.changeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', cause: 'Faute dans la source', source: 'courriel du 19/12', receivedOn: '2026-12-19' });
    const r = await reviewerOf(w.doc.id);
    expect(r).toMatchObject({ receivedOn: '2026-12-19', source: 'courriel du 19/12', givenAs: LUC_RELEVE });
    expect((await pointCheck(w.id)).ok).toBe(true);
  });

  it('changer le visa : nouveau relevé et nouvelle date ; l’ancien relevé et l’ancienne date restent à l’historique', async () => {
    const w = await preparer();
    clock.at = jour(21);
    await app.call('docReview.inscribeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', source: 'courriel du 19/12', receivedOn: '2026-12-19', givenAs: await releve(w.id, 'Luc Petit', '2026-12-19') });
    clock.at = jour(22);
    await app.call('docReview.changeVisa', { reviewerId: w.reviewerId, verdict: 'favorable_with_reserves', reason: 'Montant à revoir', cause: 'Second courriel', givenAs: await releve(w.id, 'Luc Petit', '2026-12-22') });
    const r = await reviewerOf(w.doc.id);
    expect('receivedOn' in r).toBe(false);
    expect(r.givenAs).toEqual({ roles: [{ key: 'suppleant', label: 'Suppléant' }], delegations: [] });
    const e = lastEvent(w.id, 'docReview.visaChanged');
    expect(e.before).toMatchObject({ verdict: 'favorable', receivedOn: '2026-12-19', givenAs: LUC_RELEVE });
    // Changé après le 20/12 : la date du visa en place change, il tombe hors des dates.
    expect((await pointCheck(w.id)).ok).toBe(false);
    // Une date déclarée ne se dit que pour un visa reçu, contrôlée comme à l'inscription.
    const futur = await refus(app.call('docReview.changeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', cause: 'Troisième courriel', receivedOn: '2026-12-23' }));
    expect(futur.message).toContain('est dans le futur');
  });
});
