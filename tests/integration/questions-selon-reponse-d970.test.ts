/** Questions posées selon la réponse à une autre (D-970), par l'API réelle : formulaire d'un projet, sondage nominatif et sondage anonyme. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { itemSlots, starterForm } from '../../src/core/forms';
import type { SurveyQuestion } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fillWorkbookFile, pageResponse } from '../helpers/reponse-recue';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function space() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'e'), name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const dir = join(env.root, 'echange');
  mkdirSync(dir, { recursive: true });
  return { app, project, dir };
}

const VENUE: SurveyQuestion = { field: { key: 'venue', label: 'Venez-vous', type: 'boolean', required: true } };
const REPAS: SurveyQuestion = { field: { key: 'repas', label: 'Repas', type: 'text', required: true, max: 50 }, askIf: { key: 'venue', in: ['oui'] } };
const questionnaire = { title: 'Journée', intro: '', info: '', questions: [VENUE, REPAS] };

describe('questions selon la réponse', () => {
  it('formulaire : la réponse à une question non posée est mise de côté et dite, jamais classée', async () => {
    const { app, project, dir } = await space();
    const { method } = await app.call('projects.get', { id: project.id });
    const start = starterForm({ kind: 'item', typeKey: 'action' }, itemSlots(method.definition.objectTypes.find((t) => t.key === 'action')!));
    const title = start.questionnaire.questions[0]!;
    const definition = { ...start, questionnaire: { ...start.questionnaire, questions: [title, VENUE, REPAS] }, places: { [title.field.key]: 'title', venue: 'more', repas: 'more' } };
    const form = await app.call('form.save', { projectId: project.id, definition });
    const page = readFileSync((await app.call('form.exportFile', { id: form.id, kind: 'page', targetPath: join(dir, 'f') })).path, 'utf8');
    const read = async (name: string, answers: Record<string, unknown>) => {
      writeFileSync(join(dir, name), pageResponse(page, 'Ana', { [title.field.key]: 'Venir', ...answers }));
      return app.call('form.readResponse', { projectId: project.id, filePath: join(dir, name) });
    };
    const no = await read('non.posreponse', { venue: false, repas: 'Végétarien' });
    expect(no.setAside.map((i) => i.message)).toEqual(['« Repas » n’était pas à remplir, d’après les autres réponses.']);
    expect(JSON.stringify(no)).not.toContain('Végétarien');
    // Réponse principale manquante : on ne prétend pas que la suivante n'était pas à remplir.
    expect((await read('vide.posreponse', { repas: 'Végétarien' })).setAside.map((i) => i.message).join(' ')).toContain('« Repas » dépend de « Venez-vous », dont la réponse manque');
    expect((await read('oui.posreponse', { venue: true })).setAside.map((i) => i.path)).toEqual(['fields.repas']);
    const yes = await read('complet.posreponse', { venue: true, repas: 'Végétarien' });
    expect(yes.setAside).toEqual([]);
    expect(JSON.stringify(yes.fields)).toContain('Repas : Végétarien');
  });

  it('sondage nominatif : la saisie, puis un classeur trop rempli', async () => {
    const { app, project, dir } = await space();
    const draft = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire });
    const survey = await app.call('survey.open', { id: draft.id, rev: draft.rev });
    expect(survey.questions).toEqual([VENUE, REPAS]);
    expect((await app.call('survey.answer', { surveyId: survey.id, respondentName: 'Ana', answers: { venue: false } })).answers).toEqual({ venue: false });
    await expect(app.call('survey.answer', { surveyId: survey.id, respondentName: 'Bo', answers: { venue: true } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const { path } = await app.call('survey.exportForm', { id: survey.id, kind: 'workbook', targetPath: join(dir, 's') });
    const filled = fillWorkbookFile(path, join(dir, 'r.xlsx'), { '@nom': 'Cy', venue: 'Non', repas: 'Sans sel' });
    const got = await app.call('survey.importResponse', { surveyId: survey.id, filePath: filled });
    expect(got).toMatchObject({ respondentName: 'Cy', answers: { venue: false }, notAsked: ['Repas'] });
    expect(JSON.stringify(await app.call('survey.responses', { surveyId: survey.id }))).not.toContain('Sans sel');
  });

  it('sondage anonyme : aucune question ne dépend d’une autre, à la création, au changement de mode et à l’ouverture', async () => {
    const { app, project } = await space();
    const refus = { code: 'VALIDATION', message: expect.stringContaining('anonyme') };
    await expect(app.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire })).rejects.toMatchObject(refus);
    const draft = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire });
    await expect(app.call('survey.update', { id: draft.id, rev: draft.rev, mode: 'anonymous' })).rejects.toMatchObject(refus);
    // Brouillon arrivé ainsi d'ailleurs : l'ouverture le refuse aussi.
    app.requireSession().db.run("UPDATE survey_defs SET mode = 'anonymous' WHERE id = ?", draft.id);
    await expect(app.call('survey.open', { id: draft.id, rev: draft.rev })).rejects.toMatchObject(refus);
  });

  it('une condition qui vise une question placée après est refusée', async () => {
    const { app, project } = await space();
    await expect(app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: { ...questionnaire, questions: [REPAS, VENUE] } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
