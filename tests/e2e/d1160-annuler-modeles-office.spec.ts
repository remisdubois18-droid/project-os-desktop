/** D-1160 à D-1162, dans l'application construite : « Annuler » et « Rétablir » dans les modèles Word, Excel, PowerPoint et de message, composés ici ou importés. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ok } from './helpers/fin-b2-api';

const CORPUS = join(__dirname, '../fixtures/formats');
const annuler = (page: Page) => page.getByRole('button', { name: 'Annuler la dernière modification' });
const retablir = (page: Page) => page.getByRole('button', { name: 'Rétablir la modification annulée' });
const inerte = ['aria-disabled', 'true'] as const;

async function creer(page: Page, carte: string, nom: string, depart: RegExp) {
  await rubrique(page, 'Modèles');
  await page.locator(`main [data-create="${carte}"]`).click();
  const fenetre = page.getByRole('dialog', { name: /^Créer un modèle/ });
  await fenetre.getByLabel(/^Nom du modèle/).fill(nom);
  await fenetre.getByRole('radio', { name: depart }).check();
  await fenetre.getByRole('button', { name: 'Créer et écrire' }).click();
  await expect(page.getByTestId('template-editor').getByRole('heading', { name: nom, level: 1 })).toBeVisible();
}

test('un geste de trop se défait dans les modèles Office et de message', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1500, height: 950 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace annuler');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace annuler'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace annuler');
  await ok(page, 'projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey: 'builtin.simple' });
  const tete = page.locator('.template-editor-head');
  const enregistre = async () => {
    await page.keyboard.press('Control+s');
    await expect(tete).toContainText('Tout est enregistré');
  };
  const terminer = async () => {
    await page.getByTestId('template-finish').click();
    await expect(page.getByTestId('template-editor')).toHaveCount(0);
  };

  await test.step('Word : texte, page et en-tête se défont dans l’ordre', async () => {
    await creer(page, 'docx', 'Fiche', /^Page vide/);
    const texte = page.locator('.page-input');
    const papier = page.getByTestId('template-page-settings');
    const paysage = papier.getByRole('button', { name: 'Paysage' });
    await expect(annuler(page)).toHaveAttribute(...inerte);
    await texte.locator('p').last().click();
    await page.keyboard.type('Premier');
    await paysage.click();
    await texte.locator('p').last().click();
    await page.keyboard.press('End');
    await page.keyboard.type(' second');
    await page.getByTestId('template-header-add').click();
    const gauche = page.getByTestId('template-header').getByLabel('En-tête, à gauche');
    await gauche.fill('Service Projets');
    await shot(page, 'd1161-word');
    // Depuis la case de l'en-tête, le raccourci vaut pour tout le modèle.
    await page.keyboard.press('Control+z');
    await expect(gauche).toHaveValue('');
    await page.keyboard.press('Control+z');
    await expect(page.getByTestId('template-header')).toHaveCount(0);
    await expect(texte).toContainText('Premier second');
    await annuler(page).click();
    await expect(texte).not.toContainText('second');
    await expect(texte).toContainText('Premier');
    await expect(paysage).toHaveAttribute('aria-pressed', 'true');
    // Depuis le texte aussi.
    await texte.locator('p').last().click();
    await page.keyboard.press('Control+z');
    await expect(paysage).toHaveAttribute('aria-pressed', 'false');
    await expect(texte).toContainText('Premier');
    await page.keyboard.press('Control+z');
    await expect(texte).not.toContainText('Premier');
    await expect(annuler(page)).toHaveAttribute(...inerte);
    await expect(tete).toContainText('Tout est enregistré');
    for (let i = 0; i < 5; i++) await retablir(page).click();
    await expect(gauche).toHaveValue('Service Projets');
    await expect(texte).toContainText('Premier second');
    await expect(paysage).toHaveAttribute('aria-pressed', 'true');
    await expect(retablir(page)).toHaveAttribute(...inerte);
    // Après l'enregistrement, on annule encore ; un geste neuf efface ce qui se rétablissait.
    await enregistre();
    await annuler(page).click();
    await expect(gauche).toHaveValue('');
    await expect(tete).toContainText('Modifications non enregistrées');
    await texte.locator('p').last().click();
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await expect(retablir(page)).toHaveAttribute(...inerte);
    await annuler(page).click();
    await expect(retablir(page)).not.toHaveAttribute(...inerte);
    await papier.getByLabel('Marges').selectOption({ label: 'Étroites' });
    await expect(retablir(page)).toHaveAttribute(...inerte);
    await terminer();
  });

  await test.step('Word : une donnée, une liste et la frappe d’une case font chacune une étape', async () => {
    await creer(page, 'docx', 'Données', /^Page vide/);
    const texte = page.locator('.page-input');
    const donnee = page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' });
    const paysage = page.getByTestId('template-page-settings').getByRole('button', { name: 'Paysage' });
    const nom = '‹Projet — Nom›';
    // Seule, puis plusieurs fois après du texte : l'ordre des dessins a longtemps fondu les deux gestes.
    await texte.locator('p').last().click();
    await donnee.click();
    await expect(texte).toContainText(nom);
    await annuler(page).click();
    await expect(texte).not.toContainText(nom);
    await expect(annuler(page)).toHaveAttribute(...inerte);
    for (const mot of ['Un', 'Deux', 'Trois']) {
      await texte.locator('p').last().click();
      await page.keyboard.press('End');
      await page.keyboard.type(mot);
      await donnee.click();
      await expect(texte).toContainText(`${mot}${nom}`);
      await annuler(page).click();
      await expect(texte).not.toContainText(nom);
      await expect(texte).toContainText(mot);
    }
    await paysage.click();
    await donnee.click();
    await expect(texte).toContainText(nom);
    await annuler(page).click();
    await expect(texte).not.toContainText(nom);
    await expect(paysage).toHaveAttribute('aria-pressed', 'true');
    await annuler(page).click();
    await expect(paysage).toHaveAttribute('aria-pressed', 'false');
    await donnee.click();
    await expect(texte).toContainText(nom);
    await expect(retablir(page)).toHaveAttribute(...inerte);
    // Dans une case, une frappe suivie part d'un coup ; la liste posée ensuite part seule.
    await page.getByTestId('template-palette').getByRole('button', { name: 'Tableau' }).click();
    const cases = page.locator('.paper-table textarea');
    await cases.first().fill('');
    await page.waitForTimeout(1600); // attente voulue : au-delà de ce délai, la frappe suivante forme une étape à part
    await cases.first().pressSequentially('Critère');
    const liste = page.getByTestId('template-data').locator('details[data-list]').first();
    await liste.locator('summary').click();
    await liste.getByRole('button', { name: 'Placer ce tableau' }).click();
    await expect(page.locator('.paper-table')).toHaveCount(2);
    await annuler(page).click();
    await expect(page.locator('.paper-table')).toHaveCount(1);
    await expect(cases.first()).toHaveValue('Critère');
    await cases.first().focus();
    await page.keyboard.press('Control+z');
    await expect(cases.first()).toHaveValue('');
    await page.keyboard.press('Control+y');
    await expect(cases.first()).toHaveValue('Critère');
    await terminer();
  });

  await test.step('Word : une première couleur se défait après l’enregistrement, et une donnée ne reste pas dans un lien (D-1278)', async () => {
    await creer(page, 'docx', 'Couleur et lien', /^Page vide/);
    const texte = page.locator('.page-input');
    const paysage = page.getByTestId('template-page-settings').getByRole('button', { name: 'Paysage' });
    const titres = page.getByTestId('template-look-settings').getByRole('group', { name: 'Couleur des titres' });
    const vert = titres.getByRole('radio', { name: 'Vert', exact: true });
    await paysage.click();
    await enregistre();
    await titres.getByTitle('Vert', { exact: true }).click();
    await enregistre();
    await expect(vert).toBeChecked();
    await annuler(page).click();
    await expect(titres.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(paysage).toHaveAttribute('aria-pressed', 'true');
    await enregistre();
    await expect(titres.getByRole('radio', { checked: true })).toHaveCount(0);
    await annuler(page).click();
    await expect(paysage).toHaveAttribute('aria-pressed', 'false');

    await texte.locator('p').last().click();
    await page.keyboard.type('Voir ');
    await page.keyboard.press('Control+k');
    const lien = page.getByRole('dialog');
    await lien.locator('#rich-link-text').fill('le site');
    await lien.locator('#rich-link-address').fill('https://exemple.org/');
    await lien.locator('#rich-link-address').press('Enter');
    await expect(lien).toHaveCount(0);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
    await page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Code' }).click();
    await expect(texte.locator('.rich-editor-link')).toHaveText('le site');
    await expect(texte).toContainText('Voir le site ‹Projet — Code›');
    await expect(page.getByText('Un lien ne contient pas de donnée : elle est placée juste après lui.')).toBeVisible();
    await shot(page, 'd1278-donnee-apres-lien');
    // Publié : le modèle est accepté tel quel.
    await page.getByTestId('template-publish').click();
    await expect(page.locator('button[data-template="Couleur et lien"]')).toContainText('Publiée v1');
  });

  await test.step('Excel : la case, puis la feuille d’à côté', async () => {
    await creer(page, 'xlsx', 'Suivi', /^Tableau de suivi/);
    const cellule = (l: number, c: number) => page.locator(`.template-grid td[data-r="${l}"][data-c="${c}"] input`);
    const feuilles = page.getByRole('group', { name: 'Feuilles du classeur' }).locator('[aria-pressed]');
    const avant = await cellule(0, 0).inputValue();
    await cellule(0, 0).fill('Titre changé');
    await page.keyboard.press('Control+z');
    await expect(cellule(0, 0)).toHaveValue(avant);
    await page.keyboard.press('Control+y');
    await expect(cellule(0, 0)).toHaveValue('Titre changé');
    await page.getByRole('button', { name: 'Ajouter une feuille' }).click();
    const nombre = await feuilles.count();
    await cellule(0, 0).fill('Ailleurs');
    await feuilles.first().click();
    await shot(page, 'd1160-excel');
    // Le geste défait est sur l'autre feuille : elle s'ouvre.
    await annuler(page).click();
    await expect(feuilles.last()).toHaveAttribute('aria-pressed', 'true');
    await expect(cellule(0, 0)).toHaveValue('');
    await annuler(page).click();
    await expect(feuilles).toHaveCount(nombre - 1);
    await annuler(page).click();
    await expect(cellule(0, 0)).toHaveValue(avant);
    await expect(tete).toContainText('Tout est enregistré');
    await terminer();
  });

  await test.step('PowerPoint : une diapositive supprimée revient et se montre ; une donnée annulée n’est plus à enregistrer', async () => {
    await creer(page, 'pptx', 'Point', /^Point d’avancement/);
    const vignettes = page.locator('.template-slides li > button[aria-current], .template-slides li > button[draggable="true"]');
    const nombre = await vignettes.count();
    await vignettes.nth(1).click();
    const titre = page.getByLabel('Titre de la diapositive');
    const nom = await titre.inputValue();
    await page.getByTestId('template-slide-settings').getByRole('button', { name: 'Supprimer' }).click();
    await expect(vignettes).toHaveCount(nombre - 1);
    await page.keyboard.press('Control+z');
    await expect(vignettes).toHaveCount(nombre);
    await expect(titre).toHaveValue(nom);
    await expect(vignettes.nth(1)).toHaveAttribute('aria-current', 'true');
    await expect(tete).toContainText('Tout est enregistré');
    await titre.click();
    await page.getByTestId('template-data').locator('.template-value').last().evaluate((b) => (b as unknown as { click: () => void }).click());
    await expect(tete).toContainText('Modifications non enregistrées');
    await annuler(page).click();
    await expect(titre).toHaveValue(nom);
    await expect(tete).toContainText('Tout est enregistré');
    await shot(page, 'd1160-powerpoint');
    await terminer();
  });

  await test.step('fichiers importés : on annule encore après l’enregistrement', async () => {
    const importer = async (dossier: string, fichier: string, nom: string) => {
      const t = await ok<{ id: string }>(page, 'documents.importTemplate', { sourcePath: join(CORPUS, dossier, fichier), name: nom });
      await rubrique(page, 'Modèles de documents');
      await page.locator(`button[data-template="${nom}"]`).click();
      await page.getByTestId('template-write').click();
      return t;
    };
    await importer('tableur', 'note.xlsx', 'Classeur reçu');
    const cases = page.getByTestId('native-sheets').locator('td input[title="Texte"]');
    const avant = await cases.first().inputValue();
    await cases.first().fill('Texte neuf');
    await enregistre();
    await expect(cases.first()).toHaveValue('Texte neuf');
    await annuler(page).click();
    await expect(cases.first()).toHaveValue(avant);
    await expect(tete).toContainText('Modifications non enregistrées');
    await retablir(page).click();
    await expect(cases.first()).toHaveValue('Texte neuf');
    await expect(tete).toContainText('Tout est enregistré');
    await terminer();

    await importer('presentation', 'note.pptx', 'Présentation reçue');
    const champ = page.getByTestId('native-slides').locator('input, textarea').first();
    const texte = await champ.inputValue();
    await champ.fill('Titre neuf');
    await page.getByRole('button', { name: 'Descendre la diapositive 1' }).click();
    await annuler(page).click();
    await expect(champ).toHaveValue('Titre neuf');
    await champ.focus();
    await page.keyboard.press('Control+z');
    await expect(champ).toHaveValue(texte);
    await expect(tete).toContainText('Tout est enregistré');
    await terminer();
  });

  await test.step('message : une donnée placée, une ligne tapée, et le curseur à sa place', async () => {
    await rubrique(page, 'Modèles');
    await page.locator('main [data-create="message"]').click();
    await page.getByLabel(/^Nom du modèle/).fill('Relance');
    await page.getByRole('button', { name: 'Créer et écrire' }).click();
    const corps = page.getByLabel('Message', { exact: true });
    await corps.click();
    await page.keyboard.type('Bonjour ,');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Merci.');
    await corps.evaluate((el) => (el as unknown as { setSelectionRange: (a: number, b: number) => void }).setSelectionRange(8, 8));
    await page.getByRole('button', { name: 'Placer : Projet', exact: true }).click();
    await expect(corps).toHaveValue('Bonjour {{projet}},\nMerci.');
    await expect(corps).toBeFocused();
    await shot(page, 'd1162-message');
    await page.keyboard.press('Control+z');
    await expect(corps).toHaveValue('Bonjour ,\nMerci.');
    await expect.poll(() => corps.evaluate((el) => (el as unknown as { selectionStart: number }).selectionStart)).toBe(8);
    await page.keyboard.press('Control+z');
    await expect(corps).toHaveValue('Bonjour ,');
    await page.keyboard.press('Control+z');
    await expect(corps).toHaveValue('');
    await expect(annuler(page)).toHaveAttribute(...inerte);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Control+y');
    await expect(corps).toHaveValue('Bonjour {{projet}},\nMerci.');
    await page.keyboard.press('Control+s');
    await expect(page.getByTestId('message-editor').getByText('Tout est enregistré')).toBeVisible();
    await annuler(page).click();
    await expect(corps).toHaveValue('Bonjour ,\nMerci.');
    await page.getByRole('button', { name: 'Enregistrer et terminer' }).click();
    await expect(page.locator('[data-message="Relance"]')).toBeVisible();
  });
  await app.close();
});
