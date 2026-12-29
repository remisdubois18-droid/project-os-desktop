/** D-695 à D-697, dans l'application assemblée : composer un modèle, en tirer un projet daté et réparti, puis garder ce projet comme modèle. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { graves, decrire, mesurerAccessibilite } from './helpers/accessibilite';
import { autresGestes } from './helpers/autres-gestes';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { geste } from './helpers/modeles';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { appelPont } from './helpers/pont';

interface Item {
  id: string;
  title: string;
  fields: Record<string, unknown>;
}

test('D-695 à D-697 : du modèle au projet, et retour', async () => {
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

  // Sans modèle, la page « Projets » mène au Studio.
  await rubrique(page, 'Projets');
  await autresGestes(page, 'Autres façons de créer');
  await page.getByTestId('from-template-open-dialog').click();
  await dialog.getByRole('button', { name: 'Créer un modèle' }).click();
  await expect(page.getByRole('heading', { name: 'Nouveau modèle de projet' })).toBeVisible();

  // Composer, depuis l'accueil du Studio.
  await rubrique(page, 'Modèles');
  await shot(page, 'd695-01-accueil');
  await page.locator('[data-create="project"]').click();
  await page.locator('[data-create="from-method"]').click();
  await dialog.getByLabel('Nom du modèle').fill('Changement d’un logiciel');
  await dialog.getByRole('button', { name: 'Créer et composer' }).click();
  const editeur = page.getByTestId('project-template-editor');
  await expect(editeur).toBeVisible();
  await editeur.getByRole('button', { name: 'Ajouter un rôle' }).click();
  await expect(page.getByLabel('Nom du rôle 1')).toBeFocused();
  await page.keyboard.type('Technicien');
  const ajouter = async (titre: string, duree: string, apres?: string) => {
    await editeur.getByRole('button', { name: 'Ajouter un élément' }).click();
    await dialog.getByLabel('Titre').fill(titre);
    await dialog.getByLabel('Durée (jours de travail)').fill(duree);
    if (apres) await dialog.getByLabel('Commence après').selectOption({ label: apres });
    await dialog.getByLabel(/\(rôle\)/).first().selectOption({ label: 'Technicien' });
    if (apres) await shot(page, 'd697-01-element');
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  await ajouter('Préparer', '3');
  await ajouter('Installer', '4', 'Préparer');
  const installer = page.locator('[data-template-item="Installer"]');
  await expect(installer).toContainText('Jour 4 à 7');
  // Une durée allongée repousse la suite.
  await page.locator('[data-template-item="Préparer"]').getByRole('button', { name: 'Préparer', exact: true }).click();
  await dialog.getByLabel('Durée (jours de travail)').fill('5');
  await sain('fenêtre d’un élément');
  await dialog.getByRole('button', { name: 'Appliquer' }).click();
  await expect(installer).toContainText('Jour 6 à 9');
  await shot(page, 'd697-02-editeur');
  await page.getByLabel('Cadrage', { exact: true }).fill('10');
  await sain('éditeur');
  // Quitter sans enregistrer se demande ; Ctrl + S enregistre.
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();
  await dialog.getByRole('button', { name: 'Continuer la saisie' }).click();
  await page.keyboard.press('Control+s');
  await expect(editeur).toContainText('Tout est enregistré');
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();
  await shot(page, 'd695-02-liste');
  await sain('liste');

  // Un rôle laissé « À pourvoir plus tard » devient un profil à pourvoir.
  await geste(page, 'Changement d’un logiciel', 'Créer un projet…');
  await dialog.getByLabel('Nom du projet').fill('Sans équipe');
  await expect(dialog.getByText('devient un profil à pourvoir')).toBeVisible();
  await shot(page, 'd696-02-a-pourvoir');
  await sain('rôle à pourvoir');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const { people } = await appelPont<{ people: { name: string; profile?: boolean }[] }>(page, 'people.list', {});
  expect(people.find((p) => p.name === 'Technicien')).toMatchObject({ profile: true });
  await rubrique(page, 'Modèles');

  // Un projet : début un lundi, fin calculée en jours de travail.
  await geste(page, 'Changement d’un logiciel', 'Créer un projet…');
  await dialog.getByLabel('Nom du projet').fill('Nouvelle messagerie');
  await dialog.getByLabel('Date de début').fill('2027-03-01');
  await pickPerson(dialog.getByLabel('Technicien'), 'Camille Petit');
  await expect(dialog.getByTestId('from-template-preview')).toContainText('2 éléments, 1 enchaînement, 1 rôle');
  await expect(dialog.getByTestId('from-template-preview')).toContainText('12/03/2027'); // fin de l'étape « Cadrage », jour 10
  await shot(page, 'd696-01-creer');
  await sain('fenêtre de création');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const projet = (await appelPont<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Nouvelle messagerie')!;
  const items = await appelPont<Item[]>(page, 'items.list', { projectId: projet.id });
  expect(items.map((i) => i.title).sort()).toEqual(['Installer', 'Préparer']);
  for (const i of items) expect(JSON.stringify(i.fields)).toContain('Camille Petit');
  expect(JSON.stringify(items.find((i) => i.title === 'Installer')!.fields)).toContain('2027-03-08');

  // Retour : le projet devient un modèle, sans le nom de la personne.
  await ongletProjet(page, 'Fiche projet');
  await page.getByTestId('project-template-keep').click();
  await expect(dialog.getByTestId('project-template-counts')).toContainText('2 éléments, 1 enchaînement');
  await dialog.getByLabel(/^Camille Petit/).fill('Intégrateur');
  await dialog.getByLabel('Nom du modèle').fill('Messagerie');
  await shot(page, 'd695-03-garder');
  await sain('fenêtre « Garder »');
  await dialog.getByRole('button', { name: 'Garder le modèle' }).click();
  await expect(dialog).toBeHidden();
  const modeles = await appelPont<{ id: string; title: string }[]>(page, 'projecttemplate.list', {});
  const garde = await appelPont(page, 'projecttemplate.read', { id: modeles.find((m) => m.title === 'Messagerie')!.id });
  expect(JSON.stringify((garde as { content: unknown }).content)).not.toContain('Camille');
  expect(JSON.stringify(garde)).toContain('Intégrateur');

  // « Nouveau projet » le propose ; l'accueil du Studio aussi.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  // D-991 : les modèles sont une façon de commencer, sous leur type de projet.
  await dialog.getByTestId('wizard-starts').getByRole('radio', { name: /^Modèle «/ }).nth(1).check();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByText('Intégrateur')).toBeVisible();
  // « Annuler » ramène au choix du type, le modèle toujours coché.
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog.getByTestId('wizard-starts').getByRole('radio', { name: /^Modèle «/ }).nth(1)).toBeChecked();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await rubrique(page, 'Modèles');
  await page.getByRole('button', { name: /^Messagerie/ }).click();
  await expect(editeur).toContainText('Installer');
  await rubrique(page, 'Modèles');
  await geste(page, 'Messagerie', 'Archiver');
  await expect(page.locator('[data-template="Messagerie"]')).toHaveCount(0);
  await app.close();
});
