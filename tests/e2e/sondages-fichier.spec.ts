/**
 * SONDAGES sur l'application assemblée — réponse par fichier, sondage nominatif (résultats attendus 17 et 18 de la fiche) :
 * l'organisatrice exporte le questionnaire et copie l'invitation ; la personne, sur un autre poste et dans son propre espace,
 * ouvre le fichier, répond et enregistre son fichier de réponse ; l'organisatrice l'importe ; le second import du même fichier
 * est refusé. Sondage anonyme : le bloc « Réponse par fichier » n'existe pas.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import { shot } from './app';
import { api, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { fromTemplate } from '../../src/core/surveys';

/** Les fenêtres de fichiers du système répondent le chemin donné (comme les autres parcours e2e). */
async function choisir(app: ElectronApplication, open: string | null, save: string | null) {
  await app.evaluate(
    ({ dialog }, { open, save }) => {
      const d = dialog as unknown as Record<string, unknown>;
      d.showOpenDialog = async () => (open ? { canceled: false, filePaths: [open] } : { canceled: true, filePaths: [] });
      d.showSaveDialog = async () => (save ? { canceled: false, filePath: save } : { canceled: true });
    },
    { open, save },
  );
}

test('questionnaire exporté, réponse écrite sur un autre poste, importée ; second import refusé ; rien pour un sondage anonyme', async () => {
  test.setTimeout(300_000);
  const org = await ouvrirSondages('Organisatrice');
  const dir = join(org.s.workspaces, '..', 'echange');
  mkdirSync(dir, { recursive: true });
  const formPath = join(dir, 'questionnaire.possondage');
  const replyPath = join(dir, 'reponse.posreponse');

  // 1. Organisatrice : sondage nominatif ouvert ; export du questionnaire ; invitation prête à copier.
  const draft = await api<SurveyLite>(org.page, 'survey.create', { projectId: org.projectId, mode: 'named', questionnaire: { ...fromTemplate('satisfaction'), title: 'Réunion de mai' } });
  await api(org.page, 'survey.open', { id: draft.id, rev: draft.rev });
  await org.page.locator('[data-survey="liste"] button', { hasText: 'Réunion de mai' }).click();
  const detail = org.page.locator('[data-survey="detail"]');
  const panel = detail.locator('[data-survey="fichier"]');
  await panel.locator('summary', { hasText: 'Réponse par fichier' }).click();
  await expect(panel.locator('[data-survey="invitation"]')).toHaveValue(/Objet\s: Sondage\s: Réunion de mai/);
  await expect(panel.locator('[data-survey="invitation"]')).toHaveValue(/Répondre à un questionnaire reçu/);
  await panel.getByLabel('Invitation prête à copier — format').selectOption('text');
  await expect(panel.locator('[data-survey="invitation"]')).not.toHaveValue(/Objet\s:/);
  await choisir(org.app, null, formPath);
  await panel.getByRole('button', { name: 'Exporter le questionnaire en fichier' }).click();
  await expect.poll(() => existsSync(formPath)).toBe(true);
  const formText = readFileSync(formPath, 'utf8');
  expect(formText).not.toContain(draft.id);
  expect(formText).not.toContain(org.projectId);
  await shot(org.page, 'sondages-07-reponse-par-fichier');

  // 2. La personne, sur un autre poste, dans son propre espace : elle ouvre le fichier, répond, enregistre sa réponse.
  const rep = await ouvrirSondages('Repondant');
  await choisir(rep.app, formPath, replyPath);
  await rep.page.locator('[data-survey="racine"]').getByRole('button', { name: 'Répondre à un questionnaire reçu' }).click();
  const dialog = rep.page.getByRole('dialog');
  await expect(dialog).toContainText('Rien n’est enregistré dans cet Espace de travail');
  await dialog.getByRole('button', { name: 'Ouvrir un fichier de questionnaire' }).click();
  await expect(dialog.getByRole('heading', { name: 'Réunion de mai' })).toBeVisible();
  // Sans nom ni note : refusé, aucun fichier.
  await dialog.getByRole('button', { name: 'Enregistrer mon fichier de réponse' }).click();
  await expect(dialog.getByRole('alert').last()).toBeVisible();
  expect(existsSync(replyPath)).toBe(false);
  await dialog.getByLabel('Votre nom').fill('Ana Dupont');
  await dialog.locator('[data-survey-scale="note"]').getByText('5', { exact: true }).click();
  await dialog.locator('textarea').fill('Très utile');
  await dialog.getByRole('button', { name: 'Enregistrer mon fichier de réponse' }).click();
  await expect(dialog.locator('[data-survey="reponse-ecrite"]')).toBeVisible();
  expect(existsSync(replyPath)).toBe(true);
  // Rien n'est gardé chez elle : aucun sondage dans son espace.
  expect(await api<unknown[]>(rep.page, 'survey.list', { projectId: rep.projectId })).toEqual([]);
  await rep.app.close();

  // 3. Organisatrice : import de la réponse ; elle apparaît sous le nom de la personne.
  await choisir(org.app, replyPath, null);
  await panel.getByRole('button', { name: 'Importer un fichier de réponse' }).click();
  await expect(detail.locator('[data-survey="reponses"]')).toContainText('Réponses reçues (1)');
  await expect(detail.locator('[data-survey="reponses"]')).toContainText('Ana Dupont');
  await expect(detail.locator('[data-survey-stats="note"]')).toContainText('Moyenne : 5');
  // 4. Le même fichier une seconde fois : refusé, toujours une seule réponse.
  await panel.getByRole('button', { name: 'Importer un fichier de réponse' }).click();
  await expect(panel).toContainText('Ce fichier de réponse a déjà été importé dans ce sondage.');
  await expect(detail.locator('[data-survey="reponses"]')).toContainText('Réponses reçues (1)');

  // 5. Sondage anonyme : le bloc « Réponse par fichier » n'existe pas (le bouton n'existe pas).
  const a = await api<SurveyLite>(org.page, 'survey.create', { projectId: org.projectId, mode: 'anonymous', questionnaire: { ...fromTemplate('vote'), title: 'Vote anonyme' } });
  await api(org.page, 'survey.open', { id: a.id, rev: a.rev });
  await org.page.locator('[data-survey="liste"] button', { hasText: 'Vote anonyme' }).click();
  await expect(detail).toHaveAttribute('data-survey-mode', 'anonymous');
  await expect(detail.locator('[data-survey="fichier"]')).toHaveCount(0);
  await expect(detail.getByRole('button', { name: /fichier/i })).toHaveCount(0);
  await org.app.close();
});
