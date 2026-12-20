/**
 * Chantier D5 de l'audit du 18/12/2026 (GES-02, PAR-06, VIS-11), Méthode simple, fenêtre 1366×768 :
 * - Liste des actions : la pastille « À faire » ouvre le menu des statuts ; « En cours » est écrit sans ouvrir la fiche (1 clic + 1 choix) ;
 * - fiche enregistrée : « Fermer » seul au pied, aucun bouton bleu ; « Annuler » et « Enregistrer » dès qu'un champ change ;
 * - « Plus d'options » replié à l'ouverture ; la liste « Parent » d'une action ne propose ni risque, ni réunion, ni décision ;
 * - fiche d'une réunion : ni découpage, ni avancement réel, ni copie, ni aide « À quoi sert l'étape ? » ;
 * - barre de mise en forme en icônes, nommées pour le lecteur d'écran et par une bulle d'aide.
 * Mesures et captures : `test-results/d5-fiche-element/`.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { fermerFiche, plusDOptions } from './helpers/fiche';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

interface Item { id: string; ref: string; state: string | null; projectId: string }

const SORTIE = join(process.cwd(), 'test-results', 'd5-fiche-element');

test('fiche d’un élément resserrée et statut changé depuis la liste', async () => {
  test.setTimeout(300_000);
  mkdirSync(SORTIE, { recursive: true });
  const mesures: Record<string, unknown> = {};
  const s = sandbox();
  const { app, page } = await launch(s);
  await fenetre(app, 1366, 768, 1);
  await page.getByLabel('Nom de l’espace').fill('Fiches');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Fiches'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet fiches');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: '+ Tâche' }).click();
  await dialog.locator('#item-title').fill('Préparer la recette');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const [action] = (await appelPont<Item[]>(page, 'items.list', { projectId: (await appelPont<{ id: string }[]>(page, 'projects.list'))[0]!.id })).filter((i) => i.ref.startsWith('A-'));
  const projectId = action!.projectId;
  // Éléments d'autres types : ils ne doivent pas être proposés comme parent d'une action.
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const autres: [string, string, Record<string, unknown>][] = [
    ['action', 'Rédiger le cahier', {}],
    ['risque', 'Retard du prestataire', {}],
    ['reunion', 'Comité de suivi', { date_reunion: aujourdhui }],
    ['decision', 'Choisir l’outil', {}],
  ];
  for (const [typeKey, title, fields] of autres) await appelPont(page, 'items.create', { projectId, typeKey, title, fields });

  // --- PAR-06 : statut depuis la liste ---
  await ongletProjet(page, 'Liste des tâches');
  const row = page.locator(`tr[data-item-ref="${action!.ref}"]`);
  const pastille = row.getByTestId('list-state-button');
  await expect(pastille).toHaveAccessibleName(`À faire : changer le statut de ${action!.ref}`);
  await pastille.click();
  await page.getByRole('menuitem', { name: 'En cours', exact: true }).click();
  await expect.poll(async () => (await appelPont<Item>(page, 'items.get', { id: action!.id })).state).toBe('en_cours');
  await expect(row.locator('[data-state]')).toHaveAttribute('data-state', 'en_cours');
  await expect(dialog).toHaveCount(0); // aucune fiche ouverte
  await page.screenshot({ path: join(SORTIE, 'liste-statut.png') });
  // « Ouvrir la fiche » reste au bas du menu.
  await pastille.click();
  await expect(page.getByRole('menuitem', { name: 'Ouvrir la fiche' })).toBeVisible();
  await page.keyboard.press('Escape');

  // --- GES-02 : fiche enregistrée, un seul geste de fermeture, aucun bouton bleu ---
  await row.getByRole('button', { name: 'Préparer la recette' }).click();
  await expect(dialog.getByTestId('item-state-now')).toBeVisible();
  await expect(dialog.getByTestId('item-save-state')).toHaveText('Toutes les modifications sont enregistrées');
  await expect(dialog.getByTestId('item-close')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  await expect(dialog.locator('.btn-primary:visible')).toHaveCount(0);
  await expect(dialog.getByTestId('item-save-rule')).toHaveText('Un clic sur un statut l’enregistre aussitôt.');
  await expect(dialog.getByRole('button', { name: 'Publier' })).not.toHaveClass(/btn-primary/);
  // Repli fermé ; hauteur de la colonne de droite mesurée.
  await expect(dialog.getByTestId('item-more-options')).not.toHaveAttribute('open', '');
  await expect(dialog.getByTestId('checklist-block')).toBeHidden();
  mesures['colonne-droite-px'] = await dialog.locator('.editor-side').evaluate((el) => Math.round(el.getBoundingClientRect().height));
  mesures['fiche-defilement-px'] = await dialog.locator('.modal-body').evaluate((el) => el.scrollHeight);
  await page.screenshot({ path: join(SORTIE, 'fiche-action.png') });
  // Barre de mise en forme : icônes nommées. U1 (D-477) : la description d'une tâche est sous « Plus de détails », replié tant qu'elle est vide.
  await dialog.locator('details[data-section="more-details"] > summary').click();
  const bar = dialog.getByRole('toolbar', { name: 'Mise en forme de la description' });
  await expect(bar.getByRole('button', { name: 'Gras', exact: true })).toHaveAttribute('title', 'Gras');
  await expect(bar.getByRole('button', { name: 'Gras', exact: true }).locator('.rich-icon')).toHaveText('G');
  // Un champ change : « Annuler » et « Enregistrer » paraissent.
  await dialog.locator('#item-title').fill('Préparer la recette fonctionnelle');
  await expect(dialog.getByTestId('item-save-state')).toHaveText('Modifications non enregistrées');
  await expect(dialog.locator('.modal-footer').getByRole('button', { name: 'Annuler' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();

  // --- Parent proposé : actions seulement (pas de livrable dans la Méthode simple) ---
  await row.getByRole('button', { name: 'Préparer la recette fonctionnelle' }).click();
  await plusDOptions(dialog);
  const options = await dialog.getByTestId('wbs-parent').locator('option').allTextContents();
  mesures['parent-options'] = options;
  expect(options.some((o) => o.includes('Rédiger le cahier'))).toBe(true);
  for (const absent of ['Retard du prestataire', 'Comité de suivi', 'Choisir l’outil']) expect(options.some((o) => o.includes(absent))).toBe(false);
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();

  // --- Fiche d'une réunion : sections sans objet retirées ---
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('#contenu').getByRole('button', { name: /Comité de suivi/ }).first().click();
  await page.locator('#contenu').getByRole('button', { name: 'Fiche et statut' }).first().click();
  await expect(dialog.getByTestId('item-state-now')).toBeVisible();
  await plusDOptions(dialog);
  await expect(dialog.getByTestId('item-more-options')).toContainText('Historique');
  // Copie d'une réunion retirée (confirmé par le propriétaire le 20/12/2026).
  for (const absent of ['wbs-section', 'item-progress', 'card-reuse', 'item-phase-more']) await expect(dialog.getByTestId(absent)).toHaveCount(0);
  await page.screenshot({ path: join(SORTIE, 'fiche-reunion.png') });
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();
  writeFileSync(join(SORTIE, 'mesures.json'), JSON.stringify(mesures, null, 2));
  await app.close();
});
