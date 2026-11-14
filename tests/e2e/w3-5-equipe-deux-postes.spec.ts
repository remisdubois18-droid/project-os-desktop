/**
 * W3-5 (vague 3 de l’audit avant diffusion, D-220) — « équipe sur deux postes, point local » : le parcours d’une vraie personne,
 * joué **par l’écran** sur **deux applications Electron réelles** (deux bacs à sable = deux postes) et un **vrai point en
 * processus séparé** (lancé par l’écran « Point sur ce poste » du poste A).
 *
 * Parcours : espace, projet, passage en équipe, point sur ce poste, comptes, accès en lecture / en modification sur un seul
 * projet, mise en place du poste A, jonction du poste B (assistant « Rejoindre une équipe »), saisies croisées, conflit et
 * arbitrage, fichier joint, compte rendu, départ du poste B, réinscription.
 *
 * Seul le décor impossible à l’écran passe par l’API, et il est dit à chaque endroit : coffre de l’application
 * (`ensureTestVault`, Linux sans trousseau) et prise du compte sur B (`prendreCompte`).
 * Limites dites : Linux, une seule machine, point en boucle locale (HTTP), personne n’a vu ces écrans, pas de Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, passerEnEquipe, sandbox, shot, creerCompte, type Sandbox } from './app';

test.describe.configure({ mode: 'serial' });

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const step = (page: Page, n: number) => page.getByRole('region', { name: new RegExp(`^Étape ${n} :`) });

/** Aucun défilement horizontal à 1366 × 768 (consigne de la vague 3). */
async function sansDefilementHorizontal(page: Page, ou: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  const ecart = await page.evaluate(() => {
    const d = (globalThis as unknown as { document: { documentElement: { scrollWidth: number; clientWidth: number } } }).document.documentElement;
    return d.scrollWidth - d.clientWidth;
  });
  expect(ecart, `défilement horizontal sur « ${ou} »`).toBeLessThanOrEqual(0);
}

/** Mots interdits à l’écran d’une personne non informaticienne. */
async function motsDeLaPersonne(page: Page, ou: string) {
  // Connu et laissé (D-219) : le tableau « Mes permissions » (`PermissionsTable.tsx`, « accordée(s) », textes du catalogue des droits,
  // dont « dérogation tracée ») relève de la grille des droits, en pause : il n'est pas relu ici.
  const texte = await page.evaluate(() => {
    interface Noeud {
      cloneNode(profond: boolean): Noeud;
      querySelectorAll(selecteur: string): { forEach(f: (e: { remove(): void }) => void): void };
      textContent: string | null;
    }
    const doc = (globalThis as unknown as { document: { body: Noeud } }).document;
    const copie = doc.body.cloneNode(true);
    copie.querySelectorAll('.access-effective').forEach((e) => e.remove());
    return copie.textContent ?? '';
  });
  for (const [nom, motif] of [['« (s) »', /.{0,60}\(s\).{0,40}/], ['« dérogation »', /.{0,60}dérogation.{0,40}/i], ['apostrophe droite', /.{0,40}\b[a-zàâçéèêëîïôûù]'[a-zàâçéèêëîïôûù].{0,40}/i]] as const) {
    expect(motif.exec(texte)?.[0], `${nom} sur « ${ou} »`).toBeUndefined();
  }
}

let sA: Sandbox;
let sB: Sandbox;
let appA: ElectronApplication | null = null;
let appB: ElectronApplication | null = null;
let pageA: Page;
let pageB: Page;
let urlPoint = '';
let jetonAmorcage = '';

test.beforeAll(() => {
  execFileSync(process.execPath, ['scripts/build-point.mjs'], { stdio: 'pipe' });
  sA = sandbox();
  sB = sandbox();
});

test.afterAll(async () => {
  await (appB as ElectronApplication | null)?.close().catch(() => undefined);
  await (appA as ElectronApplication | null)?.close().catch(() => undefined);
});

test('1 · poste A : espace, projets, passage en équipe, point sur ce poste', async () => {
  test.setTimeout(300_000);
  const a = await launch(sA);
  appA = a.app;
  pageA = a.page;
  await pageA.setViewportSize({ width: 1366, height: 768 });
  await pageA.getByLabel('Nom de l’espace').fill('Équipe Test');
  await pageA.getByLabel('Dossier de l’espace').fill(join(sA.workspaces, 'Equipe'));
  await pageA.getByLabel('Votre nom').fill('Camille Test');
  await pageA.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(pageA.locator('.sidebar-ws-name')).toHaveText('Équipe Test');

  for (const nom of ['Alpha', 'Bravo']) {
    await nav(pageA, 'Projets');
    await pageA.getByRole('button', { name: 'Nouveau projet' }).click();
    await pageA.getByRole('radio', { name: /Méthode simple/ }).check();
    await pageA.getByRole('button', { name: 'Continuer' }).click();
    await pageA.getByLabel('Nom du projet').fill(nom);
    await pageA.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(pageA.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
  }

  await nav(pageA, 'Membres et rôles');
  await ensureTestVault(pageA); // décor : pas de trousseau sous Linux, coffre de l’application créé par l’API
  await passerEnEquipe(pageA, { code: 'code-camille' });
  await sansDefilementHorizontal(pageA, 'Membres et rôles');
  await motsDeLaPersonne(pageA, 'Membres et rôles');

  // Point sur ce poste, lancé par l’application (processus séparé).
  await nav(pageA, 'Point sur ce poste');
  await sansDefilementHorizontal(pageA, 'Point sur ce poste');
  await pageA.getByLabel('Dossier du point').fill(join(sA.root, 'point'));
  await pageA.getByRole('checkbox', { name: /hébergera les données de l’équipe sous ma responsabilité/ }).check();
  await pageA.getByRole('button', { name: 'Créer et démarrer le point' }).click();
  const carte = pageA.getByRole('region', { name: 'Jeton d’amorçage du point' });
  await expect(carte).toBeVisible({ timeout: 60_000 });
  jetonAmorcage = await carte.getByLabel('Jeton d’amorçage').inputValue();
  await expect(pageA.getByText('en marche', { exact: true })).toBeVisible();
  const point = pageA.getByRole('region', { name: 'Point de ce poste' });
  urlPoint = /http:\/\/127\.0\.0\.1:\d+/.exec((await point.textContent()) ?? '')![0];
  await shot(pageA, 'w3-5-01-point');
  await motsDeLaPersonne(pageA, 'Point sur ce poste');
});

const jetons: Record<string, string> = {};

test('2 · poste A : comptes, droits réduits (lecture ; modification sur un seul projet), mise en place, inscription', async () => {
  test.setTimeout(300_000);
  await nav(pageA, 'Membres et rôles');
  await pageA.getByRole('tab', { name: 'Comptes' }).click();
  for (const nom of ['Dora', 'Lou']) {
    await creerCompte(pageA, nom);
    await expect(pageA.getByRole('table', { name: 'Comptes' })).toContainText(nom);
  }
  // Lou : lecture sur tout l’espace (rôle copié du préréglage « Observateur »).
  await pageA.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await pageA.getByRole('button', { name: 'Nouveau rôle…' }).click();
  await pageA.getByRole('dialog').getByLabel('Nom du rôle').fill('Lecture');
  await pageA.getByRole('dialog').getByLabel('Partir de').selectOption('preset:observateur');
  await pageA.getByRole('dialog').getByRole('button', { name: 'Créer le rôle' }).click();
  const roleDialog = pageA.getByRole('dialog', { name: 'Rôle « Lecture »' });
  await roleDialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(roleDialog).toBeHidden();
  await pageA.getByRole('tab', { name: 'Attributions' }).click();
  await pageA.getByLabel('Compte', { exact: true }).selectOption({ label: 'Lou' });
  await pageA.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Lecture' });
  await pageA.getByLabel('Portée', { exact: true }).selectOption({ label: 'Tout l’espace' });
  await pageA.getByRole('button', { name: 'Attribuer' }).click();
  await expect(pageA.getByRole('table', { name: 'Attributions' })).toContainText('Lou');
  await motsDeLaPersonne(pageA, 'Membres et rôles, attributions');

  // Dora : aucun rôle sur l’espace ; accès en Modification au seul projet Alpha (onglet « Partage »).
  await nav(pageA, 'Projets');
  await pageA.getByRole('button', { name: /Alpha/ }).first().click();
  await pageA.getByRole('tab', { name: 'Partage' }).click();
  await pageA.getByLabel('Personne', { exact: true }).selectOption({ label: 'Dora' });
  await pageA.getByLabel('Accès', { exact: true }).selectOption('write');
  await pageA.getByRole('button', { name: 'Donner accès' }).click();
  await expect(pageA.locator('tr[data-account="Dora"]').getByLabel('Accès de Dora', { exact: true })).toHaveValue('write');
  await sansDefilementHorizontal(pageA, 'Partage du projet');
  await motsDeLaPersonne(pageA, 'Partage du projet');

  // Mise en place de l’équipe : adresse, jetons de compte, inscription de ce poste.
  await nav(pageA, 'Mise en place de l’équipe');
  await sansDefilementHorizontal(pageA, 'Mise en place de l’équipe');
  await step(pageA, 3).getByLabel('Profil d’hébergement du point').selectOption('poste');
  await step(pageA, 3).getByLabel('Adresse du point').fill(urlPoint);
  await step(pageA, 3).getByRole('button', { name: 'Enregistrer l’adresse du point' }).click();
  await expect(pageA.getByTestId('team-point')).toContainText(urlPoint);
  const jetonsCarte = step(pageA, 4);
  await jetonsCarte.getByLabel('Jeton d’amorçage du point').fill(jetonAmorcage);
  const emettre = async (nom: string) => {
    await jetonsCarte.getByRole('button', { name: `Émettre le jeton de ${nom}` }).click();
    const dialog = pageA.getByRole('dialog', { name: `Jeton du compte ${nom}` });
    await expect(dialog, `jeton de ${nom}`).toBeVisible();
    jetons[nom] = ((await pageA.getByTestId('issued-token').textContent()) ?? '').trim();
    expect(jetons[nom]!.length).toBeGreaterThanOrEqual(24);
    await dialog.getByRole('button', { name: 'J’ai remis le jeton' }).click();
    await expect(dialog).toBeHidden();
  };
  await emettre('Camille Test');
  await step(pageA, 5).getByLabel('Jeton du compte de ce poste').fill(jetons['Camille Test']!);
  await step(pageA, 5).getByRole('button', { name: 'Enregistrer le jeton sur ce poste' }).click();
  await step(pageA, 5).getByRole('button', { name: 'Inscrire ce poste au point' }).click();

  // W3-5-1 : les comptes et rôles ont été créés après le lancement du point : l’inscription est refusée. Le refus doit parler à
  // une personne (ni nom de table, ni nom de méthode) et dire quoi faire à l’écran.
  const refus = pageA.getByRole('alert').filter({ hasText: 'inscription refusée' });
  await expect(refus).toBeVisible();
  await expect(refus).not.toContainText(/access[._]/);
  await expect(refus).toContainText('Oublier ce point');

  // Le remède, joué à l’écran : arrêter, oublier, recréer le point (il repart de l’état actuel de l’espace), puis refaire la mise en place.
  await nav(pageA, 'Point sur ce poste');
  await pageA.getByRole('button', { name: 'Arrêter le point' }).click();
  await expect(pageA.getByText('arrêté', { exact: true })).toBeVisible({ timeout: 20_000 });
  // Confirmation dans la fenêtre de l’application (W4-4) : plus de boîte du système.
  await pageA.getByRole('button', { name: 'Oublier ce point' }).click();
  const oubli = pageA.getByRole('dialog', { name: 'Oublier ce point ?' });
  await expect(oubli).toBeVisible();
  await oubli.getByRole('button', { name: 'Oublier ce point' }).click();
  await expect(oubli).toBeHidden();
  await expect(pageA.getByText('aucun point sur ce poste')).toBeVisible();
  await pageA.getByLabel('Dossier du point').fill(join(sA.root, 'point-2'));
  await pageA.getByRole('checkbox', { name: /hébergera les données de l’équipe sous ma responsabilité/ }).check();
  await pageA.getByRole('button', { name: 'Créer et démarrer le point' }).click();
  const carte2 = pageA.getByRole('region', { name: 'Jeton d’amorçage du point' });
  await expect(carte2).toBeVisible({ timeout: 60_000 });
  jetonAmorcage = await carte2.getByLabel('Jeton d’amorçage').inputValue();
  await carte2.getByRole('button', { name: 'J’ai noté le jeton' }).click();
  urlPoint = /http:\/\/127\.0\.0\.1:\d+/.exec((await pageA.getByRole('region', { name: 'Point de ce poste' }).textContent()) ?? '')![0];

  await nav(pageA, 'Mise en place de l’équipe');
  await step(pageA, 3).getByLabel('Adresse du point').fill(urlPoint);
  await step(pageA, 3).getByRole('button', { name: 'Enregistrer l’adresse du point' }).click();
  await expect(pageA.getByTestId('team-point')).toContainText(urlPoint);
  await jetonsCarte.getByLabel('Jeton d’amorçage du point').fill(jetonAmorcage);
  await emettre('Camille Test');
  await emettre('Dora');
  await emettre('Lou');
  await step(pageA, 5).getByLabel('Jeton du compte de ce poste').fill(jetons['Camille Test']!);
  await step(pageA, 5).getByRole('button', { name: 'Enregistrer le jeton sur ce poste' }).click();
  await step(pageA, 5).getByRole('button', { name: 'Inscrire ce poste au point' }).click();
  await expect(step(pageA, 5)).toContainText('Inscription : poste inscrit');
  await motsDeLaPersonne(pageA, 'Mise en place de l’équipe');
  await shot(pageA, 'w3-5-02-mise-en-place');

  await nav(pageA, 'Point de synchronisation');
  await pageA.getByRole('button', { name: 'Essayer la connexion' }).click();
  await expect(pageA.getByText('Point joint', { exact: true })).toBeVisible({ timeout: 30_000 });
  await sansDefilementHorizontal(pageA, 'Point de synchronisation');
  await motsDeLaPersonne(pageA, 'Point de synchronisation');
});

test('3 · poste B : rejoindre l’équipe par l’assistant, prendre le compte de Dora (modification sur Alpha seulement)', async () => {
  test.setTimeout(300_000);
  const b = await launch(sB);
  appB = b.app;
  pageB = b.page;
  await pageB.setViewportSize({ width: 1366, height: 768 });
  await ensureTestVault(pageB); // décor : pas de trousseau sous Linux (coffre de l’application créé par l’API)
  const rejoindre = pageB.getByRole('region', { name: 'Rejoindre une équipe' });
  await rejoindre.getByRole('button', { name: 'Rejoindre une équipe…' }).click();
  await expect(rejoindre.getByLabel('Adresse du point à rejoindre')).toBeFocused();
  await sansDefilementHorizontal(pageB, 'Rejoindre une équipe');
  await motsDeLaPersonne(pageB, 'Rejoindre une équipe');
  await rejoindre.getByLabel('Adresse du point à rejoindre').fill(urlPoint);
  await rejoindre.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
  await rejoindre.getByLabel('Dossier où placer l’espace rejoint').fill(join(sB.workspaces, 'Equipe rejointe'));
  // Jeton faux : refus lisible, en français, sans clé technique ; l’accueil reste affiché.
  await rejoindre.getByLabel('Jeton de votre compte').fill('jeton-faux-0123456789-abcdefghij');
  await rejoindre.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  const refus = rejoindre.getByRole('alert');
  await expect(refus).toContainText('Le point refuse ce jeton');
  await expect(refus).not.toContainText(/[A-Z_]{5,}|HTTP|token|undefined/);
  // La personne lit le refus et ferme la notification (une notification d’erreur reste affichée jusqu’à sa fermeture).
  for (const x of await pageB.getByRole('button', { name: 'Fermer la notification' }).all()) await x.click();
  // Bon jeton (celui de Dora) : l’espace est téléchargé et ouvert.
  await rejoindre.getByLabel('Jeton de votre compte').fill(jetons['Dora']!);
  await rejoindre.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  const fin = pageB.getByRole('dialog', { name: 'Choisir mon compte et définir mon code' });
  await expect(fin).toBeVisible({ timeout: 60_000 });
  await fin.getByLabel('Mon compte').selectOption({ label: 'Dora' });
  await fin.getByLabel('Nouveau code').fill('code-dora');
  await fin.getByLabel('Confirmer le code').fill('code-dora');
  await fin.getByRole('button', { name: 'Définir le code et choisir' }).click();
  await expect(pageB.getByTestId('current-account')).toContainText('Compte : Dora');
  await shot(pageB, 'w3-5-03-poste-b-dora');

  // Dora ne voit qu’Alpha (partagé en modification) ; Bravo reste invisible.
  await nav(pageB, 'Projets');
  await expect(pageB.getByRole('button', { name: /Alpha/ }).first()).toBeVisible();
  await expect(pageB.getByRole('button', { name: /Bravo/ })).toHaveCount(0);
  await sansDefilementHorizontal(pageB, 'Projets (poste B)');
  await motsDeLaPersonne(pageB, 'Projets (poste B)');
});

async function synchroniser(page: Page): Promise<string> {
  await nav(page, 'Point de synchronisation');
  // W4-2 (essais-e2e-456-6) : le bilan précédent reste affiché tant qu’une nouvelle synchronisation ne l’a pas remplacé, et re-cliquer
  // la rubrique déjà ouverte ne remonte pas la page. On attend donc la **fin de cette synchronisation** (le bouton, désactivé pendant
  // qu’elle tourne, redevient actif : le bilan est posé juste avant), puis on lit le bilan : jamais celui d’avant. Pas de délai fixe.
  const bouton = page.getByRole('button', { name: 'Synchroniser maintenant' });
  await bouton.click();
  await expect(bouton).toBeEnabled({ timeout: 30_000 });
  const bilan = page.getByRole('status').filter({ hasText: /envoyée|reçue|refusée|Aucune opération|Point joint/ }).first();
  await expect(bilan).toBeVisible({ timeout: 30_000 });
  return (await bilan.innerText()).trim();
}

async function ouvrirProjet(page: Page, nom: string) {
  await nav(page, 'Projets');
  await page.getByRole('button', { name: new RegExp(nom) }).first().click();
  await expect(page.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
  await page.getByRole('tab', { name: 'Actions' }).click();
}

async function creerAction(page: Page, titre: string) {
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill(titre);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.view-list')).toContainText(titre);
}

async function ecrireDescription(page: Page, titre: string, texte: string) {
  await page.getByRole('button', { name: titre }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Description' }).fill(texte);
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
}

test('4 · saisies croisées entre les deux postes ; conflit sur un même champ, arbitré à l’écran', async () => {
  test.setTimeout(300_000);
  // A crée une action, B la reçoit ; B crée la sienne, A la reçoit.
  await ouvrirProjet(pageA, 'Alpha');
  await creerAction(pageA, 'Action de A');
  expect(await synchroniser(pageA)).toMatch(/1 opération envoyée/);
  expect(await synchroniser(pageB)).toMatch(/reçue/);
  await ouvrirProjet(pageB, 'Alpha');
  await expect(pageB.locator('.view-list')).toContainText('Action de A');
  await creerAction(pageB, 'Action de B');
  await synchroniser(pageB);
  await synchroniser(pageA);
  await ouvrirProjet(pageA, 'Alpha');
  await expect(pageA.locator('.view-list')).toContainText('Action de B');

  // Même champ sur les deux postes, sans synchroniser entre les deux.
  await ecrireDescription(pageA, 'Action de A', 'Version du poste A');
  await ouvrirProjet(pageB, 'Alpha');
  await ecrireDescription(pageB, 'Action de A', 'Version du poste B');
  await synchroniser(pageA);
  const bilanB = await synchroniser(pageB);
  expect(bilanB).toMatch(/1 refusée par le point/);
  const section = pageB.getByRole('region', { name: 'Conflits de synchronisation' });
  await expect(section).toContainText('1 conflit à arbitrer');
  const conflit = section.getByTestId('sync-conflict');
  await expect(conflit).toContainText('même champ modifié sur deux postes');
  await sansDefilementHorizontal(pageB, 'Conflits de synchronisation');
  await motsDeLaPersonne(pageB, 'Conflits de synchronisation');
  await shot(pageB, 'w3-5-04-conflit');
  await conflit.getByRole('button', { name: 'Garder la mienne' }).click();
  await expect(section).toContainText('Aucun conflit à arbitrer');
  await synchroniser(pageB);
  await synchroniser(pageA);
  await ouvrirProjet(pageA, 'Alpha');
  await pageA.getByRole('button', { name: 'Action de A' }).click();
  await expect(pageA.getByRole('dialog').getByRole('textbox', { name: 'Description' })).toHaveValue('Version du poste B');
  await pageA.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
});

/** Remplace la fenêtre de choix de fichier du système (décor : aucune fenêtre native n’est pilotable). */
async function choisirFichier(app: ElectronApplication, chemin: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, chemin);
}

test('5 · fichier joint : ajouté sur le poste A par l’écran, reçu et ouvert sur le poste B (octets identiques)', async () => {
  test.setTimeout(300_000);
  const contenu = 'ORDRE DU JOUR — poste A — W3-5\nPoint 1 : budget\n';
  const source = join(sA.root, 'ordre-du-jour.txt');
  writeFileSync(source, contenu);
  await ouvrirProjet(pageA, 'Alpha');
  await creerAction(pageA, 'Préparer le comité');
  await pageA.getByRole('button', { name: 'Préparer le comité' }).click();
  const dialogA = pageA.getByRole('dialog');
  const blocA = dialogA.getByTestId('files-block');
  await choisirFichier(appA!, source);
  await blocA.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(blocA.locator('[data-file-name="ordre-du-jour.txt"]')).toBeVisible();
  await dialogA.getByRole('button', { name: 'Annuler' }).click();
  await synchroniser(pageA);
  const carteFichiersA = pageA.getByTestId('sync-files');
  await expect(carteFichiersA).toContainText('1 fichier joint déposé au point.');
  await motsDeLaPersonne(pageA, 'Point de synchronisation (fichiers)');

  await synchroniser(pageB);
  await expect(pageB.getByTestId('sync-files')).toContainText('1 fichier joint reçu du point.');
  await ouvrirProjet(pageB, 'Alpha');
  await expect(pageB.locator('.view-list')).toContainText('Préparer le comité');
  await appB!.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __opened?: string[] };
    g.__opened = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened!.push(p);
      return '';
    };
  });
  await pageB.getByRole('button', { name: 'Préparer le comité' }).click();
  const blocB = pageB.getByRole('dialog').getByTestId('files-block');
  await expect(blocB.locator('[data-file-name="ordre-du-jour.txt"]')).toBeVisible();
  await blocB.getByRole('button', { name: 'Ouvrir ordre-du-jour.txt' }).click();
  await expect.poll(() => appB!.evaluate(() => (globalThis as unknown as { __opened?: string[] }).__opened?.length ?? 0)).toBe(1);
  const chemin = (await appB!.evaluate(() => (globalThis as unknown as { __opened?: string[] }).__opened ?? []))[0]!;
  expect(chemin.startsWith(join(sB.workspaces, 'Equipe rejointe'))).toBe(true);
  expect(readFileSync(chemin, 'utf8')).toBe(contenu);
  await pageB.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
});

test('5b · les notes de limites disent ce qui est vrai (les pièces jointes passent) et sans jargon ni référence interne', async () => {
  // W3-5-3 : après l’essai 5, une pièce jointe a bien été reçue par B : la note de « Mise en place de l’équipe » ne peut plus
  // dire que les fichiers ne sont pas synchronisés.
  await nav(pageA, 'Mise en place de l’équipe');
  const limite = pageA.getByTestId('team-files-limit');
  await expect(limite).toBeVisible();
  await expect(limite).not.toContainText('ne le sont pas encore');
  await expect(limite).not.toContainText('ne reçoivent pas ces fichiers');
  await expect(limite).toContainText('pièces jointes');
  await expect(limite).toContainText('audio');
  // W3-5-4 : la note « Limites » de « Point de synchronisation » ne parle pas comme un journal de conception.
  await nav(pageA, 'Point de synchronisation');
  const note = pageA.getByRole('note', { name: 'Limites de la synchronisation' });
  await expect(note).toBeVisible();
  for (const jargon of ['EC-52', 'K-12', 'empreinte', 'module', 'état initial', 'réversible']) await expect(note, `jargon « ${jargon} »`).not.toContainText(jargon);
});

test('6 · réunion et compte rendu : écrits sur le poste A, lus puis complétés sur le poste B, visibles sur A', async () => {
  test.setTimeout(300_000);
  await ouvrirProjet(pageA, 'Alpha');
  await pageA.getByRole('tab', { name: 'Réunions', exact: true }).click();
  await pageA.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = pageA.getByRole('dialog');
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1A = pageA.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1A).toBeVisible();
  await r1A.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1A.getByRole('button', { name: 'Générer le brouillon' }).click();
  await r1A.getByLabel('Faits et échanges').fill('Faits écrits par A');
  await r1A.getByRole('button', { name: 'Enregistrer les corrections' }).click();
  await expect(pageA.getByText('Corrections enregistrées').first()).toBeVisible();
  await synchroniser(pageA);

  // B : reçoit, lit le texte de A, complète une autre section.
  expect(await synchroniser(pageB)).toMatch(/reçue/);
  await nav(pageB, 'Projets');
  await pageB.getByRole('button', { name: /Alpha/ }).first().click();
  await pageB.getByRole('tab', { name: 'Réunions', exact: true }).click();
  await pageB.locator('.meetings-row', { hasText: 'Comité de suivi' }).click();
  const r1B = pageB.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1B).toBeVisible();
  await r1B.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(r1B.getByLabel('Faits et échanges')).toHaveValue('Faits écrits par A');
  await expect(r1B).toContainText('dernière modification par Camille Test');
  await r1B.getByLabel('Propositions en attente').fill('Attente écrite par B');
  await r1B.getByRole('button', { name: 'Enregistrer les corrections' }).click();
  await expect(pageB.getByText('Corrections enregistrées').first()).toBeVisible();
  await sansDefilementHorizontal(pageB, 'Compte rendu');
  await motsDeLaPersonne(pageB, 'Compte rendu');
  await synchroniser(pageB);
  await synchroniser(pageA);
  await ouvrirProjet(pageA, 'Alpha');
  await pageA.getByRole('tab', { name: 'Réunions', exact: true }).click();
  await pageA.locator('.meetings-row', { hasText: 'Comité de suivi' }).click();
  await pageA.locator('.meetings-meeting[data-meeting-ref="R-1"]').getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(pageA.locator('.meetings-meeting[data-meeting-ref="R-1"]').getByLabel('Propositions en attente')).toHaveValue('Attente écrite par B');
  await expect(pageA.locator('.meetings-meeting[data-meeting-ref="R-1"]').getByLabel('Faits et échanges')).toHaveValue('Faits écrits par A');
});

test('7 · compte en lecture (Lou) : il voit tout, ne peut rien écrire, et le dit en français ; compte en modification sur un seul projet (Dora)', async () => {
  test.setTimeout(300_000);
  // Poste A : Camille invite Lou (invitation propre à ce poste, remise par l’écran), Lou prend son compte.
  await nav(pageA, 'Membres et rôles');
  await pageA.getByRole('tab', { name: 'Comptes' }).click();
  await pageA.getByRole('button', { name: 'Inviter Lou', exact: true }).click();
  const emission = pageA.getByRole('dialog', { name: 'Inviter Lou' });
  await emission.getByLabel('Votre code').fill('code-camille');
  await emission.getByRole('button', { name: 'Émettre l’invitation' }).click();
  const remise = pageA.getByRole('dialog', { name: 'Invitation pour Lou' });
  const invitation = ((await remise.getByTestId('invitation-value').textContent()) ?? '').trim();
  await remise.getByLabel('J’ai remis le code').check();
  await remise.locator('button.btn-primary', { hasText: 'Fermer' }).click();
  await pageA.getByLabel('Choisir mon compte').selectOption({ label: 'Lou' });
  await pageA.getByRole('button', { name: 'J’ai une invitation' }).click();
  const prise = pageA.getByRole('dialog', { name: 'Prendre le compte Lou' });
  await prise.getByLabel('Code d’invitation').fill(invitation);
  await prise.getByLabel('Choisissez votre code').fill('code-lou');
  await prise.getByLabel('Confirmez votre code').fill('code-lou');
  await prise.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(pageA.getByTestId('access-current-account')).toHaveText('Lou');

  // Lou lit tout (Alpha et Bravo), ne peut ni créer une action ni gérer le partage.
  await nav(pageA, 'Projets');
  await expect(pageA.getByRole('button', { name: /Alpha/ }).first()).toBeVisible();
  await expect(pageA.getByRole('button', { name: /Bravo/ }).first()).toBeVisible();
  await ouvrirProjet(pageA, 'Alpha');
  const creer = pageA.getByRole('button', { name: '+ Action' });
  if (await creer.count()) {
    // Si le bouton est proposé, le refus doit être lisible, en français, et ne rien écrire.
    await creer.click();
    const d = pageA.getByRole('dialog');
    await d.getByLabel('Titre').fill('Action de Lou');
    await d.getByRole('button', { name: 'Créer' }).click();
    const refus = pageA.getByRole('alert').first();
    await expect(refus).toContainText('permission');
    await expect(refus).not.toContainText(/FORBIDDEN|undefined/);
    await d.getByRole('button', { name: 'Annuler' }).click();
    await pageA.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Abandonner les modifications' }).click();
    await expect(pageA.getByRole('dialog')).toHaveCount(0);
  }
  await expect(pageA.locator('.view-list')).not.toContainText('Action de Lou');
  await pageA.getByRole('tab', { name: 'Partage' }).click();
  await expect(pageA.getByRole('button', { name: 'Donner accès' })).toHaveCount(0);
  await sansDefilementHorizontal(pageA, 'Projet (compte en lecture)');
  await motsDeLaPersonne(pageA, 'Projet (compte en lecture)');
  await shot(pageA, 'w3-5-07-lecture');

  // Camille reprend son compte.
  await nav(pageA, 'Membres et rôles');
  await choisirCompte(pageA, 'Camille Test', 'code-camille');

  // Poste B, Dora : modification dans Alpha, pas d’accès à Bravo, pas d’administration de l’équipe.
  await nav(pageB, 'Membres et rôles');
  await expect(pageB.getByRole('tab', { name: 'Comptes' })).toHaveCount(0);
  await motsDeLaPersonne(pageB, 'Membres et rôles (Dora)');
  await nav(pageB, 'Projets');
  await expect(pageB.getByRole('button', { name: /Bravo/ })).toHaveCount(0);
});

async function choisirCompte(page: Page, nom: string, code: string) {
  const valeur = await page.getByLabel('Choisir mon compte').locator('option', { hasText: nom }).first().getAttribute('value');
  await page.getByLabel('Choisir mon compte').selectOption(valeur!);
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel(/^Code/).fill(code);
  await d.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(d).toBeHidden();
  await expect(page.getByTestId('access-current-account')).toHaveText(nom);
}

// Demande W3-5-A (voir la fiche) : le refus d’écriture d’un compte en lecture affiche encore le nom de la méthode entre parenthèses,
// « (items.create) » : un nom technique pour une personne qui ne gère pas les droits. Texte commun à tous les refus de droits
// (`src/backend/modules/access/service.ts`, repris par une dizaine d’essais) : changement large, relevant de la grille des droits (en pause).
test.fixme('Demande W3-5-A · le refus d’un compte en lecture ne montre aucun nom de méthode', async () => {
  // W4-2 (essais-e2e-456-3) : sous le compte en **lecture** (Lou), comme l’essai 7 ; sous Camille (tous les droits) l’action serait créée
  // et aucun refus ne s’afficherait. Il reste `fixme` : la grille des droits est en pause (D-219).
  await nav(pageA, 'Membres et rôles');
  await choisirCompte(pageA, 'Lou', 'code-lou');
  try {
    await ouvrirProjet(pageA, 'Alpha');
    await pageA.getByRole('button', { name: '+ Action' }).click();
    await pageA.getByRole('dialog').getByLabel('Titre').fill('Action refusée');
    await pageA.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
    const refus = pageA.getByRole('alert').first();
    await expect(refus).toContainText('permission'); // le refus est bien affiché (attente positive) avant l’attente négative
    await expect(refus).not.toContainText(/\b[a-z]+\.[a-zA-Z]+\b/);
  } finally {
    await pageA.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click().catch(() => undefined);
    await pageA.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Abandonner les modifications' }).click().catch(() => undefined);
    await nav(pageA, 'Membres et rôles');
    await choisirCompte(pageA, 'Camille Test', 'code-camille');
  }
});

test('8 · relance du poste B au milieu du parcours : rien n’est perdu ; compte créé sur A après l’inscription, son jeton demande une synchronisation', async () => {
  test.setTimeout(300_000);
  // B écrit, ferme l’application sans synchroniser, la relance : l’espace, le compte et l’écriture non envoyée sont là.
  await ouvrirProjet(pageB, 'Alpha');
  await creerAction(pageB, 'Écrite avant la relance');
  await appB!.close();
  const b = await launch(sB);
  appB = b.app;
  pageB = b.page;
  await pageB.setViewportSize({ width: 1366, height: 768 });
  await deverrouillerLeCoffre(pageB);
  await nav(pageB, 'Membres et rôles');
  await expect(pageB.getByTestId('access-current-account')).toHaveText('Dora');
  await ouvrirProjet(pageB, 'Alpha');
  await expect(pageB.locator('.view-list')).toContainText('Écrite avant la relance');
  await nav(pageB, 'Point de synchronisation');
  await expect(pageB.getByRole('region', { name: 'Journal de ce poste' })).toContainText('à envoyer');
  expect(await synchroniser(pageB)).toMatch(/1 opération envoyée/);
  expect(await synchroniser(pageA)).toMatch(/reçue/);
  await ouvrirProjet(pageA, 'Alpha');
  await expect(pageA.locator('.view-list')).toContainText('Écrite avant la relance');

  // W3-5-2 : un compte créé sur A après l’inscription n’existe pas encore au point ; le refus doit dire quoi faire.
  await nav(pageA, 'Membres et rôles');
  await pageA.getByRole('tab', { name: 'Comptes' }).click();
  await creerCompte(pageA, 'Eli');
  await nav(pageA, 'Mise en place de l’équipe');
  await step(pageA, 4).getByLabel('Jeton d’amorçage du point').fill(jetonAmorcage);
  await step(pageA, 4).getByRole('button', { name: 'Émettre le jeton de Eli' }).click();
  const refus = pageA.getByRole('alert').filter({ hasText: /Eli|point/ }).first();
  await expect(refus).toContainText('synchronis');
  await expect(refus).not.toContainText('Compte inconnu de l’espace du point.');
  await synchroniser(pageA);
  await nav(pageA, 'Mise en place de l’équipe');
  await step(pageA, 4).getByLabel('Jeton d’amorçage du point').fill(jetonAmorcage);
  await step(pageA, 4).getByRole('button', { name: 'Émettre le jeton de Eli' }).click();
  const dialog = pageA.getByRole('dialog', { name: 'Jeton du compte Eli' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'J’ai remis le jeton' }).click();
});

/** Sans trousseau (Linux), le coffre de l’application est verrouillé à chaque lancement : la personne saisit son mot de passe, à l’écran. */
async function deverrouillerLeCoffre(page: Page) {
  const d = page.getByRole('dialog', { name: 'Déverrouiller le coffre' });
  if (await d.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) {
    await d.getByLabel('Mot de passe du coffre').fill('mot-de-passe-coffre-fictif-QA-004');
    await d.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(d).toBeHidden();
  }
}

test('9 · départ du poste B (permission donnée par A), puis réinscription par l’assistant « Rejoindre une équipe »', async () => {
  test.setTimeout(420_000);
  // Sans la permission, Dora lit un refus clair et aucun bouton n’est proposé.
  await nav(pageB, 'Point de synchronisation');
  const sortie = pageB.getByRole('region', { name: 'Sortie de ce poste' });
  await expect(sortie).toContainText('Réservé aux comptes qui ont la permission « Faire quitter l’équipe à ce poste »');
  await expect(sortie.getByRole('button', { name: 'Faire quitter l’équipe à ce poste…' })).toHaveCount(0);

  // Poste A : rôle « Sortie de poste » (une seule capacité) attribué à Dora.
  await nav(pageA, 'Membres et rôles');
  await pageA.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await pageA.getByRole('button', { name: 'Nouveau rôle…' }).click();
  await pageA.getByRole('dialog').getByLabel('Nom du rôle').fill('Sortie de poste');
  await pageA.getByRole('dialog').getByLabel('Partir de').selectOption({ label: 'Rôle vide (aucune permission)' });
  await pageA.getByRole('dialog').getByRole('button', { name: 'Créer le rôle' }).click();
  const roleDialog = pageA.getByRole('dialog', { name: 'Rôle « Sortie de poste »' });
  await roleDialog.getByLabel('Capacité', { exact: true }).selectOption('sync.leave');
  await roleDialog.getByRole('button', { name: 'Ajouter la permission' }).click();
  await roleDialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(roleDialog).toBeHidden();
  await pageA.getByRole('tab', { name: 'Attributions' }).click();
  await pageA.getByLabel('Compte', { exact: true }).selectOption({ label: 'Dora' });
  await pageA.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Sortie de poste' });
  await pageA.getByLabel('Portée', { exact: true }).selectOption({ label: 'Tout l’espace' });
  await pageA.getByRole('button', { name: 'Attribuer' }).click();
  await expect(pageA.getByRole('table', { name: 'Attributions' })).toContainText('Sortie de poste');
  await synchroniser(pageA);
  await synchroniser(pageB);

  // Poste B : une écriture non envoyée, puis la sortie, conséquences dites avant.
  await ouvrirProjet(pageB, 'Alpha');
  await creerAction(pageB, 'Écrite juste avant la sortie');
  await nav(pageB, 'Point de synchronisation');
  await sansDefilementHorizontal(pageB, 'Sortie de ce poste');
  await pageB.getByRole('region', { name: 'Sortie de ce poste' }).getByRole('button', { name: 'Faire quitter l’équipe à ce poste…' }).click();
  const dialog = pageB.getByRole('dialog', { name: 'Faire quitter l’équipe à ce poste ?' });
  const consequences = dialog.getByRole('list', { name: 'Conséquences de la sortie' });
  await expect(consequences).toContainText('aucune autre donnée de l’espace n’est effacée');
  await motsDeLaPersonne(pageB, 'Sortie de ce poste');
  // Échap referme la fenêtre sans quitter ; le clavier suffit à la rouvrir et à confirmer.
  await pageB.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await pageB.getByRole('region', { name: 'Sortie de ce poste' }).getByRole('button', { name: 'Faire quitter l’équipe à ce poste…' }).click();
  await dialog.getByRole('button', { name: 'Quitter l’équipe' }).click();
  const resultat = pageB.getByTestId('sync-leave-result');
  await expect(resultat).toContainText('Ce poste a quitté l’équipe');
  await expect(resultat).toContainText('aucune adresse de point');
  await expect(resultat).toBeFocused();
  await expect(pageB.getByLabel('Adresse', { exact: true })).toHaveValue('');
  await expect(pageB.getByRole('region', { name: 'Journal de ce poste' })).toContainText('sorti de l’équipe avant l’envoi');
  await shot(pageB, 'w3-5-09-sortie');

  // Réinscription : A remet un jeton neuf à Dora ; B rejoint de nouveau depuis l’accueil, dans un dossier neuf.
  await nav(pageA, 'Mise en place de l’équipe');
  await step(pageA, 4).getByLabel('Jeton d’amorçage du point').fill(jetonAmorcage);
  await step(pageA, 4).getByRole('button', { name: 'Émettre le jeton de Dora' }).click();
  const jetonDialog = pageA.getByRole('dialog', { name: 'Jeton du compte Dora' });
  jetons['Dora'] = ((await pageA.getByTestId('issued-token').textContent()) ?? '').trim();
  await jetonDialog.getByRole('button', { name: 'J’ai remis le jeton' }).click();

  await pageB.getByRole('button', { name: 'Changer d’espace' }).click();
  const rejoindre = pageB.getByRole('region', { name: 'Rejoindre une équipe' });
  await rejoindre.getByRole('button', { name: 'Rejoindre une équipe…' }).click();
  await rejoindre.getByLabel('Adresse du point à rejoindre').fill(urlPoint);
  await rejoindre.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
  await rejoindre.getByLabel('Jeton de votre compte').fill(jetons['Dora']!);
  await rejoindre.getByLabel('Dossier où placer l’espace rejoint').fill(join(sB.workspaces, 'Equipe rejointe 2'));
  await rejoindre.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
  const fin = pageB.getByRole('dialog', { name: 'Choisir mon compte et définir mon code' });
  await expect(fin).toBeVisible({ timeout: 60_000 });
  await fin.getByLabel('Mon compte').selectOption({ label: 'Dora' });
  // Dora a déjà un code sur ce poste : il lui est demandé (pas de nouveau code à inventer).
  await fin.getByRole('textbox', { name: /^Code/ }).fill('code-dora');
  await fin.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(pageB.getByTestId('current-account')).toContainText('Compte : Dora');
  await ouvrirProjet(pageB, 'Alpha');
  await expect(pageB.locator('.view-list')).toContainText('Action de A');
  await expect(pageB.locator('.view-list')).toContainText('Écrite avant la relance');
});

// W4-2 (equipe-7, essais-e2e-456-4, essais-e2e-456-10) : tout est saisi **au clavier** (Tab, frappe), rien par `fill()` ; l’assistant n’a ni
// fenêtre ni repli à refermer par Échap (JoinWizard : une section en ligne) : « Échap referme » n’est donc plus annoncé, et aucune fonction
// n’est ajoutée. L’essai est **autonome** : il vise une adresse fermée (`http://127.0.0.1:1`, aucun point) et ne dépend d’aucun essai précédent.
test('10 · clavier : l’assistant « Rejoindre une équipe » se remplit (Tab, frappe) et se valide (Entrée) sans la souris, le focus est visible', async () => {
  test.setTimeout(180_000);
  const sC = sandbox();
  const c = await launch(sC);
  try {
    const page = c.page;
    await page.setViewportSize({ width: 1366, height: 768 });
    await ensureTestVault(page); // décor : coffre de l’application (Linux sans trousseau), comme au poste B
    const rejoindre = page.getByRole('region', { name: 'Rejoindre une équipe' });
    const ouvrir = rejoindre.getByRole('button', { name: 'Rejoindre une équipe…' });
    await ouvrir.focus();
    await page.keyboard.press('Enter');
    const adresse = rejoindre.getByLabel('Adresse du point à rejoindre');
    await expect(adresse).toBeFocused();
    // Le focus est rendu : un contour ou une ombre visible sur le champ actif.
    const visible = await adresse.evaluate((e) => {
      const g = globalThis as unknown as { getComputedStyle(x: unknown): { outlineStyle: string; outlineWidth: string; boxShadow: string } };
      const s = g.getComputedStyle(e);
      return (s.outlineStyle !== 'none' && s.outlineWidth !== '0px') || s.boxShadow !== 'none';
    });
    expect(visible, 'focus visible sur le champ « Adresse du point à rejoindre »').toBe(true);
    const ADRESSE_FERMEE = 'http://127.0.0.1:1';
    const JETON = 'jeton-faux-0123456789-abcdefghij';
    const DOSSIER = join(sC.workspaces, 'Clavier');
    await page.keyboard.type(ADRESSE_FERMEE);
    // Tab : profil d’hébergement, (empreinte facultative), jeton, dossier, « Choisir… » ; la frappe se fait au clavier dans chaque champ.
    const ordre: string[] = [];
    for (let i = 0; i < 8 && ordre[ordre.length - 1] !== 'Choisir…'; i++) {
      await page.keyboard.press('Tab');
      const nom = await page.evaluate(() => {
        const a = (globalThis as unknown as { document: { activeElement: { getAttribute(n: string): string | null; textContent: string | null; labels?: { textContent: string | null }[] } } }).document.activeElement;
        return (a.labels?.[0]?.textContent ?? a.getAttribute('aria-label') ?? (a.textContent ?? '')).trim().slice(0, 60);
      });
      ordre.push(nom);
      if (nom.startsWith('Jeton de votre compte')) await page.keyboard.type(JETON);
      if (nom.startsWith('Dossier où placer l’espace rejoint')) await page.keyboard.type(DOSSIER);
    }
    expect(ordre[0]).toContain('Profil d’hébergement'); // profil d’hébergement, juste après l’adresse
    const iJeton = ordre.findIndex((n) => n.startsWith('Jeton de votre compte'));
    const iDossier = ordre.findIndex((n) => n.startsWith('Dossier où placer l’espace rejoint'));
    expect(iJeton, 'le jeton est atteint par Tab').toBeGreaterThan(0);
    expect(iDossier, 'le dossier suit le jeton').toBeGreaterThan(iJeton);
    expect(ordre[ordre.length - 1]).toBe('Choisir…'); // puis le bouton du dossier : l’ordre suit la lecture
    // Ce qui a été tapé au clavier est bien dans les champs.
    await expect(adresse).toHaveValue(ADRESSE_FERMEE);
    await expect(rejoindre.getByLabel('Jeton de votre compte')).toHaveValue(JETON);
    await expect(rejoindre.getByLabel('Dossier où placer l’espace rejoint')).toHaveValue(DOSSIER);
    // Entrée dans un champ valide le formulaire, sans la souris : refus lisible (aucun point à cette adresse).
    await rejoindre.getByLabel('Dossier où placer l’espace rejoint').press('Enter');
    await expect(rejoindre.getByRole('alert')).toContainText('Point injoignable');
    await sansDefilementHorizontal(page, 'Rejoindre une équipe (clavier)');
  } finally {
    await c.app.close();
  }
});
