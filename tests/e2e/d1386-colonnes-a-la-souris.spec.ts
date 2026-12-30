/**
 * D-1386 (UC-16), dans la vraie application, à la souris réelle : un titre de colonne se tire vers sa place, son bord change sa largeur, Maj et un clic
 * ajoutent un tri, des groupes se rangent dans des groupes ; au clavier aussi. Puis après un retour sur l'écran, et dans « Toutes les tâches ».
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

const titres = (page: Page) => page.locator('.view-list thead .th-sort');
const titre = (page: Page, nom: string) => page.locator('.view-list thead th').filter({ hasText: nom });
const noms = async (page: Page) => (await titres(page).allTextContents()).map((t) => t.replace(/\s*(tri \d)?\s*$/, '').trim());
const refs = (page: Page) => page.locator('.view-list tbody tr[data-item-ref]').evaluateAll((l) => l.map((r) => (r as HTMLElement).dataset.itemRef));
const largeur = async (l: Locator) => Math.round((await l.boundingBox())!.width);
async function tirer(page: Page, de: [number, number], vers: [number, number], avantDeLacher?: () => Promise<unknown>): Promise<void> {
  await page.mouse.move(...de);
  await page.mouse.down();
  await page.mouse.move((de[0] + vers[0]) / 2, (de[1] + vers[1]) / 2, { steps: 5 });
  await page.mouse.move(...vers, { steps: 5 });
  await avantDeLacher?.();
  await page.mouse.up();
}
const milieu = async (l: Locator): Promise<[number, number]> => {
  const b = (await l.boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
};

test('liste : colonnes rangées et élargies à la souris, plusieurs tris, groupes dans des groupes', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  const creer = (title: string, fields: Record<string, string>) => api(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  await creer('Dessiner les maquettes', { responsable: 'Zoé', echeance: '2027-03-16' });
  await creer('Relire les textes', { responsable: 'Alix', echeance: '2027-03-20' });
  await creer('Appeler le fournisseur', { responsable: 'Alix', echeance: '2027-03-12' });
  await creer('Réserver la salle', {});
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('.view-list tbody tr[data-item-ref]')).toHaveCount(4);
  const depart = await noms(page);
  expect(depart.slice(0, 2)).toEqual(['Réf.', 'Titre']);
  const responsable = depart.indexOf('Responsable');
  expect(responsable, depart.join(', ')).toBeGreaterThan(1);

  await test.step('un titre tiré à gauche prend sa place ; le geste ne trie pas', async () => {
    const but = (await titre(page, 'Titre').boundingBox())!;
    await tirer(page, await milieu(titres(page).nth(responsable)), [but.x + 8, but.y + but.height / 2]);
    await expect.poll(() => noms(page)).toEqual(['Réf.', 'Responsable', ...depart.slice(1).filter((n) => n !== 'Responsable')]);
    await expect(titre(page, 'Responsable')).toHaveAttribute('aria-sort', 'none');
    expect(await refs(page)).toEqual(['A-1', 'A-2', 'A-3', 'A-4']);
  });
  await test.step('au clavier : Alt et une flèche, le curseur suit', async () => {
    await titre(page, 'Responsable').getByRole('button').focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(async () => (await noms(page)).slice(0, 3)).toEqual(['Réf.', 'Titre', 'Responsable']);
    await expect(titre(page, 'Responsable').getByRole('button')).toBeFocused();
  });
  await test.step('Maj et un clic : le deuxième tri départage, et chaque rang se lit', async () => {
    await titre(page, 'Responsable').getByRole('button').click();
    await expect.poll(() => refs(page)).toEqual(['A-2', 'A-3', 'A-1', 'A-4']);
    await titre(page, 'Échéance').getByRole('button').click({ modifiers: ['Shift'] });
    await expect.poll(() => refs(page)).toEqual(['A-3', 'A-2', 'A-1', 'A-4']);
    await expect(titre(page, 'Responsable').getByRole('button')).toHaveAccessibleName(/tri 1/);
    await expect(titre(page, 'Échéance').getByRole('button')).toHaveAccessibleName(/tri 2/);
    // Au clavier, Maj + Entrée fait la même chose : le tri s'inverse, puis s'en va.
    await titre(page, 'Échéance').getByRole('button').focus();
    await page.keyboard.press('Shift+Enter');
    await expect.poll(() => refs(page)).toEqual(['A-2', 'A-3', 'A-1', 'A-4']);
    await page.keyboard.press('Shift+Enter');
    await expect(titre(page, 'Responsable').locator('.th-rank')).toHaveCount(0);
    await titre(page, 'Échéance').getByRole('button').click({ modifiers: ['Shift'] });
    expect(await page.evaluate('String(getSelection())'), 'aucun texte choisi').toBe('');
  });
  await test.step('le bord d’un titre change la largeur de sa colonne, et d’elle seule ; Échap abandonne', async () => {
    const [avant, voisine] = [await largeur(titre(page, 'Titre')), await largeur(titre(page, 'Responsable'))];
    const bord = titre(page, 'Titre').locator('.col-edge');
    const de = await milieu(bord);
    await tirer(page, de, [de[0] + 80, de[1]], async () => {
      expect(await largeur(titre(page, 'Titre')), 'la colonne suit la souris').toBeGreaterThan(avant + 70);
      await page.keyboard.press('Escape');
    });
    expect(await largeur(titre(page, 'Titre'))).toBe(avant);
    await tirer(page, de, [de[0] - 60, de[1]]);
    await expect.poll(async () => Math.abs((await largeur(titre(page, 'Titre'))) - (avant - 60))).toBeLessThanOrEqual(2);
    expect(Math.abs((await largeur(titre(page, 'Responsable'))) - voisine)).toBeLessThanOrEqual(1);
    // Le clic sur le bord n'a pas trié.
    await expect(titre(page, 'Titre')).toHaveAttribute('aria-sort', 'none');
    await titre(page, 'Titre').getByRole('button').focus();
    await page.keyboard.press('Alt+Shift+ArrowRight');
    await expect.poll(async () => Math.abs((await largeur(titre(page, 'Titre'))) - (avant - 44))).toBeLessThanOrEqual(2);
    await expect(page.locator('.view-list [role="status"]').filter({ hasText: 'pixels de large' })).toHaveCount(1);
  });
  await test.step('groupes dans des groupes, depuis « Affichage… » ; un groupe replié cache les siens', async () => {
    await page.getByRole('button', { name: 'Affichage…' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Affichage de la liste' });
    await fenetre.getByLabel('Regrouper par', { exact: true }).selectOption({ label: 'Responsable' });
    await fenetre.getByLabel('Regrouper aussi par, niveau 2').selectOption({ label: 'Statut' });
    await expect(fenetre.getByLabel('Trier aussi par, niveau 2')).toHaveValue('echeance');
    await lisibleClairEtSombre(page, 'fenêtre Affichage');
    await fenetre.getByRole('button', { name: 'Fermer' }).last().click();
    const groupes = page.locator('.list-group .list-group-name');
    await expect.poll(async () => (await groupes.allTextContents()).map((t) => t.trim())).toEqual(['Alix 2', 'À faire 2', 'Zoé 1', 'À faire 1', 'Sans responsable 1', 'À faire 1']);
    await groupes.first().click();
    await expect(groupes).toHaveCount(5);
    expect(await refs(page)).toEqual(['A-1', 'A-4']);
    await groupes.first().click();
    await lisibleClairEtSombre(page, 'liste à deux niveaux');
  });
  await test.step('tout est retrouvé au retour sur la liste, sauf le tri qui reste celui de la session', async () => {
    const vue = await largeur(titre(page, 'Titre'));
    await ongletProjet(page, 'Calendrier', { exact: true });
    await ongletProjet(page, 'Actions', { exact: true });
    await expect(page.locator('.list-group')).toHaveCount(6);
    expect(await largeur(titre(page, 'Titre'))).toBe(vue);
    await page.getByRole('button', { name: 'Affichage…' }).click();
    await page.getByRole('button', { name: 'Largeurs automatiques' }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.view-list table[data-widths]')).toHaveCount(0);
  });
  await test.step('mêmes gestes dans « Toutes les tâches »', async () => {
    await rubrique(page, 'Toutes les tâches');
    await page.getByRole('radio', { name: 'Liste' }).or(page.getByRole('button', { name: 'Liste', exact: true })).first().click();
    await expect(page.locator('.view-list tbody tr[data-item-ref]')).toHaveCount(4);
    const la = await noms(page);
    await titres(page).last().focus();
    await page.keyboard.press('Alt+ArrowLeft');
    await expect.poll(() => noms(page)).toEqual([...la.slice(0, -2), la.at(-1), la.at(-2)]);
    await titre(page, 'Responsable').getByRole('button').click();
    await titre(page, 'Titre').getByRole('button').click({ modifiers: ['Shift'] });
    await expect.poll(() => page.locator('.view-list tbody tr[data-item-ref]').evaluateAll((l) => l.map((r) => (r as HTMLElement).dataset.itemRef))).toEqual(['A-3', 'A-2', 'A-1', 'A-4']);
    const de = await milieu(titre(page, 'Titre').locator('.col-edge'));
    const avant = await largeur(titre(page, 'Titre'));
    await tirer(page, de, [de[0] + 50, de[1]]);
    await expect.poll(async () => Math.abs((await largeur(titre(page, 'Titre'))) - (avant + 50))).toBeLessThanOrEqual(2);
  });
  await app.close();
});
