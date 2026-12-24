/**
 * Audit du 21/12/2026, chantier « Studio : éditeur de méthode (refonte) » — gestes nouveaux, dans l'application assemblée.
 * STU-09 (« Annuler / Rétablir »), STU-03 (refus de retrait sous le champ), STU-07 (deux étapes de même nom), STU-18 (un seul
 * bloc Réunions), ERG-20 (couleur de l'étape sous son nom), NOV-14 (« Ce que vous pouvez adapter »), et un problème de la
 * liste qui ouvre la bonne fiche repliée.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, optionsCreation, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles, ouvrirVueSimple } from './helpers/studio-reglages';

async function ouvrirBrouillon(nom: string) {
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Gestes');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Gestes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Gestes');
  await rubrique(page, 'Méthodes');
  await ouvrirToutesLesVersions(page);
  await page.getByRole('button', { name: /^Copier « Méthode par phases » v/ }).last().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill(nom);
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
  return { app, page };
}

test('STU-09 et STU-03 : annuler un retrait, le rétablir ; le refus de retirer un champ lu par une règle s’affiche sous le champ', async () => {
  const { app, page } = await ouvrirBrouillon('Atelier gestes');
  const annuler = page.getByRole('button', { name: 'Annuler la dernière modification', exact: true });
  const retablir = page.getByRole('button', { name: 'Rétablir la modification annulée', exact: true });
  await expect(annuler).toBeDisabled();
  await expect(retablir).toBeDisabled();

  // Retirer un champ d'un type, sans confirmation : « Annuler » le remet, « Rétablir » le retire de nouveau, Ctrl+Z le remet.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments', exact: true }).click();
  const champs = page.locator('.studio-fields fieldset.studio-field');
  const avant = await champs.count();
  expect(avant).toBeGreaterThan(1);
  const premier = (await champs.first().locator('legend').innerText()).replace(/^Champ /, '');
  await champs.first().getByRole('button', { name: `Retirer le champ ${premier}`, exact: true }).click();
  await expect(champs).toHaveCount(avant - 1);
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await annuler.click();
  await expect(champs).toHaveCount(avant);
  await expect(champs.first().locator('legend')).toHaveText(`Champ ${premier}`);
  await expect(page.locator('[data-history-note]')).toHaveText('Dernière modification annulée.');
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await retablir.click();
  await expect(champs).toHaveCount(avant - 1);
  await page.locator('#studio-mode-advanced').focus();
  await page.keyboard.press('Control+z');
  await expect(champs).toHaveCount(avant);
  await page.keyboard.press('Control+y');
  await expect(champs).toHaveCount(avant - 1);
  await page.keyboard.press('Control+z');
  await expect(champs).toHaveCount(avant);
  // Une frappe dans un champ de saisie fait une seule entrée : « Annuler » rend le libellé d'avant, d'un coup.
  await champs.first().getByRole('button', { name: `Modifier le champ ${premier}`, exact: true }).click();
  await champs.first().getByLabel('Libellé', { exact: true }).press('End');
  await champs.first().getByLabel('Libellé', { exact: true }).pressSequentially(' modifié');
  await expect(champs.first().locator('legend')).toHaveText(`Champ ${premier} modifié`);
  await annuler.click();
  await expect(champs.first().locator('legend')).toHaveText(`Champ ${premier}`);

  // Une règle de la méthode lit une question du projet : retirer cette question est refusé, et le refus se voit là où l'on a cliqué.
  await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
  await page.getByRole('button', { name: 'Ajouter une règle de la méthode', exact: true }).click();
  const enClair = await page.locator('[data-rule-in-clear]').first().innerText();
  const question = /Si « ([^»]+) »/.exec(enClair)?.[1];
  expect(question, `question lue par la règle neuve (${enClair})`).toBeTruthy();
  await page.getByRole('tab', { name: 'Champs du projet', exact: true }).click();
  const ligne = page.getByRole('group', { name: `Champ ${question}`, exact: true });
  await ligne.getByRole('button', { name: `Retirer le champ ${question}`, exact: true }).click();
  const refus = ligne.locator('[data-field-refusal]');
  await expect(refus).toContainText('Cette question est lue par la règle de la méthode');
  await expect(refus).toBeInViewport();
  await expect(refus).toBeFocused();
  await expect(ligne).toBeVisible(); // rien n'est retiré
  await shot(page, 'refonte-05-refus-sous-le-champ');
  await refus.getByRole('button', { name: 'Aller à la règle' }).click();
  await expect(page.getByRole('tab', { name: 'Règles de la méthode', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-rule]').first()).toBeInViewport();
  await app.close();
});

test('vue simple : un seul bloc Réunions, couleur sous le nom, deux étapes de même nom signalées, « Ce que vous pouvez adapter »', async () => {
  const { app, page } = await ouvrirBrouillon('Atelier vue simple');
  const frise = page.getByRole('region', { name: 'Frise des étapes' });
  await frise.getByRole('button', { name: /^1\. / }).click();
  const panneau = page.locator('section.studio-step-panel');

  // STU-18 : un seul bloc pour les réunions de l'étape (plus de second titre « Réunions » avec un autre message).
  await expect(panneau.getByRole('heading', { name: /^Réunions/ })).toHaveCount(1);
  await expect(panneau).not.toContainText('Aucune réunion de départ pour cette étape.');

  // ERG-20 : la couleur est sur la ligne du nom de l'étape, avant les documents ; une liste de 200 points, sans carré vide.
  const nom = panneau.getByLabel('Nom de l’étape', { exact: true });
  const couleur = panneau.getByLabel('Couleur de l’étape');
  const boiteNom = (await nom.boundingBox())!;
  const boiteCouleur = (await couleur.boundingBox())!;
  const documents = (await panneau.getByRole('heading', { name: 'Documents à fournir' }).boundingBox())!;
  expect(Math.abs(boiteNom.y - boiteCouleur.y)).toBeLessThan(12);
  expect(boiteCouleur.width).toBeLessThanOrEqual(201);
  expect(boiteCouleur.y).toBeLessThan(documents.y);
  await expect(panneau.locator('.studio-swatch')).toHaveCount(0);
  await couleur.selectOption({ label: 'Bleu' });
  await expect(panneau.locator('.studio-swatch')).toBeVisible();

  // STU-07 : la deuxième étape prend le nom de la première : dit sous le nom, et dans les points à vérifier.
  const premiere = await nom.inputValue();
  await frise.getByRole('button', { name: /^2\. / }).click();
  const ancien = await nom.inputValue();
  await nom.fill(premiere);
  await expect(panneau.locator('[data-same-step-name]')).toContainText(`Une autre étape s’appelle déjà « ${premiere} »`);
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText(`comme l’étape 1`);
  await shot(page, 'refonte-06-meme-nom');
  await nom.fill(ancien);
  await expect(panneau.locator('[data-same-step-name]')).toHaveCount(0);
  await expect(validation).not.toContainText('comme l’étape 1');

  // NOV-14 : « Ce que vous pouvez adapter » mène d'un clic à la bonne partie des réglages avancés.
  const adapter = page.locator('[data-adapt]');
  await expect(adapter.getByRole('listitem')).toHaveCount(6);
  expect(await adapter.innerText()).not.toMatch(/[a-z]+_[a-z]+|builtin\.|user\./);
  await adapter.getByRole('button', { name: 'Ouvrir les champs du projet' }).click();
  await expect(page.locator('#studio-mode-advanced')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tab', { name: 'Champs du projet', exact: true })).toHaveAttribute('aria-selected', 'true');
  // Le bouton cliqué a disparu avec la vue simple : le focus est sur la partie ouverte, pas perdu.
  await expect(page.locator('#studio-tab-projectFields')).toBeFocused();
  await ouvrirVueSimple(page);
  await adapter.getByRole('button', { name: 'Ouvrir les types d’éléments' }).click();
  await expect(page.getByRole('tab', { name: 'Types d’éléments', exact: true })).toHaveAttribute('aria-selected', 'true');

  // Un problème de la liste ouvre la bonne partie, le bon volet et déplie le bon champ, même depuis la vue simple.
  const champs = page.locator('.studio-fields fieldset.studio-field');
  await champs.nth(1).getByRole('button', { name: /^Modifier le champ/ }).click();
  await champs.nth(1).getByLabel('Libellé', { exact: true }).fill('');
  await expect(validation).toContainText(/[1-9]\d* bloquants?/);
  await page.getByRole('tab', { name: 'Général', exact: true }).click();
  await ouvrirVueSimple(page);
  await validation.getByRole('button', { name: /Libellé obligatoire/ }).first().click();
  await expect(page.locator('#studio-mode-advanced')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tab', { name: 'Types d’éléments', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(champs.nth(1).getByLabel('Libellé', { exact: true })).toBeFocused();

  // La barre fixe ne cache ni la liste de gauche ni le bloc des problèmes qu'on demande à voir.
  const barre = page.locator('.studio-editor > header.page-header');
  const basDeLaBarre = async () => {
    const b = (await barre.boundingBox())!;
    return b.y + b.height;
  };
  await page.evaluate(`document.querySelector('.content').scrollBy(0, 260)`);
  const premierType = page.getByRole('navigation', { name: 'Types d’éléments' }).getByRole('button').first();
  await expect.poll(async () => (await premierType.boundingBox())!.y - (await basDeLaBarre())).toBeGreaterThanOrEqual(0);
  await page.evaluate(`(() => { const c = document.querySelector('.content'); c.scrollTop = c.scrollHeight; })()`);
  await page.getByRole('button', { name: /^Vérifier la méthode/ }).click();
  const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
  await expect(problemes).toBeFocused();
  await expect.poll(async () => (await problemes.boundingBox())!.y - (await basDeLaBarre())).toBeGreaterThanOrEqual(0);
  await app.close();
});

test('un problème sur un prérequis replié d’un point de validation le déplie et y met le curseur', async () => {
  const { app, page } = await ouvrirBrouillon('Atelier prérequis');
  const frise = page.getByRole('region', { name: 'Frise des étapes' });
  await frise.getByRole('button', { name: /^1\. / }).click();
  const panneau = page.locator('section.studio-step-panel');
  await panneau.getByRole('button', { name: 'Ajouter un point de validation' }).click();
  const point = panneau.locator('[data-point="1"]');
  await point.getByRole('button', { name: '+ Fiche du projet…' }).click();
  // Le prérequis neuf est déplié : on vide son texte (obligatoire), puis on le replie.
  const prerequis = point.locator('fieldset[data-check="1"]');
  await expect(prerequis).toHaveAttribute('data-check-open', 'true');
  const texte = prerequis.getByLabel(/^Texte affiché du prérequis 1/);
  await texte.fill('');
  await prerequis.getByRole('button', { name: /^Replier le prérequis 1/ }).click();
  await expect(prerequis).toHaveAttribute('data-check-open', 'false');
  await expect(prerequis.locator('[data-check-summary]')).toContainText('Texte obligatoire');
  // Depuis les réglages avancés, le problème ramène à la vue simple, déplie le prérequis et met le curseur dans son texte.
  await ouvrirReglagesDetailles(page);
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText(/[1-9]\d* bloquants?/);
  await validation.getByRole('button').first().click();
  await expect(page.locator('#studio-mode-simple')).toHaveAttribute('aria-pressed', 'true');
  await expect(prerequis).toHaveAttribute('data-check-open', 'true');
  await expect(prerequis.getByLabel(/^Texte affiché du prérequis 1/)).toBeFocused();
  await app.close();
});

test('« Annuler » garde un seul sens par endroit : aucune fenêtre de l’éditeur ne montre l’annulation d’une modification', async () => {
  // Décision du propriétaire du 21/12/2026 : les boutons s'appellent « Annuler » et « Rétablir », comme le menu Édition. Le bouton
  // « Annuler » d'une fenêtre, lui, la ferme sans rien faire : les deux ne sont jamais côte à côte.
  const { app, page } = await ouvrirBrouillon('Atelier mots');
  const barre = page.locator('.studio-editor > header.page-header');
  const annuler = barre.getByRole('button', { name: 'Annuler la dernière modification', exact: true });
  const retablir = barre.getByRole('button', { name: 'Rétablir la modification annulée', exact: true });
  await expect(annuler).toHaveText('Annuler');
  await expect(retablir).toHaveText('Rétablir');
  await expect(annuler).toHaveAttribute('title', 'Annuler la dernière modification (Ctrl+Z)');
  await expect(retablir).toHaveAttribute('title', 'Rétablir la modification annulée (Ctrl+Y)');

  const fenetre = page.getByRole('dialog');
  const sansAnnulationDeModification = async () => {
    await expect(fenetre).toBeVisible();
    await expect(fenetre.getByRole('button', { name: /dernière modification|Rétablir/ })).toHaveCount(0);
    expect(await fenetre.getByRole('button', { name: 'Annuler', exact: true }).count()).toBeLessThanOrEqual(1);
  };
  // Retrait d'une étape : la fenêtre de confirmation.
  await page.getByRole('region', { name: 'Frise des étapes' }).getByRole('button', { name: /^1\. / }).click();
  await page.getByRole('button', { name: 'Retirer l’étape…', exact: true }).click();
  await sansAnnulationDeModification();
  await fenetre.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(fenetre).toHaveCount(0);
  // Publication, archivage, essai.
  for (const ouvrir of ['Publier…', 'Archiver ce brouillon…', 'Essayer ma méthode']) {
    if (ouvrir === 'Archiver ce brouillon…') {
      await barre.getByRole('button', { name: 'Autres gestes sur ce brouillon', exact: true }).click();
      await page.getByRole('menuitem', { name: ouvrir, exact: true }).click();
    } else await barre.getByRole('button', { name: ouvrir, exact: true }).click();
    await sansAnnulationDeModification();
    await page.keyboard.press('Escape');
    await expect(fenetre).toHaveCount(0);
  }
  await app.close();
});
