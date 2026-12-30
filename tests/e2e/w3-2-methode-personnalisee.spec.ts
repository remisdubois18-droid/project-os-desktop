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
import { expect, test, type Locator, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, choisirFichier } from './app';
import { carte, cartesCompletes } from './helpers/studio-galerie';
import { focusVisible } from './helpers/w3-1-ecran';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur, ouvrirVueSimple } from './helpers/studio-reglages';

type Json = Record<string, any>;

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
/** Le projet des essais n’a pas la bibliothèque DOM : seule la lecture du focus est déclarée (exécutée dans la page). */
declare const document: { activeElement: unknown };

/** Au clavier : Tab jusqu’au contrôle visé (atteignable, au plus 60 appuis), puis le contour du focus est mesuré (comme l’aide de W3-1). */
async function tabVers(page: Page, cible: Locator, libelle: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    if (await cible.evaluate((e) => e === document.activeElement)) return focusVisible(page, libelle);
    await page.keyboard.press('Tab');
  }
  throw new Error(`${libelle} : non atteignable par Tab en 60 appuis`);
}

async function mots(page: Page, ecran: string): Promise<void> {
  // Texte (chaîne évaluée : le projet TypeScript des essais n'a pas la bibliothèque DOM).
  const texte = await page.evaluate<string>(`(() => {
    const garde = document.body.innerText;
    const champs = Array.from(document.querySelectorAll('input,textarea,select,button,[aria-label]')).map((e) => (e.getAttribute('aria-label') || '') + ' ' + (e.placeholder || '') + ' ' + (e.title || ''));
    return garde + '\\n' + champs.join('\\n');
  })()`);
  for (const [nom, re] of INTERDITS) {
    const m = re.exec(texte);
    expect(m, `${ecran} : ${nom} à l’écran → « ${m?.[0] ?? ''} » (…${m ? texte.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\n/g, ' ') : ''}…)`).toBeNull();
  }
}

/** Fenêtre de 1366 × 768 : aucun défilement horizontal, boîte ouverte comprise. */
async function tient(page: Page, ecran: string): Promise<void> {
  const ok = await page.evaluate<boolean>(`(() => {
    if (document.documentElement.scrollWidth > window.innerWidth) return false;
    return Array.from(document.querySelectorAll('[role="dialog"]')).every((d) => d.scrollWidth <= d.clientWidth + 1);
  })()`);
  expect(ok, `${ecran} : défilement horizontal`).toBe(true);
}

/** Les deux contrôles, à chaque écran. */
async function ecran(page: Page, nom: string): Promise<void> {
  await mots(page, nom);
  await tient(page, nom);
}

async function ouvrirMethodes(page: Page) {
  await rubrique(page, 'Méthodes');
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
    await page.getByLabel('Nom de l’Espace de travail').fill('Atelier');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Atelier'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Atelier');
    await ouvrirMethodes(page);
    await expect(page.getByText('Créer une méthode', { exact: true }).first()).toBeVisible();
    for (const chemin of ['Créer avec un assistant', 'Adapter une méthode existante (recommandé)', 'Créer une méthode vide', 'Importer un fichier']) {
      await expect(page.getByRole('button', { name: chemin })).toBeVisible();
    }
    await ecran(page, 'galerie des méthodes');
  });

  await test.step('01 — un Échap par erreur ne perd pas les réponses : la fenêtre demande confirmation', async () => {
    await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
    const wiz = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await wiz.getByLabel('Nom de la méthode').fill('Brouillon abandonné');
    await wiz.getByRole('button', { name: 'Suivant' }).click();
    await wiz.getByLabel('Vos étapes, une par ligne').fill('Un\nDeux');
    // W5-1 : la confirmation est la fenêtre de l'application ; une boîte du système ferait échouer l'essai.
    const natives: string[] = [];
    page.on('dialog', (d) => {
      natives.push(d.message());
      void d.dismiss();
    });
    const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
    await page.keyboard.press('Escape');
    await expect(quitter.getByRole('paragraph')).toHaveText('Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?');
    await quitter.getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(quitter).toBeHidden();
    await expect(wiz).toBeVisible();
    await expect(wiz.getByLabel('Vos étapes, une par ligne')).toHaveValue('Un\nDeux');
    await page.keyboard.press('Escape');
    await quitter.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
    expect(natives, 'aucune boîte du système').toEqual([]);
    await expect(wiz).toBeHidden();
    await expect(page.getByRole('button', { name: 'Créer avec un assistant' })).toBeFocused(); // le focus revient là d’où l’on est parti
    page.removeAllListeners('dialog');
    expect(await lire<Json[]>(page, 'methods.list', { includeDrafts: true }).then((l) => l.filter((m) => m.key.startsWith('user.')))).toEqual([]);
  });

  await test.step('01 — l’assistant en sept pages, au clavier (Tab, Entrée, Espace, focus mesuré)', async () => {
    await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await expect(dialog).toContainText('Page 1 sur 7');
    const suivant = dialog.getByRole('button', { name: 'Suivant' });
    await expect(suivant).toBeDisabled();
    await expect(dialog).toContainText('Donnez un nom à votre méthode.');
    await ecran(page, 'assistant page 1');
    await tabVers(page, dialog.getByLabel('Nom de la méthode'), 'page 1, champ du nom');
    await page.keyboard.type('Méthode Atelier');
    await expect(suivant).toBeEnabled();
    await tabVers(page, suivant, 'page 1, Suivant');
    await page.keyboard.press('Enter');

    await expect(dialog).toContainText('Page 2 sur 7');
    await tabVers(page, dialog.getByLabel('Vos étapes, une par ligne'), 'page 2, champ des étapes');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Demande\nÉtude\nRéalisation\nBilan');
    await expect(dialog).toContainText('Aperçu : Demande → Étude → Réalisation → Bilan (4 étapes)');
    await ecran(page, 'assistant page 2');
    await tabVers(page, suivant, 'page 2, Suivant');
    await page.keyboard.press('Enter');

    await expect(dialog).toContainText('Page 3 sur 7');
    const validerEtude = dialog.getByLabel('Valider l’étape « Étude »');
    await tabVers(page, validerEtude, 'page 3, case « Valider l’étape « Étude » »');
    await page.keyboard.press('Space');
    await expect(validerEtude).toBeChecked();
    await tabVers(page, dialog.locator('#wz-point-1'), 'page 3, nom du point de validation');
    await page.keyboard.type('Validation de l’étude');
    await ecran(page, 'assistant page 3');
    await tabVers(page, suivant, 'page 3, Suivant');
    await page.keyboard.press('Enter');

    await expect(dialog).toContainText('Page 4 sur 7');
    const docs: [string, string, boolean][] = [
      ['Fiche de demande', 'Demande', true],
      ['Dossier d’étude', 'Étude', true],
      ['Analyse des données personnelles', 'Étude', false],
    ];
    for (const [i, [nom, etape, obligatoire]] of docs.entries()) {
      await tabVers(page, dialog.getByRole('button', { name: 'Ajouter un document' }), `page 4, Ajouter un document (${i + 1})`);
      await page.keyboard.press('Enter');
      await tabVers(page, dialog.getByLabel(`Nom du document ${i + 1}`), `page 4, nom du document ${i + 1}`);
      await page.keyboard.type(nom);
      const choixEtape = dialog.getByLabel(`Étape du document ${i + 1}`);
      await tabVers(page, choixEtape, `page 4, étape du document ${i + 1}`);
      for (let k = 0; k < ['Demande', 'Étude', 'Réalisation', 'Bilan'].indexOf(etape); k++) await page.keyboard.press('ArrowDown'); // choix d’une liste au clavier
      await expect(choixEtape.locator('option:checked')).toHaveText(etape);
      const caseObligatoire = dialog.locator('li.wizard-item').nth(i).getByLabel('Obligatoire');
      if (obligatoire) {
        await tabVers(page, caseObligatoire, `page 4, Obligatoire (${i + 1})`);
        await page.keyboard.press('Space');
        await expect(caseObligatoire).toBeChecked();
      }
    }
    await ecran(page, 'assistant page 4');
    await tabVers(page, suivant, 'page 4, Suivant');
    await page.keyboard.press('Enter');

    await expect(dialog).toContainText('Page 5 sur 7');
    await tabVers(page, dialog.getByRole('button', { name: 'Ajouter une réunion' }), 'page 5, Ajouter une réunion');
    await page.keyboard.press('Enter');
    await tabVers(page, dialog.getByLabel('Nom de la réunion 1'), 'page 5, nom de la réunion');
    await page.keyboard.type('Réunion de lancement');
    const etapeReunion = dialog.getByLabel('Étape de la réunion 1');
    await tabVers(page, etapeReunion, 'page 5, étape de la réunion');
    await expect(etapeReunion.locator('option:checked')).toHaveText('Demande');
    await ecran(page, 'assistant page 5');
    await tabVers(page, suivant, 'page 5, Suivant');
    await page.keyboard.press('Enter');

    await expect(dialog).toContainText('Page 6 sur 7');
    await tabVers(page, dialog.getByLabel('Vos niveaux, un par ligne (facultatif)'), 'page 6, champ des niveaux');
    await page.keyboard.type('Standard\nÉlevée\nCritique');
    await ecran(page, 'assistant page 6');
    await tabVers(page, suivant, 'page 6, Suivant');
    await page.keyboard.press('Enter');

    await expect(dialog).toContainText('Page 7 sur 7');
    await ecran(page, 'assistant page 7');
    await tabVers(page, dialog.getByRole('button', { name: 'Retour' }), 'page 7, Retour');
    await page.keyboard.press('Enter'); // « Retour » garde les réponses
    await expect(dialog.getByLabel('Vos niveaux, un par ligne (facultatif)')).toHaveValue('Standard\nÉlevée\nCritique');
    await tabVers(page, suivant, 'page 6, Suivant (retour)');
    await page.keyboard.press('Enter');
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
    await ouvrirVueSimple(page); // la frise et le panneau de l’étape sont dans la vue simple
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
    await panneau.getByLabel(/^Nom du document «\sDocument \d+\s»$/).fill('Procès-verbal de recette');
    await panneau.getByLabel('Obligation du document « Procès-verbal de recette »').selectOption({ label: 'Obligatoire' });
    const point = panneau.getByLabel('Point de validation qui demande le document « Procès-verbal de recette »');
    await expect(point).toBeVisible();
    await point.selectOption({ index: 1 });
    await panneau.getByRole('button', { name: 'Ajouter une réunion' }).first().click();
    await panneau.getByLabel(/^Nom de la réunion «\s.+\s»$/).last().fill('Réunion de recette');
    await ecran(page, 'panneau de l’étape avec document et réunion');
  });

  // ------------------------------------------------------------------------------------- guide 04 — une règle « Si… alors… »
  await test.step('04 — une question du projet, puis la règle « Si… alors… » composée dans des listes', async () => {
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Champs du projet', exact: true }).click();
    const champs = page.getByRole('form', { name: /Ajouter un champ/ });
    const question = 'Le projet contient des données personnelles';
    await champs.getByLabel('Libellé du nouveau champ').fill(question);
    await champs.getByLabel('Type du nouveau champ').selectOption({ label: 'Liste (un choix)' });
    await champs.getByRole('button', { name: 'Ajouter le champ' }).click();
    const options = page.getByRole('group', { name: `Options du champ ${question}` });
    // Le champ neuf s'ouvre et prend le curseur : une frappe d'avant partirait ailleurs.
    await expect(page.locator('.studio-fields input:focus')).toHaveValue(question);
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

    await ouvrirReglagesSiEditeur(page);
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
    await essai.getByLabel('Titre', { exact: true }).fill('Carte d’essai');
    await essai.getByRole('button', { name: 'Ajouter la carte' }).click();
    const carteEssai = essai.locator('article[data-card]').filter({ hasText: 'Carte d’essai' });
    await expect(carteEssai).toContainText('Action — À faire');
    await carteEssai.locator('button[data-passage]').filter({ hasText: /^En cours$/ }).click();
    await expect(carteEssai).toContainText('Action — En cours');
    await carteEssai.locator('button[data-passage]').filter({ hasText: /^Terminé$/ }).click();
    await expect(carteEssai).toContainText('Action — Terminé');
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
    await ouvrirVueSimple(page); // la frise et le panneau de l’étape sont dans la vue simple
    await frise(page).getByRole('button', { name: /^5\. Recette/ }).click();
    const p = page.locator('section.studio-step-panel');
    await expect(p.getByLabel('Nom du document « Procès-verbal de recette »')).toHaveValue('Procès-verbal de recette');
    await expect(p.getByLabel('Nom de la réunion « Réunion de recette »')).toHaveValue('Réunion de recette');
    await ouvrirReglagesSiEditeur(page);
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
    await expect(publication).toContainText('Vos projets actuels ne changent pas');
    await ecran(page, 'fenêtre de publication');
    await publication.getByLabel('Note de version (facultatif)').fill('Première version de la méthode de l’atelier.');
    await publication.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ }).click();
    await expect(publication).toBeHidden();
    const rec = await lire<Json>(page, 'methods.get', { key: (await lire<Json[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.name === 'Méthode Atelier')!.key, version: '1.0.0' });
    expect(rec.status).toBe('published');
  });

  // ------------------------------------------------------------------------------------------- un projet sur cette méthode
  const cle = (await lire<Json[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.name === 'Méthode Atelier')!.key as string;
  let dialog = page.getByRole('dialog');
  const documents = page.locator('[data-expected-documents]');
  await test.step('projet — « Nouveau projet » sur la méthode, document fourni, Demande passée', async () => {
    await rubrique(page, 'Projets');
    await nouveauProjet(page);
    await dialog.getByRole('radio', { name: /Méthode Atelier/ }).check();
    await ecran(page, 'nouveau projet, choix de la méthode');
    await dialog.getByRole('button', { name: 'Continuer' }).click();
    await dialog.getByLabel('Nom du projet').fill('Projet A');
    await dialog.getByLabel('Le projet contient des données personnelles', { exact: true }).selectOption({ label: 'Oui' });
    await ecran(page, 'nouveau projet, nom et questions');
    await dialog.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.0.0.')).toBeVisible();
    await ongletProjet(page, 'Étapes et jalons');
    await expect(documents).toContainText('Fiche de demande');
    await documents.getByRole('button', { name: 'Créer ce document' }).click();
    await dialog.locator('section[aria-label="Statut"]').getByRole('button', { name: 'Terminé', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(documents.locator('[data-expected-document="provided"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await ecran(page, 'décision du jalon');
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Étude');
    await ecran(page, 'étapes et jalons du projet');
  });

  // ------------------------------------------------------------------------------------- guide 07 — nouvelle version
  await test.step('07 — « Nouvelle version » : 1.1.0 avec un document et une réunion de plus à la Demande', async () => {
    await ouvrirMethodes(page);
    await page.getByRole('button', { name: 'Nouvelle version de « Méthode Atelier » v1.0.0' }).click();
    await expect(dialog.getByLabel('Version')).toHaveValue('1.1.0');
    await ecran(page, 'fenêtre « Nouvelle version »');
    await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
    await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
    await ouvrirVueSimple(page); // la frise et le panneau de l’étape sont dans la vue simple
    await frise(page).getByRole('button', { name: /^1\. Demande/ }).click();
    const demande = page.locator('section.studio-step-panel');
    await demande.getByRole('button', { name: 'Ajouter un document' }).first().click();
    await demande.getByLabel(/^Nom du document «\sDocument \d+\s»$/).fill('Charte du projet');
    await demande.getByLabel('Obligation du document « Charte du projet »').selectOption({ label: 'Obligatoire' });
    await demande.getByRole('button', { name: 'Ajouter une réunion' }).first().click();
    await demande.getByLabel(/^Nom de la réunion «\s.+\s»$/).last().fill('Réunion de bilan');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog', { name: 'Publier « Méthode Atelier » version 1.1.0' });
    await expect(publication).toContainText('Ce qui change');
    await ecran(page, 'publication de la version 1.1.0');
    await publication.getByRole('button', { name: /^Publier définitivement la version 1\.1\.0/ }).click();
    await expect(publication).toBeHidden();
    expect((await lire<Json>(page, 'methods.get', { key: cle, version: '1.1.0' })).status).toBe('published');
    expect((await lire<Json>(page, 'methods.get', { key: cle, version: '1.0.0' })).status).toBe('published');
  });

  // ---------------------------------------------------------------------------------- guide 08 — migrer un projet
  await test.step('08 — le projet sait qu’une version existe ; examen sans écriture', async () => {
    await rubrique(page, 'Projets');
    await page.getByText('Projet A', { exact: true }).first().click();
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByText('Ce projet suit la version 1.0.0 de « Méthode Atelier ». La version 1.1.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version.')).toBeVisible();
    await ecran(page, 'fiche du projet');
    const avant = await lire<Json>(page, 'projects.get', { id: (await lire<Json[]>(page, 'projects.list'))[0]!.id });
    await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
    await expect(dialog).toContainText('Éléments nouveaux restés derrière le projet');
    await expect(dialog).toContainText('Charte du projet');
    await expect(dialog).toContainText('Réunion de bilan');
    await ecran(page, 'examen de la migration');
    const migrer = dialog.getByRole('button', { name: 'Passer à la version 1.1.0' });
    await expect(migrer).toBeDisabled();
    const choisir = async (cle: string, mot: RegExp) => dialog.locator(`[data-left-behind="${cle}"]`).getByRole('radio', { name: mot }).check();
    await choisir('deliverable:' + (await dialog.locator('[data-left-behind^="deliverable:"]').first().getAttribute('data-left-behind'))!.split(':')[1]!, /^À compléter$/);
    await expect(migrer).toBeDisabled();
    await choisir('meeting:' + (await dialog.locator('[data-left-behind^="meeting:"]').first().getAttribute('data-left-behind'))!.split(':')[1]!, /^Non applicable\s: projet géré sous la version 1\.0\.0$/);
    await expect(migrer).toBeEnabled();
    expect((await lire<Json>(page, 'projects.get', { id: avant.project.id })).project.methodVersion).toBe('1.0.0');
    await migrer.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.1.0.')).toBeVisible();
    await ecran(page, 'fiche du projet migré');
  });

  // ------------------------------------------------------------------------------------ relance au milieu du parcours (3)
  await test.step('relance — le projet reste en 1.1.0, les deux décisions et l’annulation sont là', async () => {
    await app.close();
    ({ app, page } = await launch(s));
    surveiller(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    dialog = page.getByRole('dialog');
    await rubrique(page, 'Projets');
    await page.getByText('Projet A', { exact: true }).first().click();
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.1.0.')).toBeVisible();
    const tranches = page.locator('[data-migration="tranches"]');
    await expect(tranches).toContainText('Non applicable : projet géré sous la version 1.0.0 — validé par');
    await expect(tranches).toContainText('À compléter');
    await ecran(page, 'fiche du projet migré, après relance');
    // Annulation de la migration (guide 08, étape 6) : possible tant que le projet n’a pas été modifié.
    // La confirmation est une boîte du système (window.confirm) : l’essai en lit la phrase et l’accepte (voir Demande W3-2-D1).
    // W4-4 : la confirmation est la fenêtre de l’application ; même phrase, lue mot pour mot.
    await page.getByRole('button', { name: 'Annuler le changement de version' }).click();
    const confirmation = page.getByRole('dialog', { name: 'Annuler le changement de version ?' });
    await expect(confirmation.getByRole('paragraph')).toHaveText('Revenir à la version 1.0.0 de la méthode ? Les éléments reprendront leurs valeurs d’avant ce changement.');
    await confirmation.getByRole('button', { name: 'Annuler le changement de version' }).click();
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.0.0.')).toBeVisible();
    await expect(page.locator('ul.migration-history').filter({ hasText: /→/ })).toContainText('annulée le');
    await ecran(page, 'fiche du projet après annulation');
  });

  await test.step('08 — nouvelle migration ; une décision reprise ôte l’annulation, et l’écran dit pourquoi', async () => {
    await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
    const migrer = dialog.getByRole('button', { name: 'Passer à la version 1.1.0' });
    // D-360 : la liste se charge après l'ouverture de la fenêtre ; la parcourir avant (`.all()` ne patiente pas) la trouvait vide.
    await expect(dialog.locator('[data-left-behind^="deliverable:"]')).not.toHaveCount(0);
    await expect(dialog.locator('[data-left-behind^="meeting:"]')).not.toHaveCount(0);
    for (const radio of await dialog.locator('[data-left-behind]').all()) {
      if (await radio.getByRole('radio', { checked: true }).count()) continue;
      const meeting = ((await radio.getAttribute('data-left-behind')) ?? '').startsWith('meeting:');
      await radio.getByRole('radio', { name: meeting ? /^Non applicable\s: projet géré sous la version 1\.0\.0$/ : /^À compléter$/ }).check();
    }
    await expect(migrer).toBeEnabled();
    await migrer.click();
    await expect(dialog).toBeHidden();
    const tranches = page.locator('[data-migration="tranches"]');
    await tranches.getByRole('button', { name: 'Repasser en « À compléter »' }).click();
    await expect(tranches).toContainText('À compléter — décidé par');
    await expect(page.getByRole('button', { name: 'Annuler le changement de version' })).toHaveCount(0);
    // D-1091 : le projet a changé, le retour se fait en gardant le travail.
    await expect(page.getByRole('button', { name: /^Revenir à la version 1\.0\.0 en gardant le travail/ })).toBeVisible();
    await ecran(page, 'migration sans retour possible');
  });

  // ------------------------------------------------------------- fichier de méthode : export signé, puis import
  await test.step('fichier — export de la version 1.1.0 signé, lu, puis importé sous un nom court neuf', async () => {
    await ensureTestVault(page); // décor : un coffre applicatif (la clé de ce poste), impossible à créer sans le trousseau du système
    await ouvrirMethodes(page);
    await cartesCompletes(page);
    const c = carte(page, 'Méthode Atelier');
    await c.getByRole('button', { name: 'Plus d’actions pour « Méthode Atelier »' }).click();
    await c.getByRole('button', { name: /^Exporter la version 1\.1\.0 de «\sMéthode Atelier\s»/ }).click();
    await ecran(page, 'fenêtre d’export');
    const fichier = join(s.root, 'methode-atelier.json');
    await choisirFichier(dialog, fichier, 'save');
    await dialog.getByLabel('Signer avec la clé de ce poste').check();
    await dialog.getByRole('button', { name: 'Exporter', exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(existsSync(fichier)).toBe(true);
    const json = JSON.parse(readFileSync(fichier, 'utf8')) as { signature?: Json };
    expect(Object.keys(json.signature ?? {}).sort()).toEqual(['alg', 'publicKey', 'signature', 'v']);

    await page.getByRole('button', { name: 'Importer un fichier' }).click();
    await choisirFichier(dialog, fichier, 'open');
    await expect(dialog.getByTestId('pack-signature')).toContainText('Signé par cet ordinateur');
    await ecran(page, 'import : aperçu du fichier signé');
    // La même version existe déjà dans cet espace : l’écran le dit en français, sans rien changer.
    await expect(dialog).toContainText('est déjà présente à l’identique : l’import ne changera rien.');
    await ecran(page, 'import : méthode déjà présente');
    await dialog.getByRole('button', { name: 'Annuler' }).click();

    const empreinteOrigine = (await lire<Json>(page, 'methods.get', { key: cle, version: '1.1.0' })).checksum;
    // Fichiers qui ne vont pas : une phrase française, jamais rien d’écrit.
    for (const [contenu, phrase] of [
      [null, 'Fichier introuvable'],
      ['ceci n’est pas un fichier de méthode', 'Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié.'],
      ['{"a":1}', 'Ce fichier n’est pas un fichier de méthode Project OS.'],
    ] as [string | null, string][]) {
      const chemin = join(s.root, `essai-${phrase.length}.json`);
      if (contenu !== null) writeFileSync(chemin, contenu);
      await page.getByRole('button', { name: 'Importer un fichier' }).click();
      await choisirFichier(dialog, chemin, 'open');
      await expect(dialog).toContainText(phrase);
      await ecran(page, `import : ${phrase}`);
      await dialog.getByRole('button', { name: 'Annuler' }).click();
    }
    // Un autre espace : le même fichier y entre, signature montrée, méthode ensuite utilisable pour un projet.
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
    await page.getByLabel('Nom de l’Espace de travail').fill('Autre atelier');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Autre atelier'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Autre atelier');
    await ouvrirMethodes(page);
    await page.getByRole('button', { name: 'Importer un fichier' }).click();
    await choisirFichier(dialog, fichier, 'open');
    await expect(dialog.getByTestId('pack-signature')).toContainText('Signé par cet ordinateur');
    await ecran(page, 'import dans un autre espace : aperçu');
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog).toBeHidden();
    await ecran(page, 'méthode importée');
    const importee = (await lire<Json[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.name === 'Méthode Atelier' && m.version === '1.1.0');
    expect(importee?.status).toBe('published');
    // Rien n’est perdu à l’aller-retour : même empreinte de la définition que la version d’origine.
    expect((await lire<Json>(page, 'methods.get', { key: importee!.key, version: '1.1.0' })).checksum).toBe(empreinteOrigine);
  });

  expect(erreurs).toEqual([]);
  await app.close();
});
