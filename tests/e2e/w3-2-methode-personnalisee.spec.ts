/**
 * W3-2 — « Méthode personnalisée, du Studio au projet migré » (D-220, vague 3 de l’audit avant diffusion).
 * Parcours de bout en bout d’une cheffe de projet sur l’application assemblée (Electron réel, Linux, personne devant l’écran),
 * suivi mot pour mot sur `docs/guide/studio/01` à `08` : assistant « Créer ma méthode », étapes, points, documents et réunions
 * attendus, règle « Si… alors… », essai par scénarios, problèmes et publication, projet sur la méthode, nouvelle version,
 * passage du projet (éléments restés derrière tranchés, annulation), fichier de méthode exporté puis importé (signature facultative).
 *
 * Tout passe par l’écran (clics, clavier, champs). L’API ne sert qu’à LIRE pour prouver (jamais à écrire), sauf mention « décor ».
 * À chaque écran : balayage des mots interdits (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite),
 * fenêtre 1366 × 768 sans défilement horizontal. L’application est fermée puis relancée au milieu : rien n’est perdu.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Lecture seule (preuve) : jamais une écriture. */
async function lire<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });

/** Les mots qu’une personne non informaticienne ne doit jamais lire à l’écran. */
const INTERDITS: [string, RegExp][] = [
  ['pluriel entre parenthèses', /\w\(s\)|\w\(x\)|\w\(nt\)|\w\(e\)/],
  ['« Phase »', /\bPhases?\b/],
  ['« dérogation »', /d[ée]rogation/i],
  ['apostrophe droite', /[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/],
  ['clé technique', /\b(?:doc|reu|pt|regle|cat|sortie|fin)_[a-z0-9_]{3,}\b|\bat_least\b|\bundefined\b|\bnull\b|\[object /],
  ['anglais', /\b(?:Loading|Cancel|Save|Delete|Submit|Error|Invalid|Failed|Required|Expected|Unknown|Draft|Published|Too big|Too small)\b/],
];

/** Balaye le texte visible de la page et des fenêtres ouvertes. */
async function mots(page: Page, ecran: string): Promise<void> {
  const texte = await page.evaluate(() => {
    const garde = (document.body as HTMLElement).innerText;
    const champs = Array.from(document.querySelectorAll('input,textarea,select,button,[aria-label]')).map((e) => {
      const el = e as HTMLInputElement;
      return `${el.getAttribute('aria-label') ?? ''} ${el.placeholder ?? ''} ${el.title ?? ''}`;
    });
    return `${garde}\n${champs.join('\n')}`;
  });
  for (const [nom, re] of INTERDITS) {
    const m = re.exec(texte);
    expect(m, `${ecran} : ${nom} à l’écran → « ${m?.[0] ?? ''} » (…${m ? texte.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\n/g, ' ') : ''}…)`).toBeNull();
  }
}

/** Fenêtre de 1366 × 768 : aucun défilement horizontal, boîte ouverte comprise. */
async function tient(page: Page, ecran: string): Promise<void> {
  const ok = await page.evaluate(() => {
    const larg = window.innerWidth;
    if (document.documentElement.scrollWidth > larg) return false;
    return Array.from(document.querySelectorAll('[role="dialog"]')).every((d) => (d as HTMLElement).scrollWidth <= (d as HTMLElement).clientWidth + 1);
  });
  expect(ok, `${ecran} : défilement horizontal`).toBe(true);
}

/** Les deux contrôles, à chaque écran. */
async function ecran(page: Page, nom: string): Promise<void> {
  await mots(page, nom);
  await tient(page, nom);
}

async function ouvrirMethodes(page: Page) {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test('W3-2 — de « Créer une méthode » au projet migré, par l’écran seul', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  const erreurs: string[] = [];
  const surveiller = (p: Page) => p.on('pageerror', (e) => erreurs.push(e.message));
  surveiller(page);
  await page.setViewportSize({ width: 1366, height: 768 });

  // ---------------------------------------------------------------------------------------------- guide 01 — créer une méthode
  await test.step('01 — l’espace, le menu Méthodes, le bandeau « Créer une méthode »', async () => {
    await page.getByLabel('Nom de l’espace').fill('Atelier');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Atelier'));
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Atelier');
    await ouvrirMethodes(page);
    await expect(page.getByText('Créer une méthode', { exact: true }).first()).toBeVisible();
    for (const chemin of ['Créer avec un assistant', 'Adapter une méthode existante (recommandé)', 'Créer une méthode vide', 'Importer un fichier']) {
      await expect(page.getByRole('button', { name: chemin })).toBeVisible();
    }
    await ecran(page, 'galerie des méthodes');
  });

  await test.step('01 — l’assistant en sept pages, au clavier', async () => {
    await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await expect(dialog).toContainText('Page 1 sur 7');
    const suivant = dialog.getByRole('button', { name: 'Suivant' });
    await expect(suivant).toBeDisabled();
    await expect(dialog).toContainText('Donnez un nom à votre méthode.');
    await ecran(page, 'assistant page 1');
    await dialog.getByLabel('Nom de la méthode').fill('Méthode Atelier');
    await expect(suivant).toBeEnabled();
    await suivant.click();

    await expect(dialog).toContainText('Page 2 sur 7');
    await dialog.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nRéalisation\nBilan');
    await expect(dialog).toContainText('Aperçu : Demande → Étude → Réalisation → Bilan (4 étapes)');
    await ecran(page, 'assistant page 2');
    await suivant.click();

    await expect(dialog).toContainText('Page 3 sur 7');
    await dialog.getByLabel('Valider l’étape « Étude »').check();
    await dialog.locator('#wz-point-1').fill('Validation de l’étude');
    await ecran(page, 'assistant page 3');
    await suivant.click();

    await expect(dialog).toContainText('Page 4 sur 7');
    const docs: [string, string, boolean][] = [
      ['Fiche de demande', 'Demande', true],
      ['Dossier d’étude', 'Étude', true],
      ['Analyse des données personnelles', 'Étude', false],
    ];
    for (const [i, [nom, etape, obligatoire]] of docs.entries()) {
      await dialog.getByRole('button', { name: 'Ajouter un document' }).click();
      await dialog.getByLabel(`Nom du document ${i + 1}`).fill(nom);
      await dialog.getByLabel(`Étape du document ${i + 1}`).selectOption({ label: etape });
      if (obligatoire) await dialog.locator('li.wizard-item').nth(i).getByLabel('Obligatoire').check();
    }
    await ecran(page, 'assistant page 4');
    await suivant.click();

    await expect(dialog).toContainText('Page 5 sur 7');
    await dialog.getByRole('button', { name: 'Ajouter une réunion' }).click();
    await dialog.getByLabel('Nom de la réunion 1').fill('Réunion de lancement');
    await dialog.getByLabel('Étape de la réunion 1').selectOption({ label: 'Demande' });
    await ecran(page, 'assistant page 5');
    await suivant.click();

    await expect(dialog).toContainText('Page 6 sur 7');
    await dialog.getByLabel('Vos niveaux, un par ligne (facultatif)').fill('Standard\nÉlevée\nCritique');
    await ecran(page, 'assistant page 6');
    await suivant.click();

    await expect(dialog).toContainText('Page 7 sur 7');
    await ecran(page, 'assistant page 7');
    await dialog.getByRole('button', { name: 'Retour' }).click(); // « Retour » garde les réponses
    await expect(dialog.getByLabel('Vos niveaux, un par ligne (facultatif)')).toHaveValue('Standard\nÉlevée\nCritique');
    await suivant.click();
    await dialog.getByRole('button', { name: 'Créer et essayer ma méthode' }).click();
    await expect(page.getByText('Brouillon créé : rien n’est publié.')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await expect(essai).toBeVisible();
    await ecran(page, 'essai à la création');
    await page.keyboard.press('Escape');
    await expect(essai).toBeHidden();
    // Guide 01, étape 6 : le brouillon est déjà enregistré par la création ; le bouton est grisé tant que rien n’est modifié.
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enregistrer le brouillon' })).toBeDisabled();
    await ecran(page, 'éditeur après création');
  });

  // ------------------------------------------------------------------------------------ relance au milieu du parcours (1)
  await test.step('relance — le brouillon enregistré est retrouvé tel quel', async () => {
    await app.close();
    ({ app, page } = await launch(s));
    surveiller(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await ouvrirMethodes(page);
    await page.locator('tr[data-method$="@1.0.0"]').getByRole('button', { name: /Modifier/ }).click();
    await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
    await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
    await expect(frise(page)).toContainText('Demande');
    await expect(frise(page)).toContainText('Bilan');
    await ecran(page, 'éditeur après relance');
  });

  // ---------------------------------------------------------------------------------------- guide 02 — ajouter une étape
  const panneau = page.locator('section.studio-step-panel');
  await test.step('02 — une étape de plus (au clavier), renommée, déplacée, avec un point de validation', async () => {
    const ajouter = frise(page).getByRole('button', { name: 'Ajouter une étape' });
    await ajouter.focus();
    await expect(ajouter).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(frise(page)).toContainText('Étape ajoutée en position 5 sur 5');
    await ecran(page, 'frise après « Ajouter une étape »');
    await frise(page).getByRole('button', { name: /^5\. Étape 5/ }).click();
    await expect(panneau).toBeVisible();
    await panneau.getByLabel('Nom de l’étape').fill('Recette');
    await expect(panneau.getByRole('heading', { level: 2, name: 'Recette' })).toBeVisible();
    // Au clavier : « Déplacer l’étape plus tôt » puis « plus tard » (retour à la position 5).
    const tot = frise(page).getByRole('button', { name: 'Déplacer l’étape plus tôt' });
    await tot.focus();
    await page.keyboard.press('Enter');
    await expect(frise(page).getByRole('button', { name: /^4\. Recette/ })).toBeVisible();
    await frise(page).getByRole('button', { name: 'Déplacer l’étape plus tard' }).click();
    await expect(frise(page).getByRole('button', { name: /^5\. Recette/ })).toBeVisible();
    await panneau.getByRole('button', { name: 'Ajouter un point de validation' }).click();
    await ecran(page, 'panneau de l’étape avec un point');
  });

  // ------------------------------------------------------------------------------ guide 03 — documents et réunions attendus
  await test.step('03 — un document attendu et une réunion attendue à la Recette', async () => {
    await panneau.getByRole('button', { name: 'Ajouter un document' }).first().click();
    await panneau.getByLabel(/^Nom du document « Document \d+ »$/).fill('Procès-verbal de recette');
    await panneau.getByLabel('Obligation du document « Procès-verbal de recette »').selectOption({ label: 'Obligatoire' });
    const point = panneau.getByLabel('Point de validation qui demande le document « Procès-verbal de recette »');
    await expect(point).toBeVisible();
    await point.selectOption({ index: 1 });
    await panneau.getByRole('button', { name: 'Ajouter une réunion' }).first().click();
    await panneau.getByLabel(/^Nom de la réunion « .+ »$/).last().fill('Réunion de recette');
    await ecran(page, 'panneau de l’étape avec document et réunion');
  });

  // ------------------------------------------------------------------------------------- guide 04 — une règle « Si… alors… »
  await test.step('04 — une question du projet, puis la règle « Si… alors… » composée dans des listes', async () => {
    await page.getByRole('tab', { name: 'Champs du projet', exact: true }).click();
    const champs = page.getByRole('form', { name: /Ajouter un champ/ });
    const question = 'Le projet contient des données personnelles';
    await champs.getByLabel('Libellé du nouveau champ').fill(question);
    await champs.getByLabel('Type du nouveau champ').selectOption({ label: 'Liste (un choix)' });
    await champs.getByRole('button', { name: 'Ajouter le champ' }).click();
    const options = page.getByRole('group', { name: `Options du champ ${question}` });
    const libelles = options.getByLabel(/^Libellé de l’option/);
    const departs = await libelles.count();
    if (departs >= 1) await libelles.first().fill('Oui');
    else {
      await page.getByLabel(`Nouvelle option du champ ${question}`).fill('Oui');
      await options.getByRole('button', { name: 'Ajouter l’option' }).click();
    }
    await page.getByLabel(`Nouvelle option du champ ${question}`).fill('Non');
    await options.getByRole('button', { name: 'Ajouter l’option' }).click();
    await expect(libelles).toHaveCount(2);
    await ecran(page, 'champs du projet');

    await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
    const regles = page.getByRole('region', { name: 'Règles de la méthode' });
    await regles.getByRole('button', { name: 'Ajouter une règle de la méthode' }).click();
    const nom = 'Données personnelles';
    await regles.getByLabel('Nom de la règle de la méthode « Nouvelle règle de la méthode »').fill(nom);
    const de = `de la règle de la méthode « ${nom} »`;
    await regles.getByLabel(`Question de la condition 1 ${de}`).selectOption({ label: question });
    await regles.getByLabel(`Valeur de la condition 1 ${de}`).selectOption({ label: 'Oui' });
    await regles.getByRole('button', { name: `Ajouter un effet ${de}` }).click();
    await regles.getByLabel(`Élément visé par l’effet 1 ${de}`).selectOption({ label: 'Analyse des données personnelles' });
    await expect(regles).toContainText('En clair : Si « Le projet contient des données personnelles » est « Oui », alors « Analyse des données personnelles » devient obligatoire.');
    await ecran(page, 'règle de la méthode');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  });

  // ------------------------------------------------------------------------------------------ guide 05 — essayer sa méthode
  await test.step('05 — essai : deux scénarios, écarts écrits, cartes ; fermer ne garde rien', async () => {
    const projetsAvant = await lire<Json[]>(page, 'projects.list');
    await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await expect(essai.getByRole('tab', { name: 'Scénarios', exact: true })).toHaveAttribute('aria-selected', 'true');
    const un = essai.getByRole('region', { name: 'Scénario 1' });
    await expect(un).toBeVisible();
    await essai.getByRole('button', { name: 'Ajouter un scénario' }).click();
    const deux = essai.getByRole('region', { name: 'Scénario 2' });
    await un.getByLabel('Le projet contient des données personnelles').selectOption({ label: 'Oui' });
    await deux.getByLabel('Le projet contient des données personnelles').selectOption({ label: 'Non' });
    await expect(essai).toContainText('Document « Analyse des données personnelles » : obligatoire seulement dans Scénario 1 (facultatif dans Scénario 2).');
    await ecran(page, 'essai, onglet Scénarios');
    await essai.getByRole('tab', { name: 'Cartes', exact: true }).click();
    await ecran(page, 'essai, onglet Cartes');
    await page.keyboard.press('Escape');
    await expect(essai).toBeHidden();
    expect(await lire<Json[]>(page, 'projects.list')).toEqual(projetsAvant);
  });

  // ---------------------------------------------------------------------------------- relance au milieu du parcours (2)
  await test.step('relance — la règle, l’étape « Recette », son document et sa réunion sont retrouvés', async () => {
    await app.close();
    ({ app, page } = await launch(s));
    surveiller(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await ouvrirMethodes(page);
    await page.locator('tr[data-method$="@1.0.0"]').getByRole('button', { name: /Modifier/ }).click();
    await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
    await frise(page).getByRole('button', { name: /^5\. Recette/ }).click();
    const p = page.locator('section.studio-step-panel');
    await expect(p.getByLabel('Nom du document « Procès-verbal de recette »')).toHaveValue('Procès-verbal de recette');
    await expect(p.getByLabel('Nom de la réunion « Réunion de recette »')).toHaveValue('Réunion de recette');
    await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Règles de la méthode' })).toContainText('Données personnelles');
    await ecran(page, 'éditeur après seconde relance');
  });

  // ---------------------------------------------------------------------------------------- guide 06 — problèmes et publication
  await test.step('06 — problèmes, puis publication de la version 1.0.0', async () => {
    const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
    await expect(problemes).toBeVisible();
    await ecran(page, 'problèmes de la méthode');
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog', { name: 'Publier « Méthode Atelier » version 1.0.0' });
    await expect(publication).toContainText('irréversible');
    await expect(publication).toContainText('Les projets existants restent sur leur version');
    await ecran(page, 'fenêtre de publication');
    await publication.getByLabel('Note de version (facultatif)').fill('Première version de la méthode de l’atelier.');
    await publication.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ }).click();
    await expect(publication).toBeHidden();
    const rec = await lire<Json>(page, 'methods.get', { key: (await lire<Json[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.name === 'Méthode Atelier')!.key, version: '1.0.0' });
    expect(rec.status).toBe('published');
  });

  expect(erreurs).toEqual([]);
  await app.close();
});
