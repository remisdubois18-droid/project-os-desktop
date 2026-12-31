/**
 * « Départ rapide » du guide (`docs/guide/00-depart-rapide.md`), joué geste par geste, sans rien simuler. Seul : un Espace de travail, un
 * projet, des actions, le Kanban, une sauvegarde. À plusieurs, sur deux applications et un vrai dossier partagé : créer l'équipe, inviter,
 * comparer les mots, faire entrer, partager un projet, travailler à deux, départager deux saisies. Un geste de la page qui ne marche plus
 * fait échouer ce parcours. Le menu est celui d'un premier lancement, « Groupes à ouvrir » (D-1438) : c'est celui que la personne a sous les
 * yeux. Prend les images `dr-*` et `eq-*` des chapitres « Départ rapide » et « Travailler en équipe ».
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { nouveauProjet, partie, rubrique } from './helpers/espaces';
import { reposer } from './helpers/guide-exemple';
import { cardIn, dragCardToColumn } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

interface Ordinateur {
  s: Sandbox;
  app: ElectronApplication;
  page: Page;
}
const ATTENTE = { timeout: 60_000 };
const PHRASE = 'girafe cartable orage velours';
const ACTIONS = ['Écrire le cahier des charges', 'Choisir le prestataire', 'Préparer les contenus'];

async function remplirAccueil(page: Page, personne: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Votre nom').fill(personne);
  await page.locator('#ws-password').fill(PHRASE);
  await page.locator('#ws-password2').fill(PHRASE);
}
async function creerEspace(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
}
async function ouvrir(personne: string): Promise<Ordinateur> {
  const s = sandbox();
  const { app, page } = await launch(s, { menuDeDepart: true });
  await remplirAccueil(page, personne);
  await creerEspace(page);
  // Les clés de l'équipe vivent au coffre : sans trousseau du système (Linux des essais), il s'ouvre avec un mot de passe.
  await ensureTestVault(page);
  return { s, app, page };
}
async function creerProjet(page: Page): Promise<void> {
  await nouveauProjet(page);
  const nouveau = page.getByRole('dialog');
  await expect(nouveau.getByRole('radio', { name: /^Méthode simple/ })).toBeChecked();
  await nouveau.getByRole('button', { name: 'Continuer' }).click();
  await nouveau.getByLabel('Nom du projet').fill('Refonte du site');
  await nouveau.getByRole('button', { name: 'Créer le projet' }).click();
}
async function ajouterAction(page: Page, titre: string, avant: () => Promise<void> = async () => undefined): Promise<void> {
  await page.getByRole('button', { name: '+ Action' }).click();
  const fiche = page.getByRole('dialog');
  await fiche.getByLabel('Titre').first().fill(titre);
  await avant();
  await fiche.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(fiche).toBeHidden();
}
/** « Ouvrez Portefeuille, puis le groupe Personnes et moyens, puis Équipe » : le groupe est fermé au départ, puis reste ouvert. */
async function ouvrirEquipe(page: Page): Promise<void> {
  await partie(page, 'Portefeuille');
  const groupe = page.locator('[data-space-menu]').getByRole('button', { name: 'Personnes et moyens', exact: true });
  if ((await groupe.getAttribute('aria-expanded')) !== 'true') await groupe.click();
  await rubrique(page, 'Équipe');
}
const ligne = (page: Page, titre: string) => page.getByRole('row').filter({ hasText: titre });

test('départ rapide, seul : un Espace de travail, un projet, des actions, le Kanban, une sauvegarde', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s, { menuDeDepart: true });
  try {
    await remplirAccueil(page, 'Camille Martin');
    await photoGuide(page, 'dr-01-espace');
    await creerEspace(page);
    await creerProjet(page);
    await ongletProjet(page, 'Actions', { exact: true });
    for (const titre of ACTIONS)
      await ajouterAction(page, titre, async () => {
        if (titre !== ACTIONS[0]) return;
        await pickPerson(page.getByRole('dialog').getByLabel('Responsable'), 'Camille Martin');
        await page.getByRole('dialog').getByLabel('Échéance').fill('2027-01-29');
        await photoGuide(page, 'dr-03-action');
      });
    await ongletProjet(page, 'Kanban', { exact: true });
    await dragCardToColumn(page, 'A-1', { name: 'En cours' });
    await expect(page.locator(cardIn({ name: 'En cours' }, 'A-1'))).toBeVisible();
    await reposer(page);
    await photoGuide(page, 'dr-04-kanban');

    await rubrique(page, 'Sauvegarde et restauration');
    const copie = join(s.root, 'Mes projets.sauvegarde');
    await app.evaluate(({ dialog }, p) => {
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, copie);
    await page.locator('#backup-create-pw').fill(PHRASE);
    await page.locator('#backup-create-pw2').fill(PHRASE);
    await page.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
    await expect(page.getByText(/Sauvegarde créée et vérifiée/).first()).toBeVisible(ATTENTE);
    expect(existsSync(copie) || existsSync(`${copie}.posbak`)).toBe(true);
  } finally {
    await app.close().catch(() => undefined);
  }
});

test('départ rapide, à plusieurs : créer une équipe, inviter une collègue, partager un projet, travailler à deux', async () => {
  test.setTimeout(300_000);
  const ouverts: Ordinateur[] = [];
  try {
    for (const nom of ['Camille Martin', 'Nadia Leroy']) ouverts.push(await ouvrir(nom));
    const [camille, nadia] = ouverts as [Ordinateur, Ordinateur];
    const dossier = join(camille.s.root, 'Équipe projets');
    mkdirSync(dossier);
    const c = camille.page;
    const n = nadia.page;
    const photo = (page: Page, nom: string) => photoGuide(page, nom, { chemins: [[dossier, 'P:\\Équipe projets']] });
    /** Le dossier se choisit dans la fenêtre du système : elle est remplacée par une réponse fixe. */
    const choisirDossier = async ({ app, page }: Ordinateur): Promise<void> => {
      await app.evaluate(({ dialog }, p) => {
        (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
      }, dossier);
      await page.getByRole('dialog').getByRole('button', { name: 'Choisir le dossier…' }).click();
      await expect(page.getByTestId('team-place')).toContainText(dossier);
    };

    // Avant l'équipe : un projet et ses actions, comme à la première partie.
    await creerProjet(c);
    await ongletProjet(c, 'Actions', { exact: true });
    for (const titre of ACTIONS) await ajouterAction(c, titre);

    // 1. Créer l'équipe.
    await ouvrirEquipe(c);
    await c.getByRole('button', { name: 'Créer une équipe…' }).click();
    const creer = c.getByRole('dialog', { name: 'Créer une équipe' });
    await creer.getByLabel('Nom de l’équipe').fill('Projets communs');
    await expect(creer.getByLabel('Votre nom dans l’équipe')).toHaveValue('Camille Martin');
    await expect(creer.getByRole('radio', { name: 'Un dossier partagé' })).toBeChecked();
    await choisirDossier(camille);
    await photo(c, 'eq-01-creer');
    await creer.getByRole('button', { name: 'Créer l’équipe' }).click();
    await expect(c.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible();

    // 2. Inviter : le code, montré une seule fois.
    await c.getByRole('button', { name: 'Inviter une personne…' }).click();
    const inviter = c.getByRole('dialog', { name: 'Inviter une personne' });
    await inviter.locator('[data-person-picker]').selectOption({ label: 'Ajouter une personne…' });
    await inviter.getByLabel('Nom de la nouvelle personne').fill('Nadia Leroy');
    await inviter.getByRole('button', { name: 'Obtenir le code' }).click();
    const code = (await c.getByTestId('team-code').innerText()).trim();
    await photo(c, 'eq-02-code');
    await c.getByRole('dialog', { name: 'Code pour Nadia Leroy' }).getByRole('button', { name: 'J’ai donné le code' }).click();

    // 3. Chez Nadia : le code et le même dossier.
    await ouvrirEquipe(n);
    await n.getByRole('button', { name: 'J’ai reçu un code…' }).click();
    const rejoindre = n.getByRole('dialog', { name: 'Rejoindre une équipe' });
    await rejoindre.getByLabel('Code reçu').fill(code);
    await choisirDossier(nadia);
    await photo(n, 'eq-03-rejoindre');
    await rejoindre.getByRole('button', { name: 'Demander à entrer' }).click();
    // Un refus laisserait la fenêtre ouverte : le voir ici, pas une minute plus tard chez Camille.
    await expect(rejoindre).toBeHidden(ATTENTE);

    // 4. Les mêmes mots des deux côtés, puis faire entrer.
    const demande = c.locator('[data-request="Nadia Leroy"]');
    await expect(demande).toBeVisible(ATTENTE);
    await expect(n.getByTestId('team-control-word')).toBeVisible(ATTENTE);
    await expect(demande).toContainText((await n.getByTestId('team-control-word').innerText()).trim());
    await photo(c, 'eq-04-mots');
    await demande.getByRole('button', { name: 'Faire entrer Nadia Leroy' }).click();
    await c.getByRole('button', { name: 'Oui, faire entrer' }).click();
    await expect(n.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible(ATTENTE);

    // 5. Partager le projet.
    await c.getByRole('tab', { name: 'Projets partagés' }).click();
    await c.getByRole('button', { name: 'Partager un projet…' }).click();
    const partager = c.getByRole('dialog', { name: 'Partager un projet' });
    await partager.getByLabel(/^Projet/).selectOption({ label: 'Refonte du site' });
    await partager.getByLabel('Accès de Nadia Leroy').selectOption({ label: 'Modification' });
    await photo(c, 'eq-05-partager');
    await partager.getByRole('button', { name: 'Partager ce projet' }).click();
    await expect(partager).toBeHidden();

    // 6. Il arrive chez Nadia de lui-même ; ce qu'elle y ajoute revient chez Camille.
    await n.getByRole('tab', { name: 'Projets partagés' }).click();
    await n.locator('[data-shared-project]').getByRole('button', { name: 'Refonte du site', exact: true }).click(ATTENTE);
    await ongletProjet(n, 'Actions', { exact: true });
    await expect(ligne(n, ACTIONS[0]!)).toBeVisible(ATTENTE);
    await ajouterAction(n, 'Relire la maquette');
    await rubrique(c, 'Projets');
    await c.getByRole('button', { name: 'Refonte du site' }).first().click();
    await ongletProjet(c, 'Actions', { exact: true });
    await expect(ligne(c, 'Relire la maquette')).toBeVisible(ATTENTE);

    await ouvrirEquipe(c);
    await expect(c.getByTestId('team-exchange')).toContainText('Tout est à jour', ATTENTE);
    await expect(c.getByText('Là maintenant')).toBeVisible(ATTENTE);
    await photo(c, 'eq-06-equipe');

    // 7. La même échéance changée des deux côtés au même moment : rien n'est perdu, la fiche passe dans « À vérifier ».
    const [{ id: projectId }] = (await appelPont<{ id: string }[]>(c, 'projects.list')) as [{ id: string }];
    const changer = async (page: Page, echeance: string) => {
      const fiche = (await appelPont<{ id: string; rev: number; title: string }[]>(page, 'items.list', { projectId })).find((i) => i.title === ACTIONS[1])!;
      return () => appelPont(page, 'items.update', { id: fiche.id, rev: fiche.rev, fields: { echeance } });
    };
    const deux = [await changer(c, '2027-02-12'), await changer(n, '2027-02-19')];
    await Promise.all(deux.map((geste) => geste()));
    await c.getByRole('tab', { name: 'À vérifier (1)' }).click(ATTENTE);
    await expect(c.getByText(/^Saisie en même temps par .*La plus récente est affichée/)).toBeVisible();
    await photo(c, 'eq-07-a-verifier');
    await c.getByRole('button', { name: /^Prendre / }).first().click();
    await expect(c.getByRole('tab', { name: 'À vérifier', exact: true })).toBeVisible();
  } finally {
    for (const o of ouverts) await o.app.close().catch(() => undefined);
  }
});
