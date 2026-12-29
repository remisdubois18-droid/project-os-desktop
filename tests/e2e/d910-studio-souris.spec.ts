/**
 * D-910 à D-915 : composer le Studio à la souris, dans l'application assemblée. Chaque geste est fait avec la vraie souris, puis relu dans la
 * méthode enregistrée ; la fin ajoute un champ depuis la fiche d'une action et le remplit.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, optionsCreation, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { appelPont } from './helpers/pont';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles, ouvrirVueSimple } from './helpers/studio-reglages';

async function espace(nom: string) {
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  return { app, page };
}

/** Prend `from`, passe par des points intermédiaires et lâche sur `to`, à la fraction donnée de sa taille. */
async function glisser(page: Page, from: Locator, to: Locator, at = { x: 0.5, y: 0.5 }) {
  await from.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 9, a.y + a.height / 2 + 9);
  const b = (await to.boundingBox())!;
  await page.mouse.move(b.x + b.width * at.x, b.y + b.height * at.y, { steps: 6 });
  // La place visée se calcule à l'image suivante.
  await page.evaluate(() => new Promise<void>((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => done()))));
  await expect(page.locator('.sort-ghost')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.sort-ghost')).toHaveCount(0);
}

test('D-910 à D-914 : fiche, champs, colonnes et cases composés à la souris', async () => {
  const { app, page } = await espace('Souris');
  await rubrique(page, 'Méthodes');
  await ouvrirToutesLesVersions(page);
  await page.getByRole('button', { name: /^Copier « Méthode par phases » v/ }).last().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('À la souris');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante')).toBeVisible();

  // Schéma : renommer une étape d'un double-clic.
  await ouvrirVueSimple(page);
  const etape = page.locator('.studio-frise-button').first();
  await etape.dblclick();
  await page.getByLabel(/^Nouveau nom de l’étape/).fill('Première étape');
  await page.keyboard.press('Enter');
  await expect(page.locator('.studio-frise-button').first()).toContainText('Première étape');
  await shot(page, 'd910-schema');

  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments', exact: true }).click();
  const volets = page.getByRole('tablist', { name: /^Parties du type/ });
  await volets.getByRole('tab', { name: 'Formulaire' }).click();
  const fiche = page.locator('.composer');
  await expect(fiche).toBeVisible();
  const champs = fiche.locator('[data-sort-item]').filter({ hasNot: page.locator('[data-sort-item]') });
  const avant = await champs.count();
  expect(avant).toBeGreaterThan(2);

  // Un genre de champ sorti de la palette, posé en tête de la fiche.
  await glisser(page, fiche.locator('.composer-chip', { hasText: 'Nombre' }), champs.first(), { x: 0.1, y: 0.2 });
  await expect(champs).toHaveCount(avant + 1);
  await shot(page, 'd911-fiche');
  // Son nom s'écrit aussitôt, sans aller le chercher.
  await page.keyboard.type('Montant prévu');
  await page.keyboard.press('Enter');
  await expect(champs.first()).toContainText('Montant prévu');
  // Le premier champ passe en deuxième.
  const premier = await champs.nth(0).getAttribute('data-sort-item');
  await glisser(page, champs.nth(0), champs.nth(1), { x: 0.9, y: 0.9 });
  await expect(champs.nth(1)).toHaveAttribute('data-sort-item', premier!);
  // Échap repose tout.
  const ordre = await champs.evaluateAll((l) => l.map((n) => n.getAttribute('data-sort-item')));
  const a = (await champs.nth(0).boundingBox())!;
  await page.mouse.move(a.x + 8, a.y + 8);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + 160, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await champs.evaluateAll((l) => l.map((n) => n.getAttribute('data-sort-item')))).toEqual(ordre);

  // Liste des champs : poignée, au clavier aussi, et copie.
  await volets.getByRole('tab', { name: /^Champs/ }).click();
  const cartes = page.locator('.studio-fields fieldset.studio-field');
  const nom = async (i: number) => (await cartes.nth(i).locator('legend').innerText()).replace(/^Champ /, '');
  const [un, deux] = [await nom(0), await nom(1)];
  await cartes.nth(0).locator('.sort-grip').focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => nom(0)).toBe(deux);
  await expect.poll(() => nom(1)).toBe(un);
  await expect(cartes.nth(1).locator('.sort-grip')).toBeFocused();
  // Flèche en haut de liste, puis frappe ailleurs : le curseur reste où l'on écrit.
  await cartes.nth(0).locator('.sort-grip').focus();
  await page.keyboard.press('ArrowUp');
  const saisie = page.getByLabel('Libellé du nouveau champ');
  await saisie.click();
  await page.keyboard.type('Lieu');
  await expect(saisie).toHaveValue('Lieu');
  await saisie.fill('');
  // F2 sur le nom, puis le nom reprend le curseur.
  const titre = cartes.nth(1).locator('legend button');
  await titre.focus();
  await page.keyboard.press('F2');
  await page.keyboard.type('Nom changé');
  await page.keyboard.press('Enter');
  await expect(titre).toBeFocused();
  await expect(titre).toHaveText('Champ Nom changé');
  await titre.press('F2');
  await page.keyboard.type(un);
  await page.keyboard.press('Enter');
  await cartes.nth(1).getByRole('button', { name: `Dupliquer le champ ${un}`, exact: true }).click();
  await expect.poll(() => nom(2)).toBe(`${un} (copie)`);

  // Vue montrée pendant qu'on la règle : les colonnes se rangent par leurs en-têtes.
  await page.getByRole('tab', { name: 'Vues', exact: true }).click();
  const apercu = page.locator('.view-preview');
  await expect(apercu).toBeVisible();
  const entetes = apercu.locator('thead [data-sort-item]');
  await expect(entetes.nth(2)).toBeVisible();
  const colonne = await entetes.nth(0).getAttribute('data-sort-item');
  await glisser(page, entetes.nth(0), entetes.nth(1), { x: 0.9, y: 0.5 });
  await expect(entetes.nth(1)).toHaveAttribute('data-sort-item', colonne!);
  await shot(page, 'd912-vue');

  await page.getByRole('tab', { name: 'Statuts', exact: false }).first().click();
  await shot(page, 'd910-statuts');

  await expect(page.getByText('Validation : aucune erreur bloquante')).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  await app.close();
});

test('D-915 : un champ ajouté depuis la fiche d’une action se remplit aussitôt', async () => {
  const { app, page } = await launch(sandbox());
  page.setDefaultTimeout(8_000);
  await creerMesProjets(page);
  const project = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Réaménagement', methodKey: 'builtin.simple' });
  await appelPont(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Commander le mobilier' });
  await page.reload();
  await ouvrirProjet(page, 'Réaménagement');
  await page.getByText('Commander le mobilier').first().click();
  const fiche = page.getByRole('dialog');
  await fiche.getByRole('button', { name: 'Ajouter un champ à cette fiche…' }).click();
  const ajout = page.getByRole('dialog', { name: 'Ajouter un champ' });
  await expect(ajout.getByRole('button', { name: 'Ajouter ce champ' })).toBeDisabled();
  await ajout.getByLabel('Nom du champ').fill('Secteur');
  await ajout.getByLabel('Genre').selectOption({ label: 'Liste (un choix)' });
  await ajout.getByLabel('Choix, un par ligne').fill('Nord\nSud');
  await expect(ajout.getByTestId('add-space-preview')).toContainText('Champ ajouté : Action : Secteur');
  await lisibleClairEtSombre(page, 'Ajouter un champ');
  await shot(page, 'd915-ajouter-un-champ');
  await ajout.getByRole('button', { name: 'Ajouter ce champ' }).click();
  await expect(ajout).toBeHidden();
  // La fiche quittée se rouvre avec son champ.
  await expect(fiche.getByLabel('Secteur')).toBeVisible();
  await fiche.getByLabel('Secteur').selectOption({ label: 'Sud' });
  await shot(page, 'd915-fiche');
  await app.close();
});
