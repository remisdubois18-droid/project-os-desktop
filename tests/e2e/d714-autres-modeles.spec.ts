/** D-714 à D-716, dans l'application assemblée : garder une page, un rapport, un sondage et une tâche, puis s'en servir dans un autre projet. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { autresGestes } from './helpers/autres-gestes';
import { deplierPlusOptions } from './helpers/blocs-replies';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { geste } from './helpers/modeles';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { appelPont } from './helpers/pont';
import { ajouterDocument } from './helpers/documents';

interface Item {
  id: string;
  title: string;
  parentId: string | null;
  fields: Record<string, unknown>;
}

test('D-714 à D-716 : garder ce qui est fait, le reprendre dans un autre projet', async () => {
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
  const sain = async (ecran: string) => {
    const v = graves((await mesurerAccessibilite(page)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  const fenetre = (name: string) => page.getByRole('dialog', { name });

  const projet = (name: string) => appelPont<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple' });
  const un = await projet('Agence');
  const deux = await projet('Entrepôt');
  await appelPont(page, 'documents.createPage', { projectId: un.id, typeKey: 'document', title: 'Mode d’emploi', blocks: [{ kind: 'heading', text: 'Avant de partir', level: 1 }, { kind: 'text', text: 'Fermer les volets.', role: 'todo' }, { kind: 'image', picture: 'plan', alt: 'Plan des volets', width: 80, height: 40 }], pictures: [{ id: 'plan', data: makePng(400, 200).toString('base64') }] });
  await appelPont(page, 'survey.create', { projectId: un.id, mode: 'named', questionnaire: { title: 'Avis sur l’accueil', intro: '', info: '', questions: [{ field: { key: 'q1', label: 'Qu’améliorer ?', type: 'longtext' } }] } });
  const tache = (title: string, debut: string, echeance: string, responsable: string, parentId?: string) => appelPont<Item>(page, 'items.create', { projectId: un.id, typeKey: 'action', title, fields: { debut, echeance, responsable }, ...(parentId ? { parentId } : {}) });
  const haut = await tache('Accueillir', '2027-03-01', '2027-03-12', 'Camille Petit');
  await tache('Préparer le poste', '2027-03-01', '2027-03-03', 'Alex Bernard', haut.id);

  // La page « Modèles » dit où trouver ce qui se garde.
  await rubrique(page, 'Modèles');
  await expect(page.getByTestId('templates-hub')).toContainText('Aucun modèle pour l’instant');
  await shot(page, 'd714-01-vide');
  await sain('rubrique vide');

  // Une page.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Agence');
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.getByRole('button', { name: /Mode d’emploi/ }).first().click();
  await page.getByRole('button', { name: 'Modifier dans Project OS' }).first().click();
  await expect(page.getByTestId('native-editor')).toBeVisible();
  await expect(page.getByTestId('page-input')).toBeFocused();
  await page.getByTestId('native-menu').click();
  await page.getByTestId('native-keep').click();
  await expect(fenetre('Garder un modèle de page').getByLabel('Nom du modèle')).toHaveValue('Mode d’emploi');
  await expect(fenetre('Garder un modèle de page').getByLabel('Nom du modèle')).toBeFocused();
  await shot(page, 'd715-01-garder-page');
  await sain('garder une page');
  await fenetre('Garder un modèle de page').getByRole('button', { name: 'Garder le modèle' }).click();
  await expect(fenetre('Garder un modèle de page')).toBeHidden();

  // Un sondage.
  await page.keyboard.press('Escape');
  await ongletProjet(page, 'Sondages');
  await page.locator('[data-survey="liste"]').getByRole('button', { name: /Avis sur l’accueil/ }).click();
  await page.getByRole('button', { name: 'Garder comme modèle…' }).click();
  await shot(page, 'd715-02-garder-sondage');
  await fenetre('Garder un modèle de sondage').getByRole('button', { name: 'Garder le modèle' }).click();
  await expect(fenetre('Garder un modèle de sondage')).toBeHidden();

  // Une tâche et sa sous-tâche.
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('button', { name: 'Accueillir', exact: true }).first().click();
  await deplierPlusOptions(page.getByRole('dialog'));
  await page.getByTestId('card-reuse-keep').click();
  const tacheGardee = fenetre('Garder un modèle de tâche');
  await expect(tacheGardee.getByTestId('keep-task-counts')).toContainText('2 éléments');
  await tacheGardee.getByLabel(/^Camille Petit/).fill('Responsable');
  await tacheGardee.getByLabel(/^Alex Bernard/).fill('Technicien');
  await shot(page, 'd716-01-garder-tache');
  await sain('garder une tâche');
  await tacheGardee.getByRole('button', { name: 'Garder le modèle' }).click();
  await expect(tacheGardee).toBeHidden();
  await page.keyboard.press('Escape');

  // Un rapport.
  await rubrique(page, 'Rapports');
  await page.getByRole('button', { name: /^Santé des projets/ }).click();
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  await autresGestes(page);
  await page.getByRole('button', { name: 'Garder comme modèle…' }).click();
  await fenetre('Garder un modèle de rapport').getByLabel('Nom du modèle').fill('Point du mois');
  await shot(page, 'd715-03-garder-rapport');
  await fenetre('Garder un modèle de rapport').getByRole('button', { name: 'Garder le modèle' }).click();
  await expect(fenetre('Garder un modèle de rapport')).toBeHidden();
  await page.getByRole('button', { name: 'Terminer' }).click();
  await page.getByRole('button', { name: 'Nouveau rapport' }).click();
  await shot(page, 'd715-04-nouveau-rapport');
  await page.getByRole('button', { name: /^Point du mois/ }).click();
  await expect(page.getByRole('region', { name: 'Projets par météo' }).or(page.locator('.block')).first()).toBeVisible();

  // Le Studio les range par sorte et les montre.
  await rubrique(page, 'Modèles');
  for (const t of ['Mode d’emploi', 'Point du mois', 'Avis sur l’accueil', 'Accueillir']) await expect(page.locator(`[data-template="${t}"]`)).toBeVisible();
  await shot(page, 'd714-02-liste');
  await sain('rubrique remplie');
  await page.locator('[data-template="Accueillir"] .studio-home-row').click();
  await expect(page.getByTestId('task-template-editor')).toContainText('Préparer le poste');
  await shot(page, 'd714-03-apercu');
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();

  // Dans l'autre projet : la tâche au jour choisi, avec d'autres personnes.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Entrepôt');
  await page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' }).click();
  await page.getByTestId('create-from-template').click();
  const depuis = fenetre('Créer depuis un modèle');
  await depuis.getByLabel('Modèle').selectOption({ label: 'Accueillir' });
  await depuis.getByLabel('Date de début').fill('2027-06-07');
  await pickPerson(depuis.getByLabel('Technicien'), 'Sacha Morel');
  await expect(depuis.getByTestId('task-template-preview')).toContainText('Du 07/06/2027 au 18/06/2027.');
  await shot(page, 'd716-02-creer');
  await sain('créer depuis un modèle');
  await depuis.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(depuis).toBeHidden();
  const items = await appelPont<Item[]>(page, 'items.list', { projectId: deux.id });
  const cree = items.find((i) => i.title === 'Accueillir')!;
  expect(items.map((i) => [i.title, i.parentId ?? null]).sort()).toEqual([['Accueillir', null], ['Préparer le poste', cree.id]]);
  expect(items.find((i) => i.title === 'Préparer le poste')!.fields).toMatchObject({ debut: '2027-06-07', echeance: '2027-06-09', responsable: 'Sacha Morel' });
  // La fiche créée s'ouvre.
  await expect(page.getByRole('dialog')).toContainText('Accueillir');
  await shot(page, 'd716-03-cree');
  await page.keyboard.press('Escape');

  // La page et le sondage.
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Écrire une page');
  await fenetre('Écrire une page').getByLabel('Titre de la page').fill('Consignes');
  await fenetre('Écrire une page').getByRole('radio', { name: /^Mode d’emploi Votre modèle/ }).check();
  await shot(page, 'd715-05-ecrire-page');
  await fenetre('Écrire une page').getByRole('button', { name: 'Créer la page' }).click();
  await expect(page.getByTestId('native-editor')).toContainText('Avant de partir');
  // D-737 : l'image de la page a suivi, par le modèle.
  await expect(page.getByTestId('native-editor').getByRole('img', { name: 'Plan des volets' })).toBeVisible();
  await page.keyboard.press('Escape');
  await ongletProjet(page, 'Sondages');
  await page.getByRole('button', { name: 'Nouveau sondage' }).click();
  await fenetre('Nouveau sondage').getByRole('radio', { name: /^Avis sur l’accueil/ }).check();
  await shot(page, 'd715-06-nouveau-sondage');
  await fenetre('Nouveau sondage').getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.locator('[data-survey="liste"]')).toContainText('Avis sur l’accueil');

  // Archivé : on ne le propose plus.
  await rubrique(page, 'Modèles');
  await geste(page, 'Avis sur l’accueil', 'Archiver');
  await expect(page.locator('[data-template="Avis sur l’accueil"]')).toHaveCount(0);
  await app.close();
});
