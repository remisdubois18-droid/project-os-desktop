/**
 * SONDAGES sur l'application assemblée — synthèse à l'écran (résultat attendu 10 de la fiche) : avertissement à la création
 * (ce que l'anonymat garantit, et ce qu'il ne garantit pas), rien avant la clôture, « pas assez de réponses » sous le seuil
 * sans aucun chiffre, tableau et barres doublées d'un texte au-dessus du seuil, seuil par question.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { shot } from './app';
import { api, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { fromTemplate } from '../../src/core/surveys';
import { ANONYMITY_GUARANTEES, ANONYMITY_LIMITS } from '../../src/renderer/features/surveys/messages';

test('synthèse anonyme : avertissement, rien avant la clôture, seuil du sondage et de la question, tableau et barres', async () => {
  test.setTimeout(240_000);
  const { s, app, page, projectId } = await ouvrirSondages('Synthese');
  await expect(page.locator('[data-survey="racine"]')).toBeVisible();

  // 1. Avertissement à la création d'un sondage anonyme : garanties et limites, toutes dites.
  await page.getByRole('button', { name: '+ Sondage' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Anonyme' }).check();
  const notice = dialog.locator('[data-survey="avertissement-anonymat"]');
  for (const text of [...ANONYMITY_GUARANTEES, ...ANONYMITY_LIMITS]) await expect(notice).toContainText(text);
  await expect(notice).toContainText('Ce que l’anonymat ne garantit pas');
  await expect(dialog.getByLabel('Seuil d’anonymat')).toHaveValue('5');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  const detail = page.locator('[data-survey="detail"]');
  await expect(detail).toHaveAttribute('data-survey-mode', 'anonymous');
  // L'avertissement reste dans le brouillon.
  await expect(detail.locator('[data-survey="avertissement-anonymat"]')).toBeVisible();
  const [small] = await api<{ id: string }[]>(page, 'survey.list', { projectId });

  // 2. Quatre bulletins seulement : clôture sous le seuil, une phrase, aucun chiffre, aucun export.
  const a = await api<SurveyLite>(page, 'survey.get', { id: small!.id });
  await api(page, 'survey.open', { id: a.id, rev: a.rev, station: a.station });
  for (let i = 0; i < 4; i++) await api(page, 'survey.castBallot', { id: a.id, answers: { note: 5, duree: true, commentaire: `Commentaire ${i}` } });
  await page.locator('[data-survey="liste"] button').first().click();
  await expect(detail).toHaveAttribute('data-survey-state', 'open');
  await detail.getByRole('button', { name: 'Clore le sondage' }).click();
  await expect(page.getByRole('dialog')).toContainText('Sous 5 réponses, aucune synthèse ne sera montrée.');
  await page.getByRole('dialog').getByRole('button', { name: 'Clore le sondage' }).click();
  await expect(detail).toHaveAttribute('data-survey-state', 'closed');
  const absent = detail.locator('[data-survey="synthese-absente"]');
  await expect(absent).toContainText('pas assez de réponses pour garantir l’anonymat');
  expect(await detail.locator('[data-survey="resultats"]').innerText()).not.toMatch(/\d/);
  await expect(detail.locator('[data-survey="export"]')).toHaveCount(0);
  await expect(detail.getByRole('button', { name: 'Rouvrir le sondage' })).toHaveCount(0);
  await shot(page, 'sondages-05-sous-le-seuil');

  // 3. Second sondage : sept bulletins, dont trois seulement répondent à « durée » (question sous le seuil).
  const d = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: { ...fromTemplate('satisfaction'), title: 'Réunion de mai' } });
  await api(page, 'survey.open', { id: d.id, rev: d.rev, station: d.station });
  const notes = [5, 4, 4, 3, 5, 2, 4];
  for (const [i, note] of notes.entries()) {
    await api(page, 'survey.castBallot', { id: d.id, answers: { note, ...(i < 3 ? { duree: true } : {}), ...(i < 6 ? { commentaire: `Avis numéro ${i + 1}` } : {}) } });
  }
  await page.locator('[data-survey="liste"] button', { hasText: 'Réunion de mai' }).click();
  await expect(detail.locator('[data-survey="compteur"]')).toContainText('7 bulletins reçus');
  // Avant la clôture : aucune synthèse, aucun export.
  await expect(detail.locator('[data-survey="resultats"]')).toHaveCount(0);
  await expect(detail.locator('[data-survey="export"]')).toHaveCount(0);
  expect(await api<{ status: string; questions: unknown[] }>(page, 'survey.results', { id: d.id })).toMatchObject({ status: 'not-closed', questions: [] });
  await detail.getByRole('button', { name: 'Clore le sondage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clore le sondage' }).click();
  await expect(detail).toHaveAttribute('data-survey-state', 'closed');

  // 4. Synthèse : total, note (moyenne 3,86 ; médiane 4), barres doublées d'un texte, question sous le seuil retenue, commentaires.
  const summary = detail.locator('[data-survey="synthese"]');
  await expect(summary.locator('[data-survey="total"]')).toContainText('7 réponses au sondage');
  await expect(summary.locator('[data-survey-stats="note"]')).toContainText('Moyenne : 3,86 · Médiane : 4 · Minimum : 2 · Maximum : 5');
  const noteRows = summary.locator('[data-survey-result="note"] tbody tr');
  await expect(noteRows).toHaveCount(5);
  await expect(noteRows.nth(3)).toContainText('4');
  await expect(noteRows.nth(3)).toContainText('43 %');
  await expect(noteRows.nth(3).locator('.survey-bar')).toHaveAttribute('aria-hidden', 'true');
  await expect(noteRows.nth(3).locator('.survey-bar-fill')).toHaveAttribute('style', /width:\s*43%/);
  const withheld = summary.locator('[data-survey-result="duree"]');
  await expect(withheld).toHaveAttribute('data-survey-withheld', 'true');
  await expect(withheld).toContainText('pas assez de réponses');
  expect(await withheld.innerText()).not.toMatch(/\d/);
  const texts = summary.locator('[data-survey-texts="commentaire"] li');
  await expect(texts).toHaveCount(6);
  expect((await texts.allInnerTexts()).sort()).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Avis numéro ${n}`));
  await expect(summary).toContainText('Un résultat de sondage est une information.');
  await expect(detail.locator('[data-survey="export"]')).toContainText('Jamais une ligne par personne.');
  await expect(detail.getByRole('button', { name: /une ligne par réponse/ })).toHaveCount(0);
  await shot(page, 'sondages-06-synthese');

  // 5. Export de la synthèse (la fenêtre d'enregistrement est celle du système : l'appel est fait ici par l'API).
  const dir = join(s.workspaces, '..', 'sorties-sondage');
  mkdirSync(dir, { recursive: true });
  const exported = await api<{ path: string }>(page, 'survey.exportResults', { id: d.id, content: 'summary', format: 'csv', targetPath: join(dir, 'synthese.csv') });
  expect(existsSync(exported.path)).toBe(true);
  expect(readFileSync(exported.path, 'utf8')).toContain('Réponses reçues;7');
  await app.close();
});
