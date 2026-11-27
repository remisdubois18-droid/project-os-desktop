/**
 * BAO-21, étape 3, sonde R2-3 : montage commun du circuit de visa et du fichier du projet (deux espaces individuels réels).
 *
 * `sender` : Paul ouvre un circuit sur un document et inscrit un visa reçu, puis fabrique le fichier du projet.
 * `receiverChecks` : ce que l'essai vérifiera chez le receveur **quand la demande D6 de la fiche sera faite** (les quatre colonnes
 * d'acteur du circuit exemptées dans `projectfile/verify.ts`, `ID_NOT_A_ROW`). Exécuté une fois sous ce changement provisoire
 * (journal de la fiche, 2026-11-27) : vert. Tant que D6 n'est pas faite, l'essai fige le refus du receveur.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'vitest';
import type { BackendApp } from '../../../src/backend/app/backend-app';
import { METHOD_KEY, sql, type TestEnv } from '../../integration/f1a-montage';
import { writeDocx } from '../documents/docx-builder';

export const failure = async (p: Promise<unknown>): Promise<{ code: string; details?: unknown }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; details?: unknown };
  }
  throw new Error('L’appel aurait dû être refusé.');
};

export const visaRows = (x: BackendApp) => ({
  circuits: sql(x, 'SELECT * FROM doc_review_circuits ORDER BY id'),
  reviewers: sql(x, 'SELECT * FROM doc_review_reviewers ORDER BY circuit_id, position'),
  events: sql<{ action: string; actor_name: string }>(x, `SELECT action, actor_id, actor_name, entity_id, data FROM events WHERE entity_kind = 'document_review' ORDER BY at, action`),
});

export async function sender(env: TestEnv, a: BackendApp, b: BackendApp) {
  const project = await a.call('projects.create', { name: 'Déménagement', methodKey: METHOD_KEY });
  const doc = await a.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: writeDocx(join(env.root, 'Bail.docx')), title: 'Bail' });
  const opened = await a.call('docReview.open', { documentId: doc.item.id, versionId: doc.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Lucie' }, { accountId: null, name: 'Maître Durand' }] });
  const circuit = opened.circuits[0]!;
  await a.call('docReview.inscribeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Article 4 à revoir', source: 'courriel du 3 mars' });
  const stateBefore = (await a.call('items.get', { id: doc.item.id })).state;
  const out = join(env.root, 'echange');
  mkdirSync(out, { recursive: true });
  const file = join(out, 'projet.posprojet');
  await a.call('projectfile.build', { projectId: project.id, filePath: file, plain: true });
  // Le projet porte un document : le receveur règle d'abord son Dossier des documents (obstacle ordinaire du fichier du projet).
  const folder = join(env.root, 'documents-du-receveur');
  mkdirSync(folder, { recursive: true });
  await b.call('documents.setFolder', { folderPath: folder });
  return { project, doc, circuit, stateBefore, file };
}

/** À appeler après `projectfile.apply` chez le receveur (demande D6 faite). */
export async function receiverChecks(a: BackendApp, b: BackendApp, s: Awaited<ReturnType<typeof sender>>): Promise<void> {
  const { doc, circuit } = s;
  // Les lignes et l'historique du circuit sont chez le receveur, à l'identique, au nom de l'auteur d'origine.
  const atSender = visaRows(a);
  const atReceiver = visaRows(b);
  expect(atSender.circuits).toHaveLength(1);
  expect(atReceiver.circuits).toEqual(atSender.circuits);
  expect(atReceiver.reviewers).toEqual(atSender.reviewers);
  expect(atReceiver.events).toEqual(atSender.events);
  expect(atReceiver.events.map((e) => [e.action, e.actor_name])).toEqual([['docReview.opened', 'Paul'], ['docReview.visaInscribed', 'Paul']]);
  // Le receveur lit le circuit ; l'ouvreur reste Paul (nom gardé par l'historique), et aucun geste de visa ne lui est permis :
  // les gardes comparent des identifiants, ceux de l'espace d'origine.
  const list = await b.call('docReview.list', { documentId: doc.item.id });
  expect(list.circuits[0]).toMatchObject({ id: circuit.id, state: 'open', openedByName: 'Paul', version: 1 });
  expect(list.circuits[0]!.reviewers.map((r) => [r.name, r.verdict, r.givenByName, r.canGive, r.canInscribe, r.canChange])).toEqual([
    ['Lucie', 'favorable_with_reserves', 'Paul', false, false, false],
    ['Maître Durand', null, null, false, false, false],
  ]);
  const [rLucie, rDurand] = circuit.reviewers;
  expect(await failure(b.call('docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'favorable', cause: 'Chez le receveur' }))).toMatchObject({ code: 'FORBIDDEN' });
  expect(await failure(b.call('docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'favorable', source: 'Chez le receveur' }))).toMatchObject({ code: 'FORBIDDEN' });
  expect(await failure(b.call('docReview.giveVisa', { reviewerId: rDurand!.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
  expect(visaRows(b).reviewers).toEqual(atSender.reviewers);
  expect((await b.call('items.get', { id: doc.item.id })).state).toBe(s.stateBefore);
  // Il peut retirer le circuit reçu et en ouvrir un sous son profil (écriture du document dans son espace).
  await b.call('docReview.withdraw', { circuitId: circuit.id });
  const mine = await b.call('docReview.open', { documentId: doc.item.id, versionId: doc.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Lucie' }] });
  expect(mine.circuits.map((c) => [c.state, c.openedByName])).toEqual([['open', 'Marie'], ['withdrawn', 'Paul']]);
  expect(mine.circuits[0]!.reviewers[0]).toMatchObject({ verdict: null, canInscribe: true });
}
