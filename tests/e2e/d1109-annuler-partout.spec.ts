/** D-1109, dans l'application construite : « Annuler » et « Rétablir » dans un sondage, un formulaire, un tableau de bord, un rapport et un modèle de projet. */
import { expect, test, type Locator } from '@playwright/test';
import { api, ouvrirSondages } from '../fixtures/sondages/e2e';
import { shot } from './app';
import { ajouterEncart, encart, gesteEncart } from './helpers/encarts';
import { partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const annuler = (dans: Locator) => dans.getByRole('button', { name: 'Annuler la dernière modification' });
const retablir = (dans: Locator) => dans.getByRole('button', { name: 'Rétablir la modification annulée' });

test('un geste de trop se défait partout où l’on compose', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('Annuler');
  const contenu = page.locator('#contenu');
  const dialog = page.getByRole('dialog');

  await test.step('sondage : une question retirée revient, même après l’enregistrement', async () => {
    await page.getByRole('button', { name: 'Nouveau sondage' }).click();
    await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
    const editeur = page.locator('[data-survey="editeur"]');
    const questions = editeur.locator('[data-survey-edit]');
    await expect(annuler(editeur)).toHaveAttribute('aria-disabled', 'true');
    const avant = await questions.count();
    await editeur.getByRole('button', { name: 'Retirer la question 1', exact: true }).click();
    await expect(questions).toHaveCount(avant - 1);
    await editeur.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(editeur.getByText('Modifications non enregistrées.')).toHaveCount(0);
    await annuler(editeur).click();
    await expect(questions).toHaveCount(avant);
    await shot(page, 'annuler-sondage');
    await page.keyboard.press('Control+y');
    await expect(questions).toHaveCount(avant - 1);
    await page.keyboard.press('Control+z');
    await expect(questions).toHaveCount(avant);
    await editeur.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(editeur.getByText('Modifications non enregistrées.')).toHaveCount(0);
  });

  await test.step('formulaire : changer ce que crée la réponse refait les questions, et se défait', async () => {
    await ongletProjet(page, 'Formulaires', { exact: true });
    await page.getByRole('button', { name: 'Nouveau formulaire' }).click();
    const sorte = dialog.getByLabel('La réponse crée');
    const depart = await sorte.inputValue();
    await dialog.getByRole('button', { name: 'Retirer la question 1', exact: true }).click();
    const restantes = await dialog.locator('[data-survey-edit]').count();
    await sorte.selectOption({ label: 'Risque' });
    await shot(page, 'annuler-formulaire');
    await annuler(dialog).click();
    await expect(sorte).toHaveValue(depart);
    await expect(dialog.locator('[data-survey-edit]')).toHaveCount(restantes);
    await page.keyboard.press('Control+z');
    await expect(dialog.locator('[data-survey-edit]')).toHaveCount(restantes + 1);
    // Tout est défait : la fenêtre se ferme sans rien demander.
    await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });

  await test.step('tableau de bord : un encart retiré revient à sa place', async () => {
    await ongletProjet(page, 'Tableau de bord');
    await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
    const barre = page.getByTestId('dashboard-customize');
    const ordre = () => page.locator('.blocks > .block').evaluateAll((els) => els.map((e) => e.getAttribute('data-block')));
    const avant = await ordre();
    await gesteEncart(page, 'Avancement', 'Retirer');
    await ajouterEncart(page, 'Graphique : Éléments par statut');
    await expect(encart(page, 'Éléments par statut')).toHaveCount(1);
    // Au clavier, deux fois de suite : le curseur reste sur le bouton.
    await annuler(barre).focus();
    await page.keyboard.press('Enter');
    await expect(encart(page, 'Éléments par statut')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect.poll(ordre).toEqual(avant);
    await expect(annuler(barre)).toBeFocused();
    await shot(page, 'annuler-tableau-de-bord');
    await retablir(barre).click();
    await expect(encart(page, 'Avancement')).toHaveCount(0);
    await annuler(barre).click();
    await barre.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(barre).toHaveCount(0);
  });

  await test.step('rapport : annuler enregistre aussi ; un changement venu d’ailleurs vide la pile', async () => {
    await rubrique(page, 'Rapports');
    await page.getByRole('button', { name: /^Santé des projets/ }).click();
    await page.getByRole('button', { name: 'Modifier', exact: true }).click();
    type Rapport = { id: string; rev: number; name: string; definition: { widgets: { id: string }[]; includeClosed: boolean } };
    const lire = async () => (await api<Rapport[]>(page, 'portfolio.reports'))[0]!;
    const avant = (await lire()).definition.widgets.map((w) => w.id);
    const barre = contenu.locator('.report-toolbar');
    await gesteEncart(page, 'Projets', 'Retirer');
    await dialog.getByRole('button', { name: 'Retirer', exact: true }).click();
    await expect.poll(async () => (await lire()).definition.widgets.length).toBe(avant.length - 1);
    await page.getByLabel('Compter aussi les projets clôturés et archivés').check();
    await expect.poll(async () => (await lire()).definition.includeClosed).toBe(true);
    await annuler(barre).click();
    await annuler(barre).click();
    await expect.poll(async () => (await lire()).definition.widgets.map((w) => w.id)).toEqual(avant);
    expect((await lire()).definition.includeClosed).toBe(false);
    await shot(page, 'annuler-rapport');
    await expect(retablir(barre)).not.toHaveAttribute('aria-disabled', 'true');
    const r = await lire();
    await api(page, 'portfolio.saveReport', { id: r.id, rev: r.rev, name: 'Nom donné ailleurs', definition: r.definition });
    await expect(page.getByLabel('Nom du rapport')).toHaveValue('Nom donné ailleurs');
    await expect(retablir(barre)).toHaveAttribute('aria-disabled', 'true');
  });

  await test.step('modèle de projet : un élément ajouté, un jour tapé', async () => {
    await partie(page, 'Studio');
    await rubrique(page, 'Modèles');
    await page.locator('[data-create="project"]').click();
    await page.locator('[data-create="from-method"]').click();
    await dialog.getByLabel('Nom du modèle').fill('Salon');
    await dialog.getByRole('button', { name: 'Créer et composer' }).click();
    const editeur = page.getByTestId('project-template-editor');
    const saisie = page.getByLabel('Titre à ajouter');
    for (const t of ['Réserver', 'Inviter']) {
      await saisie.fill(t);
      await saisie.press('Enter');
    }
    await expect(page.locator('[data-template-item]')).toHaveCount(2);
    await annuler(editeur).click();
    await expect(page.locator('[data-template-item]')).toHaveCount(1);
    const fin = editeur.locator('.project-template-phases input').first();
    if (await fin.count()) {
      await fin.fill('12');
      await annuler(editeur).click();
      await expect(fin).toHaveValue('');
    }
    await editeur.getByLabel('Description des projets créés').pressSequentially('Un salon par an');
    await annuler(editeur).click();
    await expect(editeur.getByLabel('Description des projets créés')).toHaveValue('');
    await shot(page, 'annuler-modele');
    await editeur.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(editeur.getByText('Tout est enregistré')).toBeVisible();
    await annuler(editeur).click();
    await expect(page.locator('[data-template-item]')).toHaveCount(0);
    await expect(editeur.getByText('Modifications non enregistrées')).toBeVisible();
  });
  expect(projectId).toBeTruthy();
  await app.close();
});
