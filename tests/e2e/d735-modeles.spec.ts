/**
 * D-735 à D-739, dans l'application assemblée : tout créer depuis « Modèles » (page, rapport, sondage, tâche), corriger, revenir à une version, copier,
 * exporter puis importer, chercher, archiver ; une page garde ses images.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { geste } from './helpers/modeles';
import { appelPont } from './helpers/pont';

const repondre = (app: ElectronApplication, chemin: string) =>
  app.evaluate(({ dialog }, path) => {
    const d = dialog as unknown as Record<string, unknown>;
    d.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
    d.showSaveDialog = async () => ({ canceled: false, filePath: path });
  }, chemin);

test('D-735 à D-739 : tous les modèles au même endroit', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Modèles');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Modeles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Modèles');
  const dialog = page.getByRole('dialog');
  const sain = async (ecran: string) => {
    const v = graves((await mesurerAccessibilite(page)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  const hub = page.getByTestId('templates-hub');
  const ligne = (nom: string) => hub.locator(`[data-template="${nom}"]`);
  const nouveau = async (sorte: string, nom: string, depart?: string) => {
    await rubrique(page, 'Modèles');
    await hub.locator(`[data-create="${sorte}"]`).click();
    await dialog.getByLabel('Nom du modèle').fill(nom);
    if (depart) await dialog.getByLabel('Point de départ').selectOption({ label: depart });
    await dialog.getByRole('button', { name: /^Créer et / }).click();
    await expect(page.getByRole('heading', { name: nom, level: 1 })).toBeVisible();
  };
  const enregistrer = async () => {
    await page.keyboard.press('Control+s');
    await expect(page.locator('.template-frame-head')).toContainText('Tout est enregistré');
  };

  await rubrique(page, 'Modèles');
  await expect(hub).toContainText('Aucun modèle pour l’instant');
  await sain('page vide');

  // Une page, avec une image.
  await nouveau('page', 'Mode d’emploi', 'Mode d’emploi');
  await expect(page.getByTestId('page-input')).toContainText('Avant de commencer');
  await page.getByTestId('page-input').locator('p').first().click();
  await page.keyboard.type('Fermer les volets.');
  await page.evaluate(`{
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(${JSON.stringify([...makePng(400, 200)])})], 'plan', { type: 'image/png' }));
    document.querySelector('.page-input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }`);
  await expect(page.getByTestId('page-input').locator('.page-widget-image img')).toBeVisible();
  await page.getByTestId('page-input').getByLabel('Description de l’image').fill('Plan des volets');
  await shot(page, 'd736-01-page');
  await sain('éditeur de page');
  await enregistrer();
  await page.getByTestId('page-input').getByText('Fermer les volets.').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Puis éteindre.');
  await enregistrer();

  // Un sondage : une question de plus.
  await nouveau('survey', 'Après une formation', 'Retour d’expérience');
  await page.getByRole('button', { name: 'Ajouter une question' }).click();
  await shot(page, 'd736-02-sondage');
  await sain('éditeur de sondage');
  await enregistrer();

  // Un rapport : un encart de moins.
  await nouveau('report', 'Point du mois', 'Santé des projets');
  await expect(page.locator('.block').first()).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter un encart' }).click();
  await dialog.getByRole('button', { name: /^Ajouter/ }).last().click();
  await expect(dialog).toBeHidden();
  await shot(page, 'd736-03-rapport');
  await sain('éditeur de rapport');
  await enregistrer();

  // Une tâche et ce qui est rangé dessous.
  await nouveau('task', 'Accueillir un nouvel arrivant');
  const tache = page.getByTestId('task-template-editor');
  await tache.getByRole('button', { name: 'Ajouter un élément' }).click();
  await dialog.getByLabel('Titre').fill('Préparer le poste');
  await shot(page, 'd736-04-sous-tache');
  await sain('fenêtre d’une sous-tâche');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(tache.locator('[data-template-item="Préparer le poste"]')).toBeVisible();
  await shot(page, 'd736-05-tache');
  await sain('éditeur de tâche');
  // Partir sans enregistrer se demande.
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();
  await dialog.getByRole('button', { name: 'Continuer la saisie' }).click();
  // Même question par l'onglet déjà ouvert de la partie.
  await page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Studio' }).click();
  await dialog.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(tache.locator('[data-template-item="Préparer le poste"]')).toBeVisible();
  await enregistrer();
  // Accepter de partir ne se demande qu'une fois.
  await page.getByLabel('Nom du modèle').fill('Nom perdu');
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();
  await dialog.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await ligne('Accueillir un nouvel arrivant').locator('.studio-home-row').click();
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();

  // La liste : les quatre, le plus récent d'abord ; chercher, filtrer.
  await expect(hub.locator('.studio-home-title')).toHaveText(['Accueillir un nouvel arrivant', 'Point du mois', 'Après une formation', 'Mode d’emploi']);
  await shot(page, 'd735-01-modeles');
  await sain('liste');
  await hub.getByLabel('Rechercher un modèle').fill('formation');
  await expect(hub.locator('.studio-home-title')).toHaveText(['Après une formation']);
  await hub.getByLabel('Rechercher un modèle').fill('');
  await hub.getByRole('button', { name: 'Page (1)' }).click();
  await expect(hub.locator('.studio-home-title')).toHaveText(['Mode d’emploi']);
  await hub.getByRole('button', { name: 'Tous (4)' }).click();

  // Revenir à la version d'avant.
  await geste(page, 'Mode d’emploi', 'Versions précédentes…');
  await expect(dialog.getByTestId('template-versions')).toContainText('Fermer les volets.');
  await expect(dialog.getByTestId('template-versions')).not.toContainText('Puis éteindre.');
  await shot(page, 'd738-01-versions');
  await sain('versions');
  await dialog.getByRole('button', { name: 'Reprendre cette version' }).click();
  await expect(dialog).toBeHidden();
  const contenu = async (nom: string) => {
    const t = (await appelPont<{ id: string; title: string }[]>(page, 'worktemplate.list', {})).find((x) => x.title === nom)!;
    return JSON.stringify((await appelPont<{ content: unknown }>(page, 'worktemplate.read', { id: t.id })).content);
  };
  expect(await contenu('Mode d’emploi')).not.toContain('Puis éteindre.');
  expect(await contenu('Mode d’emploi')).toContain('Plan des volets');
  expect(JSON.parse(await contenu('Mode d’emploi')).pictures).toHaveLength(1);

  // Effacer pour de bon ce que gardaient les versions.
  await geste(page, 'Mode d’emploi', 'Versions précédentes…');
  await expect(dialog.getByTestId('template-versions')).toContainText('Puis éteindre.');
  await dialog.getByRole('button', { name: 'Tout effacer…' }).click();
  await page.getByRole('button', { name: 'Effacer les versions' }).click();
  await expect(dialog).toBeHidden();
  await geste(page, 'Mode d’emploi', 'Versions précédentes…');
  await expect(dialog).toContainText('Aucune version précédente');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();

  // Copier, renommer.
  await geste(page, 'Mode d’emploi', 'Dupliquer');
  await geste(page, 'Mode d’emploi (copie)', 'Renommer…');
  await dialog.getByLabel('Nom du modèle').fill('Consignes');
  await dialog.getByRole('button', { name: 'Renommer' }).click();
  await expect(ligne('Consignes')).toBeVisible();
  expect(await contenu('Consignes')).toBe(await contenu('Mode d’emploi'));

  // Exporter, puis importer : le même contenu, montré d'abord.
  const fichier = join(s.root, 'Accueillir.posmodele');
  await repondre(app, fichier);
  await geste(page, 'Accueillir un nouvel arrivant', 'Exporter…');
  await expect(page.getByText('Modèle exporté')).toBeVisible();
  expect(readFileSync(fichier, 'utf8')).toContain('Préparer le poste');
  await hub.getByRole('button', { name: 'Importer un modèle…' }).click();
  await shot(page, 'd739-01-importer');
  await dialog.getByRole('button', { name: /^Un modèle de Project OS/ }).click();
  await expect(dialog.getByRole('region', { name: 'Contenu du modèle' })).toContainText('Préparer le poste');
  await dialog.getByLabel('Nom du modèle').fill('Accueil importé');
  await shot(page, 'd739-02-apercu');
  await sain('import');
  await dialog.getByRole('button', { name: 'Garder ce modèle' }).click();
  await expect(page.getByTestId('task-template-editor')).toContainText('Préparer le poste');
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();
  expect(await contenu('Accueil importé')).toBe(await contenu('Accueillir un nouvel arrivant'));

  // Archiver, retrouver, restaurer.
  await geste(page, 'Consignes', 'Archiver');
  await expect(ligne('Consignes')).toHaveCount(0);
  await hub.getByLabel('Afficher les modèles archivés').check();
  await expect(ligne('Consignes')).toContainText('Archivé');
  await geste(page, 'Consignes', 'Voir son contenu…');
  await expect(dialog).toContainText('Fermer les volets.');
  await sain('contenu d’un modèle archivé');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await geste(page, 'Consignes', 'Restaurer');
  await expect(ligne('Consignes')).not.toContainText('Archivé');

  // Les pages qui n'ont pas d'entrée au menu laissent « Modèles » marqué.
  await rubrique(page, 'Modèles de documents');
  await expect(page.getByRole('heading', { name: 'Modèles de documents', level: 1 })).toBeVisible();
  await expect(page.locator('.sidebar [aria-current="page"]')).toHaveText('Modèles');
  await app.close();
});
