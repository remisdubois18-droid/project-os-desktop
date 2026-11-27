/**
 * BAO-21, étape 3 (UC-27, UC-36, UC-37) : circuit de visa d'un document sur l'API réelle, un poste, plusieurs comptes (le compte de
 * l'écran est changé par `access.selectAccount`). Méthode d'essai `test.documents` : type `note` (trait `document`, workflow
 * Brouillon → À valider → Validée) et type `action` (sans le trait).
 *
 * Preuves : chaque geste est une ligne d'historique `document_review` rattachée à l'élément document, dont les données ne citent
 * aucun autre élément ; seul le compte nommé pose ou change son visa (garde par identifiant) ; un visa reçu ne s'inscrit que pour un
 * relecteur sans compte et par l'ouvreur ; homonyme refusé ; changement avec cause, ancien visa gardé ; circuit clos : plus rien ne
 * change ; **aucune transition** : l'état et la révision du document sont les mêmes après le dernier visa ; nouvelle version non
 * visée ; un compte qui ne lit pas le document ne reçoit rien ; un compte qui ne lit que ce document reçoit la demande ; élément lu
 * sans le groupe `documents` (R2-2) ; poste seul : tout visa est un visa reçu.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { noteBody, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const denials = (x: BackendApp) => Number(q<{ n: number }>(x, `SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)[0]!.n);
const reviewEvents = (x: BackendApp) =>
  q<{ entity_id: string; action: string; actor_id: string; actor_name: string; data: string; project_id: string }>(
    x,
    `SELECT entity_id, action, actor_id, actor_name, data, project_id FROM events WHERE entity_kind = 'document_review' ORDER BY seq`,
  ).map((e) => ({ ...e, data: JSON.parse(e.data) as Record<string, unknown> }));
const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('L’appel aurait dû être refusé.');
};

async function base() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const project = await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY });
  const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'Cahier.docx')), title: 'Cahier des charges' });
  const other = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'Annexe.docx')), title: 'Annexe technique' });
  const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Relire le cahier' });
  const v1 = doc.versions[0]!;
  return { app, project, doc, other, action, v1 };
}

async function team() {
  const b = await base();
  const { app, project } = b;
  const paul = (await app.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
  const lucie = await app.call('access.createAccount', { name: 'Lucie' });
  const marc = await app.call('access.createAccount', { name: 'Marc' });
  for (const account of [lucie, marc]) await app.call('access.shareProject', { projectId: project.id, accountId: account.id, level: 'write' });
  const as = (account: { id: string }) => app.call('access.selectAccount', { accountId: account.id });
  const open = async (reviewers: { accountId: string | null; name: string }[] = [{ accountId: lucie.id, name: 'Lucie' }, { accountId: marc.id, name: 'Marc' }, { accountId: null, name: 'Maître Durand' }]) => {
    const list = await app.call('docReview.open', { documentId: b.doc.item.id, versionId: b.v1.id, version: 1, reviewers, dueOn: '2027-03-12' });
    return list.circuits[0]!;
  };
  return { ...b, paul, lucie, marc, as, open };
}

describe('circuit de visa : gestes, historique, gardes (équipe, un poste)', () => {
  it('ouvrir, viser, inscrire un visa reçu, clore : une ligne d’historique par geste, rattachée au document, sans autre élément', async () => {
    const w = await team();
    const circuit = await w.open();
    expect(circuit).toMatchObject({ documentId: w.doc.item.id, version: 1, versionId: w.v1.id, dueOn: '2027-03-12', state: 'open', openedByName: 'Paul' });
    expect(circuit.reviewers.map((r) => [r.position, r.accountId, r.name, r.verdict, r.canGive, r.canInscribe])).toEqual([
      [0, w.lucie.id, 'Lucie', null, false, false],
      [1, w.marc.id, 'Marc', null, false, false],
      [2, null, 'Maître Durand', null, false, true],
    ]);
    const [rLucie, rMarc, rDurand] = circuit.reviewers;

    await w.as(w.lucie);
    const mine = (await w.app.call('docReview.list', { documentId: w.doc.item.id })).circuits[0]!.reviewers;
    expect(mine.map((r) => [r.name, r.canGive, r.canInscribe])).toEqual([['Lucie', true, false], ['Marc', false, false], ['Maître Durand', false, false]]);
    const afterLucie = await w.app.call('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'favorable_with_reserves', reason: ' Le chapitre 3 est à préciser \r\n' });
    expect(afterLucie.circuits[0]!.reviewers[0]).toMatchObject({ verdict: 'favorable_with_reserves', reason: 'Le chapitre 3 est à préciser', inscribed: false, source: null, givenByName: 'Lucie', changeCause: null, canGive: false, canChange: true });

    await w.as(w.marc);
    await w.app.call('docReview.giveVisa', { reviewerId: rMarc!.id, verdict: 'favorable' });

    await w.as(w.paul);
    const inscribed = await w.app.call('docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'unfavorable', reason: 'Clause 4 refusée', source: ' courriel du 3 mars ' });
    expect(inscribed.circuits[0]!.reviewers[2]).toMatchObject({ verdict: 'unfavorable', reason: 'Clause 4 refusée', inscribed: true, source: 'courriel du 3 mars', givenByName: 'Paul', canChange: true });
    const closed = await w.app.call('docReview.close', { circuitId: circuit.id });
    expect(closed.circuits[0]).toMatchObject({ state: 'closed', endedByName: 'Paul', rev: 2 });
    expect(closed.circuits[0]!.reviewers.every((r) => !r.canGive && !r.canInscribe && !r.canChange)).toBe(true);

    const events = reviewEvents(w.app);
    expect(events.map((e) => [e.action, e.actor_name])).toEqual([
      ['docReview.opened', 'Paul'],
      ['docReview.visaGiven', 'Lucie'],
      ['docReview.visaGiven', 'Marc'],
      ['docReview.visaInscribed', 'Paul'],
      ['docReview.closed', 'Paul'],
    ]);
    // Chaque événement est rattaché à l'élément document (jamais au circuit) et au projet.
    expect(new Set(events.map((e) => e.entity_id))).toEqual(new Set([w.doc.item.id]));
    expect(new Set(events.map((e) => e.project_id))).toEqual(new Set([w.project.id]));
    expect(events.map((e) => e.actor_id)).toEqual([w.paul.id, w.lucie.id, w.marc.id, w.paul.id, w.paul.id]);
    // Forme fixée des données.
    expect(events[0]!.data).toEqual({
      ref: w.doc.item.ref,
      title: 'Cahier des charges',
      summary: 'Circuit de visa ouvert sur la version 1 : 3 relecteurs, visas souhaités pour le 12/03/2027',
      circuitId: circuit.id,
      version: 1,
      dueOn: '2027-03-12',
      reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }, { accountId: w.marc.id, name: 'Marc' }, { accountId: null, name: 'Maître Durand' }],
    });
    expect(events[1]!.data).toEqual({ ref: w.doc.item.ref, title: 'Cahier des charges', summary: 'Visa posé (version 1) : Favorable avec réserves — motif : Le chapitre 3 est à préciser', circuitId: circuit.id, version: 1, reviewer: { accountId: w.lucie.id, name: 'Lucie' }, verdict: 'favorable_with_reserves', reason: 'Le chapitre 3 est à préciser', inscribed: false });
    expect(events[2]!.data).toEqual({ ref: w.doc.item.ref, title: 'Cahier des charges', summary: 'Visa posé (version 1) : Favorable', circuitId: circuit.id, version: 1, reviewer: { accountId: w.marc.id, name: 'Marc' }, verdict: 'favorable', inscribed: false });
    expect(events[3]!.data).toEqual({ ref: w.doc.item.ref, title: 'Cahier des charges', summary: 'Visa reçu de Maître Durand inscrit (version 1) : Défavorable — motif : Clause 4 refusée — source : courriel du 3 mars', circuitId: circuit.id, version: 1, reviewer: { accountId: null, name: 'Maître Durand' }, verdict: 'unfavorable', reason: 'Clause 4 refusée', inscribed: true, source: 'courriel du 3 mars' });
    expect(events[4]!.data).toEqual({ ref: w.doc.item.ref, title: 'Cahier des charges', summary: 'Circuit de visa clos (version 1)', circuitId: circuit.id, version: 1 });
    // Aucun identifiant d'un autre élément du projet dans les données d'un événement de visa.
    const others = q<{ id: string }>(w.app, 'SELECT id FROM items WHERE id <> ?', w.doc.item.id).map((r) => r.id);
    expect(others.length).toBeGreaterThanOrEqual(2);
    const all = JSON.stringify(events.map((e) => e.data));
    for (const id of others) expect(all).not.toContain(id);
  });

  it('seul le compte nommé pose son visa : un autre compte, l’ouvreur compris, est refusé ; rien n’est écrit', async () => {
    const w = await team();
    const circuit = await w.open();
    const [rLucie, , rDurand] = circuit.reviewers;
    // L'ouvreur (Paul) ne pose pas le visa de Lucie, et ne l'inscrit pas non plus : elle a un compte.
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: rLucie!.id, verdict: 'favorable', source: 'elle me l’a dit' }))).toMatchObject({ code: 'FORBIDDEN' });
    // Marc (autre relecteur, écriture des documents) ne pose pas le visa de Lucie, n'inscrit pas celui d'un relecteur sans compte.
    await w.as(w.marc);
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'favorable', source: 'courriel' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: rDurand!.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(q(w.app, 'SELECT id FROM doc_review_reviewers WHERE verdict IS NOT NULL')).toEqual([]);
    expect(reviewEvents(w.app).map((e) => e.action)).toEqual(['docReview.opened']);
  });

  it('le nom n’est qu’un libellé : un compte renommé « Lucie » ne pose pas le visa demandé au compte de Lucie', async () => {
    const w = await team();
    const circuit = await w.open([{ accountId: w.lucie.id, name: 'Lucie' }]);
    const lucieRow = (await w.app.call('access.status')).selectableAccounts.find((a) => a.id === w.lucie.id)!;
    expect(lucieRow.name).toBe('Lucie');
    // Les deux comptes échangent leurs noms dans la base (comme après des renommages) : la garde suit l'identifiant.
    w.app.requireSession().db.run(`UPDATE access_accounts SET name = CASE id WHEN ? THEN 'Marc' WHEN ? THEN 'Lucie' ELSE name END`, w.lucie.id, w.marc.id);
    await w.as(w.marc);
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.lucie);
    expect((await w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' })).circuits[0]!.reviewers[0]!.verdict).toBe('favorable');
  });

  it('motif obligatoire pour une réserve et pour un refus ; bornes des textes', async () => {
    const w = await team();
    const circuit = await w.open();
    await w.as(w.lucie);
    const id = circuit.reviewers[0]!.id;
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: id, verdict: 'unfavorable' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: id, verdict: 'unfavorable', reason: '   ' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: id, verdict: 'favorable_with_reserves' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'a'.repeat(2001) }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: id, verdict: 'derogation' as never, reason: 'x' }))).toMatchObject({ code: 'VALIDATION' });
    expect(q(w.app, 'SELECT id FROM doc_review_reviewers WHERE verdict IS NOT NULL')).toEqual([]);
    await w.as(w.paul);
    const durand = circuit.reviewers[2]!.id;
    expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: durand, verdict: 'favorable', source: '  ' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: durand, verdict: 'favorable', source: 'a'.repeat(201) }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: durand, verdict: 'unfavorable', source: 'courriel' }))).toMatchObject({ code: 'VALIDATION' });
    expect(reviewEvents(w.app)).toHaveLength(1);
  });

  it('ouverture : version inexistante, élément sans le trait document, document d’un autre projet, relecteurs fautifs, second circuit', async () => {
    const w = await team();
    const reviewers = [{ accountId: w.lucie.id, name: 'Lucie' }];
    const open = (over: Record<string, unknown>) => w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers, ...over } as never);
    expect(await failure(open({ version: 2 }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(open({ versionId: w.other.versions[0]!.id }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(open({ documentId: w.action.id }))).toMatchObject({ code: 'VALIDATION', message: 'Cet élément n’est pas un document géré.' });
    expect(await failure(open({ dueOn: '2027-02-30' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(open({ reviewers: [] }))).toMatchObject({ code: 'VALIDATION' });
    // Homonyme (R2-1) : « sans compte » du nom d'un compte actif.
    const homonym = await failure(open({ reviewers: [{ accountId: null, name: 'Lucie' }] }));
    expect(homonym).toMatchObject({ code: 'VALIDATION' });
    expect(homonym.message).toContain('choisissez ce compte');
    // Libellé qui ne dit pas le nom du compte, compte inconnu.
    expect(await failure(open({ reviewers: [{ accountId: w.lucie.id, name: 'Marc' }] }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(open({ reviewers: [{ accountId: 'compte-inconnu', name: 'Lucie' }] }))).toMatchObject({ code: 'VALIDATION' });
    expect(q(w.app, 'SELECT id FROM doc_review_circuits')).toEqual([]);
    expect(reviewEvents(w.app)).toEqual([]);

    await w.open(reviewers);
    expect(await failure(open({}))).toMatchObject({ code: 'VALIDATION' });
    expect(q(w.app, 'SELECT id FROM doc_review_circuits')).toHaveLength(1);
  });

  it('un compte créé après l’ouverture sous le nom d’un relecteur sans compte : son visa ne s’inscrit plus par un autre', async () => {
    const w = await team();
    const circuit = await w.open([{ accountId: null, name: 'Nadia' }]);
    await w.app.call('access.createAccount', { name: 'Nadia' });
    const refused = await failure(w.app.call('docReview.inscribeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable', source: 'courriel' }));
    expect(refused).toMatchObject({ code: 'VALIDATION' });
    expect(refused.message).toContain('choisissez ce compte');
    expect(q(w.app, 'SELECT id FROM doc_review_reviewers WHERE verdict IS NOT NULL')).toEqual([]);
  });
});

describe('changer son visa (D-274) : tant que le circuit est ouvert, avec la cause, tout gardé dans l’historique', () => {
  it('ancien visa, nouveau visa, cause, auteur et date dans l’événement ; l’encart garde la cause du dernier changement', async () => {
    const w = await team();
    const circuit = await w.open();
    const id = circuit.reviewers[0]!.id;
    await w.as(w.lucie);
    await w.app.call('docReview.giveVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'Budget absent' });
    const changed = await w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'favorable', cause: ' Le budget a été ajouté en annexe ' });
    expect(changed.circuits[0]!.reviewers[0]).toMatchObject({ verdict: 'favorable', reason: null, changeCause: 'Le budget a été ajouté en annexe', givenByName: 'Lucie', inscribed: false });
    const again = await w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'favorable_with_reserves', reason: 'Annexe à dater', cause: 'Relecture de l’annexe' });
    expect(again.circuits[0]!.reviewers[0]).toMatchObject({ verdict: 'favorable_with_reserves', reason: 'Annexe à dater', changeCause: 'Relecture de l’annexe' });

    const events = reviewEvents(w.app).filter((e) => e.action === 'docReview.visaChanged');
    expect(events).toHaveLength(2);
    expect(events[0]!.data).toEqual({
      ref: w.doc.item.ref,
      title: 'Cahier des charges',
      summary: 'Visa changé (version 1) : Défavorable → Favorable — cause : Le budget a été ajouté en annexe',
      circuitId: circuit.id,
      version: 1,
      reviewer: { accountId: w.lucie.id, name: 'Lucie' },
      verdict: 'favorable',
      inscribed: false,
      before: { verdict: 'unfavorable', reason: 'Budget absent' },
      cause: 'Le budget a été ajouté en annexe',
    });
    expect(events[1]!.data).toMatchObject({ verdict: 'favorable_with_reserves', reason: 'Annexe à dater', before: { verdict: 'favorable' }, cause: 'Relecture de l’annexe' });
    expect(events[1]!.data.before).toEqual({ verdict: 'favorable' });
    expect(events.map((e) => [e.actor_id, e.actor_name])).toEqual([[w.lucie.id, 'Lucie'], [w.lucie.id, 'Lucie']]);
    // Lu par l'API de l'historique (auteur et date de chaque changement), sur l'élément document.
    const history = await w.app.call('history.list', { entityId: w.doc.item.id, kinds: ['document_review'] });
    const changes = history.filter((e) => e.action === 'docReview.visaChanged');
    expect(changes).toHaveLength(2);
    for (const e of changes) {
      expect(e.actorName).toBe('Lucie');
      expect(e.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });

  it('sans cause : refusé ; par un autre compte : refusé ; sans rien changer : refusé', async () => {
    const w = await team();
    const circuit = await w.open();
    const id = circuit.reviewers[0]!.id;
    await w.as(w.lucie);
    await w.app.call('docReview.giveVisa', { reviewerId: id, verdict: 'favorable' });
    expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'Finalement non', cause: '   ' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'Finalement non' } as never))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'unfavorable', cause: 'Sans motif' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'favorable', cause: 'Rien de neuf' }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'x', cause: 'y', source: 'courriel' }))).toMatchObject({ code: 'VALIDATION' });
    for (const other of [w.marc, w.paul]) {
      await w.as(other);
      expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'À sa place', cause: 'Il le fallait' }))).toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(q(w.app, 'SELECT verdict, reason, change_cause FROM doc_review_reviewers WHERE id = ?', id)).toEqual([{ verdict: 'favorable', reason: null, change_cause: null }]);
    expect(reviewEvents(w.app).map((e) => e.action)).toEqual(['docReview.opened', 'docReview.visaGiven']);
  });

  it('visa reçu : changé par l’ouvreur qui l’avait inscrit seulement, source gardée ou redite', async () => {
    const w = await team();
    const circuit = await w.open();
    const id = circuit.reviewers[2]!.id;
    await w.app.call('docReview.inscribeVisa', { reviewerId: id, verdict: 'favorable', source: 'courriel du 3 mars' });
    await w.as(w.marc);
    expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'x', cause: 'y' }))).toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.paul);
    const kept = await w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'unfavorable', reason: 'Il est revenu sur son accord', cause: 'Second courriel' });
    expect(kept.circuits[0]!.reviewers[2]).toMatchObject({ verdict: 'unfavorable', inscribed: true, source: 'courriel du 3 mars', changeCause: 'Second courriel', givenByName: 'Paul' });
    const said = await w.app.call('docReview.changeVisa', { reviewerId: id, verdict: 'favorable', cause: 'Appel de ce matin', source: 'appel du 9 mars' });
    expect(said.circuits[0]!.reviewers[2]).toMatchObject({ verdict: 'favorable', inscribed: true, source: 'appel du 9 mars' });
    const last = reviewEvents(w.app).at(-1)!;
    expect(last.data).toMatchObject({ inscribed: true, source: 'appel du 9 mars', before: { verdict: 'unfavorable', reason: 'Il est revenu sur son accord' }, cause: 'Appel de ce matin', reviewer: { accountId: null, name: 'Maître Durand' } });
  });

  it('circuit clos ou retiré : ni visa, ni changement, ni visa reçu, ni seconde fin', async () => {
    for (const end of ['docReview.close', 'docReview.withdraw'] as const) {
      const w = await team();
      const circuit = await w.open();
      const [rLucie, rMarc, rDurand] = circuit.reviewers;
      await w.as(w.lucie);
      await w.app.call('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'favorable' });
      await w.as(w.paul);
      const ended = await w.app.call(end, { circuitId: circuit.id });
      expect(ended.circuits[0]!.state).toBe(end === 'docReview.close' ? 'closed' : 'withdrawn');
      const before = reviewEvents(w.app).length;
      expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'favorable', source: 'courriel' }))).toMatchObject({ code: 'IMMUTABLE' });
      expect(await failure(w.app.call('docReview.close', { circuitId: circuit.id }))).toMatchObject({ code: 'IMMUTABLE' });
      expect(await failure(w.app.call('docReview.withdraw', { circuitId: circuit.id }))).toMatchObject({ code: 'IMMUTABLE' });
      await w.as(w.lucie);
      expect(await failure(w.app.call('docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'unfavorable', reason: 'Trop tard', cause: 'Après la clôture' }))).toMatchObject({ code: 'IMMUTABLE' });
      await w.as(w.marc);
      expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: rMarc!.id, verdict: 'favorable' }))).toMatchObject({ code: 'IMMUTABLE' });
      expect(reviewEvents(w.app)).toHaveLength(before);
      expect(q(w.app, 'SELECT verdict FROM doc_review_reviewers ORDER BY position')).toEqual([{ verdict: 'favorable' }, { verdict: null }, { verdict: null }]);
      // Un circuit fini n'empêche pas d'en ouvrir un autre.
      await w.as(w.paul);
      expect((await w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }] })).circuits.map((c) => c.state)).toEqual(['open', end === 'docReview.close' ? 'closed' : 'withdrawn']);
      env.cleanup();
    }
  });
});

describe('aucune validation à la place d’une personne', () => {
  it('après le dernier visa et la clôture, l’état, la révision et les champs du document sont inchangés ; aucune ligne d’historique de l’élément', async () => {
    const w = await team();
    const before = await w.app.call('items.get', { id: w.doc.item.id });
    const itemEventsBefore = q(w.app, `SELECT seq FROM events WHERE entity_kind = 'item' AND entity_id = ?`, w.doc.item.id).length;
    const circuit = await w.open([{ accountId: w.lucie.id, name: 'Lucie' }, { accountId: w.marc.id, name: 'Marc' }]);
    await w.as(w.lucie);
    await w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.marc);
    await w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[1]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    await w.app.call('docReview.close', { circuitId: circuit.id });
    const after = await w.app.call('items.get', { id: w.doc.item.id });
    expect(after.state).toBe('brouillon');
    expect({ state: after.state, rev: after.rev, fields: after.fields, updatedAt: after.updatedAt, title: after.title }).toEqual({ state: before.state, rev: before.rev, fields: before.fields, updatedAt: before.updatedAt, title: before.title });
    expect(q(w.app, `SELECT seq FROM events WHERE entity_kind = 'item' AND entity_id = ?`, w.doc.item.id)).toHaveLength(itemEventsBefore);
    const detail = await w.app.call('documents.get', { documentId: w.doc.item.id });
    expect(detail.item.state).toBe('brouillon');
    // Le circuit ne bloque rien non plus : la transition reste un geste humain, par le workflow du type, visas défavorables ou non.
    const moved = await w.app.call('items.transition', { id: w.doc.item.id, rev: after.rev, to: 'a_valider' });
    expect(moved.state).toBe('a_valider');
  });

  it('balayage du module : aucun appel d’écriture d’élément, de transition ni d’un autre service ; un seul point écrit un visa', () => {
    const dir = join(__dirname, '../../src/backend/modules/docreviews');
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files.sort()).toEqual(['access.ts', 'index.ts', 'migrations.ts', 'service.ts']);
    const code = files.map((f) => readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('\n');
    // Aucune transition, aucune écriture d'élément, aucun appel d'API d'écriture d'un autre module.
    for (const forbidden of ['transition', 'items.update', 'items.create', '.items.update', 'setState', 'UPDATE items', 'INSERT INTO items', 'document_details', 'document_versions']) expect(code).not.toContain(forbidden);
    const calls = [...code.matchAll(/app\.call\(\s*'([^']+)'/g)].map((m) => m[1]);
    expect(calls).toEqual(['documents.get']);
    // Les seules tables écrites sont celles du circuit.
    const written = [...code.matchAll(/\b(?:INSERT INTO|UPDATE|DELETE FROM)\s+([a-z_]+)/g)].map((m) => m[1]);
    expect(new Set(written)).toEqual(new Set(['doc_review_circuits', 'doc_review_reviewers']));
    // Un visa (`verdict = ?`) n'est écrit qu'à un seul endroit, appelé par les trois gestes d'une personne et par eux seuls.
    expect(code.match(/SET verdict = \?/g)).toHaveLength(1);
    expect([...code.matchAll(/this\.write\(/g)]).toHaveLength(3);
    const noyau = readFileSync(join(__dirname, '../../src/core/doc-reviews/index.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(noyau).not.toMatch(/^import .*(backend|renderer)/m);
  });
});

describe('version', () => {
  it('une nouvelle version du document ne reprend pas les visas : le circuit reste sur sa version ; un nouveau circuit part sans visa', async () => {
    const w = await team();
    const circuit = await w.open([{ accountId: w.lucie.id, name: 'Lucie' }]);
    await w.as(w.lucie);
    await w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    const v2 = (await w.app.call('documents.importVersion', { documentId: w.doc.item.id, sourcePath: writeDocx(join(env.root, 'V2.docx'), noteBody(), 'Version 2') })).versions.find((v) => v.version === 2)!;
    const list = await w.app.call('docReview.list', { documentId: w.doc.item.id });
    expect(list.circuits).toHaveLength(1);
    expect(list.circuits[0]).toMatchObject({ version: 1, versionId: w.v1.id, state: 'open' });
    expect((await w.app.call('documents.get', { documentId: w.doc.item.id })).currentVersion).toBe(2);
    await w.app.call('docReview.close', { circuitId: circuit.id });
    const next = await w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: v2.id, version: 2, reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }] });
    expect(next.circuits.map((c) => [c.version, c.state, c.reviewers.map((r) => r.verdict)])).toEqual([[2, 'open', [null]], [1, 'closed', ['favorable']]]);
  });
});

describe('règle des fuites (D-267)', () => {
  const read = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
  const LIST: AccessPermission = { grant: { kind: 'capability', method: 'projects.list' }, scope: WS };

  async function withRole(permissions: (w: Awaited<ReturnType<typeof team>>) => AccessPermission[]) {
    const w = await team();
    const nina = await w.app.call('access.createAccount', { name: 'Nina' });
    const role = await w.app.call('access.createRole', { name: 'Rôle d’essai', permissions: permissions(w) });
    await w.app.call('access.assign', { accountId: nina.id, roleId: role.id, scope: WS });
    return { ...w, nina };
  }

  it('compte qui ne lit pas le document : aucun événement, aucun nom, aucun motif, aucun nombre ; la lecture des visas est refusée', async () => {
    const w = await withRole((x) => [read(x.other.item.id), LIST]);
    const circuit = await w.open([{ accountId: w.lucie.id, name: 'Lucie' }, { accountId: null, name: 'Maître Durand' }]);
    await w.as(w.lucie);
    await w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'unfavorable', reason: 'Motif très secret' });
    await w.app.call('docReview.changeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable', cause: 'Cause très secrète' });

    await w.as(w.nina);
    const before = denials(w.app);
    // Par l'élément non lu : liste vide, sans trace.
    expect(await w.app.call('history.list', { entityId: w.doc.item.id })).toEqual([]);
    expect(await w.app.call('history.list', { entityId: w.doc.item.id, kinds: ['document_review'] })).toEqual([]);
    expect(denials(w.app)).toBe(before);
    // Par l'élément qu'elle lit : rien du circuit de l'autre document.
    const mine = await w.app.call('history.list', { entityId: w.other.item.id });
    expect(mine.some((e) => e.entityKind === 'document_review')).toBe(false);
    // Tout ce que ce compte peut lire de l'historique, de quelque façon : jamais un mot du circuit.
    const everything: HistoryEvent[] = [];
    for (const params of [{}, { kinds: ['document_review'] }, { projectId: w.project.id }, { projectId: w.project.id, kinds: ['document_review'] }] as const) {
      try {
        everything.push(...(await w.app.call('history.list', params as never)));
      } catch {
        // Refus : rien n'est rendu.
      }
    }
    const text = JSON.stringify(everything);
    for (const secret of ['Motif très secret', 'Cause très secrète', 'Maître Durand', circuit.id, 'docReview.']) expect(text).not.toContain(secret);
    expect(everything.some((e) => e.entityKind === 'document_review')).toBe(false);
    // La lecture et les écritures du circuit lui sont refusées, sans rien révéler.
    const refused = await failure(w.app.call('docReview.list', { documentId: w.doc.item.id }));
    expect(refused.code).toBe('FORBIDDEN');
    expect(JSON.stringify(refused)).not.toContain('Durand');
    expect(JSON.stringify(refused)).not.toContain('Cahier');
    for (const call of [
      w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' }),
      w.app.call('docReview.close', { circuitId: circuit.id }),
      w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers: [{ accountId: null, name: 'X' }] }),
    ]) {
      const e = await failure(call);
      expect(e.code).toBe('FORBIDDEN');
      expect(JSON.stringify(e)).not.toContain('Cahier');
      expect(JSON.stringify(e)).not.toContain('Durand');
    }
    expect(q(w.app, 'SELECT state FROM doc_review_circuits')).toEqual([{ state: 'open' }]);
  });

  it('compte qui ne lit que ce document : il reçoit la demande par l’historique de l’élément', async () => {
    const w = await withRole((x) => [read(x.doc.item.id), LIST]);
    const circuit = await w.open([{ accountId: w.nina.id, name: 'Nina' }, { accountId: w.lucie.id, name: 'Lucie' }]);
    await w.as(w.nina);
    const before = denials(w.app);
    const events = await w.app.call('history.list', { entityId: w.doc.item.id, kinds: ['document_review'] });
    expect(denials(w.app)).toBe(before);
    expect(events.map((e) => e.action)).toEqual(['docReview.opened']);
    expect(events[0]!.entityId).toBe(w.doc.item.id);
    expect(events[0]!.data).toMatchObject({ circuitId: circuit.id, version: 1, reviewers: [{ accountId: w.nina.id, name: 'Nina' }, { accountId: w.lucie.id, name: 'Lucie' }] });
    // Elle lit l'encart ; elle n'a pas l'écriture des documents : elle ne vise pas (limite dite, renvoyée à « Équipe et droits »).
    const list = await w.app.call('docReview.list', { documentId: w.doc.item.id });
    expect(list.circuits[0]!.reviewers[0]).toMatchObject({ name: 'Nina', canGive: true });
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(q(w.app, 'SELECT id FROM doc_review_reviewers WHERE verdict IS NOT NULL')).toEqual([]);
  });

  it('aucun avertissement tiré des droits d’un autre : nommer un relecteur qui ne lit pas le document rend la même réponse', async () => {
    const w = await withRole((x) => [read(x.other.item.id), LIST]);
    // Nina ne lit pas le document ; Lucie le lit et l'écrit. Les deux ouvertures rendent la même forme, sans aucun mot sur les droits.
    const blind = await w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers: [{ accountId: w.nina.id, name: 'Nina' }] });
    await w.app.call('docReview.withdraw', { circuitId: blind.circuits[0]!.id });
    const seeing = await w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }] });
    const shape = (c: (typeof blind.circuits)[number]) => ({ keys: Object.keys(c).sort(), reviewerKeys: Object.keys(c.reviewers[0]!).sort(), flags: [c.reviewers[0]!.canGive, c.reviewers[0]!.canInscribe, c.reviewers[0]!.canChange] });
    expect(shape(blind.circuits[0]!)).toEqual(shape(seeing.circuits[0]!));
    expect(Object.keys(blind).sort()).toEqual(['circuits', 'documentId', 'team']);
    expect(JSON.stringify(blind)).not.toMatch(/droit|lit pas|accès|permission|warning|avertissement/i);
    const opened = reviewEvents(w.app).filter((e) => e.action === 'docReview.opened');
    expect(Object.keys(opened[0]!.data).sort()).toEqual(Object.keys(opened[1]!.data).sort());
  });

  it('élément lu sans le groupe `documents` (R2-2) : visas non lus, écritures refusées, rien de plus par l’historique que l’élément lu', async () => {
    const itemsRead = (objectId: string): AccessPermission => ({ grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'object', objectId } });
    const historyRead = (objectId: string): AccessPermission => ({ grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'object', objectId } });
    const w = await withRole((x) => [itemsRead(x.doc.item.id), historyRead(x.doc.item.id), LIST]);
    const circuit = await w.open([{ accountId: w.nina.id, name: 'Nina' }]);
    await w.as(w.nina);
    // Elle lit l'élément par le groupe des objets…
    expect((await w.app.call('items.get', { id: w.doc.item.id })).title).toBe('Cahier des charges');
    // … mais ni `documents.get` ni `docReview.list` : l'aperçu des droits le dit sans refus inscrit (l'encart s'abstient).
    const before = denials(w.app);
    const perms = await w.app.call('access.myPermissions', { projectId: w.project.id });
    const decision = (m: string) => perms.capabilities.find((c) => c.method === m)?.decision;
    expect(decision('docReview.list')).not.toBe('always');
    expect(decision('docReview.list')).not.toBe('granted');
    expect(denials(w.app)).toBe(before);
    expect(await failure(w.app.call('docReview.list', { documentId: w.doc.item.id }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('documents.get', { documentId: w.doc.item.id }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('docReview.withdraw', { circuitId: circuit.id }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(q(w.app, 'SELECT state FROM doc_review_circuits')).toEqual([{ state: 'open' }]);
    // Constat (sonde) : l'historique de l'élément qu'elle lit lui rend les événements de visa de CET élément (le filtre décide
    // par la lecture de l'élément) ; ils ne citent aucun autre élément.
    const events = await w.app.call('history.list', { entityId: w.doc.item.id });
    const reviews = events.filter((e) => e.entityKind === 'document_review');
    expect(reviews.map((e) => [e.action, e.entityId])).toEqual([['docReview.opened', w.doc.item.id]]);
    expect(JSON.stringify(reviews)).not.toContain(w.other.item.id);
    expect(JSON.stringify(reviews)).not.toContain('Annexe technique');
  });
});

describe('poste seul (R2-4)', () => {
  it('aucun compte : tout relecteur est sans compte, tout visa est un visa reçu inscrit sous le profil du poste, avec sa source', async () => {
    const w = await base();
    const profile = await w.app.call('profile.get');
    const reviewers = [{ accountId: null, name: 'Lucie' }, { accountId: null, name: profile.name }];
    // Un relecteur « avec compte » n'existe pas hors équipe.
    expect(await failure(w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers: [{ accountId: profile.id, name: profile.name }] }))).toMatchObject({ code: 'VALIDATION' });
    const list = await w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers });
    expect(list.team).toBe(false);
    const circuit = list.circuits[0]!;
    expect(circuit.openedByName).toBe(profile.name);
    expect(circuit.reviewers.map((r) => [r.name, r.accountId, r.canGive, r.canInscribe])).toEqual([['Lucie', null, false, true], [profile.name, null, false, true]]);
    // Même le relecteur qui porte le nom du profil ne « pose » pas : le logiciel ne peut pas prouver qui est devant le poste.
    for (const r of circuit.reviewers) expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: r.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' } as never))).toMatchObject({ code: 'VALIDATION' });
    const done = await w.app.call('docReview.inscribeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Dater l’annexe', source: 'papier signé le 2 mars' });
    expect(done.circuits[0]!.reviewers[0]).toMatchObject({ verdict: 'favorable_with_reserves', inscribed: true, source: 'papier signé le 2 mars', givenByName: profile.name, canChange: true });
    const events = reviewEvents(w.app);
    expect(events.map((e) => [e.action, e.actor_id])).toEqual([['docReview.opened', profile.id], ['docReview.visaInscribed', profile.id]]);
    expect(events[1]!.data).toMatchObject({ inscribed: true, source: 'papier signé le 2 mars', reviewer: { accountId: null, name: 'Lucie' } });
    expect((await w.app.call('items.get', { id: w.doc.item.id })).state).toBe('brouillon');
  });
});
