/**
 * SM-09 — Frise des étapes et panneau d'étape (§16, §17 ; UC-09, UC-13), dans l'application assemblée. Au clavier seul :
 * quatre étapes créées, renommées, déplacées (boutons et Alt + flèches), dupliquées, retirées (la confirmation liste ce
 * qui cite l'étape, puis « Annuler le retrait » rend l'état d'avant) ; focus rendu ; les 9 onglets restent atteignables
 * sous « Plus d’options ▸ Réglages détaillés » ; écrans de 1024×640 et de 1366×768.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

async function ouvrirBrouillon(copie: string | RegExp, nom: string, options: { depliages?: boolean } = {}) {
  const s = sandbox();
  const { app, page } = await launch(s, options);
  await page.getByLabel('Nom de l’espace').fill('Frise');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Frise'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Frise');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: copie }).last().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill(nom);
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
  return { app, page };
}

/** Au clavier seul : Tab jusqu'au contrôle, puis Entrée. */
async function activer(page: Page, name: string | RegExp, exact = true) {
  const cible = page.getByRole('button', { name, exact });
  await tabUntilFocused(page, cible, 120);
  await page.keyboard.press('Enter');
}
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const annonce = (page: Page) => page.getByRole('status', { name: 'Annonce de la frise' });
const ordre = async (page: Page) => (await frise(page).getByRole('listitem').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());

test('au clavier seul : quatre étapes créées, renommées, déplacées, dupliquées, retirées', async () => {
  const { app, page } = await ouvrirBrouillon('Copier « Méthode simple » v1.3.0', 'Atelier clavier');
  await expect(frise(page)).toBeVisible();
  await expect(frise(page)).toContainText('Aucune étape');

  // Créer et renommer : « Ajouter une étape » donne le focus au nom de l'étape, sélectionné.
  for (const nom of ['Demande', 'Étude', 'Réalisation', 'Bilan']) {
    await activer(page, 'Ajouter une étape');
    const champ = page.getByLabel('Nom de l’étape', { exact: true });
    await expect(champ).toBeFocused();
    await page.keyboard.type(nom);
    await expect(champ).toHaveValue(nom);
  }
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Réalisation', '4. Bilan']);

  // Alt + flèche : l'étape garde le focus ; l'annonce dit la position.
  const realisation = frise(page).getByRole('button', { name: '3. Réalisation', exact: true });
  await tabUntilFocused(page, realisation, 120);
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(annonce(page)).toHaveText('Étape déplacée en position 2 sur 4');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Réalisation', '3. Étude', '4. Bilan']);
  await expect(frise(page).getByRole('button', { name: '2. Réalisation', exact: true })).toBeFocused();

  // Boutons : « plus tard » remet l'étape en troisième position.
  await activer(page, 'Déplacer l’étape plus tard');
  await expect(annonce(page)).toHaveText('Étape déplacée en position 3 sur 4');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Réalisation', '4. Bilan']);

  // Dupliquer l'étude : la copie suit, avec son propre nom.
  await tabUntilFocused(page, frise(page).getByRole('button', { name: '2. Étude', exact: true }), 120);
  await page.keyboard.press('Enter');
  await activer(page, 'Dupliquer l’étape');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Étude (copie)', '4. Réalisation', '5. Bilan']);

  // Retirer la copie (aucune citation) : confirmation, focus sur « Annuler », puis « Annuler le retrait ».
  await activer(page, 'Retirer l’étape…');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Retirer l’étape « Étude (copie) » ?');
  await expect(dialog).toContainText('Aucun point de validation, élément ni autre réglage de la méthode ne la cite.');
  await expect(dialog).toContainText('Les projets qui suivent une version publiée ne changent pas.');
  await expect(dialog.getByRole('button', { name: 'Annuler', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Réalisation', '4. Bilan']);
  await activer(page, 'Annuler le retrait');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Étude (copie)', '4. Réalisation', '5. Bilan']);

  // La clé de la copie retirée puis remise n'a pas changé : le brouillon reste valide.
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await app.close();
});

test('retrait confirmé avec la liste des citations, focus rendu, annulation du retrait', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier citations');
  const avant = await ordre(page);
  expect(avant[0]).toContain('Cadrage');

  await tabUntilFocused(page, frise(page).getByRole('button', { name: /^1\. Cadrage/ }), 120);
  await page.keyboard.press('Enter');
  // Focus sur le titre du panneau ; Échap rend le focus à l'étape de la frise.
  await expect(page.getByRole('heading', { level: 2, name: 'Cadrage' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(frise(page).getByRole('button', { name: /^1\. Cadrage/ })).toBeFocused();
  await page.keyboard.press('Enter');

  await activer(page, 'Retirer l’étape…');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Retirer l’étape « Cadrage » ?');
  await expect(dialog).toContainText('Elle est citée par 1 point de validation et 2 types d’éléments attendus.');
  // Annuler : l'étape reste, le focus revient au bouton qui a ouvert la confirmation.
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  expect(await ordre(page)).toEqual(avant);

  await activer(page, 'Retirer l’étape…');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  expect((await ordre(page)).length).toBe(avant.length - 1);
  // Focus sur l'étape voisine.
  await expect(frise(page).getByRole('button', { name: /^1\. Réalisation/ })).toBeFocused();
  await activer(page, 'Annuler le retrait');
  expect((await ordre(page)).map((t) => t.replace(/^\d+\.\s*/, ''))).toEqual(avant.map((t) => t.replace(/^\d+\.\s*/, '')));
  await app.close();
});

test('les 9 onglets restent atteignables sous « Plus d’options ▸ Réglages détaillés », écrans 1024×640 et 1366×768', async () => {
  // `depliages: false` : le harnais n'ouvre rien seul, le repliement est celui du produit.
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier réglages', { depliages: false });
  // Fermés à l'ouverture : la vue simple n'a aucun onglet.
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.locator('details.studio-more')).toHaveJSProperty('open', false);
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  const noms = ['Général', 'Champs du projet', 'Types d’éléments', 'Étapes', 'Vues', 'Tableau de bord', 'Phases', 'Modules', 'Simulation'];
  const tablist = page.getByRole('tablist', { name: 'Parties de la méthode' });
  await expect(tablist.getByRole('tab')).toHaveText(noms);
  for (const n of noms) {
    await tablist.getByRole('tab', { name: n, exact: true }).click();
    await expect(tablist.getByRole('tab', { name: n, exact: true })).toHaveAttribute('aria-selected', 'true');
  }
  await page.locator('summary', { hasText: /^Réglages détaillés$/ }).click();
  await expect(page.getByRole('tab')).toHaveCount(0);
  // Au clavier : Entrée sur le résumé rouvre les réglages.
  await page.locator('summary', { hasText: /^Réglages détaillés$/ }).focus();
  await page.keyboard.press('Enter');
  await expect(tablist.getByRole('tab')).toHaveCount(9);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab')).toHaveCount(0);

  const url = page.url();
  for (const [w, h] of [[1024, 640], [1366, 768]] as const) {
    await app.evaluate(({ BrowserWindow }, [cw, ch]) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setContentSize(cw, ch);
    }, [w, h] as const);
    await expect.poll(() => page.evaluate('window.innerWidth') as Promise<number>).toBeLessThanOrEqual(w);
    // Aucun défilement horizontal de la page ; la frise et ses boutons sont atteignables.
    const defile = (await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')) as number;
    expect(defile, `${w}×${h} : la page défile horizontalement`).toBeLessThanOrEqual(1);
    for (const name of ['Ajouter une étape', 'Dupliquer l’étape', 'Retirer l’étape…', 'Déplacer l’étape plus tôt', 'Déplacer l’étape plus tard']) {
      const b = page.getByRole('button', { name, exact: true });
      await b.scrollIntoViewIfNeeded();
      const box = await b.boundingBox();
      expect(box, `${name} à ${w}×${h}`).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(w + 1);
    }
  }
  expect(url).toBe(page.url());
  await app.close();
});
