/**
 * Déroulé heure par heure (D-789, D-790 ; UC-16, UC-18) sur le produit construit : préparer depuis la fiche d'une mise en production, suivre le
 * jour J, décider, revenir en arrière, terminer, copier ; clair et sombre mesurés par axe.
 */
import { expect, test, type Page } from '@playwright/test';
import type { Item } from '../../src/core/contracts/entities';
import type { Runsheet } from '../../src/core/runsheets/model';
import { launch, sandbox, shot } from './app';
import { decrire, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { creerMesProjets, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const mesurer = async (page: Page) => {
  for (const theme of ['dark', 'light']) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    await reposer(page);
    const { violations } = await mesurerAccessibilite(page);
    expect(violations, decrire(violations)).toEqual([]);
    if (theme === 'dark') await shot(page, `d789-sombre-${Date.now() % 1000}`);
  }
};

test('déroulé : préparer, suivre le jour J, revenir en arrière, terminer, copier', async () => {
  test.setTimeout(150_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Messagerie', methodKey: 'builtin.simple', fields: {} })).id;
    const mep = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'mise_en_production', title: 'Bascule de la messagerie', fields: {} });
    await page.reload();
    await ouvrirProjet(page, 'Messagerie');

    // Depuis la fiche de la mise en production : l'espace « Déroulés » n'existe pas encore.
    await page.keyboard.press('Control+k');
    await page.keyboard.type(mep.title);
    await page.getByRole('option', { name: /Bascule de la messagerie/ }).first().click();
    const encart = page.getByTestId('item-runsheets');
    await encart.getByRole('button', { name: 'Préparer un déroulé' }).click();
    const creer = page.getByRole('dialog', { name: 'Ajouter : Déroulé' });
    await expect(creer.getByLabel('Nom')).toHaveValue('Bascule de la messagerie');
    await creer.getByRole('button', { name: 'Créer le déroulé' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Déroulé heure par heure' });
    await expect(fenetre.getByText('Aucune étape')).toBeVisible();

    const ajouter = async (nom: string, minutes: string, bouton = 'Ajouter une étape', point = false) => {
      await fenetre.getByRole('button', { name: bouton, exact: true }).click();
      const d = page.getByRole('dialog', { name: /^Ajouter une étape/ });
      if (point) await d.getByLabel('Point de décision').check();
      await d.getByLabel(point ? 'Question à trancher' : 'Nom', { exact: false }).first().fill(nom);
      await d.getByLabel('Durée (minutes)').fill(minutes);
      await d.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await expect(d).toHaveCount(0);
      // L'heure proposée à l'étape suivante part de la dernière étape montrée : attendre celle-ci.
      await expect(page.locator(`tr[data-step="${nom}"]`)).toBeVisible();
    };
    await ajouter('Couper les accès', '10');
    await ajouter('Copier les boîtes', '60');
    await ajouter('La copie est-elle complète ?', '5', undefined, true);
    await ajouter('Ouvrir les accès', '10');
    await ajouter('Remettre l’ancien serveur', '20', 'Ajouter une étape de retour');
    const ligne = (nom: string) => page.locator(`tr[data-step="${nom}"]`);
    await expect(ligne('Copier les boîtes')).toContainText('20:10');
    await expect(ligne('Ouvrir les accès')).toContainText('21:15');
    await expect(ligne('Remettre l’ancien serveur')).toContainText('+ 0 min');
    await shot(page, 'd789-fiche');

    // Décaler la suite.
    await page.getByRole('button', { name: 'Gestes de « Copier les boîtes »' }).click();
    await page.getByRole('menuitem', { name: 'Décaler la suite…' }).click();
    await page.getByRole('dialog', { name: 'Décaler la suite' }).getByRole('button', { name: 'Décaler' }).click();
    await expect(ligne('Copier les boîtes')).toContainText('20:25');
    await expect(ligne('Couper les accès')).toContainText('20:00');
    await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await page.keyboard.press('Escape');

    // L'opération a commencé il y a une demi-heure : le début se règle, puis tout se suit depuis l'espace « Déroulés ».
    const [prepare] = await appelPont<Runsheet[]>(page, 'runsheet.list', { projectId });
    const startAt = new Date(Date.now() - 30 * 60_000).toISOString();
    await appelPont(page, 'runsheet.update', { id: prepare!.id, rev: prepare!.rev, title: prepare!.title, startAt, itemId: mep.id, notes: 'Astreinte : poste 4512' });
    await page.reload();
    await ouvrirProjet(page, 'Messagerie');
    await ongletProjet(page, 'Déroulés', { exact: true });
    await page.getByRole('button', { name: /Bascule de la messagerie.*En préparation/ }).click();
    const vue = page.getByTestId('runsheet');
    await expect(vue).toContainText('Astreinte : poste 4512');
    await vue.getByRole('button', { name: 'Lancer le déroulé…' }).click();
    await page.getByRole('dialog', { name: 'Lancer le déroulé ?' }).getByRole('button', { name: 'Lancer' }).click();
    const maintenant = page.getByTestId('runsheet-now');
    await maintenant.getByRole('button', { name: 'Commencer l’étape' }).click();
    await expect(ligne('Couper les accès')).toHaveAttribute('data-state', 'running');
    await expect(ligne('Copier les boîtes')).toContainText('vers');
    await mesurer(page);
    await shot(page, 'd789-en-cours');
    await expect(ligne('Couper les accès')).toContainText(/3[01] min de retard/);
    // Deux étapes à la fois : la seconde se commence depuis son menu.
    await page.getByRole('button', { name: 'Gestes de « Copier les boîtes »' }).click();
    await page.getByRole('menuitem', { name: 'Commencer l’étape' }).click();
    await expect(ligne('Copier les boîtes')).toHaveAttribute('data-state', 'running');
    await maintenant.getByRole('button', { name: 'Terminer l’étape' }).first().click();
    await expect(ligne('Couper les accès')).toHaveAttribute('data-state', 'done');
    // L'étape d'après attend la décision.
    await expect(maintenant).toContainText('À décider');
    await maintenant.getByRole('button', { name: 'Terminer l’étape' }).click();
    await maintenant.getByRole('button', { name: 'On revient en arrière…' }).click();
    await page.getByRole('dialog', { name: 'Revenir en arrière ?' }).getByRole('button', { name: 'Revenir en arrière' }).click();
    await expect(vue).toContainText('Retour en arrière en cours');
    await expect(ligne('Ouvrir les accès')).toHaveAttribute('data-state', 'dropped');
    await expect(maintenant).toContainText('Remettre l’ancien serveur');
    await shot(page, 'd789-retour');
    await maintenant.getByRole('button', { name: 'Commencer l’étape' }).click();
    await maintenant.getByRole('button', { name: 'Terminer l’étape' }).click();
    await maintenant.getByRole('button', { name: 'Terminer le déroulé' }).click();
    await page.getByRole('dialog', { name: 'Terminer le déroulé ?' }).getByRole('button', { name: 'Terminer le déroulé' }).click();
    await expect(vue).toContainText('Terminé, retour en arrière');

    // Une heure oubliée se corrige, avec une note.
    await page.getByRole('button', { name: 'Gestes de « Remettre l’ancien serveur »' }).click();
    await page.getByRole('menuitem', { name: 'Heures réelles et note…' }).click();
    const corriger = page.getByRole('dialog', { name: 'Heures réelles et note' });
    await corriger.getByLabel('Note').fill('Serveur remis sans incident');
    await corriger.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(ligne('Remettre l’ancien serveur')).toContainText('Serveur remis sans incident');
    await mesurer(page);
    await shot(page, 'd789-termine');

    // La copie repart de zéro, et la mise en production n'a pas changé.
    await vue.getByRole('button', { name: 'Autres gestes' }).click();
    await page.getByRole('menuitem', { name: 'Copier le déroulé…' }).click();
    await page.getByRole('dialog', { name: 'Copier le déroulé' }).getByRole('button', { name: 'Copier' }).click();
    await expect(page.getByTestId('runsheet')).toContainText('(répétition)');
    await expect(ligne('Couper les accès')).toHaveAttribute('data-state', 'todo');
    await page.getByRole('button', { name: 'Tous les déroulés' }).click();
    await expect(page.locator('.runsheets-item')).toHaveCount(2);
    await shot(page, 'd789-liste');
    expect((await appelPont<Item>(page, 'items.get', { id: mep.id })).rev).toBe(mep.rev);
  } finally {
    await app.close();
  }
});
