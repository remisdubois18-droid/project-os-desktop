/**
 * W3-4 (vague 3 de l’audit avant diffusion, D-220), moment D — export du projet, fichier du projet donné puis rendu, par l’écran,
 * avec deux applications Electron réelles (Paul et Marie : deux postes simulés, deux espaces, un même dossier partagé).
 *  1. Paul crée son espace et un projet à l’écran, exporte le projet dans un fichier (avertissement lu avant le clic, au clavier) ;
 *  2. Paul donne le projet à Marie jusqu’à une date (aperçu, avertissement, résultat) ; relance de Paul : le don est encore là ;
 *  3. Marie reprend le projet, modifie un élément à l’écran, le rend ; sa copie se lit sans se modifier ;
 *  4. Paul reprend le retour : la modification de Marie est chez lui.
 * Dit : le coffre est créé et le dossier partagé réglé par l’API (`vault.create`, `documents.setFolder` : décor, le dialogue
 * natif n’étant pas l’objet) ; les éléments d’actions de départ sont créés par l’API. Ni deux ordinateurs, ni Windows, ni une
 * personne devant l’écran ; l’horloge est la vraie (les dates attendues sont lues au moment de l’essai).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
import { controlerEcran } from './helpers/w3-4-controles';
import { ongletProjet } from './helpers/onglets-projet';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

async function creerEspace(page: Page, s: Sandbox, espace: string, personne: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(espace);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, espace));
  await page.getByLabel('Votre nom').fill(personne);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(espace);
}

/**
 * Après une relance le coffre est verrouillé : l’application demande son mot de passe au premier besoin (déverrouillage paresseux).
 * Renvoie vrai si la fenêtre « Déverrouiller le coffre » s’est affichée (attente active, pas de décision sur un instant).
 * `annulerD’abord` : la personne renonce une première fois (Échap) ; le focus doit rester dans la fenêtre qui a fait la demande
 * (revue g47 `sauvegarde-coffre-1`), puis le geste est refait.
 */
async function deverrouillerSiDemande(page: Page, options: { refaire?: () => Promise<void>; focusDans?: Locator } = {}): Promise<boolean> {
  const fenetre = page.getByRole('dialog', { name: 'Déverrouiller le coffre' });
  const vue = await fenetre.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false);
  if (!vue) return false;
  if (options.refaire && options.focusDans) {
    await page.keyboard.press('Escape');
    await expect(fenetre).toBeHidden();
    await expect(options.focusDans).toBeVisible();
    // Le focus est dans la fenêtre restée ouverte, pas sur la page.
    expect(await options.focusDans.evaluate((el) => {
      const actif = (globalThis as unknown as { document: { activeElement: unknown; body: unknown } }).document;
      return el.contains(actif.activeElement as never) && actif.activeElement !== actif.body;
    })).toBe(true);
    await options.refaire();
    await fenetre.waitFor({ state: 'visible', timeout: 5_000 });
  }
  await shot(page, 'w3-4-d-deverrouillage-par-dessus');
  await controlerEcran(page, 'Déverrouiller le coffre');
  // La fenêtre du mot de passe doit être au-dessus de celle qui l’a demandée : son bouton reçoit le clic d’une personne.
  await fenetre.getByLabel('Mot de passe du coffre').fill('mot-de-passe-coffre-fictif-QA-004');
  await fenetre.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
  await expect(fenetre).toBeHidden();
  return true;
}

/** Application empaquetée : `PROJECT_OS_NO_KEYRING` y est ignoré (CH-88), comme le dit `w3-4-c`. */
const SANS_TROUSSEAU_IGNORE = !!process.env.PROJECT_OS_E2E_EXECUTABLE;

/** Reprend le plus récent fichier d’un auteur dans le dossier partagé, par l’écran. `coffreVerrouille` : la fenêtre du coffre doit s’afficher. */
async function reprendre(page: Page, auteur: string, coffreVerrouille = false): Promise<void> {
  await section(page, 'Partage de projets').click();
  await page.getByRole('button', { name: 'Actualiser' }).click();
  const fichiers = page.getByRole('list', { name: 'Fichiers de projet du dossier partagé' }).getByRole('listitem');
  await fichiers.filter({ hasText: auteur }).first().getByRole('button', { name: /Voir ce que contient/ }).click();
  await expect(page.getByRole('heading', { name: 'Déménagement', level: 2 })).toBeVisible();
  let vu = false;
  if (await page.getByRole('button', { name: 'Reconnaître cette personne' }).count()) {
    await page.getByRole('button', { name: 'Reconnaître cette personne' }).click();
    const reconnaitre = page.getByRole('dialog', { name: 'Reconnaître cette personne' });
    const confirmer = () => reconnaitre.getByRole('button', { name: 'C’est bien cette personne' }).click();
    await confirmer();
    vu = await deverrouillerSiDemande(page, coffreVerrouille ? { refaire: confirmer, focusDans: reconnaitre } : {});
    await expect(page.getByRole('dialog')).toBeHidden();
  }
  await page.getByRole('button', { name: 'Reprendre', exact: true }).click();
  vu = (await deverrouillerSiDemande(page)) || vu;
  const dialogue = page.getByRole('dialog');
  if (await dialogue.getByRole('button', { name: 'Garder ce nom' }).count()) await dialogue.getByRole('button', { name: 'Garder ce nom' }).click();
  await expect(dialogue).toBeHidden();
  // Le coffre verrouillé a bien demandé son mot de passe au moins une fois : sans cela, l’essai ne prouverait rien du niveau d’empilement.
  // En application empaquetée (recette Windows), l’aiguillage « sans trousseau » est ignoré (CH-88) : le trousseau du système
  // sert le coffre, rien n’est verrouillé après la relance et la fenêtre n’a pas à paraître (revue g48, fenetres-2). Le niveau
  // d’empilement reste prouvé par la passe sur les sources.
  if (coffreVerrouille && !SANS_TROUSSEAU_IGNORE) expect(vu, 'la fenêtre « Déverrouiller le coffre » s’est affichée').toBe(true);
}

async function ouvrirProjet(page: Page, nom: string): Promise<void> {
  await section(page, 'Projets').click();
  await page.getByRole('button', { name: new RegExp(`^${nom}`) }).first().click();
  await expect(page.getByRole('heading', { name: nom, level: 1 })).toBeVisible();
}

test('fichier du projet : exporté, donné, repris, modifié, rendu, repris en retour — par l’écran, sur deux postes', async () => {
  test.setTimeout(600_000);
  const paulBox = sandbox();
  const marieBox = sandbox();
  const partage = join(paulBox.root, 'partage');
  const sorties = join(paulBox.root, 'sorties');
  mkdirSync(partage, { recursive: true });
  mkdirSync(sorties, { recursive: true });
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const frAujourdhui = aujourdhui.split('-').reverse().join('/');
  const jusquau = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

  let paul = await launch(paulBox, { noKeyring: true });
  const marie = await launch(marieBox);
  try {
    let p = paul.page;
    const m = marie.page;

    // ------------------------------------------------------------ 1. Paul : espace, projet, export au clavier
    await creerEspace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p);
    await p.getByRole('button', { name: 'Nouveau projet' }).click();
    await p.getByRole('radio', { name: /Méthode simple/ }).check();
    await p.getByRole('button', { name: 'Continuer' }).click();
    await p.getByLabel('Nom du projet').fill('Déménagement');
    await p.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(p.getByRole('heading', { name: 'Déménagement', level: 1 })).toBeVisible();
    const projet = (await api<{ id: string; name: string }[]>(p, 'projects.list', {})).find((x) => x.name === 'Déménagement')!;
    for (const titre of ['Réserver le camion', 'Emballer la cuisine']) await api(p, 'items.create', { projectId: projet.id, typeKey: 'action', title: titre });
    await api(p, 'documents.setFolder', { folderPath: partage });

    await section(p, 'Partage de projets').click();
    await controlerEcran(p, 'Partage de projets (Paul)');
    const export_ = p.getByTestId('export-project-section');
    await export_.getByLabel('Projet à exporter').selectOption({ label: 'Déménagement' });
    await expect(export_.getByTestId('export-project-warning')).toContainText('Ce fichier est en clair : toute personne qui ouvre ce fichier peut lire tout le projet.');
    const fichierExport = join(sorties, 'Déménagement.posprojet');
    await paul.app.evaluate(({ dialog }, f) => {
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: f });
    }, fichierExport);
    await export_.getByTestId('export-project-submit').focus();
    await p.keyboard.press('Enter');
    await expect(export_.getByTestId('export-project-done')).toContainText(`Le projet « Déménagement » est exporté : ${fichierExport}`);
    expect(readFileSync(fichierExport, 'utf8')).toContain('Réserver le camion');
    // Un fichier existant n’est jamais remplacé : message clair, fichier intact.
    const avant = readFileSync(fichierExport);
    await export_.getByTestId('export-project-submit').focus();
    await p.keyboard.press('Enter');
    await expect(export_.getByTestId('export-project-error')).toContainText('Un fichier existe déjà à cet emplacement : rien n’a été remplacé.');
    expect(readFileSync(fichierExport).equals(avant)).toBe(true);

    // ------------------------------------------------------------ 2. Paul donne le projet à Marie, jusqu’à une date
    const don = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Donner un projet' }) });
    await don.getByLabel('Projet à donner').selectOption({ label: 'Déménagement' });
    await don.getByLabel('À qui ? (facultatif)').fill('Marie');
    await don.getByLabel(/^Jusqu’au/).fill(jusquau);
    await don.getByRole('button', { name: 'Voir ce qui voyage' }).click();
    await expect(don.getByRole('note').filter({ hasText: 'en clair' })).toBeVisible();
    await controlerEcran(p, 'Donner un projet (aperçu)');
    await don.getByRole('button', { name: 'Donner le projet' }).click();
    // Premier geste de partage : le nom est confirmé d’abord (fenêtre « Votre nom sera dans l’historique »).
    const nom = p.getByRole('dialog', { name: 'Votre nom sera dans l’historique' });
    await expect(nom).toBeVisible();
    await controlerEcran(p, 'confirmation du nom');
    await nom.getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(don.getByText(/Le projet « Déménagement » est donné à Marie jusqu’au /)).toBeVisible();
    await controlerEcran(p, 'Donner un projet (résultat)');
    await paul.app.close();

    // Relance de Paul au milieu du parcours : le prêt est encore là, rien de perdu.
    paul = await launch(paulBox, { noKeyring: true });
    p = paul.page;
    await expect(p.locator('.sidebar-ws-name')).toHaveText('Espace de Paul');
    await section(p, 'Partage de projets').click();
    await expect(p.getByRole('button', { name: 'Reprendre la main' }).first()).toBeVisible();

    // ------------------------------------------------------------ 3. Marie reprend, modifie à l’écran, rend
    await creerEspace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await api(m, 'documents.setFolder', { folderPath: partage });
    await reprendre(m, 'Paul');
    await ouvrirProjet(m, 'Déménagement');
    await ongletProjet(m, 'Actions');
    await m.locator('.view-list tr[data-item-ref="A-1"]').getByRole('button', { name: 'Réserver le camion' }).click();
    const dialogue = m.getByRole('dialog');
    await dialogue.getByLabel('Titre').fill('Réserver le camion de 20 m³');
    await dialogue.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(m.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Réserver le camion de 20 m³');
    await section(m, 'Partage de projets').click();
    await controlerEcran(m, 'Partage de projets (Marie)');
    const relais = m.getByRole('region', { name: /Projets donnés et prêtés|Dons et prêts/ }).or(m.locator('section').filter({ hasText: 'Rendre le projet' }));
    await relais.getByRole('button', { name: 'Rendre le projet' }).first().click();
    await ouvrirProjet(m, 'Déménagement');
    await ongletProjet(m, 'Tableau de bord', { exact: true }); // le bandeau est posé sur la fiche
    const bandeau = m.getByRole('note', { name: 'Partage de ce projet' });
    await expect(bandeau).toContainText(`Rendu à Paul le ${frAujourdhui} : ce projet se consulte ici mais ne se modifie plus.`);
    await expect(m.locator('.create-group')).toHaveCount(0);
    await controlerEcran(m, 'Projet rendu (Marie, lecture)');

    // ------------------------------------------------------------ 4. Paul reprend le retour
    await reprendre(p, 'Marie', true);
    await ouvrirProjet(p, 'Déménagement');
    await ongletProjet(p, 'Actions');
    await expect(p.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Réserver le camion de 20 m³');
    expect(existsSync(fichierExport)).toBe(true);
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});
