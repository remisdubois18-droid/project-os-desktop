/**
 * D-348 — aide commune d'essai pour les cinq parties de l'application (Ma journée, Portefeuille, Projet, Studio,
 * Paramètres) : choisies en haut de l'écran (navigation « Parties de l’application »), avec un menu de gauche propre à
 * chacune (navigation « Navigation de l’Espace de travail »).
 *
 * - `rubrique(nav | page, nom)` : ouvre une rubrique, quelle que soit la partie qui la range (la partie est choisie d'abord) ;
 * - `entreeRubrique(nav | page, nom)` : la même entrée, sa partie ouverte, sans la cliquer ;
 * - `partie(page, nom)` : ouvre une partie ;
 * - `ouvrirProjet(page, nom)` : ouvre un projet actif depuis la barre de gauche.
 */
import { expect, type Locator, type Page } from '@playwright/test';

const PARTIES = ['Ma journée', 'Portefeuille', 'Projet', 'Studio', 'Paramètres'] as const;
export type Partie = (typeof PARTIES)[number];

/**
 * Partie qui range chaque rubrique (D-348, `src/core/ui/spaces.ts`) : un seul clic de partie avant la rubrique. Un nom
 * absent de cette table (un projet en cours, une rubrique d'extension) est cherché d'abord dans « Ma journée » (projets en
 * cours), puis partie par partie.
 */
const PARTIE_DE: Readonly<Record<string, Partie>> = {
  'Mon travail': 'Ma journée',
  'Assistant IA': 'Ma journée',
  Projets: 'Portefeuille',
  'Toutes les tâches': 'Portefeuille',
  Demandes: 'Portefeuille',
  Rapports: 'Portefeuille',
  Portefeuille: 'Portefeuille',
  'Vue d’ensemble': 'Portefeuille',
  'Registre des décisions': 'Portefeuille',
  'Risques et problèmes': 'Portefeuille',
  'Fournisseurs et marchés': 'Portefeuille',
  'Liste des personnes': 'Portefeuille',
  'Matériel et salles': 'Portefeuille',
  Équipe: 'Portefeuille',
  Réunions: 'Portefeuille',
  Enregistrements: 'Portefeuille',
  Modèles: 'Studio',
  Méthodes: 'Studio',
  'Services d’IA': 'Paramètres',
  'Lecture par une IA': 'Paramètres',
  Connecteurs: 'Paramètres',
  Extensions: 'Paramètres',
  Import: 'Paramètres',
  'Dossier des documents': 'Paramètres',
  'Dossiers à autoriser': 'Paramètres',
  'Types de fichiers lus': 'Paramètres',
  'Partage de projets': 'Paramètres',
  Apparence: 'Paramètres',
  'Raccourci d’ajout': 'Paramètres',
  'Mes jours de travail': 'Paramètres',
  'Sauvegarde et restauration': 'Paramètres',
  'Mises à jour': 'Paramètres',
  'Protection et mots de passe': 'Paramètres',
  'Durées de conservation': 'Paramètres',
  Journal: 'Paramètres',
};

const barreParties = (page: Page): Locator => page.getByRole('navigation', { name: 'Parties de l’application' });
/** Menu de la partie ouverte, avec la tête et le bas (« Aide ») de la barre ; jamais le menu du projet. */
const menuPartie = (page: Page): Locator => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }).locator('.sidebar-ws, [data-space-menu], .sidebar-bottom');

const pageDe = (cible: Page | Locator): Page => ('page' in cible && typeof cible.page === 'function' ? cible.page() : (cible as Page));

/**
 * ERG-04 (audit du 21/12/2026) : le menu de gauche est replié au départ sous 1200 px de large, et s'ouvre par-dessus la page sous
 * 720 px. Le montre par son bouton « Menu », comme une personne, s'il ne l'est pas déjà.
 */
export async function montrerMenu(page: Page): Promise<void> {
  const bouton = page.locator('.nav-toggle');
  if ((await bouton.count()) === 0 || (await bouton.getAttribute('aria-expanded')) === 'true') return;
  await bouton.click();
  await expect(bouton).toHaveAttribute('aria-expanded', 'true');
}

/** DSA-01 : au très grand zoom, les cinq parties sont sous un bouton ; la liste est dépliée d'abord. */
async function boutonPartie(page: Page, nom: Partie): Promise<Locator> {
  const deplier = page.locator('.spaces-toggle');
  if ((await deplier.isVisible()) && (await deplier.getAttribute('aria-expanded')) !== 'true') await deplier.click();
  return barreParties(page).getByRole('button', { name: nom, exact: true });
}

/** Ouvre la partie `nom` (bouton du haut) et attend qu'elle soit marquée ouverte. */
export async function partie(page: Page, nom: Partie): Promise<void> {
  await (await boutonPartie(page, nom)).click();
  await expect(page.locator('.spaces-bar .space-tab[aria-current="true"]')).toHaveText(nom);
}

/**
 * Ouvre la rubrique `nom` du menu de gauche (ou un projet en cours, par son nom exact). Elle est d'abord cherchée dans la
 * partie ouverte, puis dans la partie qui la range, puis dans chaque partie. `cible` : la page, ou la navigation « Navigation
 * de l’espace » (forme des essais écrits avant D-348).
 */
export async function rubrique(cible: Page | Locator, nom: string): Promise<void> {
  const entree = await chercherRubrique(pageDe(cible), nom);
  // Une saisie non enregistrée retient le départ dès le clic de partie : la garde reste à l'essai.
  if (entree) await entree.click();
}

/**
 * Entrée `nom` du menu de gauche, la partie qui la range ouverte d'abord (sans clic sur l'entrée) : pour une assertion, un
 * focus ou un geste au clavier.
 */
export async function entreeRubrique(cible: Page | Locator, nom: string): Promise<Locator> {
  const entree = await chercherRubrique(pageDe(cible), nom);
  if (!entree) throw new Error(`rubrique « ${nom} » : le départ est retenu par une garde de sortie`);
  return entree;
}

/** Entrée `nom`, sa partie ouverte ; `null` si une garde de sortie retient le changement de partie. */
async function chercherRubrique(page: Page, nom: string): Promise<Locator | null> {
  // S8 (D-444) : « Rechercher ou demander » est dans la barre du haut, sur toutes les parties.
  if (nom === 'Rechercher' || nom === 'Rechercher ou demander') {
    await expect(barreParties(page)).toBeVisible();
    return barreParties(page).getByRole('button', { name: 'Rechercher ou demander', exact: true });
  }
  // D-735 : la page « Modèles de documents » n'a plus d'entrée à elle ; « Modèles » y conduit.
  if (nom === 'Modèles de documents') {
    const modeles = await chercherRubrique(page, 'Modèles');
    if (!modeles) return null;
    await modeles.click();
    const lien = page.getByTestId('templates-hub').getByRole('button', { name: nom, exact: true });
    const retenu = page.getByRole('dialog', { name: /^Quitter .*sans enregistrer\s\?$/ });
    await expect(lien.or(retenu).first()).toBeVisible();
    return (await retenu.isVisible()) ? null : lien;
  }
  const entree = () => menuPartie(page).getByRole('button', { name: nom, exact: true });
  // Garde d'une saisie (« Quitter sans enregistrer ? ») ou de l'éditeur de méthode (« Quitter l’éditeur sans enregistrer ? »).
  const garde = page.getByRole('dialog', { name: /^Quitter .*sans enregistrer\s\?$/ });
  await expect(barreParties(page)).toBeVisible();
  await montrerMenu(page);
  if ((await entree().count()) === 0) {
    const connue = PARTIE_DE[nom] ?? 'Ma journée';
    for (const p of [connue, ...PARTIES.filter((x) => x !== connue)]) {
      if (p === 'Projet') continue;
      await (await boutonPartie(page, p)).click();
      const ouverte = page.locator('.spaces-bar .space-tab[aria-current="true"]').filter({ hasText: p });
      await expect.poll(async () => (await ouverte.count()) > 0 || (await garde.isVisible())).toBe(true);
      if (await garde.isVisible()) return null;
      await montrerMenu(page);
      if ((await entree().count()) > 0) break;
    }
  }
  await expect(entree(), `rubrique « ${nom} » introuvable dans les parties de l’application`).toHaveCount(1);
  return entree();
}

/**
 * Lien d'un projet actif dans la barre de gauche (« Projets en cours » de « Ma journée », sous « Projets » du portefeuille) ;
 * sans liste affichée (un projet est ouvert), la partie « Ma journée » est ouverte d'abord. Un projet absent de la barre (au
 * delà des douze premiers) est pris dans la page « Projets » du portefeuille.
 */
export async function lienProjet(page: Page, nom: string, options: { exact?: boolean } = {}): Promise<Locator> {
  await expect(barreParties(page)).toBeVisible();
  if ((await page.locator('.sidebar .sidebar-sub').count()) === 0) await partie(page, 'Ma journée');
  await montrerMenu(page);
  const nommer = { name: nom, ...(options.exact ? { exact: true } : {}) };
  // Le premier lien qui porte ce nom, comme les essais écrits avant D-348 (`.first()` sur le nom du projet).
  const lien = page.locator('.sidebar-sub').getByRole('button', nommer).first();
  try {
    await lien.waitFor({ state: 'visible', timeout: 10_000 });
    return lien;
  } catch {
    await rubrique(page, 'Projets');
    return page.locator('#contenu').getByRole('button', nommer).first();
  }
}

/** Ouvre le projet actif `nom` depuis la barre de gauche. */
export async function ouvrirProjet(page: Page, nom: string, options: { exact?: boolean } = {}): Promise<void> {
  await (await lienProjet(page, nom, options)).click();
}

/**
 * S1 (D-431) : ouvre la fenêtre de création d'un projet d'où que l'on soit. « Mon travail » porte « Nouveau projet » dans « Mes projets » (D-814) ;
 * espace vide, son seul bouton « Créer mon premier projet » (ou « Créer un projet » s'il ne reste que des projets clôturés) ;
 * page qui porte « Nouveau projet » (Projets) : ce bouton ; sinon (« Mon travail » avec des projets) : Portefeuille › Projets.
 * La première question est le type du projet (D-990) : `methodes` déplie la liste des méthodes, où la plupart des essais prennent la leur.
 */
export async function nouveauProjet(page: Page, options: { methodes?: boolean } = {}): Promise<void> {
  const bouton = page
    .getByRole('button', { name: 'Nouveau projet' })
    .or(page.getByRole('button', { name: 'Créer mon premier projet', exact: true }))
    .or(page.getByRole('button', { name: 'Créer un projet', exact: true }));
  // « Mon travail » chargé sans bouton de création : ses encarts, ou la phrase qui dit que rien n'attend.
  await bouton.or(page.locator('.my-work-grid, [data-testid="my-work-all-clear"]')).first().waitFor();
  if ((await bouton.count()) === 0) await rubrique(page, 'Projets');
  await bouton.first().click();
  if (options.methodes !== false) await listeDesMethodes(page);
}

/** « Nouveau projet » ouvert : déplie « Choisir une autre méthode ». */
export async function listeDesMethodes(page: Page): Promise<void> {
  await page.getByTestId('wizard-methods').locator('> summary').click();
}

/** Fiche neuve : ouvre « Plus de champs », où attendent ceux que remplira un autre geste, une date de paiement par exemple (D-1108). */
export async function plusDeChamps(fiche: Locator): Promise<void> {
  await fiche.locator('summary').filter({ hasText: 'Plus de champs' }).click();
}
