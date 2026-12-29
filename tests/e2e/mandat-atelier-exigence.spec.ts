/**
 * Mandat D-288, tranche atelier-exigence (suite de S16), sur l'application assemblée — dans un projet « Cycle en V » (la méthode
 * déclare le rôle « Exigences »), Claire part de la synthèse d'un sondage de la réunion et propose une **exigence** :
 * - le geste se nomme « Proposer une action ou une exigence depuis la synthèse » ;
 * - la fenêtre « Proposer » des réunions offre Action et Exigence (jamais Décision : un vote n'en est pas une) ;
 * - annulation : « Annuler » n'écrit rien ;
 * - confirmation : la proposition en attente vise le type « Exigence » et porte l'extrait ; acceptée dans l'onglet
 *   « Propositions » de la réunion (« Accepter »), l'exigence existe dans le registre (référence EX-…).
 *
 * Comme `mandat-atelier.spec.ts`, le geste depuis la synthèse dépend du passage demandé à la coordination
 * (`MeetingPanelContext.propose`, `MeetingView.tsx`).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, type SurveyLite } from '../fixtures/sondages/e2e';
import { cycleV_2_3_0 } from '../../src/core/methods/library';
import { fromTemplate } from '../../src/core/surveys';
import { ouvrirProjet, rubrique } from './helpers/espaces';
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
const REPERE = 'Exporter le registre en CSV REPERE-EXIGENCE-7';

test('atelier-exigence : depuis la synthèse d’un sondage, proposer une exigence avec l’extrait ; annuler n’écrit rien', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Exigences');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Exigences'));
  await page.getByLabel('Votre nom').fill('Léa Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  // « Ajouter à l’Espace de travail » de la bibliothèque (LibraryDialog) : même appel.
  await api(page, 'methods.importDefinition', { definition: cycleV_2_3_0 });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet en V', methodKey: 'pret.cycle_v', fields: {} });
  const projectId = project.id;
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Projet en V');

  const m = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId, title: 'Atelier des besoins', date: '2026-12-10' });
  const meetingId = m.meeting.id;
  await api(page, 'meetings.addParticipant', { meetingId, name: 'Marie Martin', attendance: 'present' });
  const draft = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: { ...fromTemplate('satisfaction'), title: 'Besoins exprimés' }, meetingId });
  const opened = await api<SurveyLite>(page, 'survey.open', { id: draft.id, rev: draft.rev });
  for (let i = 0; i < 6; i++) await api(page, 'survey.castBallot', { id: draft.id, answers: { note: (i % 5) + 1, duree: i % 2 === 0, commentaire: i === 2 ? REPERE : `Avis ${i}` } });
  await api(page, 'survey.close', { id: draft.id, rev: opened.rev });

  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator(`.meetings-row[data-item-ref="${m.meeting.ref}"]`).click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const view = page.locator(`.meetings-meeting[data-meeting-ref="${m.meeting.ref}"]`);
  const card = view.locator(`[data-survey="reunion"] [data-survey-meeting-item="${draft.id}"]`);
  await expect(card).toHaveAttribute('data-survey-state', 'closed');

  // 1. Le geste nomme les deux natures offertes par la méthode.
  await expect(card.getByRole('button', { name: 'Proposer une action depuis la synthèse', exact: true })).toHaveCount(0);
  const choose = async () => {
    await card.getByRole('button', { name: 'Proposer une action ou une exigence depuis la synthèse' }).click();
    const summary = page.getByRole('dialog', { name: 'Proposer une action ou une exigence depuis « Besoins exprimés »' });
    await expect(summary.locator('[data-survey="synthese"]')).toBeVisible();
    await summary.getByRole('button', { name: `Proposer une action ou une exigence depuis « ${REPERE} »` }).click();
    const dialog = page.getByRole('dialog', { name: /^Proposer depuis «\sSondage\s: Besoins exprimés — question\s: / });
    await expect(dialog).toBeVisible();
    return dialog;
  };

  // 2. Fenêtre « Proposer » : Action et Exigence, jamais Décision ; l'exigence choisie montre ses propres champs.
  let dialog = await choose();
  const natures = dialog.getByLabel('Nature de l’élément proposé');
  expect(await natures.locator('option').allTextContents()).toEqual(['Action', 'Exigence']);
  await expect(natures).toHaveValue('action');
  await natures.selectOption({ label: 'Exigence' });
  await expect(dialog.getByLabel('Critère de vérification')).toBeVisible();
  const question = fromTemplate('satisfaction').questions.find((q) => q.field.key === 'commentaire')!.field.label;
  const expected = `Sondage « Besoins exprimés », question « ${question} » : « ${REPERE} »`;
  await expect(dialog.getByLabel('Extrait source (synthèse du sondage)')).toHaveValue(expected);
  await dialog.getByLabel('Énoncé').fill('Exporter le registre');
  await shot(page, 'mandat-atelier-exigence-01-proposer');

  // 3. Annulation : « Annuler » n'écrit rien.
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await api<ProposalLite[]>(page, 'proposals.list', { projectId })).toEqual([]);

  // 4. Confirmation : proposition en attente, type « Exigence », extrait conservé.
  dialog = await choose();
  await dialog.getByLabel('Nature de l’élément proposé').selectOption({ label: 'Exigence' });
  await dialog.getByLabel('Énoncé').fill('Exporter le registre en CSV');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();
  const [proposal, ...others] = await api<ProposalLite[]>(page, 'proposals.list', { projectId });
  expect(others).toEqual([]);
  expect(proposal).toMatchObject({ status: 'pending', sourceKind: 'meeting', sourceId: meetingId, targetTypeKey: 'exigence', sourceExcerpt: expected, payload: { title: 'Exporter le registre en CSV' } });
  expect(proposal!.sourceExcerpt).not.toContain('Marie Martin');

  // 5. Acceptée par un geste humain, dans l'onglet « Propositions » de la réunion : l'exigence existe, sans lien « décidé en ».
  await view.getByRole('tab', { name: /^Propositions/ }).click();
  const proposalCard = view.locator('li.meetings-proposal[data-proposal-title="Exporter le registre en CSV"]');
  await expect(proposalCard).toContainText(REPERE);
  await proposalCard.getByRole('button', { name: 'Accepter', exact: true }).click();
  await expect(view.locator('li.meetings-proposal')).toHaveCount(0);
  await expect(view.locator('tr[data-proposal-title="Exporter le registre en CSV"]')).toContainText(/Acceptée EX-\d+/);
  await shot(page, 'mandat-atelier-exigence-02-acceptee');
  const [done] = await api<(ProposalLite & { resultItemId: string | null })[]>(page, 'proposals.list', { projectId });
  expect(done).toMatchObject({ status: 'accepted', targetTypeKey: 'exigence' });
  const item = await api<{ id: string; typeKey: string; title: string; ref: string }>(page, 'items.get', { id: done!.resultItemId });
  expect(item).toMatchObject({ typeKey: 'exigence', title: 'Exporter le registre en CSV' });
  expect(item.ref).toMatch(/^EX-/);
  const links = await api<{ kind: string }[]>(page, 'links.list', { projectId, itemId: item.id });
  expect(links.filter((l) => l.kind === 'decided_in')).toEqual([]);
});
