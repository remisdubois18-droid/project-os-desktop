/**
 * EQUIPE-DROITS, S2c-3 (UC-08, UC-36 ; D-275, D-276) — les seize écritures « entité » de S2b, prouvées sur les API
 * réelles, selon la preuve inscrite dans `PROFILE_ENTITY_METHODS` (`src/core/access/profiles.ts`). Aucun code produit
 * n'est changé : si un service change, un essai d'ici tombe et le classement est relu.
 *
 * Méthode d'essai : la méthode documentaire d'essai (`action`, `decision`, `reunion`, `note`) plus un type à deux
 * traits, `seance` (« réunion » et « document », rangé en Réunions).
 *
 * 1. `module-rubric` (huit méthodes de réunion) : la cible juste passe ; la même cible rattachée à une action est
 *    refusée par le service, « Cet élément n’est pas une réunion. ». L'API ne permet pas de créer ce cas : la ligne
 *    (`meeting_agenda`, `meeting_participants`, `meeting_attachments`, `meeting_proposals`) est créée par l'API sur
 *    une réunion, puis **rattachée en base** à une action (`requireSession().db`).
 * 2. `trait-rubrics` (`documents.generate` sans `documentId`) : l'élément créé est du type du modèle, qui porte le
 *    trait « document » ; un modèle d'un type sans ce trait est refusé (à l'import par l'API, et à la génération pour
 *    un modèle dont le type a été changé en base).
 * 3. `all-elements` (sept méthodes) : pas de refus à prouver ; l'état réel qui justifie le classement est figé
 *    (le service agit sur un élément d'un type rangé ailleurs qu'en Documents sans relire le type ;
 *    `meetings.restoreAttachmentFile` ne passe pas par `context()` et n'écrit rien en base).
 * 4. Preuve en produit (réserve B1 du moment C de S2b) : un rôle d'avant porte les permissions rendues par
 *    `compileProfile` pour les types de la méthode d'Alpha, attribué à Paul sur Alpha.
 */
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type { BackendApp } from '../../src/backend/app/backend-app';
import { compileProfile, PROFILE_ENTITY_METHODS, profileRubricOfTraits } from '../../src/core/access';
import type { AccessPermission, AccessProfile } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const METHOD_KEY = 'test.droits';
const NOT_A_MEETING = 'Cet élément n’est pas une réunion.';

/** Méthode d'Alpha : `action`, `decision`, `reunion`, `note` (document), `seance` (réunion **et** document). */
function method(): MethodDefinition {
  const def = noteMethod();
  def.key = METHOD_KEY;
  def.name = 'Méthode d’essai des droits simples (S2c-3)';
  def.objectTypes.push({ key: 'seance', label: 'Séance', pluralLabel: 'Séances', refPrefix: 'SE', traits: ['meeting', 'document'], workflow: 'note', fields: [{ key: 'redacteur', label: 'Rédacteur', type: 'person' }] });
  return def;
}
const TYPES = method().objectTypes.map((t) => ({ key: t.key, traits: t.traits }));

const profile = (cells: AccessProfile['cells']): AccessProfile => ({ format: 'project-os/access-profile', version: 1, cells });

type Failure = { code: string; message: string };
async function failure(p: Promise<unknown>): Promise<Failure> {
  try {
    await p;
  } catch (e) {
    return { code: (e as Failure).code, message: (e as Failure).message };
  }
  throw new Error('L’appel aurait dû être refusé.');
}

const db = (app: BackendApp) => app.requireSession().db;
const count = (app: BackendApp, table: string) => Number(db(app).get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n);
/** Tout ce qui est écrit en base par une écriture de service laisse un événement ou une opération. */
const traces = (app: BackendApp) => ({ events: count(app, 'events'), agenda: count(app, 'meeting_agenda'), participants: count(app, 'meeting_participants'), attachments: count(app, 'meeting_attachments') });

async function world() {
  env = testEnv();
  const app = env.makeApp({ defaultUserName: 'Nadia' });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: method() });
  const alpha = await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: METHOD_KEY });
  const meeting = await app.call('items.create', { projectId: alpha.id, typeKey: 'reunion', title: 'Comité de suivi', fields: { date_reunion: '2027-03-01' } });
  const task = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Préparer le comité' });
  const file = (name: string) => {
    const path = join(env.root, name);
    writeFileSync(path, `contenu de ${name}`);
    return path;
  };
  /** Un point, un participant, une pièce jointe, deux propositions : créés par l'API sur la réunion. */
  const parts = async (tag: string) => {
    const point = await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: `Point ${tag}` });
    const second = await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: `Suite ${tag}` });
    const participant = await app.call('meetings.addParticipant', { meetingId: meeting.id, name: `Invité ${tag}` });
    const attachment = await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: file(`piece-${tag}.txt`) });
    const toAccept = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: `Action à accepter ${tag}` });
    const toReject = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: `Action à rejeter ${tag}` });
    return { point, second, participant, attachment, toAccept: toAccept.proposal.id, toReject: toReject.proposal.id };
  };
  /** Rattache en base les lignes d'un jeu à un autre élément (cas que l'API ne permet pas de créer). */
  const reattach = (p: Awaited<ReturnType<typeof parts>>, itemId: string) => {
    for (const id of [p.point.id, p.second.id]) db(app).run('UPDATE meeting_agenda SET meeting_id = ? WHERE id = ?', itemId, id);
    db(app).run('UPDATE meeting_participants SET meeting_id = ? WHERE id = ?', itemId, p.participant.id);
    // Le chemin déclaré suit le rattachement : sinon `removeAttachment` refuserait avant `context()` (dossier de la réunion).
    db(app).run('UPDATE meeting_attachments SET meeting_id = ?, relative_path = ? WHERE id = ?', itemId, `files/meetings/${itemId}/${p.attachment.id}-${p.attachment.fileName}`, p.attachment.id);
    for (const id of [p.toAccept, p.toReject]) db(app).run('UPDATE meeting_proposals SET meeting_id = ? WHERE proposal_id = ?', itemId, id);
  };
  return { app, alpha, meeting, task, parts, reattach, file };
}

/** Les huit appels « module-rubric », sur un jeu de lignes. */
function eightCalls(app: BackendApp, p: Awaited<ReturnType<Awaited<ReturnType<typeof world>>['parts']>>): [string, () => Promise<unknown>][] {
  return [
    ['meetings.updateAgendaPoint', () => app.call('meetings.updateAgendaPoint', { id: p.point.id, notes: 'Notes du point' })],
    ['meetings.moveAgendaPoint', () => app.call('meetings.moveAgendaPoint', { id: p.second.id, direction: 'up' })],
    ['meetings.removeAgendaPoint', () => app.call('meetings.removeAgendaPoint', { id: p.second.id })],
    ['meetings.updateParticipant', () => app.call('meetings.updateParticipant', { id: p.participant.id, attendance: 'present' })],
    ['meetings.removeParticipant', () => app.call('meetings.removeParticipant', { id: p.participant.id })],
    ['meetings.removeAttachment', () => app.call('meetings.removeAttachment', { id: p.attachment.id })],
    ['meetings.acceptProposal', () => app.call('meetings.acceptProposal', { id: p.toAccept })],
    ['meetings.rejectProposal', () => app.call('meetings.rejectProposal', { id: p.toReject, reason: 'Hors sujet' })],
  ];
}

const methodsOf = (proof: string) => Object.entries(PROFILE_ENTITY_METHODS).filter(([, v]) => v === proof).map(([m]) => m).sort();

describe('S2c-3, `module-rubric` : les huit méthodes de réunion refusent un élément qui n’est pas une réunion', () => {
  it('cible juste : les huit passent ; même cible rattachée à une action : « Cet élément n’est pas une réunion. », rien n’est écrit', async () => {
    const w = await world();
    const { app } = w;

    // Cible juste (lignes d'une réunion) : chaque méthode passe et écrit.
    const good = await w.parts('A');
    const goodCalls = eightCalls(app, good);
    const methodsInOrder = goodCalls.map(([m]) => m);
    expect(goodCalls.map(([m]) => m).sort()).toEqual(methodsOf('module-rubric'));
    for (const [name, call] of goodCalls) {
      const before = count(app, 'events');
      await call();
      expect(count(app, 'events'), name).toBeGreaterThan(before);
    }
    const detail = await app.call('meetings.get', { meetingId: w.meeting.id });
    expect(detail.agenda.map((a) => [a.title, a.notes])).toEqual([['Point A', 'Notes du point']]);
    expect(detail.participants).toEqual([]);
    expect(detail.attachments).toEqual([]);
    expect(detail.proposals.map((x) => x.proposal.status).sort()).toEqual(['accepted', 'rejected']);

    // Même jeu, rattaché en base à une action : le type « Action » ne porte pas le trait « réunion ».
    const bad = await w.parts('B');
    w.reattach(bad, w.task.id);
    const frozen = traces(app);
    const proposalsBefore = db(app).all<{ id: string; status: string }>('SELECT id, status FROM proposals ORDER BY id');
    const taskBefore = await app.call('items.get', { id: w.task.id });
    // Les huit réponses sont relevées avant d'être comparées : un service qui cesse de refuser est nommé.
    const answers: string[] = [];
    for (const [name, call] of eightCalls(app, bad)) {
      const e = await call().then(() => ({ code: 'ACCEPTÉ', message: '' }), (x: Failure) => x);
      answers.push(`${name} : ${e.code} ${e.message}`.trim());
    }
    expect(answers).toEqual(methodsInOrder.map((m) => `${m} : VALIDATION ${NOT_A_MEETING}`));
    expect(traces(app)).toEqual(frozen);
    expect(db(app).all('SELECT id, status FROM proposals ORDER BY id')).toEqual(proposalsBefore);
    expect(await app.call('items.get', { id: w.task.id })).toEqual(taskBefore);
  });

  it('un type à deux traits (« réunion » et « document ») est une réunion pour le service, et il est rangé en Réunions', async () => {
    const w = await world();
    const { app } = w;
    expect(profileRubricOfTraits(['meeting', 'document'])).toBe('reunions');
    const seance = await app.call('items.create', { projectId: w.alpha.id, typeKey: 'seance', title: 'Séance du dossier' });
    const p = await w.parts('C');
    w.reattach(p, seance.id);
    // `meetings.get` crée les compléments de la séance (comme à l'ouverture de son écran).
    await app.call('meetings.get', { meetingId: seance.id });
    for (const [name, call] of eightCalls(app, p)) {
      const before = count(app, 'events');
      await call();
      expect(count(app, 'events'), name).toBeGreaterThan(before);
    }
  });
});

describe('S2c-3, `trait-rubrics` : `documents.generate` sans document ne crée qu’un élément d’un type « document »', () => {
  it('l’élément créé est du type du modèle, qui porte le trait ; un modèle d’un type sans ce trait est refusé', async () => {
    const w = await world();
    const { app } = w;
    expect(methodsOf('trait-rubrics')).toEqual(['documents.generate']);
    const template = async (name: string, typeKey: string) => {
      const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name, methodKey: METHOD_KEY, typeKey });
      await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
      await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
      return t;
    };
    const traitsOf = (typeKey: string) => TYPES.find((t) => t.key === typeKey)!.traits;

    // Type rangé en Documents, puis type à deux traits (rangé en Réunions : d'où « la rubrique de chaque type qui porte le trait »).
    const note = await template('Note', 'note');
    const g1 = await app.call('documents.generate', { projectId: w.alpha.id, templateId: note.id, title: 'Note de cadrage' });
    expect(g1.document.item.typeKey).toBe('note');
    expect(traitsOf(g1.document.item.typeKey)).toContain('document');
    const seance = await template('Séance', 'seance');
    const g2 = await app.call('documents.generate', { projectId: w.alpha.id, templateId: seance.id, title: 'Dossier de séance' });
    expect(g2.document.item.typeKey).toBe('seance');
    expect(traitsOf(g2.document.item.typeKey)).toContain('document');
    expect(profileRubricOfTraits(traitsOf('seance'))).toBe('reunions');

    // Par l'API : un modèle ne s'associe pas à un type sans le trait.
    const refusedImport = await failure(app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Action', methodKey: METHOD_KEY, typeKey: 'action' }));
    expect(refusedImport).toEqual({ code: 'VALIDATION', message: 'Le type « Action » n’est pas un type de document (usage « document »).' });

    // En base (cas que l'API ne permet pas de créer) : le type du modèle publié devient « action » ; la génération est refusée, rien n'est créé.
    db(app).run('UPDATE document_templates SET type_key = ? WHERE id = ?', 'action', note.id);
    const itemsBefore = count(app, 'items');
    const refused = await failure(app.call('documents.generate', { projectId: w.alpha.id, templateId: note.id, title: 'Faux document' }));
    expect(refused).toEqual({ code: 'VALIDATION', message: 'Le type « Action » n’est pas un type de document (usage « document »).' });
    expect(count(app, 'items')).toBe(itemsBefore);
  });
});

describe('S2c-3, `all-elements` : état réel qui justifie le classement (aucun refus à prouver)', () => {
  it('les sept méthodes', () => {
    expect(methodsOf('all-elements')).toEqual(['docReview.changeVisa', 'docReview.close', 'docReview.giveVisa', 'docReview.inscribeVisa', 'docReview.withdraw', 'documents.syncExternal', 'meetings.restoreAttachmentFile']);
  });

  it('`meetings.restoreAttachmentFile` ne passe pas par `context()` (pièce rattachée à une action : fichier rétabli) et n’écrit rien en base', async () => {
    const w = await world();
    const { app } = w;
    const p = await w.parts('D');
    // Sur une réunion : le fichier manquant est reposé, sans événement ni ligne changée.
    unlinkSync(p.attachment.absolutePath);
    const rowBefore = db(app).get('SELECT * FROM meeting_attachments WHERE id = ?', p.attachment.id);
    const before = { ...traces(app), meetingRev: (await app.call('items.get', { id: w.meeting.id })).rev };
    const restored = await app.call('meetings.restoreAttachmentFile', { id: p.attachment.id });
    expect(restored.file.state).toBe('available');
    expect(existsSync(p.attachment.absolutePath)).toBe(true);
    expect({ ...traces(app), meetingRev: (await app.call('items.get', { id: w.meeting.id })).rev }).toEqual(before);
    expect(db(app).get('SELECT * FROM meeting_attachments WHERE id = ?', p.attachment.id)).toEqual(rowBefore);

    // Rattachée en base à une action : le service ne relit pas le type (pas de « Cet élément n’est pas une réunion. »).
    // Si ce service se met à refuser, cet essai tombe et le classement `all-elements` est relu.
    w.reattach(p, w.task.id);
    const frozen = traces(app);
    const onTask = await app.call('meetings.restoreAttachmentFile', { id: p.attachment.id });
    expect(onTask.meetingId).toBe(w.task.id);
    expect(onTask.file.state).toBe('available');
    expect(onTask.relativePath).toBe(`files/meetings/${w.task.id}/${p.attachment.id}-${p.attachment.fileName}`);
    expect(existsSync(onTask.absolutePath)).toBe(true);
    expect(traces(app)).toEqual(frozen);
  });

  it('`docReview.*` (cinq) et `documents.syncExternal` agissent sur un document d’un type rangé en Réunions, sans relire le type', async () => {
    const w = await world();
    const { app } = w;
    const nadia = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Document d'un type à deux traits : `documents.importFile` l'accepte (trait « document »), sa rubrique est Réunions.
    const doc = await app.call('documents.importFile', { projectId: w.alpha.id, typeKey: 'seance', sourcePath: writeDocx(join(env.root, 'Seance.docx')), title: 'Dossier de séance' });
    expect(profileRubricOfTraits(TYPES.find((t) => t.key === doc.item.typeKey)!.traits)).toBe('reunions');
    const v1 = doc.versions[0]!;
    const open = async () => (await app.call('docReview.open', { documentId: doc.item.id, versionId: v1.id, version: 1, reviewers: [{ accountId: nadia.id, name: 'Nadia' }, { accountId: null, name: 'Maître Durand' }] })).circuits[0]!;

    const first = await open();
    const [rNadia, rDurand] = first.reviewers;
    let list = await app.call('docReview.giveVisa', { reviewerId: rNadia!.id, verdict: 'favorable' });
    expect(list.circuits[0]!.reviewers[0]!.verdict).toBe('favorable');
    list = await app.call('docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'favorable', source: 'courriel du 3 mars' });
    expect(list.circuits[0]!.reviewers[1]).toMatchObject({ verdict: 'favorable', inscribed: true });
    list = await app.call('docReview.changeVisa', { reviewerId: rNadia!.id, verdict: 'unfavorable', reason: 'Chapitre 2 à revoir', cause: 'Relecture complète' });
    expect(list.circuits[0]!.reviewers[0]!.verdict).toBe('unfavorable');
    list = await app.call('docReview.close', { circuitId: first.id });
    expect(list.circuits.find((c) => c.id === first.id)!.state).toBe('closed');
    const second = await open();
    list = await app.call('docReview.withdraw', { circuitId: second.id });
    expect(list.circuits.find((c) => c.id === second.id)!.state).toBe('withdrawn');

    // Relevé direct d'un document géré de ce type : accepté, une version « hors application » est enregistrée.
    const working = (await app.call('documents.pathToOpen', { documentId: doc.item.id })).path;
    writeFileSync(working, 'texte modifié hors de l’application, assez long pour changer la taille et l’empreinte');
    const recorded = await app.call('documents.syncExternal', { documentId: doc.item.id });
    expect(recorded.map((r) => r.documentId)).toEqual([doc.item.id]);
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions.length).toBe(2);
  });
});

describe('S2c-3, preuve en produit : permissions rendues par `compileProfile`, portées par un rôle d’avant (réserve B1)', () => {
  /** Rôle d'avant qui porte ce que `compileProfile` rend pour ce profil sur Alpha, attribué à Paul sur Alpha. */
  async function team() {
    const w = await world();
    const { app } = w;
    const nadia = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const paul = await app.call('access.createAccount', { name: 'Paul' });
    let assignmentId: string | null = null;
    const give = async (name: string, cells: AccessProfile['cells']): Promise<AccessPermission[]> => {
      await app.call('access.selectAccount', { accountId: nadia.id });
      if (assignmentId) await app.call('access.unassign', { id: assignmentId });
      const permissions = compileProfile(profile(cells), w.alpha.id, TYPES);
      const role = await app.call('access.createRole', { name, permissions });
      // `access.createRole` garde toutes les permissions rendues par `compileProfile`, telles quelles.
      expect(role.permissions).toEqual(permissions);
      assignmentId = (await app.call('access.assign', { accountId: paul.id, roleId: role.id, scope: { kind: 'project', projectId: w.alpha.id } })).id;
      return permissions;
    };
    const as = (account: { id: string }) => app.call('access.selectAccount', { accountId: account.id });
    return { ...w, nadia, paul, give, as };
  }
  const scopesOf = (permissions: AccessPermission[], method: string) =>
    permissions.filter((p) => p.grant.kind === 'capability' && p.grant.method === method).map((p) => (p.scope.kind === 'type' ? `type:${p.scope.typeKey}` : p.scope.kind));

  it('Documents seule : `docReview.giveVisa` accordé sur un document d’un type rangé en Documents, refusé sur un élément d’un type à deux traits', async () => {
    const w = await team();
    const { app } = w;
    const note = await app.call('documents.importFile', { projectId: w.alpha.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'Note.docx')), title: 'Cahier des charges' });
    const seance = await app.call('documents.importFile', { projectId: w.alpha.id, typeKey: 'seance', sourcePath: writeDocx(join(env.root, 'Seance.docx')), title: 'Dossier de séance' });
    const reviewerOf = async (doc: typeof note) =>
      (await app.call('docReview.open', { documentId: doc.item.id, versionId: doc.versions[0]!.id, version: 1, reviewers: [{ accountId: w.paul.id, name: 'Paul' }] })).circuits[0]!.reviewers[0]!;
    const onNote = await reviewerOf(note);
    const onSeance = await reviewerOf(seance);

    const permissions = await w.give('Documents seule', { documents: 'edit' });
    // La permission est rendue pour le seul type rangé en Documents ; jamais sur le projet (preuve `all-elements`).
    expect(scopesOf(permissions, 'docReview.giveVisa')).toEqual(['type:note']);

    await w.as(w.paul);
    const given = await app.call('docReview.giveVisa', { reviewerId: onNote.id, verdict: 'favorable' });
    expect(given.circuits[0]!.reviewers[0]).toMatchObject({ verdict: 'favorable', givenByName: 'Paul' });
    const refused = await failure(app.call('docReview.giveVisa', { reviewerId: onSeance.id, verdict: 'favorable' }));
    expect(refused.code).toBe('FORBIDDEN');
    await w.as(w.nadia);
    expect((await app.call('docReview.list', { documentId: seance.item.id })).circuits[0]!.reviewers[0]!.verdict).toBeNull();
  });

  it('Réunions seule : `meetings.restoreAttachmentFile` accordé ; `meetings.removeAttachment` refusé sans la Suppression de Réunions, accordé avec', async () => {
    const w = await team();
    const { app } = w;
    const p = await w.parts('E');
    unlinkSync(p.attachment.absolutePath);

    const edit = await w.give('Réunions en Modification', { reunions: 'edit' });
    expect(scopesOf(edit, 'meetings.restoreAttachmentFile')).toEqual(['type:reunion', 'type:seance']);
    expect(scopesOf(edit, 'meetings.removeAttachment')).toEqual([]);
    await w.as(w.paul);
    const restored = await app.call('meetings.restoreAttachmentFile', { id: p.attachment.id });
    expect(restored.file.state).toBe('available');
    const refused = await failure(app.call('meetings.removeAttachment', { id: p.attachment.id }));
    expect(refused.code).toBe('FORBIDDEN');
    expect(existsSync(p.attachment.absolutePath)).toBe(true);

    const del = await w.give('Réunions en Suppression', { reunions: 'delete' });
    expect(scopesOf(del, 'meetings.removeAttachment')).toEqual(['project', 'type:reunion', 'type:seance']);
    await w.as(w.paul);
    expect(await app.call('meetings.removeAttachment', { id: p.attachment.id })).toBeNull();
    expect(existsSync(p.attachment.absolutePath)).toBe(false);
    await w.as(w.nadia);
    expect((await app.call('meetings.get', { meetingId: w.meeting.id })).attachments).toEqual([]);
  });
});
