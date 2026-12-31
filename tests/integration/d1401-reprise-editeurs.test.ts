/**
 * D-1401 — brouillon d'un formulaire, d'un sondage, d'une analyse ou d'un modèle, partie locale réelle : il se relit après un arrêt, dit ce qui
 * s'écrivait, et n'est refusé que là où l'écriture l'est. Un formulaire jamais enregistré se retrouve dans son projet.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { uiModule } from '../../src/backend/modules/ui';
import { newFormProject, newFormSubject, type DraftKind } from '../../src/core/contracts/api/ui';
import { slotsOf, starterForm } from '../../src/core/forms';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'essai-chiffrement';
let e: TestEnv;
let app: BackendApp;
let directory: string;
let projectId: string;
beforeEach(async () => {
  e = testEnv();
  app = e.makeApp();
  directory = join(e.workspacesDir, 'reprise');
  await app.call('workspace.create', { directory, name: 'Reprise', password: PW });
  projectId = (await app.call('projects.create', { name: 'Salle', methodKey: 'builtin.simple' })).id;
});
afterEach(() => e.cleanup());

const keep = (kind: DraftKind, subjectId: string, id?: string) => app.call('ui.keepDraft', { ...(id ? { id } : {}), kind, subjectId, baseVersion: 1, content: '{"écrit":"4T9M"}', open: true });
const waiting = async () => (await app.call('ui.waitingDrafts', {})).map((d) => [d.kind, d.ref, d.title, d.projectId]);
const requestForm = () => starterForm({ kind: 'request' }, slotsOf({ kind: 'request' }, [])!);
const survey = async () => (await app.call('survey.create', { projectId, questionnaire: fromTemplate('satisfaction'), mode: 'named', threshold: 5 })).id;

it('après une réouverture, chaque brouillon dit son nom et se relit', async () => {
  const form = await app.call('form.save', { projectId: null, definition: requestForm() });
  const surveyId = await survey();
  const analysis = await app.call('analysis.create', { projectId, kind: 'swot', title: 'Forces' });
  const work = await app.call('worktemplate.create', { title: 'Avis', content: { kind: 'survey', questionnaire: fromTemplate('satisfaction') } });
  const { id } = await keep('form', form.id);
  await keep('survey', surveyId);
  await keep('analysis', analysis.id);
  await keep('work-template', work.id);
  await app.call('workspace.close');
  await app.call('workspace.open', { directory, password: PW });
  expect((await waiting()).reverse()).toEqual([
    ['form', 'Formulaire', form.title, null],
    ['survey', 'Sondage', fromTemplate('satisfaction').title, projectId],
    ['analysis', 'Analyse', 'Forces', projectId],
    ['work-template', 'Modèle', 'Avis', null],
  ]);
  expect(await app.call('ui.readDraft', { id })).toMatchObject({ kind: 'form', subjectId: form.id, baseVersion: 1, content: '{"écrit":"4T9M"}' });
});

it('un formulaire jamais enregistré attend dans son projet, ou dans les demandes, et part avec le projet', async () => {
  expect([newFormProject(newFormSubject(projectId)), newFormProject(newFormSubject(null)), newFormProject('01J')]).toEqual([projectId, null, undefined]);
  await keep('form', newFormSubject(projectId));
  await keep('form', newFormSubject(null));
  expect((await waiting()).reverse()).toEqual([
    ['form', '', 'Nouveau formulaire', projectId],
    ['form', '', 'Nouveau formulaire', null],
  ]);
  expect(await app.call('ui.waitingDrafts', { of: { kind: 'form', subjectId: newFormSubject(projectId) } })).toHaveLength(1);
  app.currentSession!.db.run("UPDATE projects SET status = 'closed' WHERE id = ?", projectId);
  await expect(keep('form', newFormSubject(projectId))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  uiModule.purgeProjectData!(app.currentSession!, projectId);
  expect(await waiting()).toEqual([['form', '', 'Nouveau formulaire', null]]);
});

it('objet supprimé ou archivé : rien ne s’écrit plus, et rien ne s’annonce ; restauré, le brouillon revient', async () => {
  const surveyId = await survey();
  const analysis = await app.call('analysis.create', { projectId, kind: 'swot', title: 'Forces' });
  const work = await app.call('worktemplate.create', { title: 'Avis', content: { kind: 'survey', questionnaire: fromTemplate('satisfaction') } });
  await keep('survey', surveyId);
  await keep('analysis', analysis.id);
  await keep('work-template', work.id);
  await app.call('survey.remove', { id: surveyId, rev: (await app.call('survey.get', { id: surveyId })).rev });
  await app.call('analysis.archive', { projectId, id: analysis.id, rev: analysis.rev });
  await app.call('worktemplate.archive', { id: work.id, archived: true });
  expect(await waiting()).toEqual([]);
  await expect(keep('survey', surveyId)).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Ce sondage a été supprimé.' });
  await expect(keep('analysis', analysis.id)).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Cette analyse est archivée.' });
  await expect(keep('work-template', work.id)).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Ce modèle est archivé.' });
  await app.call('worktemplate.archive', { id: work.id, archived: false });
  expect(await waiting()).toEqual([['work-template', 'Modèle', 'Avis', null]]);
});

it('D-1524 : effacé pour de bon, un objet emporte son brouillon, et le sien seulement', async () => {
  const kept = () => app.currentSession!.db.all<{ kind: string }>('SELECT kind FROM ui_drafts ORDER BY rowid').map((r) => r.kind);
  const surveyId = await survey();
  const other = await survey();
  const analysis = await app.call('analysis.create', { projectId, kind: 'swot', title: 'Forces' });
  await keep('survey', surveyId);
  await keep('survey', other);
  await keep('analysis', analysis.id);
  await keep('form', newFormSubject(projectId));
  await app.call('survey.remove', { id: surveyId, rev: (await app.call('survey.get', { id: surveyId })).rev });
  await app.call('analysis.archive', { projectId, id: analysis.id, rev: analysis.rev });
  // À la corbeille ou archivé : il peut revenir, son brouillon aussi.
  expect(kept()).toEqual(['survey', 'survey', 'analysis', 'form']);
  await app.call('trash.purge', { projectId, targets: [{ kind: 'survey', id: surveyId }] });
  expect(kept()).toEqual(['survey', 'analysis', 'form']);
  expect((await app.call('ui.waitingDrafts', { of: { kind: 'survey', subjectId: other } })).length).toBe(1);

  // Un sondage absent n'est pas un sondage effacé : il est peut-être dans une copie mise à part. Son brouillon attend.
  app.currentSession!.db.run("INSERT INTO ui_drafts SELECT 'absent', kind, 'ailleurs', project_id, kept_by, kept_by_name, base_version, content, open, updated_at FROM ui_drafts WHERE kind = 'survey'");
  await app.call('survey.remove', { id: other, rev: (await app.call('survey.get', { id: other })).rev });
  await app.call('trash.empty', { projectId });
  await app.call('workspace.close');
  await app.call('workspace.open', { directory, password: PW });
  expect(app.currentSession!.db.all<{ subject_id: string }>("SELECT subject_id FROM ui_drafts WHERE kind = 'survey'")).toEqual([{ subject_id: 'ailleurs' }]);
  expect(kept()).toEqual(['analysis', 'form', 'survey']);
});

it('une sorte ne prend pas la copie d’une autre', async () => {
  const surveyId = await survey();
  const { id } = await keep('survey', surveyId);
  const analysis = await app.call('analysis.create', { projectId, kind: 'swot', title: 'Forces' });
  await expect(keep('analysis', analysis.id, id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(keep('analysis', surveyId)).rejects.toMatchObject({ code: 'FORBIDDEN' });
});

it('commentaire commencé sur un élément supprimé depuis : toujours annoncé, son texte se lit ; restauré, il se reprend ; effacé, il part', async () => {
  const task = await app.call('items.create', { projectId, typeKey: 'action', title: 'Commander les chaises' });
  const { id } = await keep('comment', task.id);
  const seen = async () => (await app.call('ui.waitingDrafts', {})).map((d) => [d.kind, d.title, d.gone]);
  expect(await seen()).toEqual([['comment', 'Commander les chaises', undefined]]);
  const rev = async () => (await app.call('items.get', { id: task.id })).rev;
  await app.call('items.delete', { id: task.id, rev: await rev() });
  expect(await seen()).toEqual([['comment', 'Commander les chaises', true]]);
  expect((await app.call('ui.readDraft', { id })).content).toBe('{"écrit":"4T9M"}');
  // La fiche d'un élément supprimé ne propose pas de reprendre : on n'y écrit plus.
  expect(await app.call('ui.waitingDrafts', { of: { kind: 'comment', subjectId: task.id } })).toEqual([]);
  await app.call('items.restore', { id: task.id, rev: await rev() });
  expect(await seen()).toEqual([['comment', 'Commander les chaises', undefined]]);
  uiModule.purgeItemData!(app.currentSession!, { projectId, itemIds: [task.id] });
  expect(await seen()).toEqual([]);
});
