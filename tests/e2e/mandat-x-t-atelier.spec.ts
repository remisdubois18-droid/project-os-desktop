/**
 * Mandat D-288, tranche x-t-essais (CH-379), l'atelier rejoué de bout en bout (OUT-2, S16 livré en vague 9) sur l'application
 * construite, en espace individuel, données fictives :
 * 1. réunion « Atelier des usagers » : Claire crée le sondage depuis la réunion, saisit la réponse des deux présents, le sondage est clos ;
 * 2. depuis la synthèse, elle propose une action avec l'extrait ;
 * 3. panne (coupure) : l'application est fermée avant l'examen ; relancée, la proposition attend toujours, rien n'a été créé ;
 * 4. elle l'accepte dans l'onglet « Propositions » de la réunion : l'action existe dans le projet, une seule fois ;
 * 5. le tableau blanc de l'atelier s'ouvre à la main dans l'onglet « Schémas » (aucun lien avec la réunion : question OUT-2 ouverte).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { launch } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { fromTemplate } from '../../src/core/surveys';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

const PRESENTS = ['Marie Martin', 'Paul Durand'];
const IDEE = 'Afficher les horaires à l’entrée';

async function ouvrirReunion(page: Page, ref: string): Promise<{ view: Locator; panel: Locator }> {
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator(`.meetings-row[data-item-ref="${ref}"]`).click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const view = page.locator(`.meetings-meeting[data-meeting-ref="${ref}"]`);
  await expect(view).toBeVisible();
  return { view, panel: view.locator('[data-survey="reunion"]') };
}

test('atelier : sondage créé et répondu depuis la réunion, action proposée depuis la synthèse, coupure avant l’examen, acceptée ; tableau blanc à la main', async () => {
  test.setTimeout(300_000);
  const { s, app: first, page: p1, projectId } = await ouvrirSondages('Atelier usagers');
  let app = first;
  let page = p1;
  try {
    const m = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId, title: 'Atelier des usagers', date: '2026-12-15' });
    for (const name of PRESENTS) await api(page, 'meetings.addParticipant', { meetingId: m.meeting.id, name, attendance: 'present' });
    let { view, panel } = await ouvrirReunion(page, m.meeting.ref);

    // 1. Sondage créé depuis la réunion, réponses saisies pour les présents, clôture.
    await panel.getByRole('button', { name: 'Nouveau sondage pour cette réunion' }).click();
    const create = page.getByRole('dialog');
    await create.getByRole('button', { name: 'Créer le brouillon' }).click();
    await expect(create).toBeHidden();
    const card = panel.locator('[data-survey-meeting-item]');
    const surveyId = (await card.getAttribute('data-survey-meeting-item'))!;
    const draft = await api<SurveyLite>(page, 'survey.get', { id: surveyId });
    await api(page, 'survey.open', { id: surveyId, rev: draft.rev });
    await expect(card).toHaveAttribute('data-survey-state', 'open');
    for (const [name, comment] of [
      [PRESENTS[0]!, IDEE],
      [PRESENTS[1]!, 'Rien à ajouter'],
    ] as const) {
      await card.locator('[data-survey-present]', { hasText: name }).getByRole('button', { name: 'Saisir sa réponse' }).click();
      const entry = page.getByRole('dialog');
      await entry.locator('[data-survey-scale="note"]').getByText('4', { exact: true }).click();
      await entry.locator('textarea').fill(comment);
      await entry.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
      await expect(entry).toBeHidden();
    }
    const opened = await api<SurveyLite>(page, 'survey.get', { id: surveyId });
    await api(page, 'survey.close', { id: surveyId, rev: opened.rev });
    await expect(card).toHaveAttribute('data-survey-state', 'closed');

    // 2. Action proposée depuis la synthèse, avec l'extrait, sans nom.
    await card.getByRole('button', { name: 'Proposer une action depuis la synthèse' }).click();
    await page.getByRole('dialog').getByRole('button', { name: `Proposer une action depuis « ${IDEE} »` }).click();
    const propose = page.getByRole('dialog', { name: /^Proposer depuis «\sSondage\s: / });
    const question = fromTemplate('satisfaction').questions.find((q) => q.field.key === 'commentaire')!.field.label;
    await expect(propose.getByLabel('Extrait source (synthèse du sondage)')).toHaveValue(`Sondage « Satisfaction après la réunion », question « ${question} » : « ${IDEE} »`);
    await propose.getByLabel('Intitulé').fill(IDEE);
    await propose.getByRole('button', { name: 'Enregistrer la proposition' }).click();
    await expect(propose).toBeHidden();
    const pending = await api<{ status: string; sourceExcerpt: string }[]>(page, 'proposals.list', { projectId });
    expect(pending.map((p) => p.status)).toEqual(['pending']);
    for (const name of PRESENTS) expect(pending[0]!.sourceExcerpt).not.toContain(name);

    // 3. Coupure avant l'examen : fermeture, relance ; la proposition attend, aucune action créée.
    await app.close();
    ({ app, page } = await launch(s));
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Chantier');
    expect((await api<{ status: string }[]>(page, 'proposals.list', { projectId })).map((p) => p.status)).toEqual(['pending']);
    const actions = async () => (await api<{ title: string; deletedAt: string | null }[]>(page, 'items.list', { projectId, typeKeys: ['action'] })).filter((i) => !i.deletedAt).map((i) => i.title);
    expect(await actions()).toEqual([]);

    // 4. Acceptée dans l'onglet « Propositions » de la réunion : l'action existe, une seule fois.
    ({ view, panel } = await ouvrirReunion(page, m.meeting.ref));
    await view.getByRole('tab', { name: /^Propositions/ }).click();
    const proposalCard = view.locator(`li.meetings-proposal[data-proposal-title="${IDEE}"]`);
    await proposalCard.getByRole('button', { name: 'Accepter', exact: true }).click();
    await expect(view.locator('li.meetings-proposal')).toHaveCount(0);
    expect(await actions()).toEqual([IDEE]);

    // 5. Tableau blanc de l'atelier, ouvert à la main (onglet « Schémas »).
    await ongletProjet(page, 'Schémas');
    await page.getByTestId('diagram-new').click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
    await dialog.getByLabel('Titre du schéma').fill('Atelier des usagers');
    await dialog.getByRole('radio', { name: /Tableau blanc/ }).check();
    await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
    await expect(page.getByTestId('diagram-version')).toContainText('Tableau blanc · version 1');
  } finally {
    await app.close();
  }
});
