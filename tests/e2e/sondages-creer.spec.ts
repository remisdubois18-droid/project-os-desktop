/**
 * SONDAGES sur l'application assemblée — onglet « Sondages » du projet : liste, « Nouveau sondage » avec quatre modèles neutres,
 * éditeur de questions léger, ouverture, saisie nominative par le chef de projet, clôture (résultat attendu 8 de la fiche).
 */
import { expect, test } from '@playwright/test';
import { shot } from './app';
import { api, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';

test('nouveau sondage par modèle, éditeur de questions, ouverture, réponse saisie, clôture', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('Sondages');
  const root = page.locator('[data-survey="racine"]');
  await expect(root).toContainText('Aucun sondage dans ce projet.');

  // 1. « Nouveau sondage » : quatre modèles neutres, deux modes.
  await root.getByRole('button', { name: 'Nouveau sondage' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Nouveau sondage' })).toBeVisible();
  const models = dialog.locator('[data-survey="modeles"] label');
  await expect(models).toHaveCount(4);
  await expect(models.nth(0)).toContainText('Satisfaction après une réunion');
  await expect(models.nth(1)).toContainText('Retour d’expérience');
  await expect(models.nth(2)).toContainText('Choix d’une date');
  await expect(models.nth(3)).toContainText('Vote');
  await expect(dialog.getByRole('radio', { name: 'Nominatif' })).toBeChecked();
  // Aucun avertissement d'anonymat tant que le mode est nominatif ; il apparaît avec le mode anonyme, limites comprises.
  await expect(dialog.locator('[data-survey="avertissement-anonymat"]')).toHaveCount(0);
  await dialog.getByRole('radio', { name: 'Anonyme' }).check();
  await expect(dialog.locator('[data-survey="limites"] li')).toHaveCount(7);
  await shot(page, 'sondages-01-nouveau');
  await dialog.getByRole('radio', { name: 'Nominatif' }).check();
  await dialog.getByRole('radio', { name: /Choix d’une date/ }).check();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(dialog).toHaveCount(0);

  // 2. Éditeur léger : titre, libellé d'un créneau (une date reste un libellé), question ajoutée, enregistrement.
  const detail = page.locator('[data-survey="detail"]');
  await expect(detail).toHaveAttribute('data-survey-state', 'draft');
  const editor = detail.locator('[data-survey="editeur"]');
  await editor.getByLabel('Titre du sondage').fill('Date de la recette');
  const options = editor.locator('.survey-edit-options input[type="text"]');
  await expect(options).toHaveCount(3);
  await options.nth(0).fill('Lundi 4 mai, 9 h');
  await options.nth(1).fill('Mardi 5 mai, 14 h');
  await editor.getByRole('button', { name: 'Ajouter une option' }).click();
  await expect(options).toHaveCount(4);
  await options.nth(3).fill('2026-05-07');
  await editor.getByRole('button', { name: 'Ajouter une question' }).click();
  await editor.getByLabel('Intitulé de la question').nth(1).fill('Une contrainte à signaler ?');
  // Un questionnaire invalide est dit, et rien n'est envoyé : une option sans libellé.
  await options.nth(2).fill('');
  await editor.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(editor.locator('[data-survey="editeur-problemes"]')).toBeVisible();
  await options.nth(2).fill('Jeudi 7 mai, 9 h');
  await editor.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.locator('[data-survey="liste"]')).toContainText('Date de la recette');
  await shot(page, 'sondages-02-editeur');
  const [entry] = await api<{ id: string }[]>(page, 'survey.list', { projectId });
  const saved = await api<SurveyLite & { questions: { field: { key: string; label: string; options?: { key: string; label: string }[] } }[] }>(page, 'survey.get', { id: entry!.id });
  expect(saved.questions.map((q) => q.field.label)).toEqual(['Créneaux possibles', 'Une contrainte à signaler ?']);
  expect(saved.questions[0]!.field.options).toEqual([
    { key: 'c1', label: 'Lundi 4 mai, 9 h' },
    { key: 'c2', label: 'Mardi 5 mai, 14 h' },
    { key: 'c3', label: 'Jeudi 7 mai, 9 h' },
    { key: 'c4', label: '2026-05-07' },
  ]);

  // 3. Ouverture : confirmée ; ouvert, plus d'éditeur.
  await detail.getByRole('button', { name: 'Ouvrir le sondage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ouvrir le sondage' }).click();
  await expect(detail).toHaveAttribute('data-survey-state', 'open');
  await expect(detail.locator('[data-survey="editeur"]')).toHaveCount(0);
  await expect(detail).toContainText('Répondre depuis un autre poste : par fichier de réponse (sondage nominatif).');

  // 4. Saisie par le chef de projet, sous un nom ; même nom : l'écran demande, jamais en silence.
  const entryForm = detail.locator('[data-survey="saisie"]');
  await entryForm.getByLabel('Nom du répondant').fill('Ana Dupont');
  await entryForm.getByRole('checkbox', { name: 'Lundi 4 mai, 9 h' }).check();
  await entryForm.getByRole('checkbox', { name: 'Mardi 5 mai, 14 h' }).check();
  await entryForm.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
  await expect(detail.locator('[data-survey="compteur"]')).toContainText('1 réponse reçue');
  await entryForm.getByLabel('Nom du répondant').fill('Ana Dupont');
  await entryForm.getByRole('checkbox', { name: 'Mardi 5 mai, 14 h' }).check();
  await entryForm.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
  const dup = page.getByRole('dialog');
  await expect(dup.getByRole('heading', { name: 'Une réponse existe déjà sous ce nom' })).toBeVisible();
  await dup.getByRole('button', { name: 'Remplacer la réponse' }).click();
  await expect(detail.locator('[data-survey="reponses"]')).toContainText('Réponses reçues (1)');
  // Synthèse en direct (nominatif) : le créneau le plus choisi est mis en avant, sans rien décider.
  const result = detail.locator('[data-survey-result="creneaux"]');
  await expect(result.locator('[data-survey-option="c2"]')).toContainText('le plus choisi');
  await expect(result.locator('[data-survey-option="c1"]')).not.toContainText('le plus choisi');
  await expect(detail).toContainText('Un résultat de sondage est une information.');
  await expect(detail.getByRole('button', { name: /décision/i })).toHaveCount(0);

  // 5. Clôture, puis réouverture possible (nominatif).
  await detail.getByRole('button', { name: 'Clore le sondage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clore le sondage' }).click();
  await expect(detail).toHaveAttribute('data-survey-state', 'closed');
  await expect(detail.getByRole('button', { name: 'Rouvrir le sondage' })).toBeVisible();
  await expect(detail.locator('[data-survey="export"]')).toBeVisible();
  await shot(page, 'sondages-03-clos');
  await app.close();
});
