/**
 * SM-29 (§31, §60, critères 1 et 4) — accessibilité du Studio dans l'application réelle (Electron, Linux, personne devant l'écran) :
 *  1. le parcours du §60 (Studio → nouvelle méthode → étapes, validations, documents, réunions, règle → essai → publication → projet →
 *     nouvelle version → ancien projet inchangé → migration voulue) fait **au clavier seul** : aucune souris, chaque contrôle est
 *     atteint par Tab (`tabUntilFocused` échoue si le contrôle est hors de l'ordre de tabulation) ;
 *  2. focus visible, contraste (WCAG AA), clair et sombre, sur les écrans du Studio ; états jamais portés par la couleur seule ;
 *  3. erreurs de formulaire dites en mots, dans une région annoncée aux lecteurs d'écran.
 * Ce qu'un lecteur d'écran dit réellement n'est pas essayé (aucun lecteur sous Linux ici) : noms accessibles et rôles seulement.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { atelier } from '../helpers/sm22-atelier';
import { launch, sandbox, optionsCreation } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { releveContraste, releveFocus } from './helpers/sm29-releves';
import { nouvelleMethode, ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { rubrique } from './helpers/espaces';
import { rubriqueProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

/** Nombre de touches Tab pressées pendant le parcours : borne de chaque contrôle et total écrit à la sortie. */
let appuis = 0;
const MAX_TAB = 300;

/** Atteint `cible` par Tab (jamais par un clic), puis presse `touche`. */
async function clavier(page: Page, cible: Locator, touche = 'Enter'): Promise<void> {
  appuis += await tabUntilFocused(page, cible, MAX_TAB);
  await page.keyboard.press(touche);
}
/** Atteint un champ par Tab et y écrit `texte` (remplace le contenu). Un retour à la ligne est une touche Entrée. */
async function ecrire(page: Page, cible: Locator, texte: string): Promise<void> {
  appuis += await tabUntilFocused(page, cible, MAX_TAB);
  await page.keyboard.press('Control+A');
  await page.keyboard.type(texte);
}
/** Choisit une option d'une liste au clavier : le focus y arrive par Tab, les flèches changent le choix. */
async function choisir(page: Page, liste: Locator, option: string): Promise<void> {
  appuis += await tabUntilFocused(page, liste, MAX_TAB);
  for (let i = 0; i < 20; i++) {
    const courant = await liste.evaluate((el) => (el as unknown as { selectedOptions: { 0?: { textContent: string | null } } }).selectedOptions[0]?.textContent ?? '');
    if (courant.trim() === option) return;
    await page.keyboard.press('ArrowDown');
  }
  throw new Error(`Option « ${option} » introuvable au clavier.`);
}

/**
 * Choisit un bouton radio au clavier, comme le fait le navigateur : Tab n'atteint qu'un radio par groupe (le coché, sinon le premier),
 * les flèches changent le choix. `groupe` : tous les radios du groupe ; `cible` : celui à cocher.
 */
async function choisirRadio(page: Page, groupe: Locator, cible: Locator): Promise<void> {
  const rang = await groupe.evaluateAll((els) => els.findIndex((e) => (e as unknown as { checked: boolean }).checked));
  appuis += await tabUntilFocused(page, rang >= 0 ? groupe.nth(rang) : groupe.first(), MAX_TAB);
  for (let i = 0; i < 40; i++) {
    if (await cible.isChecked()) return;
    await page.keyboard.press('ArrowDown');
  }
  throw new Error('Radio introuvable au clavier : les flèches ne mènent pas au choix visé.');
}

/** Ouvre une rubrique du menu du projet au clavier (D-348 : des boutons dans l'ordre de tabulation). */
async function onglet(page: Page, nom: string): Promise<void> {
  const entree = rubriqueProjet(page, nom, { exact: true });
  // D-443 : rubrique d'un espace fermé — ouvrir d'abord l'espace au clavier.
  if ((await entree.count()) === 0) {
    const espace = page.getByRole('navigation', { name: 'Menu du projet' }).locator(`[data-espace][data-rubriques*='"label":${JSON.stringify(nom)}']`).first();
    await clavier(page, espace);
  }
  await clavier(page, entree);
  await expect(entree).toHaveAttribute('aria-current', 'page');
}

/** Ouvre au clavier la partie (barre du haut) puis la rubrique de son menu de gauche (D-348). */
async function rubriqueAuClavier(page: Page, partie: string, nom: string): Promise<void> {
  const bouton = page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: partie, exact: true });
  await clavier(page, bouton);
  await expect(bouton).toHaveAttribute('aria-current', 'true');
  await clavier(page, page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: nom, exact: true }));
}

test('§60 au clavier seul : méthode créée, essayée, publiée, projet, nouvelle version, migration voulue', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  // Espace créé comme d'habitude (le parcours du §60 commence au Studio).
  await page.getByLabel('Nom de l’espace').fill('Clavier');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Clavier'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Clavier');

  // Studio → nouvelle méthode (assistant).
  await rubriqueAuClavier(page, 'Studio', 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await clavier(page, page.getByRole('button', { name: 'Créer avec un assistant' }));
  const dialogue = page.getByRole('dialog', { name: 'Créer ma méthode' });
  await expect(dialogue).toBeVisible();
  const suivant = dialogue.getByRole('button', { name: 'Suivant' });

  // Page 1 : le nom.
  await ecrire(page, dialogue.getByLabel('Nom de la méthode'), 'Méthode au clavier');
  await clavier(page, suivant);
  // Page 2 : mes étapes.
  await expect(dialogue).toContainText('Page 2 sur 7');
  await ecrire(page, dialogue.getByLabel('Vos étapes, une par ligne'), 'Demande\nÉtude\nRecette');
  await expect(dialogue).toContainText('Aperçu : Demande → Étude → Recette (3 étapes)');
  await clavier(page, suivant);
  // Page 3 : mes validations.
  await expect(dialogue).toContainText('Page 3 sur 7');
  await clavier(page, dialogue.getByLabel('Valider l’étape « Étude »'), 'Space');
  await clavier(page, suivant);
  // Page 4 : mes documents.
  await expect(dialogue).toContainText('Page 4 sur 7');
  await clavier(page, dialogue.getByRole('button', { name: 'Ajouter un document' }));
  await ecrire(page, dialogue.getByLabel('Nom du document 1'), 'Dossier d’étude');
  await clavier(page, suivant);
  // Page 5 : mes réunions.
  await expect(dialogue).toContainText('Page 5 sur 7');
  await clavier(page, dialogue.getByRole('button', { name: 'Ajouter une réunion' }));
  await ecrire(page, dialogue.getByLabel('Nom de la réunion 1'), 'Revue d’étude');
  await clavier(page, suivant);
  // Page 6 : les niveaux ; page 7 : mes règles (facultatives).
  await expect(dialogue).toContainText('Page 6 sur 7');
  await clavier(page, suivant);
  await expect(dialogue).toContainText('Page 7 sur 7');

  // Créer et essayer : l'essai s'ouvre tout seul (SM-25 D1).
  await clavier(page, dialogue.getByRole('button', { name: 'Créer et essayer ma méthode' }));
  const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await expect(essai).toBeVisible();
  const brouillon = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).filter((m) => m.key.startsWith('user.'));
  expect(brouillon).toMatchObject([{ version: '1.0.0', status: 'draft' }]);

  // Publier depuis l'essai.
  await clavier(page, essai.getByRole('button', { name: 'Publier…' }));
  const publication = page.getByRole('dialog', { name: /^Publier « Méthode au clavier » version 1\.0\.0/ });
  await expect(publication).toBeVisible();
  const reconnaitre = publication.getByRole('checkbox');
  if ((await reconnaitre.count()) > 0) await clavier(page, reconnaitre.first(), 'Space');
  await clavier(page, publication.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ }));
  await expect(publication).toBeHidden();
  expect(await api<{ key: string; status: string }[]>(page, 'methods.list', { includeDrafts: true }).then((l) => l.filter((m) => m.key.startsWith('user.')))).toMatchObject([{ version: '1.0.0', status: 'published' }]);


  // Créer un projet avec cette méthode.
  await rubriqueAuClavier(page, 'Portefeuille', 'Projets');
  await clavier(page, page.getByRole('button', { name: 'Nouveau projet' }));
  await expect(page.getByRole('radio', { name: /Méthode au clavier/ })).toBeVisible();
  await choisirRadio(page, page.getByRole('radio'), page.getByRole('radio', { name: /Méthode au clavier/ }));
  await clavier(page, page.getByRole('button', { name: 'Continuer' }));
  await ecrire(page, page.getByLabel('Nom du projet'), 'Projet au clavier');
  await clavier(page, page.getByRole('button', { name: 'Créer le projet' }));
  await expect(page.getByText('Méthode au clavier · v1.0.0')).toBeVisible();

  // Faire évoluer la méthode : nouvelle version, une étape de plus, enregistrer, publier.
  await rubriqueAuClavier(page, 'Studio', 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await clavier(page, page.getByRole('button', { name: /^Nouvelle version de « Méthode au clavier » v1\.0\.0/ }).first());
  await clavier(page, page.getByRole('button', { name: 'Créer le brouillon' }));
  await expect(page.getByRole('heading', { name: /Méthode au clavier v1\.1\.0/ })).toBeVisible();
  await clavier(page, page.getByRole('button', { name: 'Ajouter une étape' }));
  await page.keyboard.type('Bilan');
  await clavier(page, page.getByRole('button', { name: 'Enregistrer le brouillon' }));
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await clavier(page, page.getByRole('button', { name: 'Publier…' }));
  const publication2 = page.getByRole('dialog', { name: /^Publier « Méthode au clavier » version 1\.1\.0/ });
  await expect(publication2).toBeVisible();
  const reconnaitre2 = publication2.getByRole('checkbox');
  if ((await reconnaitre2.count()) > 0) await clavier(page, reconnaitre2.first(), 'Space');
  await clavier(page, publication2.getByRole('button', { name: /^Publier définitivement la version 1\.1\.0/ }));
  await expect(publication2).toBeHidden();

  // Les anciens projets sont conservés : le projet suit toujours la version 1.0.0.
  const projets = await api<{ id: string; name: string; methodVersion: string }[]>(page, 'projects.list', {});
  expect(projets.filter((p) => p.name === 'Projet au clavier').map((p) => p.methodVersion)).toEqual(['1.0.0']);

  // Migrer volontairement le projet vers la version 1.1.0.
  await rubriqueAuClavier(page, 'Portefeuille', 'Projets');
  await clavier(page, page.getByText('Projet au clavier', { exact: true }).first());
  await onglet(page, 'Fiche projet');
  await clavier(page, page.getByRole('button', { name: 'Examiner la migration vers 1.1.0' }));
  const migration = page.getByRole('dialog');
  await expect(migration).toContainText('Étape « Bilan » ajoutée');
  const migrer = migration.getByRole('button', { name: 'Migrer vers la version 1.1.0' });
  for (const radio of await migration.locator('[data-left-behind]').all()) {
    await choisirRadio(page, radio.getByRole('radio'), radio.getByRole('radio', { name: /^À compléter$/ }));
  }
  await expect(migrer).toBeEnabled();
  await clavier(page, migrer);
  await expect(migration).toBeHidden();
  await expect(page.getByText('Méthode au clavier · v1.1.0')).toBeVisible();

  console.log(`CLAVIER | §60 : ${appuis} appuis sur Tab, aucun clic, aucun contrôle hors de l'ordre de tabulation`);
  expect(erreurs).toEqual([]);
  await app.close();
});

/**
 * Focus visible et contraste (WCAG AA) sur les écrans du Studio, jamais la couleur seule, erreurs dites en mots.
 * Un seul thème existe dans l'application (clair, barre latérale sombre : `D2A-KANBAN-ETIQUETTES-FILTRES`, point 3 des limites) : le thème
 * sombre du §31 n'existe pas et n'est pas créé par ce lot (Demande R4) ; le contraste est mesuré sur ce thème.
 */
test('focus visible, contraste, états en mots, erreurs claires : écrans du Studio', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  // Sans le dépliage automatique des zones repliables : l'écran est celui d'une personne.
  const { app, page } = await launch(s, { depliages: false });
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Relevé');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Releve'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Relevé');
  await api(page, 'methods.importDefinition', { definition: atelier() });
  await api(page, 'methods.createDraft', { from: { key: 'user.atelier_sm22', version: '1.0.0' } });

  // Vérification de l'instrument : un texte pâle et un bouton sans indicateur de focus, posés exprès, doivent être vus.
  await page.evaluate(`(() => {
    const d = document.createElement('div');
    d.id = 'sonde-instrument';
    d.innerHTML = '<p style="color:#bbbbbb;background:#ffffff;font-size:14px;margin:0">Texte pâle de contrôle</p><button style="outline:none;box-shadow:none;border:1px solid #888">Sans focus visible</button>';
    document.body.prepend(d);
  })()`);
  expect((await releveContraste(page)).sous, 'l’instrument de contraste doit voir le texte pâle').toBeGreaterThanOrEqual(1);
  expect((await releveFocus(page, 3)).sansIndicateur.join(' '), 'l’instrument de focus doit voir le bouton sans indicateur').toContain('Sans focus visible');
  await page.evaluate(`document.getElementById('sonde-instrument').remove()`);

  const verifier = async (ecran: string, dialogue = false) => {
    const f = await releveFocus(page, 60, dialogue ? '[role="dialog"]' : undefined);
    const c = await releveContraste(page);
    console.log(`RELEVE | ${ecran} | ${f.atteints} contrôles atteints en 60 Tab, focus perdu ${f.perdu}, hors fenêtre ouverte ${f.dehors}, sans indicateur ${f.sansIndicateur.length} ; contraste : ${c.sous} sous le seuil sur ${c.total}`);
    expect(f.sansIndicateur, `${ecran} : contrôle sans indicateur de focus`).toEqual([]);
    if (dialogue) expect(f.dehors, `${ecran} : le focus sort de la fenêtre ouverte`).toBe(0);
    expect(c.pires, `${ecran} : texte sous le contraste AA`).toEqual([]);
  };

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await rubrique(nav, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await verifier('galerie des méthodes');

  await ouvrirToutesLesVersions(page);
  await page.getByRole('button', { name: /^Modifier « Méthode Atelier » v1\.1\.0/ }).first().click();
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
  await verifier('éditeur, frise des étapes');
  await ouvrirReglagesDetailles(page);
  for (const onglet of ['Général', 'Champs du projet', 'Étapes', 'Règles de la méthode', 'Vues', 'Tableau de bord', 'Modules', 'Simulation']) {
    await page.getByRole('tab', { name: onglet, exact: true }).click();
    await verifier(`éditeur, onglet « ${onglet} »`);
  }

  // Les problèmes de la méthode : chaque ligne dit son état en mots (jamais la couleur ni l'icône seules).
  const problemes = page.locator('[aria-label="Problèmes de la méthode"] li');
  const nb = await problemes.count();
  expect(nb, 'la méthode d’essai a des problèmes à vérifier').toBeGreaterThan(0);
  for (let i = 0; i < nb; i++) expect((await problemes.nth(i).innerText()).trim(), `problème ${i + 1}`).toMatch(/^(⛔\s*|⚠️?\s*)?(Bloquant|À vérifier)\b/);

  await page.getByRole('button', { name: 'Essayer ma méthode' }).first().click();
  const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await expect(essai).toBeVisible();
  await verifier('« Essayer ma méthode »', true);
  await essai.getByRole('button', { name: 'Publier…' }).click();
  await expect(page.getByRole('dialog', { name: /^Publier « Méthode Atelier »/ })).toBeVisible();
  await verifier('publication', true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Assistant : l'erreur d'une page est dite en mots dans une région annoncée, le bouton « Suivant » est grisé.
  await page.getByRole('button', { name: /^Retour aux méthodes/ }).first().click();
  await nouvelleMethode(page);
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  const assistant = page.getByRole('dialog', { name: 'Créer ma méthode' });
  await expect(assistant).toContainText('Page 1 sur 7');
  await expect(assistant.locator('[role="status"]')).toContainText('Donnez un nom à votre méthode.');
  await expect(assistant.getByRole('button', { name: 'Suivant' })).toBeDisabled();
  await verifier('assistant, page 1', true);
  await assistant.getByLabel('Nom de la méthode').fill('Méthode relevé');
  await assistant.getByRole('button', { name: 'Suivant' }).click();
  await assistant.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nétude');
  await expect(assistant.locator('[role="status"]')).toContainText('Deux étapes portent le même nom : « Étude ».');
  await verifier('assistant, page 2 avec une erreur', true);
  await app.close();
});
