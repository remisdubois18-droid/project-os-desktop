/**
 * D-1387 (UC-16), dans la vraie application, à la souris réelle : une barre du calendrier se prend par n'importe quel jour et garde sa durée, ses bords
 * se tirent, un élément se crée en glissant sur des jours vides ; Ctrl + Z et Alt + Maj + flèches. Puis les mêmes gestes dans « Toutes les tâches »,
 * et un projet clôturé, qui refuse tout. Mars 2027, équipe du lundi au vendredi.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

interface Item { id: string; ref: string; title: string; fields: Record<string, unknown> }
type Point = [number, number];

const jour = (page: Page, iso: string) => page.locator(`td[data-date="2027-03-${iso}"]`);
const annonce = (page: Page) => page.getByTestId('calendar-move-announce');
const annuler = (page: Page) => page.getByTestId('calendar-move').getByRole('button', { name: 'Annuler', exact: true });
/** Le geste d'avant est écrit et la grille relue : le suivant peut partir. */
const pret = async (page: Page) => {
  await expect(annuler(page)).toBeEnabled();
  const grille = page.locator('table:has(td[data-date])');
  let avant = '';
  await expect
    .poll(async () => {
      const [vue, precedente] = [await grille.innerHTML(), avant];
      avant = vue;
      return vue === precedente;
    }, { intervals: [150] })
    .toBe(true);
};

/** Un point d'une case : à la hauteur de sa première barre, sinon dans le vide du bas. */
async function point(page: Page, iso: string, bas = false): Promise<Point> {
  const b = (await jour(page, iso).boundingBox())!;
  return [b.x + b.width / 2, bas ? b.y + b.height - 6 : b.y + 42];
}
async function bord(page: Page, iso: string, quel: 'start' | 'end'): Promise<Point> {
  const b = (await jour(page, iso).locator(`.calendar-edge.is-${quel}`).first().boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
}
async function glisser(page: Page, de: Point, vers: Point, avantDeLacher?: () => Promise<unknown>): Promise<void> {
  await page.mouse.move(...de);
  await page.mouse.down();
  await page.mouse.move((de[0] + vers[0]) / 2, (de[1] + vers[1]) / 2, { steps: 6 });
  await page.mouse.move(...vers, { steps: 6 });
  await avantDeLacher?.();
  await page.mouse.up();
}
async function allerEnMars(page: Page): Promise<void> {
  const titre = page.locator('.calendar-title');
  for (let k = 0; k < 120 && (await titre.textContent()) !== 'mars 2027'; k += 1) {
    const [mois, an] = (await titre.textContent())!.split(' ');
    await page.getByRole('button', { name: Number(an) < 2027 || (an === '2027' && ['janvier', 'février'].includes(mois!)) ? 'Mois suivant' : 'Mois précédent' }).click();
  }
  await expect(titre).toHaveText('mars 2027');
}

test('barres du calendrier : prises par n’importe quel jour, tirées par un bord, créées en glissant ; dans un projet et dans tous', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Barres');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Barres'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Barres');
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Chantier', code: 'CH', methodKey: 'builtin.simple', fields: {} })).id;
  const creer = (title: string, fields: Record<string, string>, parentId?: string) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields, ...(parentId ? { parentId } : {}) });
  const dates = async (id: string) => {
    const { fields } = await appelPont<Item>(page, 'items.get', { id });
    return [fields.debut ?? null, fields.echeance ?? null].map((d) => (d as string | null)?.slice(8) ?? null);
  };
  // Du jeudi 11 au mardi 16 : deux semaines. A-2 l'attend.
  const barre = await creer('Dessiner les maquettes', { debut: '2027-03-11', echeance: '2027-03-16' });
  const suite = await creer('Relire', { debut: '2027-03-17', echeance: '2027-03-18' });
  await appelPont(page, 'links.create', { projectId, fromId: suite.id, toId: barre.id, kind: 'depends_on' });
  const lot = await creer('Lot des textes', {});
  await creer('Écrire les textes', { debut: '2027-03-23', echeance: '2027-03-25' }, lot.id);

  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Calendrier', { exact: true });
  await allerEnMars(page);

  await test.step('prise par son 2e jour et posée un jour de travail plus loin : tout suit d’un jour', async () => {
    await glisser(page, await point(page, '12'), await point(page, '15', true));
    await expect(annonce(page)).toContainText('A-1 déplacé au 17/03/2027. Début au 12/03/2027');
    expect(await dates(barre.id)).toEqual(['12', '17']);
    expect(await dates(suite.id), 'la suivante attend le bouton').toEqual(['17', '18']);
    await expect(page.getByRole('button', { name: 'Repousser les suivantes' })).toBeVisible();
    expect(await page.evaluate('String(getSelection())'), 'aucun titre sélectionné').toBe('');
    await pret(page);
  });
  await test.step('prise dans la semaine d’après, puis Ctrl + Z', async () => {
    await glisser(page, await point(page, '16'), await point(page, '18', true));
    await expect(annonce(page)).toContainText('A-1 déplacé au 19/03/2027');
    expect(await dates(barre.id)).toEqual(['16', '19']);
    await pret(page);
    await page.keyboard.press('Control+z');
    await expect(annonce(page)).toContainText('Changement annulé');
    expect(await dates(barre.id)).toEqual(['12', '17']);
    await expect(jour(page, '12').locator('.calendar-tail')).toHaveCount(1);
  });
  await test.step('un bord tiré change la durée ; l’autre ne bouge pas ; Échap abandonne', async () => {
    await glisser(page, await bord(page, '17', 'end'), await point(page, '19', true), () => expect(page.locator('td[data-range]')).toHaveCount(8));
    await expect(annonce(page)).toContainText('A-1 : du 12/03/2027 au 19/03/2027.');
    expect(await dates(barre.id)).toEqual(['12', '19']);
    await pret(page);
    await glisser(page, await bord(page, '12', 'start'), await point(page, '10', true));
    await expect(annonce(page)).toContainText('A-1 : du 10/03/2027 au 19/03/2027.');
    await pret(page);
    await glisser(page, await bord(page, '19', 'end'), await point(page, '22', true), () => page.keyboard.press('Escape'));
    await expect(page.locator('td[data-range]')).toHaveCount(0);
    expect(await dates(barre.id)).toEqual(['10', '19']);
  });
  await test.step('un clic simple ouvre toujours la fiche, sur la barre comme sur un bord', async () => {
    for (const ou of [await point(page, '15'), await bord(page, '19', 'end')]) {
      await page.mouse.click(...ou);
      await expect(page.getByRole('dialog')).toContainText('Dessiner les maquettes');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
  await test.step('au clavier : Alt + Maj + flèche raccourcit et allonge, le focus suit', async () => {
    await jour(page, '19').locator('.calendar-chip').first().focus();
    await page.keyboard.press('Alt+Shift+ArrowLeft');
    await expect(annonce(page)).toContainText('A-1 : du 10/03/2027 au 18/03/2027.');
    await expect(jour(page, '18').locator(`li[data-item-ref="A-1"] .calendar-chip`)).toBeFocused();
    await page.keyboard.press('Alt+Shift+ArrowUp');
    await expect(annonce(page)).toContainText('A-1 : du 10/03/2027 au 11/03/2027.');
    await expect(jour(page, '11').locator(`li[data-item-ref="A-1"] .calendar-chip`)).toBeFocused();
    await page.keyboard.press('Alt+Shift+ArrowUp');
    await expect(annonce(page)).toContainText('La fin ne peut pas précéder le début.');
    expect(await dates(barre.id)).toEqual(['10', '11']);
  });
  await test.step('un parent garde les dates de ses sous-éléments : ni bord, ni déplacement', async () => {
    const parent = jour(page, '25').locator('li[data-item-ref="A-3"]');
    await expect(parent.locator('.calendar-chip')).toHaveCount(1);
    await expect(parent.locator('.calendar-edge')).toHaveCount(0);
    const rang = (await parent.boundingBox())!;
    const x = (await point(page, '24'))[0];
    await glisser(page, [x, rang.y + rang.height / 2], await point(page, '26', true));
    await expect(page.getByTestId('calendar-fixed-note')).toContainText('Barre d’un parent');
    await expect(parent).toHaveCount(1);
  });
  await test.step('glisser sur trois jours vides demande le titre ; Échap abandonne ; Entrée crée avec début et fin', async () => {
    const saisie = page.locator('.calendar-add-form');
    await glisser(page, await point(page, '02', true), await point(page, '04', true));
    await expect(saisie.getByRole('textbox')).toBeFocused();
    await expect(saisie).toContainText('Du 02/03/2027 au 04/03/2027');
    await expect(page.locator('td[data-range]')).toHaveCount(3);
    await lisibleClairEtSombre(page, 'ajout sur plusieurs jours');
    await page.keyboard.press('Escape');
    await expect(saisie).toHaveCount(0);
    await glisser(page, await point(page, '04', true), await point(page, '02', true));
    await page.keyboard.type('Préparer la recette');
    await page.keyboard.press('Enter');
    await expect(annonce(page)).toHaveText('A-5 ajouté du 02/03/2027 au 04/03/2027.');
    const cree = (await appelPont<Item[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Préparer la recette')!;
    expect([cree.fields.debut, cree.fields.echeance]).toEqual(['2027-03-02', '2027-03-04']);
    await annuler(page).click();
    await expect(page.locator('li[data-item-ref="A-5"]')).toHaveCount(0);
  });
  await test.step('« Toutes les tâches » : mêmes gestes, projet choisi à l’ajout', async () => {
    await rubrique(page, 'Toutes les tâches');
    await page.getByText('Calendrier', { exact: true }).click();
    await allerEnMars(page);
    await glisser(page, await point(page, '10'), await point(page, '09', true));
    await expect(annonce(page)).toContainText('CH · A-1 déplacé au 10/03/2027');
    expect(await dates(barre.id)).toEqual(['09', '10']);
    await pret(page);
    await glisser(page, await bord(page, '10', 'end'), await point(page, '12', true));
    await expect(annonce(page)).toContainText('CH · A-1 : du 09/03/2027 au 12/03/2027.');
    await pret(page);
    await page.keyboard.press('Control+z');
    await expect(annonce(page)).toContainText('Changement annulé');
    expect(await dates(barre.id)).toEqual(['09', '10']);
    await glisser(page, await point(page, '02', true), await point(page, '03', true));
    await expect(page.locator('.calendar-add-form').getByRole('textbox')).toBeFocused();
    await page.keyboard.type('Vu de partout');
    await page.keyboard.press('Enter');
    await expect(annonce(page)).toHaveText('CH · A-6 ajouté du 02/03/2027 au 03/03/2027.');
    const ajoute = jour(page, '03').locator('li[data-item-ref]', { hasText: 'Vu de partout' });
    await expect(ajoute).toHaveCount(1);
    await annuler(page).click();
    await expect(ajoute).toHaveCount(0);
  });
  await test.step('projet clôturé : rien ne se glisse, ne se tire ni ne s’ajoute, et l’écran le dit', async () => {
    const { rev } = (await appelPont<{ id: string; rev: number }[]>(page, 'projects.list', {})).find((p) => p.id === projectId)!;
    await appelPont(page, 'projects.close', { id: projectId, rev, kind: 'approved', comment: 'Terminé' });
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
    await page.locator('#contenu').getByRole('button', { name: 'Chantier' }).first().click();
    await ongletProjet(page, 'Calendrier', { exact: true });
    await allerEnMars(page);
    await expect(page.locator('.calendar-edge')).toHaveCount(0);
    await expect(page.locator('.calendar-tail').first()).toHaveAttribute('draggable', 'false');
    await glisser(page, await point(page, '02', true), await point(page, '04', true));
    await expect(page.locator('.calendar-add-form')).toHaveCount(0);
    await expect(page.locator('.calendar-move-hint')).toContainText('Ce projet n’est pas modifiable');
  });
  await app.close();
});
