/**
 * Mandat D-288, tranche atelier (vague 9, ligne S16), sur l'application assemblée — après un atelier, Claire part de la synthèse
 * d'un sondage de la réunion et propose une action, avec l'extrait et le point d'origine, sans rien recopier :
 * - sondage anonyme ouvert : pas de geste ; clos : « Proposer une action depuis la synthèse » ouvre la synthèse ;
 * - un commentaire choisi ouvre la fenêtre « Proposer » des réunions, actions seulement, extrait prérempli (sondage, question,
 *   texte), sans aucun nom ;
 * - panne : « Annuler » n'écrit rien ; un sondage sous le seuil ne montre que la phrase, aucun bouton ;
 * - confirmation : la proposition en attente porte l'extrait ; acceptée (geste humain), l'action existe dans le registre.
 *
 * Le geste dépend du passage demandé à la coordination (`MeetingPanelContext.propose`, `MeetingView.tsx`) : sans lui, le bouton
 * n'apparaît pas et ce parcours échoue à l'étape 2.
 */
import { expect, test, type Page } from '@playwright/test';
import { shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { INSUFFICIENT_MESSAGE, fromTemplate } from '../../src/core/surveys';
import { deplierOutilsReunion } from './helpers/blocs-replies';

interface ProposalLite {
  id: string;
  status: string;
  sourceKind: string;
  sourceId: string | null;
  sourceExcerpt: string | null;
  targetTypeKey: string;
  payload: { title: string };
}
const PRESENTS = ['Marie Martin', 'Paul Durand'];
const REPERE = 'Former les agents avant la bascule REPERE-ATELIER-42';

async function propositions(page: Page, projectId: string): Promise<ProposalLite[]> {
  return api<ProposalLite[]>(page, 'proposals.list', { projectId });
}

test('atelier : depuis la synthèse d’un sondage de la réunion, proposer une action avec l’extrait ; annuler n’écrit rien', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('Atelier');
  const m = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId, title: 'Atelier de lancement', date: '2026-12-08' });
  const meetingId = m.meeting.id;
  for (const name of PRESENTS) await api(page, 'meetings.addParticipant', { meetingId, name, attendance: 'present' });

  // Sondage anonyme rattaché, six bulletins, encore ouvert.
  const draft = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: { ...fromTemplate('satisfaction'), title: 'Bilan de l’atelier' }, meetingId });
  const opened = await api<SurveyLite>(page, 'survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
  for (let i = 0; i < 6; i++) await api(page, 'survey.castBallot', { id: draft.id, answers: { note: (i % 5) + 1, duree: i % 2 === 0, commentaire: i === 3 ? REPERE : `Avis ${i}` } });

  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator(`.meetings-row[data-item-ref="${m.meeting.ref}"]`).click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const view = page.locator(`.meetings-meeting[data-meeting-ref="${m.meeting.ref}"]`);
  const panel = view.locator('[data-survey="reunion"]');
  const card = panel.locator(`[data-survey-meeting-item="${draft.id}"]`);
  await expect(card).toHaveAttribute('data-survey-state', 'open');

  // 1. Sondage ouvert : pas de geste.
  await expect(card.getByRole('button', { name: 'Proposer une action depuis la synthèse' })).toHaveCount(0);

  // 2. Clos : le geste apparaît et ouvre la synthèse, avec un bouton par réponse ou conclusion.
  await api(page, 'survey.close', { id: draft.id, rev: opened.rev });
  await expect(card).toHaveAttribute('data-survey-state', 'closed');
  await card.getByRole('button', { name: 'Proposer une action depuis la synthèse' }).click();
  const summary = page.getByRole('dialog', { name: 'Proposer une action depuis « Bilan de l’atelier »' });
  await expect(summary.locator('[data-survey="synthese"]')).toBeVisible();
  await expect(summary).toContainText('Rien n’est enregistré avant votre confirmation');
  for (const name of [...PRESENTS, 'Léa Test']) await expect(summary).not.toContainText(name);
  await shot(page, 'mandat-atelier-01-synthese');
  await summary.getByRole('button', { name: 'Ne rien proposer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 3. Un commentaire choisi : la fenêtre « Proposer » des réunions, actions seulement, extrait prérempli, sans nom.
  const choose = async () => {
    await card.getByRole('button', { name: 'Proposer une action depuis la synthèse' }).click();
    await page.getByRole('dialog').getByRole('button', { name: `Proposer une action depuis « ${REPERE} »` }).click();
    const dialog = page.getByRole('dialog', { name: /^Proposer depuis « Sondage : Bilan de l’atelier — question : / });
    await expect(dialog).toBeVisible();
    return dialog;
  };
  let dialog = await choose();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  const excerpt = dialog.getByLabel('Extrait source (synthèse du sondage)');
  const question = fromTemplate('satisfaction').questions.find((q) => q.field.key === 'commentaire')!.field.label;
  const expected = `Sondage « Bilan de l’atelier », question « ${question} » : « ${REPERE} »`;
  await expect(excerpt).toHaveValue(expected);
  const types = await dialog.getByLabel('Nature de l’élément proposé').locator('option').allTextContents();
  expect(types).toEqual(['Action']);
  await dialog.getByLabel('Intitulé').fill('Former les agents');
  await shot(page, 'mandat-atelier-02-proposer');

  // 4. Panne : « Annuler » n'écrit rien.
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await propositions(page, projectId)).toEqual([]);

  // 5. Confirmation : la proposition en attente porte l'extrait et la réunion d'origine, aucun nom.
  dialog = await choose();
  await dialog.getByLabel('Intitulé').fill('Former les agents avant la bascule');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();
  const [proposal, ...others] = await propositions(page, projectId);
  expect(others).toEqual([]);
  expect(proposal).toMatchObject({ status: 'pending', sourceKind: 'meeting', sourceId: meetingId, targetTypeKey: 'action', sourceExcerpt: expected, payload: { title: 'Former les agents avant la bascule' } });
  for (const name of [...PRESENTS, 'Léa Test']) expect(proposal!.sourceExcerpt).not.toContain(name);

  // 6. Acceptée par un geste humain (ici par l'API) : l'action existe, avec son titre.
  const accepted = await api<{ item: { typeKey: string; title: string } }>(page, 'proposals.accept', { id: proposal!.id });
  expect(accepted.item).toMatchObject({ typeKey: 'action', title: 'Former les agents avant la bascule' });

  // 7. Panne : sondage anonyme sous le seuil, clos ; la synthèse n'est que la phrase, aucun bouton.
  const low = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: { ...fromTemplate('satisfaction'), title: 'Avis trop rares' }, meetingId });
  const lowOpen = await api<SurveyLite>(page, 'survey.open', { id: low.id, rev: low.rev, station: low.station });
  for (let i = 0; i < 3; i++) await api(page, 'survey.castBallot', { id: low.id, answers: { note: 3, commentaire: `Rare ${i}` } });
  await api(page, 'survey.close', { id: low.id, rev: lowOpen.rev });
  const lowCard = panel.locator(`[data-survey-meeting-item="${low.id}"]`);
  await expect(lowCard).toHaveAttribute('data-survey-state', 'closed');
  await lowCard.getByRole('button', { name: 'Proposer une action depuis la synthèse' }).click();
  const lowDialog = page.getByRole('dialog');
  await expect(lowDialog).toContainText(INSUFFICIENT_MESSAGE);
  await expect(lowDialog.locator('[data-survey-propose]')).toHaveCount(0);
  await lowDialog.getByRole('button', { name: 'Ne rien proposer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await propositions(page, projectId)).toHaveLength(1);

  // 8. Sondage nominatif rendu par le serveur, réponses sous les noms des présents : la synthèse et l'extrait ne portent aucun nom.
  const named = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'named', questionnaire: { ...fromTemplate('satisfaction'), title: 'Retour nominatif' }, meetingId });
  const namedOpen = await api<SurveyLite>(page, 'survey.open', { id: named.id, rev: named.rev });
  await api(page, 'survey.answer', { surveyId: named.id, respondentName: PRESENTS[0], answers: { note: 5, commentaire: 'REPERE-NOMINATIF-8' } });
  await api(page, 'survey.answer', { surveyId: named.id, respondentName: PRESENTS[1], answers: { note: 3, commentaire: 'Autre avis' } });
  await api(page, 'survey.close', { id: named.id, rev: namedOpen.rev });
  const namedCard = panel.locator(`[data-survey-meeting-item="${named.id}"]`);
  await expect(namedCard).toHaveAttribute('data-survey-state', 'closed');
  await namedCard.getByRole('button', { name: 'Proposer une action depuis la synthèse' }).click();
  const namedSummary = page.getByRole('dialog');
  await expect(namedSummary.locator('[data-survey="synthese"]')).toContainText('REPERE-NOMINATIF-8');
  for (const name of PRESENTS) await expect(namedSummary).not.toContainText(name);
  await namedSummary.getByRole('button', { name: 'Proposer une action depuis « REPERE-NOMINATIF-8 »' }).click();
  const namedDialog = page.getByRole('dialog', { name: /^Proposer depuis « Sondage : Retour nominatif — question : / });
  const namedExcerpt = await namedDialog.getByLabel('Extrait source (synthèse du sondage)').inputValue();
  expect(namedExcerpt).toContain('REPERE-NOMINATIF-8');
  for (const name of PRESENTS) expect(namedExcerpt).not.toContain(name);
  await namedDialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await propositions(page, projectId)).toHaveLength(1);
  await app.close();
});

