/**
 * W3-1 — parcours 1 « sans IA », de l'installation à l'archivage, vu comme le ferait un chef de projet non informaticien.
 * Tout se joue par l'écran (clics, clavier, champs) sur l'application Electron assemblée.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, sandbox, shot } from './app';
import { controlerEcran, fenetre } from './helpers/w3-1-ecran';

test('W3-1 parcours 1 : de l’espace neuf à l’archivage', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const today = isoToday();
  const dialog = () => page.getByRole('dialog');
  let { app, page } = await launch(s);
  await fenetre(app);
  const nav = () => page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // 1. Premier lancement : accueil, espace neuf.
  await expect(page.getByRole('heading', { name: 'Créer un espace de travail' })).toBeVisible();
  await controlerEcran(page, 'Accueil');
  await page.getByLabel('Nom de l’espace').fill('Cabinet DSI');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Cabinet DSI'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Cabinet DSI');
  await controlerEcran(page, 'Mon travail (espace neuf)');
  await expect(page.getByText('Aucun projet pour l’instant')).toBeVisible();
  // Choix du menu : « Personne seule », au clavier.
  await page.getByRole('button', { name: 'Choisir « Personne seule »' }).click();
  await controlerEcran(page, 'Mon travail après le choix du menu');
  await shot(page, 'w3-1-02-espace-neuf');

  // 2. Choisir une méthode fournie, créer un projet guidé.
  await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
  await controlerEcran(page, 'Choix de la méthode');
  await shot(page, 'w3-1-03-choix-methode');
  await page.getByRole('radio', { name: /Méthode par phases/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await controlerEcran(page, 'Création du projet');
  await page.getByLabel('Nom du projet').fill('Déploiement messagerie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Déploiement messagerie/ })).toBeVisible();
  await controlerEcran(page, 'Projet créé');
  const etapes = page.getByRole('list', { name: 'Étapes du projet' });
  await expect(etapes.locator('[aria-current="step"]')).toContainText('Cadrage');

  // 3. Éléments : un livrable, deux actions ; cartes du Kanban ; vues.
  const onglet = (nom: string) => page.getByRole('tab', { name: nom, exact: true });
  await onglet('Livrables').click();
  await page.getByRole('button', { name: '+ Livrable' }).click();
  await dialog().getByLabel('Titre').fill('Note d’objectifs');
  await dialog().getByRole('button', { name: 'Créer' }).click();
  await expect(dialog()).toBeHidden();
  await controlerEcran(page, 'Liste des livrables');
  await onglet('Actions').click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog().getByLabel('Titre').fill('Recenser les boîtes aux lettres');
  await dialog().getByLabel('Responsable', { exact: true }).fill('Alex');
  await dialog().getByLabel('Échéance').fill(today);
  await controlerEcran(page, 'Fenêtre de création d’une action');
  await dialog().getByRole('button', { name: 'Créer' }).click();
  await expect(dialog()).toBeHidden();
  await controlerEcran(page, 'Liste des actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Recenser les boîtes aux lettres');

  await onglet('Kanban').click();
  const colonne = page.locator('.kanban-col[aria-label="Colonne À faire"]');
  await colonne.getByRole('button', { name: '+ Ajouter une carte' }).click();
  await page.getByLabel('Titre de la carte').fill('Préparer le calendrier de bascule');
  await page.keyboard.press('Enter');
  await expect(colonne.locator('.kanban-card[data-item-ref="A-2"]')).toContainText('Préparer le calendrier de bascule');
  await page.keyboard.press('Escape');
  await controlerEcran(page, 'Kanban');
  await shot(page, 'w3-1-04-kanban');
  await onglet('Planning').click();
  await expect(page.locator('.timeline-row[data-item-ref="A-1"]')).toBeVisible();
  await controlerEcran(page, 'Planning');
  await onglet('Calendrier').click();
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-1"]`)).toContainText('Recenser les boîtes aux lettres');
  await controlerEcran(page, 'Calendrier');
  await shot(page, 'w3-1-05-calendrier');
  // Clavier : Entrée ouvre la fenêtre depuis le bouton, Tab reste dans la fenêtre, Échap la ferme et rend le focus.
  await onglet('Actions').click();
  const plus = page.getByRole('button', { name: '+ Action' });
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(dialog()).toBeVisible();
  await expect(dialog().getByLabel('Titre')).toBeFocused();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog().evaluate((d) => d.contains((globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement as never)), 'Tab sort de la fenêtre').toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
  await expect(plus).toBeFocused();

  // 4. Étapes et points de validation : jalon refusé (motif), puis validé sans exception.
  await onglet('Étapes et jalons').click();
  await controlerEcran(page, 'Étapes et jalons');
  await shot(page, 'w3-1-06-etapes-jalons');
  await expect(page.locator('.check-ko').first()).toContainText('Au moins un livrable du cadrage est validé.');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await controlerEcran(page, 'Décision du jalon');
  await dialog().getByRole('radio', { name: 'Refusé' }).check();
  // Un refus sans motif : le bouton reste inactif ; l'écran dit pourquoi.
  await expect(dialog().getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await dialog().getByLabel('Motif du refus').fill('Objectifs à reformuler');
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.locator('.decision-history')).toContainText('Objectifs à reformuler');
  await page.locator('.check-failing').getByRole('button', { name: /Note d’objectifs/ }).click();
  await dialog().getByRole('button', { name: 'Validé' }).click();
  await dialog().getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog().getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(etapes.locator('[aria-current="step"]')).toContainText('Réalisation');
  await controlerEcran(page, 'Étape Réalisation');
  // 5. Document généré depuis un modèle (modèle d'exemple proposé par l'onglet Documents).
  await onglet('Documents').click();
  await controlerEcran(page, 'Documents (vide)');
  await shot(page, 'w3-1-07-documents');
  const offre = page.locator('[data-example-model="offer"]');
  await offre.getByRole('button', { name: 'Ajouter le modèle d’exemple' }).click();
  const generer = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(generer).toBeVisible();
  await controlerEcran(page, 'Générer un document');
  await generer.getByLabel('Titre du document').fill('Suivi de la bascule');
  await generer.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(generer).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(1);
  await controlerEcran(page, 'Document généré');
  await shot(page, 'w3-1-08-document-genere');
  await app.close();
});
