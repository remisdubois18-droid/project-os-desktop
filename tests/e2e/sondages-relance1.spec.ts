/**
 * SONDAGES sur l'application assemblée — corrections de la relance 1 :
 * 1. doublon de nom : choix explicite (remplacer, garder les deux, annuler) ; toute fermeture de la fenêtre annule l'envoi ;
 * 2. urne indépendante des rechargements : le sondage retiré pendant l'urne ne la démonte pas ; le code reste la seule sortie ;
 * 3. code de l'urne : délai croissant après chaque code faux ; copier, couper et coller bloqués dans l'urne.
 */
import { expect, test, type Page } from '@playwright/test';
import { api, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { fromTemplate } from '../../src/core/surveys';

const responses = (page: Page, surveyId: string) => api<{ respondentName: string; answers: { note: number } }[]>(page, 'survey.responses', { surveyId });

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

test('doublon de nom : Échap, la croix et « Annuler l’envoi » n’enregistrent rien ; les deux autres choix sont explicites', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('Doublon');
  const draft = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'named', questionnaire: fromTemplate('satisfaction') });
  await api(page, 'survey.open', { id: draft.id, rev: draft.rev });
  await api(page, 'survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: { note: 5 } });
  await page.locator('[data-survey="liste"] button').first().click();
  const entry = page.locator('[data-survey="saisie"]');
  const saisir = async (note: string) => {
    await entry.getByLabel('Nom du répondant').fill('Ana');
    await entry.locator('[data-survey-scale="note"]').getByText(note, { exact: true }).click();
    await entry.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Une réponse existe déjà sous ce nom');
    return dialog;
  };

  // Échap : rien n'est enregistré, la saisie reste à l'écran.
  let dialog = await saisir('1');
  for (const name of ['Remplacer la réponse', 'Garder les deux', 'Annuler l’envoi']) await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(entry).toContainText('Envoi annulé');
  expect((await responses(page, draft.id)).map((r) => [r.respondentName, r.answers.note])).toEqual([['Ana', 5]]);
  await expect(entry.getByLabel('Nom du répondant')).toHaveValue('Ana');
  // La croix, puis « Annuler l'envoi » : rien non plus.
  await entry.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await entry.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler l’envoi', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await responses(page, draft.id)).toHaveLength(1);

  // « Garder les deux » : deux réponses sous le même nom.
  await entry.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Garder les deux', exact: true }).click();
  await expect.poll(async () => (await responses(page, draft.id)).map((r) => r.answers.note).sort()).toEqual([1, 5]);
  // La saisie est vidée après l'écriture : attendre ce retour avant de ressaisir (sinon, sur une machine lente, il effaçait
  // la nouvelle saisie et l'envoi suivant s'arrêtait sur « réponses à compléter », sans fenêtre de doublon).
  await expect(entry.getByLabel('Nom du répondant')).toHaveValue('');
  // « Remplacer la réponse » : une seule reste, la nouvelle.
  dialog = await saisir('3');
  await dialog.getByRole('button', { name: 'Remplacer la réponse', exact: true }).click();
  await expect.poll(async () => (await responses(page, draft.id)).map((r) => r.answers.note)).toEqual([3]);
  await app.close();
});

test('urne : le sondage retiré pendant l’urne ne la démonte pas ; délai après un code faux ; copier, couper, coller bloqués', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('UrneTenue');
  const draft = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
  const open = await api<SurveyLite>(page, 'survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
  await page.locator('[data-survey="liste"] button').first().click();
  const urn = await ouvrirUrne(page, '2468');

  // 1. Copier, couper, coller : bloqués (le presse-papiers ne passe pas d'un répondant au suivant).
  await app.evaluate(({ clipboard }) => clipboard.writeText('TEXTE DU PRESSE-PAPIERS'));
  const comment = urn.locator('textarea');
  await comment.focus();
  await page.keyboard.press('Control+v');
  await expect(comment).toHaveValue('');
  await comment.fill('Réponse du premier répondant');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+x');
  await expect(comment).toHaveValue('Réponse du premier répondant');
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe('TEXTE DU PRESSE-PAPIERS');
  // Par le menu ou un autre chemin : les événements eux-mêmes sont refusés.
  const refused = await comment.evaluate((el) =>
    ['copy', 'cut', 'paste', 'drop', 'dragstart', 'contextmenu'].map((type) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    }),
  );
  expect(refused).toEqual([true, true, true, true, true, true]);

  // 2. Un autre poste retire le sondage (ici : le même retrait, par l'API) : la liste derrière se vide, l'urne reste.
  await api(page, 'survey.remove', { id: open.id, rev: open.rev });
  await expect(page.locator('[data-survey="racine"]')).toContainText('Aucun sondage dans ce projet.');
  await page.waitForTimeout(500); // attente voulue : vérification négative : l'urne ne se ferme pas
  await expect(urn).toBeVisible();
  expect(await page.evaluate<boolean>(`document.getElementById('root').hasAttribute('inert')`)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(urn).toBeVisible();
  // Un envoi est refusé par une phrase, dans l'urne : le répondant n'arrive nulle part ailleurs.
  // Relance 2 : la phrase est neutre (elle ne dit ni « introuvable », ni un droit), et le formulaire est vidé — la réponse
  // refusée ne reste pas affichée pour la personne suivante ni pour l'organisateur.
  await urn.locator('[data-survey-scale="note"]').getByText('4', { exact: true }).click();
  await comment.fill('Réponse refusée, à ne pas laisser affichée');
  await urn.getByRole('button', { name: 'Envoyer ma réponse' }).click();
  const refusal = urn.locator('[data-survey="urne-refus"]');
  await expect(refusal).toHaveText('Votre réponse n’a pas pu être enregistrée, et rien n’en a été gardé. Prévenez la personne qui tient l’urne.');
  await expect(urn).not.toContainText('introuvable');
  await expect(urn.locator('textarea')).toHaveValue('');
  expect(await urn.evaluate((el) => el.outerHTML.includes('à ne pas laisser affichée'))).toBe(false);
  await expect(urn.locator('[data-survey="urne-accuse"]')).toHaveCount(0);
  await expect(urn).toBeVisible();

  // 3. Code faux : délai croissant (1 s, puis 2 s) pendant lequel aucun code n'est accepté, même le bon.
  await urn.getByRole('button', { name: 'Fermer l’urne (organisateur)' }).click();
  const code = urn.getByLabel('Code de l’urne');
  const close = urn.getByRole('button', { name: 'Fermer l’urne', exact: true });
  await code.fill('0000');
  await close.click();
  let t0 = Date.now();
  await expect(urn).toContainText('Ce n’est pas le code de l’urne.');
  // Relance 2 : pendant le délai le champ est en lecture seule et dit inactif (`aria-disabled`), jamais `disabled` — il reste
  // atteignable au clavier et au lecteur d'écran ; l'annonce est faite une seule fois (le décompte affiché n'est pas annoncé).
  await expect(code).toHaveAttribute('readonly', '');
  await expect(code).toHaveAttribute('aria-disabled', 'true');
  await expect(close).toHaveAttribute('aria-disabled', 'true');
  // Ni l'un ni l'autre n'est `disabled` (Playwright compte `aria-disabled` comme inactif : on lit la propriété elle-même).
  expect(await urn.evaluate((el) => [...el.querySelectorAll('#survey-urn-code, [data-survey="urne-fermeture"] button[type="submit"]')].map((x) => (x as unknown as { disabled: boolean }).disabled))).toEqual([false, false]);
  const countdown = urn.locator('[data-survey="urne-delai"]');
  await expect(countdown).toContainText('Nouvel essai possible dans');
  await expect(countdown).toHaveAttribute('aria-hidden', 'true');
  expect(await countdown.getAttribute('role')).toBeNull();
  await expect(urn.locator('#survey-urn-code-error')).toHaveText('Ce n’est pas le code de l’urne. Nouvel essai possible dans 1 s.');
  // Aucun code n'est accepté pendant le délai, même le bon, même par la touche Entrée.
  await code.focus();
  await page.keyboard.type('2468');
  await page.keyboard.press('Enter');
  await expect(code).toHaveValue('');
  await expect(urn).toBeVisible();
  await expect(code).not.toHaveAttribute('readonly', '', { timeout: 3000 });
  expect(Date.now() - t0).toBeGreaterThanOrEqual(900);
  // À la fin du délai, le focus est rendu au champ du code.
  await expect(code).toBeFocused();
  await code.fill('1111');
  await close.click();
  t0 = Date.now();
  await expect(code).toHaveAttribute('readonly', '');
  await expect(urn.locator('#survey-urn-code-error')).toHaveText('Ce n’est pas le code de l’urne. Nouvel essai possible dans 2 s.');
  await page.waitForTimeout(1300); // attente voulue : délai de l'urne en cours, encore en lecture seule
  await expect(code).toHaveAttribute('readonly', ''); // le second délai dépasse le premier
  await expect(code).not.toHaveAttribute('readonly', '', { timeout: 3000 });
  expect(Date.now() - t0).toBeGreaterThanOrEqual(1900);
  await expect(code).toBeFocused();
  await expect(urn).toBeVisible();

  // 4. Le code reste la seule sortie.
  await code.fill('2468');
  await close.click();
  await expect(urn).toHaveCount(0);
  expect(await page.evaluate<boolean>(`document.getElementById('root').hasAttribute('inert')`)).toBe(false);
  await app.close();
});
