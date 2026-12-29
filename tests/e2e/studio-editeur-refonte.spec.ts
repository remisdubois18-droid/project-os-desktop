/**
 * Audit du 21/12/2026, chantier « Studio : éditeur de méthode (refonte) » — parcours réels dans l'application assemblée.
 * ERG-01, STU-11 : plus de double repli ; les réglages avancés tiennent en fiches courtes (mesures écrites dans
 * `test-results/studio-editeur-refonte/mesures.json`). ERG-10 : la barre de l'éditeur reste à l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { launch, optionsCreation, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles, ouvrirVueSimple } from './helpers/studio-reglages';

const LARGEUR = 1440;
const HAUTEUR = 900;

async function ouvrirBrouillon(copie: string | RegExp, nom: string, options: { depliages?: boolean; version?: string } = {}) {
  const s = sandbox();
  const { app, page } = await launch(s, { ...(options.depliages !== undefined ? { depliages: options.depliages } : {}) });
  await page.setViewportSize({ width: LARGEUR, height: HAUTEUR });
  await page.getByLabel('Nom de l’Espace de travail').fill('Refonte');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Refonte'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Refonte');
  await rubrique(page, 'Méthodes');
  await ouvrirToutesLesVersions(page);
  // V-18 : la version livrée, c'est-à-dire la plus récente (la première de la liste) ; l'essai mesurait la plus ancienne (1.0.0).
  const copier = page.getByRole('button', { name: copie });
  if (options.version) await expect(copier.first()).toHaveAccessibleName(new RegExp(`v${options.version.replaceAll('.', '\\.')}$`));
  await copier.first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill(nom);
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
  return { app, page };
}

interface Mesure {
  vue: string;
  ecrans: number;
  champs: number;
}

/**
 * Hauteur de la zone de travail en hauteurs d'écran, et nombre de champs de saisie visibles. `checkVisibility` et non `offsetParent` : Chromium
 * garde un `offsetParent` aux champs d'un bloc replié (V-18), que personne ne voit.
 */
async function mesurer(page: Page, vue: string): Promise<Mesure> {
  // Texte évalué dans la page : le projet TypeScript des essais n'a pas la bibliothèque du navigateur.
  const m = (await page.evaluate(`(() => {
    const content = document.querySelector('.content');
    const champs = Array.from(document.querySelectorAll('.studio-editor input, .studio-editor select, .studio-editor textarea')).filter((el) => el.checkVisibility()).length;
    return { ecrans: Math.round((content.scrollHeight / content.clientHeight) * 10) / 10, champs };
  })()`)) as { ecrans: number; champs: number };
  return { vue, ...m };
}

test('ERG-01 : les réglages avancés s’ouvrent d’un clic et chaque fiche tient en peu d’écrans', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier mesures', { depliages: false, version: phasesMethod.version });
  const mesures: Mesure[] = [];

  // À l'ouverture : la vue simple, et la bascule à l'écran sans rien déplier.
  await expect(page.locator('#studio-mode-simple')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.studio-editor details.studio-more, .studio-editor details.studio-reglages')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Frise des étapes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ce que vous pouvez adapter' })).toBeVisible();
  mesures.push(await mesurer(page, 'Schéma'));
  await shot(page, 'refonte-01-vue-simple');

  // Un clic : les dix parties, rangées en trois familles ; la vue simple se retire.
  await page.getByRole('button', { name: 'Réglages avancés', exact: true }).click();
  const parties = page.getByRole('tablist', { name: 'Parties de la méthode' });
  await expect(parties.getByRole('tab')).toHaveText(['Général', 'Étapes', 'Champs du projet', 'Types d’éléments', 'Statuts', 'Modules', 'Règles de la méthode', 'Simulation', 'Vues', 'Tableau de bord']);
  await expect(parties.locator('.tab-group-label')).toHaveText(['Contenu', 'Règles et contrôles', 'Affichage']);
  await expect(page.getByRole('region', { name: 'Frise des étapes' })).toHaveCount(0);
  await shot(page, 'refonte-02-reglages-avances');

  for (const partie of ['Général', 'Étapes', 'Champs du projet', 'Types d’éléments', 'Statuts', 'Modules', 'Règles de la méthode', 'Simulation', 'Vues', 'Tableau de bord']) {
    await parties.getByRole('tab', { name: partie, exact: true }).click();
    await expect(page.locator('.studio-editor [role="tabpanel"]').first()).toBeVisible();
    mesures.push(await mesurer(page, partie));
    // V-18 : chaque fiche de la partie (étape, type d'élément, statuts, vue) et chaque volet d'un type, pas seulement la première.
    const fiches = page.locator('.studio-editor button.studio-side-item');
    for (let i = 0; i < (await fiches.count()); i++) {
      await fiches.nth(i).click();
      const nom = `${partie} › ${(await fiches.nth(i).innerText()).replace(/\s+/g, ' ')}`;
      const voletsDuType = page.getByRole('tablist', { name: /^Parties du type/ }).getByRole('tab');
      const n = await voletsDuType.count();
      if (n === 0) mesures.push(await mesurer(page, nom));
      for (let j = 0; j < n; j++) {
        await voletsDuType.nth(j).click();
        mesures.push(await mesurer(page, `${nom} › ${await voletsDuType.nth(j).innerText()}`));
      }
    }
    if ((await fiches.count()) > 0) await fiches.first().click();
    const premier = page.getByRole('tablist', { name: /^Parties du type/ }).getByRole('tab').first();
    if ((await premier.count()) > 0) await premier.click();
    await shot(page, `refonte-03-${partie.replace(/[^a-zA-Zéèàç]+/g, '-').toLowerCase()}`);
  }

  // Étapes : une seule étape affichée ; la liste à gauche mène aux autres, à la clôture, aux rôles et aux durées.
  await parties.getByRole('tab', { name: 'Étapes', exact: true }).click();
  const liste = page.getByRole('navigation', { name: 'Étapes et réglages communs' });
  await expect(page.locator('#studio-phases section.studio-card')).toHaveCount(1);
  await liste.getByRole('button', { name: /^2\./ }).click();
  await expect(page.locator('#studio-phases-1-label')).toBeVisible();
  await expect(page.locator('#studio-phases-0-label')).toHaveCount(0);
  await liste.getByRole('button', { name: 'Clôture du projet' }).click();
  await expect(page.locator('#studio-closure-card')).toBeVisible();
  mesures.push(await mesurer(page, 'Étapes › Clôture du projet'));
  await liste.getByRole('button', { name: 'Rôles de projet' }).click();
  await expect(page.getByRole('heading', { name: 'Rôles de projet' })).toBeVisible();
  await liste.getByRole('button', { name: 'Durées des étapes' }).click();
  await expect(page.getByLabel('Les durées des étapes se comptent en')).toBeVisible();

  // Types d'éléments : quatre volets ; les champs sont repliés en lignes, un seul s'ouvre à la fois.
  await parties.getByRole('tab', { name: 'Types d’éléments', exact: true }).click();
  const volets = page.getByRole('tablist', { name: /^Parties du type/ });
  await expect(volets.getByRole('tab')).toHaveText([/^Champs \(\d+\)$/, 'Identité et usages', 'Formulaire', /^Contrôles de cohérence/, /^Totaux/]);
  const champs = page.locator('.studio-fields fieldset.studio-field');
  expect(await champs.count()).toBeGreaterThan(1);
  await expect(page.locator('.studio-fields fieldset.studio-field.open')).toHaveCount(0);
  await champs.nth(0).getByRole('button', { name: /^Modifier le champ/ }).click();
  await expect(champs.nth(0).getByLabel('Libellé', { exact: true })).toBeVisible();
  await champs.nth(1).getByRole('button', { name: /^Modifier le champ/ }).click();
  await expect(page.locator('.studio-fields fieldset.studio-field.open')).toHaveCount(1);
  await expect(champs.nth(1).getByLabel('Libellé', { exact: true })).toBeVisible();
  mesures.push(await mesurer(page, 'Types d’éléments › Champs (un champ ouvert)'));
  await shot(page, 'refonte-04-champ-ouvert');
  for (const volet of ['Identité et usages', 'Formulaire', /^Contrôles de cohérence/, /^Totaux/]) {
    await volets.getByRole('tab', { name: volet }).click();
    mesures.push(await mesurer(page, `Types d’éléments › ${String(volet)}`));
  }

  // Section ajoutée : ouverte d'elle-même ; y ranger un champ d'une autre section n'en referme aucune.
  await page.getByRole('button', { name: /^Décision/ }).first().click();
  await volets.getByRole('tab', { name: 'Formulaire' }).click();
  const section = (nom: string) => page.locator('.studio-form-layout').getByRole('group', { name: `Section ${nom}`, exact: true });
  await expect(section('La décision')).toBeHidden();
  await page.getByText('Régler les sections sans glisser').click();
  await page.getByLabel('Intitulé de la nouvelle section').fill('Suivi');
  await page.getByRole('button', { name: 'Ajouter la section' }).click();
  await expect(section('Suivi')).toBeVisible();
  await page.locator('.studio-form-layout summary', { hasText: 'Section La décision' }).click();
  await section('La décision').getByRole('combobox').last().selectOption({ label: 'Suivi' });
  await expect(section('Suivi').getByRole('listitem')).toHaveCount(2);
  await expect(section('La décision')).toBeVisible();
  await shot(page, 'refonte-07-sections');

  mkdirSync('test-results/studio-editeur-refonte', { recursive: true });
  writeFileSync('test-results/studio-editeur-refonte/mesures.json', JSON.stringify(mesures, null, 2));
  console.log(mesures.map((m) => `${m.vue} : ${m.ecrans} écran(s), ${m.champs} champ(s)`).join('\n'));
  // Objectif de l'audit : environ deux hauteurs d'écran et quarante champs au plus par vue (17,3 écrans et 397 champs pour
  // « Étapes » avant la refonte). Les blocs que les modules ajoutent sous un type d'élément font dépasser de peu deux écrans.
  // V-18 : 132 fiches et plus dans la Méthode par phases livrée ; aucune partie n'est sautée en silence.
  expect(mesures.length).toBeGreaterThan(130);
  // D-763 : le schéma réunit ce qui tenait en trois endroits (la frise, les statuts, les règles) ; trois hauteurs d'écran au plus.
  for (const m of mesures) {
    expect(m.ecrans, `${m.vue} : hauteur en écrans`).toBeLessThanOrEqual(m.vue === 'Schéma' ? 3 : 2.5);
    expect(m.champs, `${m.vue} : champs de saisie visibles`).toBeLessThanOrEqual(40);
  }
  expect(mesures.find((m) => m.vue === 'Étapes')!.ecrans, 'Étapes : moins de deux écrans').toBeLessThan(2);

  // ERG-10 : en bas d'une longue page, la barre de l'éditeur est toujours à l'écran.
  await parties.getByRole('tab', { name: 'Statuts', exact: true }).click();
  await page.evaluate(`(() => {
    const content = document.querySelector('.content');
    content.scrollTop = content.scrollHeight;
  })()`);
  for (const nom of ['Essayer ma méthode', 'Publier…', 'Enregistrer le brouillon']) await expect(page.getByRole('button', { name: nom, exact: true })).toBeInViewport();

  // Retour à la vue simple : la frise revient, les parties se retirent.
  await ouvrirVueSimple(page);
  await expect(page.getByRole('region', { name: 'Frise des étapes' })).toBeVisible();
  await expect(parties).toHaveCount(0);
  await ouvrirReglagesDetailles(page);
  await expect(parties.getByRole('tab', { name: 'Statuts', exact: true })).toHaveAttribute('aria-selected', 'true');
  await app.close();
});
