/**
 * Kanban complété (UC-16, D-550 à D-554), dans la vraie application : lignes par responsable et glisser d'une ligne à l'autre, affichages
 * gardés, menu de carte, modification rapide, déplacement, couvertures, réglages d'une colonne, cases cochées sur la carte, mesures,
 * raccourcis, accessibilité.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, type Sandbox } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { echapSansEnregistrer } from './helpers/quitter';
import { chooseBoardEntry, chooseColumnEntry } from './helpers/tl2-menus';

interface Item {
  id: string;
  ref: string;
  rev: number;
  state: string;
  rank?: string;
  fields: Record<string, unknown>;
}

const IMAGE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const jour = (delta: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function tableau(s: Sandbox) {
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await page.getByLabel('Nom de l’espace').fill('Essai');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Essai'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essai');
  for (const name of ['Nadia Benali', 'Thomas Girard']) await appelPont(page, 'people.add', { name });
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'builtin.phases', fields: {} });
  const cartes: Item[] = [];
  for (const [title, responsable, priorite, delta] of [
    ['Rédiger le cahier des charges', 'Camille Martin', 'haute', 2],
    ['Préparer l’environnement de test', 'Thomas Girard', 'normale', 0],
    ['Dessiner les maquettes', 'Nadia Benali', 'normale', 9],
    ['Planifier la communication', '', 'basse', -3],
    ['Reprendre l’annuaire', 'Nadia Benali', 'haute', 20],
  ] as const) {
    cartes.push(await appelPont<Item>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title, fields: { ...(responsable ? { responsable } : {}), priorite, echeance: jour(delta) } }));
  }
  const relire = (i: number) => appelPont<Item>(page, 'items.get', { id: cartes[i]!.id });
  await appelPont(page, 'items.transition', { id: cartes[0]!.id, rev: (await relire(0)).rev, to: 'en_cours' });
  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  return { app, page, projectId: projet.id, cartes, relire };
}

const carte = (page: Page, titre: string): Locator => page.locator('.kanban-card', { hasText: titre });
const ligne = (page: Page, nom: string): Locator => page.getByRole('group', { name: nom, exact: true });
const affichage = async (page: Page): Promise<Locator> => {
  await page.getByTestId('kanban-display-open').click();
  return page.getByRole('dialog', { name: 'Affichage du tableau' });
};
async function menuDe(page: Page, titre: string, entree: string): Promise<void> {
  await carte(page, titre).click({ button: 'right', position: { x: 12, y: 12 } });
  await page.getByTestId(`kanban-card-menu-${entree}`).click();
}
/** Thème appliqué, fondus de couleur terminés. Les titres fixes (D-1295), liés au défilement, ne finissent jamais : ils ne sont pas attendus. */
async function theme(page: Page, nom: 'light' | 'dark'): Promise<void> {
  await page.evaluate(`document.documentElement.setAttribute('data-theme', '${nom}'); Promise.all(document.getAnimations().filter((a) => a.timeline === document.timeline && a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)))`);
}
/** Aucune violation grave ou critique, en clair et en sombre. */
async function verifierAccessibilite(page: Page, ecran: string): Promise<void> {
  for (const nom of ['dark', 'light'] as const) {
    await theme(page, nom);
    const { violations } = await mesurerAccessibilite(page);
    expect(graves(violations), `${ecran} (${nom}) :\n${decrire(graves(violations))}`).toEqual([]);
  }
}
/** Image pour une relecture à l'œil, seulement si `KANBAN_CAPTURES` nomme un dossier. */
async function image(page: Page, nom: string): Promise<void> {
  const dossier = process.env.KANBAN_CAPTURES;
  if (!dossier) return;
  mkdirSync(dossier, { recursive: true });
  for (const couleurs of ['light', 'dark'] as const) {
    await theme(page, couleurs);
    await page.screenshot({ path: join(dossier, `${nom}-${couleurs}.png`) });
  }
  await theme(page, 'light');
}

test('lignes par responsable : glisser d’une ligne à l’autre change le responsable et le statut ; affichage gardé et retrouvé', async () => {
  const s = sandbox();
  let { app, page, relire } = await tableau(s);
  await image(page, '01-depart');
  let fenetre = await affichage(page);
  await fenetre.getByTestId('kanban-display-lanes').selectOption({ label: 'Responsable' });
  await image(page, '02-affichage');
  await fenetre.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(page.locator('.kanban-lane')).toHaveCount(4);
  await expect(ligne(page, 'Nadia Benali').locator('.kanban-card')).toHaveCount(2);
  await image(page, '03-lignes');

  const cible = ligne(page, 'Nadia Benali').locator('.kanban-cell').nth(1);
  await carte(page, 'Préparer l’environnement').dragTo(cible);
  await expect(cible.locator('.kanban-card', { hasText: 'Préparer l’environnement' })).toBeVisible();
  await expect.poll(async () => (await relire(1)).fields.responsable).toBe('Nadia Benali');
  const deplacee = await relire(1);
  expect(deplacee.state).toBe('en_cours');

  const bascule = ligne(page, 'Nadia Benali').getByTestId('kanban-lane-toggle');
  await bascule.click();
  await expect(bascule).toHaveAttribute('aria-expanded', 'false');
  await expect(ligne(page, 'Nadia Benali').locator('.kanban-card')).toHaveCount(0);
  await bascule.click();

  fenetre = await affichage(page);
  await fenetre.getByTestId('kanban-view-name').fill('Par personne');
  await fenetre.getByTestId('kanban-view-save').click();
  await expect(fenetre.getByRole('button', { name: 'Afficher « Par personne »' })).toBeVisible();
  await fenetre.getByTestId('kanban-view-default').selectOption({ label: 'Par personne' });
  await image(page, '04-affichages-gardes');
  await verifierAccessibilite(page, 'Affichage du tableau');
  await fenetre.getByTestId('kanban-display-reset').click();
  await fenetre.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(page.locator('.kanban-lane')).toHaveCount(0);
  await page.getByTestId('kanban-views').getByRole('button', { name: 'Par personne' }).click();
  await expect(page.locator('.kanban-lane')).not.toHaveCount(0);
  await verifierAccessibilite(page, 'Kanban en lignes');
  await app.close();

  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(ligne(page, 'Nadia Benali').locator('.kanban-card')).toHaveCount(3);
  await app.close();
});

test('menu d’une carte : modifier, déplacer, couverture ; colonne colorée ; cases sur la carte ; mesures ; raccourcis', async () => {
  const s = sandbox();
  const { app, page, cartes, relire } = await tableau(s);

  await menuDe(page, 'Dessiner les maquettes', 'edit');
  let fenetre = page.getByRole('dialog');
  await fenetre.getByLabel('Titre').fill('Dessiner les pages');
  await fenetre.getByLabel('Priorité').selectOption({ label: 'Haute' });
  await image(page, '10-modifier');
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(carte(page, 'Dessiner les pages')).toBeVisible();
  expect((await relire(2)).fields.priorite).toBe('haute');

  // Le même champ changé ailleurs pendant la saisie : la fenêtre dit sa nouvelle valeur, rien n'est effacé sans que la personne le voie.
  await menuDe(page, 'Dessiner les pages', 'edit');
  fenetre = page.getByRole('dialog');
  await fenetre.getByLabel('Titre').fill('Autre titre');
  await fenetre.getByLabel('Échéance').fill(jour(15));
  const avant = await relire(2);
  await appelPont(page, 'items.update', { id: avant.id, rev: avant.rev, fields: { echeance: jour(12) } });
  await expect(carte(page, 'Dessiner les pages')).toContainText(String(Number(jour(12).slice(8))));
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre.getByRole('alert')).toContainText('« Échéance » a changé pendant votre saisie');
  await expect(carte(page, 'Dessiner les pages')).toBeVisible();
  expect((await relire(2)).fields.echeance).toBe(jour(12));
  await echapSansEnregistrer(page); // le titre refusé est encore dans la fenêtre

  await menuDe(page, 'Dessiner les pages', 'move');
  fenetre = page.getByRole('dialog');
  await fenetre.getByLabel('Colonne').selectOption({ label: 'En cours' });
  await fenetre.getByRole('button', { name: 'Déplacer' }).click();
  await expect.poll(async () => (await relire(2)).state).toBe('en_cours');

  await menuDe(page, 'Dessiner les pages', 'cover');
  fenetre = page.getByRole('dialog');
  await fenetre.getByRole('radio', { name: 'Violet' }).check();
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(carte(page, 'Dessiner les pages').getByTestId('kanban-cover')).toHaveAttribute('data-cover-color', 'violet');

  const photo = join(s.root, 'maquette.png');
  writeFileSync(photo, IMAGE);
  await appelPont(page, 'cardfile.add', { itemId: cartes[4]!.id, sourcePath: photo });
  await menuDe(page, 'Reprendre l’annuaire', 'cover');
  fenetre = page.getByRole('dialog');
  await fenetre.getByRole('radio', { name: 'maquette.png' }).check();
  await image(page, '11-couverture');
  await verifierAccessibilite(page, 'Couverture');
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(carte(page, 'Reprendre l’annuaire').getByTestId('kanban-cover').locator('img')).toBeVisible();

  await chooseColumnEntry(page, 'En cours', 'Couleur, consigne et minimum…');
  fenetre = page.getByRole('dialog');
  await fenetre.getByRole('radio', { name: 'Vert' }).check();
  await fenetre.getByLabel(/Consigne/).fill('Deux cartes par personne, pas plus');
  await fenetre.getByLabel('Nombre minimum de cartes').fill('4');
  await image(page, '12-colonne');
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('.kanban-col[data-column-color="vert"]')).toContainText('Deux cartes par personne, pas plus');

  for (const text of ['Relire', 'Envoyer']) await appelPont(page, 'checklist.add', { itemId: cartes[0]!.id, text });
  const premiere = carte(page, 'Rédiger le cahier');
  await premiere.locator('button[data-count="cases"]').click();
  await premiere.getByTestId('kanban-card-checklist').getByRole('checkbox', { name: 'Relire' }).check();
  await expect(premiere.locator('[data-count="cases"]')).toHaveAttribute('data-short', '1/2');
  await image(page, '13-cartes');
  await verifierAccessibilite(page, 'Kanban et couvertures');

  await carte(page, 'Reprendre l’annuaire').hover();
  await carte(page, 'Reprendre l’annuaire').locator('.kanban-card-open').focus();
  await page.keyboard.press('e');
  await expect(page.getByRole('dialog', { name: /^Modifier / })).toBeVisible();
  await page.keyboard.press('Escape');

  await carte(page, 'Reprendre l’annuaire').click({ button: 'right', position: { x: 12, y: 12 } });
  await image(page, '14-menu');
  await page.keyboard.press('Escape');

  await appelPont(page, 'items.transition', { id: cartes[0]!.id, rev: (await relire(0)).rev, to: 'terminee' });
  await chooseBoardEntry(page, 'Mesures du tableau…');
  await expect(page.getByTestId('kanban-flow')).toBeVisible();
  await image(page, '15-mesures');
  await verifierAccessibilite(page, 'Mesures du tableau');
  await app.close();
});

test('lignes par étiquette, au clavier : chaque geste part de l’exemplaire qui a le focus', async () => {
  const s = sandbox();
  const { app, page, cartes, projectId } = await tableau(s);
  const ids: string[] = [];
  for (const name of ['Atelier', 'Budget', 'Contenu']) {
    const etat = await appelPont<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name, color: 'bleu' });
    ids.push(etat.labels.find((l) => l.name === name)!.id);
  }
  for (const labelId of [ids[0], ids[1]]) await appelPont(page, 'label.attach', { itemId: cartes[2]!.id, labelId });
  const fenetre = await affichage(page);
  await fenetre.getByTestId('kanban-display-lanes').selectOption({ label: 'Étiquette' });
  await fenetre.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(carte(page, 'Dessiner les maquettes')).toHaveCount(2);
  const dans = (nom: string) => ligne(page, nom).locator('.kanban-card', { hasText: 'Dessiner les maquettes' });
  await dans('Budget').locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(ligne(page, 'Budget').locator('.kanban-cell').nth(1).locator('.kanban-card')).toHaveCount(1);
  await expect(dans('Budget').locator('.kanban-card-open')).toBeFocused();
  // La touche est ignorée tant que le geste précédent n'est pas revenu dans la liste.
  await expect(async () => {
    if ((await dans('Contenu').count()) === 0) await page.keyboard.press('Alt+Shift+ArrowDown');
    await expect(dans('Contenu')).toHaveCount(1, { timeout: 1500 });
  }).toPass();
  await expect(dans('Budget')).toHaveCount(0);
  await expect(dans('Atelier')).toHaveCount(1);
  await expect(dans('Contenu').locator('.kanban-card-open')).toBeFocused();
  await app.close();
});

test('annuler un déplacement : bouton de l’annonce, puis Ctrl + Z ; une carte changée depuis reste où elle est', async () => {
  const s = sandbox();
  const { app, page, relire } = await tableau(s);
  const colonne = (nom: string): Locator => page.locator('.kanban-col', { has: page.getByTestId('kanban-col-title').getByText(nom, { exact: true }) });
  const titre = 'Dessiner les maquettes';
  const dansColonne = (nom: string): Locator => colonne(nom).locator('.kanban-card', { hasText: titre });
  const rang = 2;
  const avant = await relire(rang);

  await carte(page, titre).dragTo(colonne('Terminée'));
  await expect(dansColonne('Terminée')).toBeVisible();
  await image(page, '20-annuler');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(dansColonne('À faire')).toBeVisible();
  expect(await relire(rang)).toMatchObject({ state: avant.state, rank: avant.rank });

  // Deux gestes, deux annulations, au clavier.
  await carte(page, titre).dragTo(colonne('En cours'));
  await expect(dansColonne('En cours')).toBeVisible();
  await carte(page, titre).dragTo(colonne('Bloquée'));
  await expect(dansColonne('Bloquée')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(dansColonne('En cours')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(dansColonne('À faire')).toBeVisible();
  await expect.poll(async () => (await relire(rang)).state).toBe(avant.state);

  // Le statut changé ailleurs entre-temps n'est jamais écrasé.
  await carte(page, titre).dragTo(colonne('En cours'));
  await expect(dansColonne('En cours')).toBeVisible();
  const maintenant = await relire(rang);
  await appelPont(page, 'items.transition', { id: maintenant.id, rev: maintenant.rev, to: 'terminee' });
  await expect(dansColonne('Terminée')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.locator('.toast', { hasText: 'rien n’est annulé' })).toBeVisible();
  await expect(dansColonne('Terminée')).toBeVisible();

  // Colonnes par priorité : l'annonce cite le groupe où la carte revient, pas une colonne absente de l'écran.
  const fenetre = await affichage(page);
  await fenetre.getByTestId('kanban-display-columns').selectOption({ label: 'Priorité' });
  await fenetre.getByRole('button', { name: 'Fermer' }).last().click();
  const autre = 'Reprendre l’annuaire';
  await carte(page, autre).dragTo(carte(page, 'Planifier la communication'));
  await expect.poll(async () => (await relire(4)).fields.priorite).toBe('basse');
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await relire(4)).fields.priorite).toBe('haute');
  await expect(page.locator('.toast', { hasText: 'est revenue dans « Haute »' })).toBeVisible();
  await app.close();
});

test('Ctrl + Z défait un tri ; colonne « Bloquée » archivée : une carte bloquée ensuite reste sur le tableau', async () => {
  const s = sandbox();
  const { app, page, cartes, relire } = await tableau(s);
  const colonne = (nom: string): Locator => page.locator('.kanban-col', { has: page.getByTestId('kanban-col-title').getByText(nom, { exact: true }) });
  const refs = () => colonne('À faire').locator('.kanban-card').evaluateAll((l) => l.map((c) => (c as unknown as { dataset: { itemId?: string } }).dataset.itemId ?? ''));
  const avant = await refs();
  expect(avant).toHaveLength(4);
  await chooseColumnEntry(page, 'À faire', 'Trier…');
  await page.getByRole('radio', { name: 'Par titre' }).click();
  await page.getByTestId('kanban-sort-submit').click();
  await expect.poll(refs).not.toEqual(avant);
  await page.keyboard.press('Control+z');
  await expect.poll(refs).toEqual(avant);
  await expect(page.getByTestId('kanban-sort-bar')).toHaveCount(0);

  await chooseColumnEntry(page, 'Bloquée', 'Archiver la colonne');
  await expect(colonne('Bloquée')).toHaveCount(0);
  const encours = await relire(0);
  await appelPont(page, 'items.transition', { id: cartes[0]!.id, rev: encours.rev, to: 'bloquee', comment: 'Attend un accord' });
  await expect.poll(async () => (await relire(0)).state).toBe('bloquee');
  await expect(carte(page, 'Rédiger le cahier des charges')).toBeVisible();
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  await app.close();
});

test('plusieurs tableaux : en ajouter un, y créer et y faire entrer des cartes, le renommer, le retirer et le remettre', async () => {
  const s = sandbox();
  const { app, page, projectId, cartes } = await tableau(s);
  const fenetre = page.getByRole('dialog');
  await chooseBoardEntry(page, 'Tableaux du projet…');
  await expect(fenetre).toContainText('Tableau de la méthode');
  await page.getByTestId('boards-new').click();
  await page.getByTestId('boards-name').fill('Site public');
  await verifierAccessibilite(page, 'Nouveau tableau');
  await image(page, '21-nouveau-tableau');
  await page.getByRole('button', { name: 'Créer le tableau' }).click();

  // Le tableau s'ouvre, vide, avec les colonnes de statut ; une carte créée ici y reste.
  const titreRubrique = page.getByTestId('project-tab-title');
  await expect(titreRubrique).toHaveText('Site public');
  await expect(page.getByTestId('kanban-col-title').first()).toHaveText('À faire');
  await expect(page.locator('.kanban-card')).toHaveCount(0);
  await page.getByRole('button', { name: '+ Ajouter une carte' }).first().click();
  await page.locator('.kanban-quick-add input[type="text"]').fill('Choisir le nom de domaine');
  await page.keyboard.press('Enter');
  await expect(carte(page, 'Choisir le nom de domaine')).toBeVisible();
  await page.keyboard.press('Escape');

  // Une carte existante y entre avec l'étiquette du tableau, et se déplace dans ses colonnes.
  const etiquette = (await appelPont<{ labels: { id: string; name: string }[] }>(page, 'label.get', { projectId })).labels.find((l) => l.name === 'Site public')!;
  await appelPont(page, 'label.attach', { itemId: cartes[2]!.id, labelId: etiquette.id });
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  const colonne = (nom: string): Locator => page.locator('.kanban-col', { has: page.getByTestId('kanban-col-title').getByText(nom, { exact: true }) });
  await carte(page, 'Dessiner les maquettes').dragTo(colonne('En cours'));
  await expect(colonne('En cours').locator('.kanban-card')).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(colonne('À faire').locator('.kanban-card')).toHaveCount(2);
  await image(page, '22-tableau-ajoute');

  // Le tableau de la méthode les montre toujours toutes.
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(6);

  await chooseBoardEntry(page, 'Tableaux du projet…');
  await image(page, '23-tableaux-du-projet');
  await verifierAccessibilite(page, 'Tableaux du projet');
  await page.getByRole('button', { name: 'Modifier « Site public »' }).click();
  await page.getByTestId('boards-name').fill('Site');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByRole('button', { name: 'Retirer du menu « Site »' }).click();
  await page.getByRole('button', { name: 'Remettre « Site » dans le menu' }).click();
  await page.getByRole('button', { name: 'Ouvrir « Site »' }).click();
  await expect(titreRubrique).toHaveText('Site');
  await expect(page.locator('.kanban-card')).toHaveCount(2);

  // Retirer le tableau affiché : on passe à un autre, ses cartes restent.
  await chooseBoardEntry(page, 'Tableaux du projet…');
  await page.getByRole('button', { name: 'Retirer du menu « Site »' }).click();
  await expect(titreRubrique).toHaveText('Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(6);
  await app.close();
});
