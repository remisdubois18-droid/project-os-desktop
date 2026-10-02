/**
 * Chantier K, mission 2 — écran « Point de synchronisation de l'équipe » (UC-42, R-22) dans l'application assemblée :
 * rien pour un espace individuel ; en équipe, adresse contrôlée (HTTPS hors du poste), profil décrit par ses faits,
 * état testé sur serveur simulé, section du jeton de ce poste, inscription et journal (mission 3) ; relance : adresse
 * conservée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test('point de synchronisation : espace individuel inchangé, configuration en équipe, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  await nav(page, 'Point de synchronisation');
  await expect(page.getByRole('heading', { name: 'Point de synchronisation de l’équipe' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Espace individuel : rien n’est activé');
  await expect(page.getByLabel('Adresse', { exact: true })).toHaveCount(0);

  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();

  await nav(page, 'Point de synchronisation');
  // Mission 3 : état « testé sur serveur simulé » (réplication exercée par les tests d'intégration), journal vide.
  await expect(page.getByText(/testé sur serveur simulé : entités du noyau, droits de l’équipe et conflits \(C3, C4\) ; fichiers non synchronisés \(C5\)/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('Aucune opération à présenter.');
  await page.getByLabel('Profil d’hébergement').selectOption('cloud');
  await expect(page.getByLabel('Faits du profil')).toContainText('aucun n’est imposé ni fourni par l’éditeur');
  await page.getByLabel('Adresse', { exact: true }).fill('http://serveur.exemple');
  await page.getByRole('button', { name: 'Enregistrer l’adresse' }).click();
  await expect(page.getByRole('alert')).toContainText('HTTPS exigé hors de ce poste');
  await page.getByLabel('Profil d’hébergement').selectOption('poste');
  await page.getByLabel('Adresse', { exact: true }).fill('http://127.0.0.1:9');
  await page.getByRole('button', { name: 'Enregistrer l’adresse' }).click();
  // Sous Linux sans trousseau (conteneur de test), le coffre du poste est indisponible : aucun jeton n'est écrit en
  // clair, l'écran le dit ; sur un poste avec chiffrement, « aucun jeton sur ce poste ».
  await expect(page.getByRole('region', { name: 'Jeton de ce poste' })).toContainText(/aucun jeton sur ce poste|coffre du poste indisponible/);
  // Inscription : impossible sans jeton ni coffre ; état du nœud dit en clair.
  await expect(page.getByTestId('sync-node-state')).toHaveText(/poste non inscrit au point|coffre du poste indisponible/);
  await expect(page.getByRole('button', { name: 'Inscrire ce poste' })).toBeDisabled();
  await shot(page, 'sync-01-configuration');

  await app.close();
  ({ app, page } = await launch(s));
  await nav(page, 'Point de synchronisation');
  await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue('http://127.0.0.1:9');
  await app.close();
});
