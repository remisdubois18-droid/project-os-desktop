/**
 * T5b — coller plusieurs lignes dans « + Ajouter une carte » (UC-16 partiel, UC-37). À la souris réelle et au clavier : l'aperçu,
 * Créer, Arrêter, le refus entier d'un texte de 51 lignes, la phrase du formulaire du haut, l'instance réutilisée d'un tableau à
 * l'autre. Le collage est simulé par un évènement `paste` portant un presse-papiers (pas de vrai presse-papiers du système : limite
 * écrite). Les boutons se **cliquent** puis on attend l'état (jamais `check()` ni `uncheck()`). Aucune date du jour. Essai écrit dans
 * la même passe que le code (écart à « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox, shot } from './app';
import { api, column, refsIn, setupBoard, chooseColumnEntry } from './helpers/tl2-menus';

/** Colle `text` dans le champ de titre ouvert (évènement `paste` avec un presse-papiers texte). */
async function pasteInto(page: Page, selector: string, text: string) {
  await page.locator(selector).evaluate((el, value) => {
    const g = globalThis as unknown as { DataTransfer: new () => { setData(t: string, v: string): void }; ClipboardEvent: new (t: string, i: unknown) => unknown };
    const data = new g.DataTransfer();
    data.setData('text/plain', value);
    (el as unknown as { dispatchEvent(e: unknown): boolean }).dispatchEvent(new g.ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

/**
 * Noms des colonnes du tableau, lus une fois les colonnes affichées (EFC-02) : sur un tableau sans carte, `setupBoard` rend la
 * main avant leur affichage, et une lecture immédiate rendait une liste vide (« Colonne undefined », demande 152, 21/12).
 */
const columnNames = async (page: Page) => {
  const headers = page.locator('.kanban-col .kanban-col-header > span:first-child');
  await expect.poll(() => headers.count()).toBeGreaterThan(1);
  return headers.allTextContents();
};
const field = (page: Page, name: string) => column(page, name).locator('.kanban-quick-add input[type="text"]');
const openAdd = async (page: Page, name: string) => {
  await column(page, name).getByRole('button', { name: '+ Ajouter une carte' }).click();
  await expect(field(page, name)).toBeFocused();
};

test('coller 5 lignes : aperçu, Créer, cartes dans l’ordre dans la colonne visée, résultat annoncé et focalisé, focus rendu au champ', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await setupBoard(s, 'Coller des lignes', 1);
  const names = await columnNames(page);
  const target = names[1]!;
  await openAdd(page, target);
  await pasteInto(page, `.kanban-col[aria-label="Colonne ${target}"] .kanban-quick-add input[type="text"]`, '- Un\n\n* Deux\r\n• Trois\n  \n– Quatre\n=2+2');
  const dialog = page.getByTestId('paste-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText(`Créer 5 cartes dans « ${target} » ?`);
  await expect(page.getByTestId('paste-lines').locator('li')).toHaveText(['Un', 'Deux', 'Trois', 'Quatre', '=2+2']);
  await shot(page, 't5-collage-apercu');
  await expect(field(page, target)).toHaveValue('');
  await page.getByTestId('paste-create').click();
  await expect(page.getByTestId('paste-result')).toHaveText('5 cartes créées sur 5.');
  await shot(page, 't5-collage-resultat');
  await expect(page.getByTestId('paste-result')).toBeFocused();
  await page.getByTestId('paste-close').click();
  await expect(dialog).toHaveCount(0);
  await expect(field(page, target)).toBeFocused();
  const titles = await column(page, target).locator('.kanban-card .kanban-card-open').allTextContents();
  expect(titles.map((t) => t.replace(/^A-\d+/, '').trim()).filter((t) => t !== 'Carte 1')).toEqual(['Un', 'Deux', 'Trois', 'Quatre', '=2+2']);
  expect((await refsIn(page, target)).length).toBe(5);
  // Annuler : rien n'est créé.
  await pasteInto(page, `.kanban-col[aria-label="Colonne ${target}"] .kanban-quick-add input[type="text"]`, 'x\ny');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(field(page, target)).toBeFocused();
  expect((await refsIn(page, target)).length).toBe(5);
  await app.close();
});

test('texte de 51 lignes ou ligne de 501 signes : refus entier dit, aucune fenêtre, aucune carte ; une seule ligne : comportement normal du champ', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await setupBoard(s, 'Collage refusé', 0);
  const names = await columnNames(page);
  const first = names[0]!;
  await openAdd(page, first);
  const sel = `.kanban-col[aria-label="Colonne ${first}"] .kanban-quick-add input[type="text"]`;
  await pasteInto(page, sel, Array.from({ length: 51 }, (_, i) => `L${i}`).join('\n'));
  await expect(column(page, first).getByRole('alert')).toHaveText('Le texte collé compte 51 lignes : le maximum est 50 cartes à la fois. Aucune carte n’a été créée ; collez-en moins.');
  await expect(page.getByTestId('paste-dialog')).toHaveCount(0);
  await pasteInto(page, sel, `ok\n${'x'.repeat(501)}`);
  await expect(column(page, first).getByRole('alert')).toContainText('La ligne 2 compte 501 signes');
  await expect(page.locator('.kanban-card')).toHaveCount(0);
  // Une seule ligne : l'évènement n'est pas intercepté (le champ garde son comportement).
  const prevented = await page.locator(sel).evaluate((el) => {
    const g = globalThis as unknown as { DataTransfer: new () => { setData(t: string, v: string): void }; ClipboardEvent: new (t: string, i: unknown) => unknown };
    const data = new g.DataTransfer();
    data.setData('text/plain', 'une seule ligne');
    return !(el as unknown as { dispatchEvent(e: unknown): boolean }).dispatchEvent(new g.ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  expect(prevented).toBe(false);
  await app.close();
});

test('Arrêter pendant la création : les cartes déjà créées restent, les suivantes ne sont pas créées, la phrase le dit', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await setupBoard(s, 'Arrêter le collage', 0);
  const names = await columnNames(page);
  const target = names[1]!;
  await openAdd(page, target);
  // Ralentit la création pour laisser le temps de cliquer sur « Arrêter » (le pont reste le vrai).
  await page.evaluate(() => {
    const g = globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<unknown> } };
    const real = g.projectOs.invoke.bind(g.projectOs);
    g.projectOs.invoke = async (m, p) => {
      if (m === 'items.create') await new Promise((r) => setTimeout(r, 350));
      return real(m, p);
    };
  });
  await pasteInto(page, `.kanban-col[aria-label="Colonne ${target}"] .kanban-quick-add input[type="text"]`, Array.from({ length: 30 }, (_, i) => `Ligne ${i + 1}`).join('\n'));
  await page.getByTestId('paste-create').click();
  await expect(page.getByTestId('paste-stop')).toBeFocused();
  await expect(page.getByTestId('paste-progress')).toContainText('cartes créées sur 30');
  await page.getByTestId('paste-stop').click();
  const result = page.getByTestId('paste-result');
  await expect(result).toContainText('Création arrêtée');
  await expect(result).toBeFocused();
  const text = (await result.textContent()) ?? '';
  const done = Number(/: (\d+) cartes? créées? sur 30/.exec(text)?.[1]);
  expect(done).toBeGreaterThan(0);
  expect(done).toBeLessThan(30);
  await page.getByTestId('paste-close').click();
  await expect(page.locator('.kanban-card')).toHaveCount(done);
  await app.close();
});

test('formulaire du haut : un collage de plusieurs lignes renvoie au formulaire du bas ; clavier seul', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setupBoard(s, 'Collage en haut', 1);
  const names = await columnNames(page);
  const first = names[0]!;
  await chooseColumnEntry(page, first, 'Ajouter une carte en haut');
  const top = column(page, first).locator('.kanban-quick-add[data-position="top"] input[type="text"]');
  await expect(top).toBeFocused();
  await pasteInto(page, `.kanban-col[aria-label="Colonne ${first}"] .kanban-quick-add[data-position="top"] input[type="text"]`, 'a\nb');
  await expect(column(page, first).getByRole('alert')).toHaveText('Le collage de plusieurs lignes se fait dans « + Ajouter une carte », en bas de la colonne.');
  await expect(page.getByTestId('paste-dialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Clavier seul au bas de la colonne : ouvrir par Entrée, coller, Entrée sur Créer (focus initial de la fenêtre : le premier bouton).
  const add = column(page, first).getByRole('button', { name: '+ Ajouter une carte' });
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(field(page, first)).toBeFocused();
  await pasteInto(page, `.kanban-col[aria-label="Colonne ${first}"] .kanban-quick-add input[type="text"]`, 'Clavier 1\nClavier 2');
  await page.getByTestId('paste-create').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('paste-result')).toHaveText('2 cartes créées sur 2.');
  await expect(page.getByTestId('paste-result')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('paste-close')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('paste-dialog')).toHaveCount(0);
  await expect(field(page, first)).toBeFocused();
  expect(await api<unknown[]>(page, 'items.list', { projectId })).toHaveLength(3);
  await app.close();
});
