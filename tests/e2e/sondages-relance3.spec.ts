/**
 * SONDAGES sur l'application assemblée — relance 3 :
 * 1. urne : tout refus qui ne dit aucune réponse à corriger vide le formulaire (ici : sondage clos pendant l'urne, refus sans
 *    détail, ni « introuvable » ni « droit ») ; un refus qui dit quelle réponse corriger garde la saisie ;
 * 2. « Ouvrir le sondage » à l'écran envoie ce que l'ouverture fige : le sondage s'ouvre (l'ouverture n'est pas refusée).
 */
import { expect, test, type Page } from '@playwright/test';
import { api, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { fromTemplate } from '../../src/core/surveys';

async function ouvrirUrne(page: Page, code: string) {
  const detail = page.locator('[data-survey="detail"]');
  await detail.getByRole('button', { name: 'Ouvrir l’urne' }).click();
  const codeDialog = page.getByRole('dialog');
  await codeDialog.getByLabel('Code de l’urne', { exact: true }).fill(code);
  await codeDialog.getByLabel('Code de l’urne, une seconde fois').fill(code);
  await codeDialog.getByRole('button', { name: 'Ouvrir l’urne', exact: true }).click();
  const urn = page.locator('[data-survey="urne"]');
  await expect(urn).toBeVisible();
  return urn;
}

test('urne : sondage ouvert par l’écran ; clos pendant l’urne, l’envoi suivant vide la page et dit la phrase neutre', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('UrneClose');
  const draft = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
  await page.locator('[data-survey="liste"] button').first().click();
  // Ouverture par l'écran (elle porte la définition figée).
  const detail = page.locator('[data-survey="detail"]');
  await detail.getByRole('button', { name: 'Ouvrir le sondage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ouvrir le sondage', exact: true }).click();
  await expect(detail).toHaveAttribute('data-survey-state', 'open');
  const open = await api<SurveyLite>(page, 'survey.get', { id: draft.id });
  expect(open.state).toBe('open');

  const urn = await ouvrirUrne(page, '1357');
  const comment = urn.locator('textarea');
  // Refus qui tient à la saisie (note obligatoire absente) : la saisie reste, avec sa phrase.
  await comment.fill('Commentaire sans note');
  await urn.getByRole('button', { name: 'Envoyer ma réponse' }).click();
  await expect(comment).toHaveValue('Commentaire sans note');
  await expect(urn.locator('[data-survey="urne-refus"]')).toHaveCount(0);

  // Le sondage est clos pendant l'urne (ce que ferait une clôture reçue) : le refus suivant ne dit aucune réponse à corriger.
  await api(page, 'survey.close', { id: open.id, rev: open.rev });
  await urn.locator('[data-survey-scale="note"]').getByText('4', { exact: true }).click();
  await comment.fill('Réponse arrivée après la clôture');
  await urn.getByRole('button', { name: 'Envoyer ma réponse' }).click();
  await expect(urn.locator('[data-survey="urne-refus"]')).toHaveText('Votre réponse n’a pas pu être enregistrée, et rien n’en a été gardé. Prévenez la personne qui tient l’urne.');
  await expect(urn.locator('textarea')).toHaveValue('');
  expect(await urn.evaluate((el) => el.outerHTML.includes('après la clôture'))).toBe(false);
  await expect(urn).not.toContainText('clos');
  await expect(urn).toBeVisible();
  await app.close();
});
