/**
 * Mandat D-288, tranche s24a (situation 24 : « le projet demande un avis SSI, un visa métier… ») — sur l'application réelle (dossier
 * temporaire), poste seul (D-289) : chaque visa est un visa reçu, inscrit avec sa source. La nature de l'avis est le rôle du projet :
 * la méthode déclare « RSSI » et « Référent métier » et exige leurs visas sur le « Dossier de sécurité ».
 *
 * Ces essais prouvent la règle de la preuve déjà livrée (L2, j2b) appliquée à deux avis de nature différente : ils peuvent être
 * verts sur la base. Rien n'y change : ni la preuve, ni les gardes, ni le circuit (un seul ouvert à la fois).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

const KEY = 'user.avis_specialises';
const CHECK = 'Documents obligatoires fournis';
const refus = (x: Promise<unknown>): Promise<Refus> => x.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);

function methode(visaRoles: string[]): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: KEY, version: '1.0.0', name: 'Méthode à avis', formatVersion: 2 });
  d.projectRoles = [{ key: 'rssi', label: 'RSSI' }, { key: 'metier', label: 'Référent métier' }];
  d.workflows.push({
    key: 'dossier',
    label: 'Cycle des dossiers',
    initial: 'brouillon',
    states: [
      { key: 'brouillon', label: 'Brouillon', category: 'todo' },
      { key: 'valide', label: 'Validé', category: 'done' },
    ],
  });
  d.objectTypes.push({ key: 'dossier', label: 'Dossier', pluralLabel: 'Dossiers', refPrefix: 'DOS', traits: ['document'], workflow: 'dossier', fields: [] });
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.deliverables = [{ id: 'doc_ssi', label: 'Dossier de sécurité', phase: 'cadrage', typeKey: 'dossier', obligation: 'required', evidence: { level: 'visa', visaRoles } }];
  return d as MethodDefinition;
}

/** Méthode préparée par `methods.createDraft` puis publiée ; projet ; rôles nommés ; dossier en versions 1 et 2, version 2 validée. */
async function preparer(visaRoles = ['rssi', 'metier']): Promise<{ id: string; doc: Json; v1: Json; v2: Json }> {
  await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Méthode à avis', definition: methode(visaRoles) });
  await app.call('methods.publish', { key: KEY, version: '1.0.0' });
  const id = (await app.call('projects.create', { name: 'Portail des démarches', methodKey: KEY })).id;
  await app.call('phases.assignRole', { projectId: id, roleKey: 'rssi', person: 'Paul Durand' });
  await app.call('phases.assignRole', { projectId: id, roleKey: 'metier', person: 'Sophie Bernard' });
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele.docx'), p('Dossier de sécurité'), 'DOS'), name: 'Dossier', methodKey: KEY, typeKey: 'dossier' });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const doc = (await app.call('items.create', { projectId: id, typeKey: 'dossier', title: 'Dossier de sécurité', methodElement: 'doc_ssi' } as never)) as Json;
  await app.call('documents.generate', { projectId: id, templateId: t.id, documentId: doc.id });
  await app.call('documents.importVersion', { documentId: doc.id, sourcePath: writeDocx(join(env.root, 'V2.docx'), p('Dossier de sécurité corrigé'), 'DOS') });
  const it = (await app.call('items.get', { id: doc.id })) as Json;
  await app.call('items.transition', { id: doc.id, rev: it.rev, to: 'valide' });
  const versions = (await app.call('documents.get', { documentId: doc.id })).versions;
  return { id, doc, v1: versions.find((v) => v.version === 1)!, v2: versions.find((v) => v.version === 2)! };
}
const docCheck = async (id: string): Promise<Json> => ((await app.call('phases.overview', { projectId: id })) as Json).checks.find((c: Json) => c.message === CHECK);
const ouvrir = async (documentId: string, v: Json, name: string) => {
  const list = await app.call('docReview.open', { documentId, versionId: v.id, version: v.version, reviewers: [{ accountId: null, name }] });
  return list.circuits.find((c) => c.state === 'open')!;
};
const inscrire = (reviewerId: string, verdict: 'favorable' | 'unfavorable', source: string, reason?: string) =>
  app.call('docReview.inscribeVisa', { reviewerId, verdict, source, ...(reason ? { reason } : {}) });

describe('s24a — avis SSI puis visa métier, deux circuits successifs sur la version 2', () => {
  it('Paul Durand (RSSI) puis Sophie Bernard (Référent métier) : document fourni, version 2', async () => {
    const w = await preparer();
    expect((await docCheck(w.id)).detail).toContain('visa de Paul Durand (« RSSI ») manquant sur la version 2');
    const c1 = await ouvrir(w.doc.id, w.v2, 'Paul Durand');
    await inscrire(c1.reviewers[0]!.id, 'favorable', 'courriel du 12/12');
    await app.call('docReview.close', { circuitId: c1.id });
    // Avis SSI seul : le visa métier manque encore.
    const apresSsi = await docCheck(w.id);
    expect(apresSsi.ok).toBe(false);
    expect(apresSsi.detail).toContain('visa de Sophie Bernard (« Référent métier ») manquant sur la version 2');
    expect(apresSsi.detail).not.toContain('Paul Durand');
    const c2 = await ouvrir(w.doc.id, w.v2, 'Sophie Bernard');
    await inscrire(c2.reviewers[0]!.id, 'favorable', 'réunion du 14/12');
    expect(await docCheck(w.id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    expect(((await app.call('phases.overview', { projectId: w.id })) as Json).canApprove).toBe(true);
    const list = await app.call('docReview.list', { documentId: w.doc.id });
    expect(list.circuits.map((c) => [c.version, c.state, c.reviewers.map((r) => [r.name, r.verdict, r.inscribed, r.source])])).toEqual([
      [2, 'open', [['Sophie Bernard', 'favorable', true, 'réunion du 14/12']]],
      [2, 'closed', [['Paul Durand', 'favorable', true, 'courriel du 12/12']]],
    ]);
  });

  it('avis SSI défavorable : le manque dit « visa défavorable de Paul Durand (« RSSI ») »', async () => {
    const w = await preparer();
    const c = await ouvrir(w.doc.id, w.v2, 'Paul Durand');
    await inscrire(c.reviewers[0]!.id, 'unfavorable', 'courriel du 12/12', 'Analyse de risques absente');
    const check = await docCheck(w.id);
    expect(check.ok).toBe(false);
    expect(check.detail).toContain('visa défavorable de Paul Durand (« RSSI ») sur la version 2');
  });

  it('méthode qui n’exige que le visa métier : l’avis SSI défavorable informe et ne bloque pas', async () => {
    const w = await preparer(['metier']);
    const c1 = await ouvrir(w.doc.id, w.v2, 'Paul Durand');
    await inscrire(c1.reviewers[0]!.id, 'unfavorable', 'courriel du 12/12', 'Analyse de risques absente');
    await app.call('docReview.close', { circuitId: c1.id });
    const c2 = await ouvrir(w.doc.id, w.v2, 'Sophie Bernard');
    await inscrire(c2.reviewers[0]!.id, 'favorable', 'réunion du 14/12');
    expect(await docCheck(w.id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
  });

  it('second circuit ouvert pendant que le premier l’est : refusé, rien n’est écrit (règle existante)', async () => {
    const w = await preparer();
    await ouvrir(w.doc.id, w.v2, 'Paul Durand');
    const avant = await app.call('docReview.list', { documentId: w.doc.id });
    const r = await refus(ouvrir(w.doc.id, w.v2, 'Sophie Bernard'));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toContain('Un circuit de visa est déjà ouvert sur ce document');
    expect(await app.call('docReview.list', { documentId: w.doc.id })).toEqual(avant);
  });

  it('un circuit à deux relecteurs fait aussi la preuve (les deux natures d’avis dans un seul circuit)', async () => {
    const w = await preparer();
    const list = await app.call('docReview.open', { documentId: w.doc.id, versionId: w.v2.id, version: 2, reviewers: [{ accountId: null, name: 'Paul Durand' }, { accountId: null, name: 'Sophie Bernard' }] });
    const [paul, sophie] = list.circuits[0]!.reviewers;
    await inscrire(paul!.id, 'favorable', 'courriel du 12/12');
    expect((await docCheck(w.id)).ok).toBe(false);
    await inscrire(sophie!.id, 'favorable', 'réunion du 14/12');
    expect((await docCheck(w.id)).ok).toBe(true);
  });
});
