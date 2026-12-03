/**
 * SONDAGES, tranche 2 — droits (résultat attendu 7 de la fiche), en espace d'équipe : un compte sans droit d'écriture sur le
 * projet ne crée, n'ouvre, ne clôt ni n'écrit de réponse ; les réponses nominatives brutes ne sont lues que par qui peut
 * modifier le projet ; la synthèse suit la lecture du projet.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const Q = fromTemplate('satisfaction');
const ANSWERS = { note: 4, duree: true, commentaire: 'Bien' };
const outcome = (p: Promise<unknown>): Promise<string> => p.then(() => 'ok', (e: { code?: string }) => String(e.code));
const surveyRows = (app: BackendApp) =>
  JSON.stringify(['survey_defs', 'survey_responses', 'survey_ballot_answers', 'survey_ballot_counts'].map((t) => app.requireSession().db.all(`SELECT * FROM ${t} ORDER BY 1`)));

async function team() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const admin = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
  const editor = await app.call('access.createAccount', { name: 'Éditrice' });
  const reader = await app.call('access.createAccount', { name: 'Lecteur' });
  const contributor = await app.call('access.createAccount', { name: 'Contributeur' });
  const stranger = await app.call('access.createAccount', { name: 'Ailleurs' });
  await app.call('access.shareProject', { projectId: project.id, accountId: editor.id, level: 'write' });
  await app.call('access.shareProject', { projectId: project.id, accountId: reader.id, level: 'read' });
  const role = await app.call('access.createRole', { name: 'Contribue', fromPreset: 'contributeur' });
  await app.call('access.assign', { accountId: contributor.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
  await app.call('access.shareProject', { projectId: other.id, accountId: stranger.id, level: 'write' });
  const draft = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
  const named = await app.call('survey.open', { id: (await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q })).id, rev: 1 });
  const created = await app.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
  const anonymous = await app.call('survey.open', { id: created.id, rev: 1, station: created.station });
  const response = await app.call('survey.answer', { surveyId: named.id, respondentName: 'Ana', answers: ANSWERS });
  return { app, admin, project, editor, reader, contributor, stranger, draft, named, anonymous, response };
}

type World = Awaited<ReturnType<typeof team>>;
const WRITES = (w: World): Record<string, () => Promise<unknown>> => ({
  'survey.create': () => w.app.call('survey.create', { projectId: w.project.id, mode: 'named', questionnaire: Q }),
  'survey.update': () => w.app.call('survey.update', { id: w.draft.id, rev: w.draft.rev, threshold: 6 }),
  'survey.copy': () => w.app.call('survey.copy', { id: w.draft.id }),
  'survey.open': () => w.app.call('survey.open', { id: w.draft.id, rev: w.draft.rev }),
  'survey.answer': () => w.app.call('survey.answer', { surveyId: w.named.id, respondentName: 'Bo', answers: ANSWERS }),
  'survey.removeResponse': () => w.app.call('survey.removeResponse', { id: w.response.id }),
  'survey.castBallot': () => w.app.call('survey.castBallot', { id: w.anonymous.id, answers: ANSWERS }),
  'survey.checkUrn': () => w.app.call('survey.checkUrn', { id: w.anonymous.id }),
  'survey.close': () => w.app.call('survey.close', { id: w.named.id, rev: w.named.rev }),
  'survey.close (anonyme)': () => w.app.call('survey.close', { id: w.anonymous.id, rev: w.anonymous.rev }),
  'survey.remove': () => w.app.call('survey.remove', { id: w.draft.id, rev: w.draft.rev }),
  'survey.responses': () => w.app.call('survey.responses', { surveyId: w.named.id }),
});
const READS = (w: World): Record<string, () => Promise<unknown>> => ({
  'survey.list': () => w.app.call('survey.list', { projectId: w.project.id }),
  'survey.get': () => w.app.call('survey.get', { id: w.named.id }),
  'survey.results': () => w.app.call('survey.results', { id: w.named.id }),
});

describe('SONDAGES — droits en équipe', () => {
  it.each(['reader', 'contributor'] as const)('%s : lit la liste, le sondage et la synthèse ; aucune écriture, aucune réponse nominative', async (who) => {
    const w = await team();
    await w.app.call('access.selectAccount', { accountId: w[who].id });
    for (const [name, read] of Object.entries(READS(w))) expect(await outcome(read()), name).toBe('ok');
    const before = surveyRows(w.app);
    for (const [name, write] of Object.entries(WRITES(w))) expect(await outcome(write()), name).toBe('FORBIDDEN');
    expect(surveyRows(w.app)).toBe(before);
    // La synthèse lue ne porte aucun nom de répondant.
    const summary = JSON.stringify(await w.app.call('survey.results', { id: w.named.id }));
    expect(summary).not.toContain('Ana');
    // Le sondage lu ne dit pas le nombre de bulletins de l'urne à qui ne la tient pas… ni rien des réponses.
    expect(JSON.stringify(await w.app.call('survey.get', { id: w.named.id }))).not.toContain('Ana');
  });

  it('compte sans accès au projet : ni lecture ni écriture', async () => {
    const w = await team();
    await w.app.call('access.selectAccount', { accountId: w.stranger.id });
    const before = surveyRows(w.app);
    for (const [name, call] of Object.entries({ ...READS(w), ...WRITES(w) })) expect(await outcome(call()), name).toBe('FORBIDDEN');
    expect(surveyRows(w.app)).toBe(before);
  });

  it('qui peut modifier le projet (partage « Modification ») : crée, ouvre, saisit, lit, clôt ; ne retire ni une réponse ni un sondage (S3a-1b) ; avec « Partage : Suppression », les retire', async () => {
    const w = await team();
    await w.app.call('access.selectAccount', { accountId: w.editor.id });
    expect(await outcome(w.app.call('projects.update', { id: w.project.id, rev: (await w.app.call('projects.get', { id: w.project.id })).project.rev, description: 'Peut modifier' }))).toBe('ok');
    // S3a-1b (perte décidée par la bascule) : retirer une réponse ou un sondage n'est plus à la Modification. Refusés d'abord, rien d'écrit.
    const untouched = surveyRows(w.app);
    expect(await outcome(w.app.call('survey.removeResponse', { id: w.response.id })), 'survey.removeResponse').toBe('FORBIDDEN');
    expect(await outcome(w.app.call('survey.remove', { id: w.draft.id, rev: w.draft.rev })), 'survey.remove').toBe('FORBIDDEN');
    expect(surveyRows(w.app)).toBe(untouched);
    const order = ['survey.responses', 'survey.create', 'survey.update', 'survey.copy', 'survey.answer', 'survey.checkUrn', 'survey.castBallot', 'survey.close', 'survey.close (anonyme)'];
    const writes = WRITES(w);
    for (const name of order) expect(await outcome(writes[name]!()), name).toBe('ok');
    const draft = await w.app.call('survey.get', { id: w.draft.id });
    expect(await outcome(w.app.call('survey.open', { id: draft.id, rev: draft.rev }))).toBe('ok');
    const opened = await w.app.call('survey.get', { id: w.draft.id });
    expect(await outcome(w.app.call('survey.remove', { id: opened.id, rev: opened.rev }))).toBe('FORBIDDEN');
    // Le même compte, une fois « Partage : Suppression » reçu sur le projet, retire la réponse et le sondage.
    await w.app.call('access.selectAccount', { accountId: w.admin.id });
    await w.app.call('access.assign', { accountId: w.editor.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: w.project.id } });
    await w.app.call('access.selectAccount', { accountId: w.editor.id });
    expect(await outcome(w.app.call('survey.removeResponse', { id: w.response.id })), 'survey.removeResponse').toBe('ok');
    expect(await outcome(w.app.call('survey.remove', { id: opened.id, rev: opened.rev })), 'survey.remove').toBe('ok');
  });

  it('un refus ne dit rien du sondage : même refus pour un identifiant inconnu', async () => {
    const w = await team();
    await w.app.call('access.selectAccount', { accountId: w.stranger.id });
    expect(await outcome(w.app.call('survey.get', { id: 'inconnu' }))).toBe('FORBIDDEN');
    expect(await outcome(w.app.call('survey.responses', { surveyId: 'inconnu' }))).toBe('FORBIDDEN');
  });
});
