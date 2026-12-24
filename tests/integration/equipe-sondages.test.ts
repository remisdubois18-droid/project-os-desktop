/**
 * Sondages d'un projet partagé, sur de vrais ordinateurs : ce que l'écran et le guide promettent (`renderer/features/surveys/messages.ts`). Un sondage
 * nominatif se remplit depuis chaque ordinateur ; un sondage anonyme se vote et se clôt sur celui qui l'a ouvert, et ses bulletins n'en partent pas (D-258).
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromTemplate, type SurveyMode } from '../../src/core/surveys';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

async function ouvre(o: Ordinateur, projectId: string, mode: SurveyMode): Promise<string> {
  const { id, rev } = await o.call('survey.create', { projectId, mode, questionnaire: fromTemplate('satisfaction') });
  await o.call('survey.open', { id, rev });
  return id;
}
const clot = async (o: Ordinateur, id: string) => o.call('survey.close', { id, rev: (await o.call('survey.get', { id })).rev });
const noms = async (o: Ordinateur, surveyId: string) => (await o.call('survey.responses', { surveyId })).map((r) => r.respondentName).sort();
const AVIS = { note: 4, duree: true };

describe('sondage nominatif', () => {
  it('chacun répond depuis son ordinateur, et lit les réponses des autres avec leur nom', async () => {
    const { bo, projet } = await projetPartage();
    const sondage = await ouvre(ana, projet, 'named');
    await ana.call('survey.answer', { surveyId: sondage, respondentName: 'Ana', answers: AVIS });
    await tour(ana, bo);
    await bo.call('survey.answer', { surveyId: sondage, respondentName: 'Bo', answers: { note: 2, duree: false } });
    await tour(bo, ana);
    expect(await noms(ana, sondage)).toEqual(['Ana', 'Bo']);
    expect(await noms(bo, sondage)).toEqual(['Ana', 'Bo']);

    // Bo a la Modification, pas la Suppression : il ne remplace ni ne retire une réponse, même la sienne.
    const encore = { surveyId: sondage, respondentName: 'Bo', answers: AVIS };
    await expect(bo.call('survey.answer', { ...encore, onDuplicate: 'replace' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await bo.call('survey.answer', { ...encore, onDuplicate: 'keep' });
    await tour(bo, ana);
    expect(await noms(ana, sondage)).toEqual(['Ana', 'Bo', 'Bo']);
  }, 90_000);

  it('en Lecture : les noms se lisent, répondre est refusé ; le fichier de réponse passe', async () => {
    const { projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    const sondage = await ouvre(ana, projet, 'named');
    await ana.call('survey.answer', { surveyId: sondage, respondentName: 'Ana', answers: AVIS });
    await tour(ana, cy);
    expect(await noms(cy, sondage)).toEqual(['Ana']);
    await expect(cy.call('survey.answer', { surveyId: sondage, respondentName: 'Cy', answers: AVIS })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/^Ce projet vous est ouvert en Lecture\./) });

    const [questionnaire, reponse] = [join(env.root, 'avis.possondage'), join(env.root, 'cy.posreponse')];
    await ana.call('survey.exportForm', { id: sondage, targetPath: questionnaire });
    const form = await cy.call('survey.readForm', { filePath: questionnaire });
    await cy.call('survey.writeResponseFile', { form, respondentName: 'Cy', answers: AVIS, targetPath: reponse });
    await ana.call('survey.importResponse', { surveyId: sondage, filePath: reponse });
    await tour(ana, cy);
    expect(await noms(cy, sondage)).toEqual(['Ana', 'Cy']);
  }, 120_000);
});

describe('sondage anonyme', () => {
  it('voté et clos sur l’ordinateur qui l’a ouvert, nommé chez Bo ; aucun bulletin ne part, la synthèse arrive', async () => {
    const { bo, projet } = await projetPartage();
    const sondage = await ouvre(ana, projet, 'anonymous');
    await tour(ana, bo);
    const chezBo = await bo.call('survey.get', { id: sondage });
    // Le nom que l'écran de Bo donne est celui de la dernière personne à avoir écrit le sondage : rien d'autre ne doit l'écrire tant qu'il est ouvert.
    expect(chezBo).toMatchObject({ state: 'open', urn: 'elsewhere', updatedBy: 'Ana' });
    const ailleurs = { code: 'FORBIDDEN', message: 'Les bulletins sont tenus sur le poste qui a ouvert le sondage.' };
    await expect(bo.call('survey.checkUrn', { id: sondage })).rejects.toMatchObject(ailleurs);
    await expect(bo.call('survey.castBallot', { id: sondage, answers: AVIS })).rejects.toMatchObject(ailleurs);
    await expect(clot(bo, sondage)).rejects.toMatchObject(ailleurs);

    for (const note of [1, 2, 3, 4, 5]) await ana.call('survey.castBallot', { id: sondage, answers: { note, duree: true } });
    await tour(ana, bo);
    expect(await bo.call('survey.get', { id: sondage })).toMatchObject({ state: 'open', responses: null, updatedBy: 'Ana' });
    const bulletins = (o: Ordinateur) => o.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_ballot_answers')!.n;
    expect([bulletins(ana) > 0, bulletins(bo)]).toEqual([true, 0]);

    await clot(ana, sondage);
    await tour(ana, bo);
    expect(await bo.call('survey.results', { id: sondage })).toMatchObject({ status: 'ok', responses: 5 });
    expect(bulletins(bo)).toBe(0);
  }, 90_000);
});
