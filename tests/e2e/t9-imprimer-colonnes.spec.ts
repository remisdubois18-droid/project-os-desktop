/**
 * T9c — imprimer un tableau en colonnes (UC-16 partiel), à la souris réelle puis au clavier seul : PDF paysage réel produit par le port d'impression de l'application
 * construite et relu ici par `pdfjs-dist` (texte des colonnes et des cartes). Ce que l'écran montre : un filtre actif retire des cartes du PDF (la fenêtre le dit),
 * une colonne repliée est imprimée, une carte archivée ne l'est pas ; plus de cinq colonnes : un second tableau imprimé. Compte à lecture limitée : aucune carte
 * non lue dans le PDF. Aucun essai ne dépend du jour : les échéances sont écrites en dates fixes lointaines. Postes simulés, jamais Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox, shot } from './app';
import { api, colId, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';

const menu = (page: Page) => page.getByTestId('kanban-board-menu');

async function stubSave(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

/** Texte de toutes les pages d'un PDF, lu par pdfjs-dist (le seul essai qui prouve le PDF réel). */
async function pdfText(file: string): Promise<{ pages: number; text: string }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += `${content.items.map((i: any) => i.str).join(' ')}\n`;
  }
  const pages = doc.numPages as number;
  return { pages, text };
}

async function openPrint(page: Page) {
  await menu(page).click();
  await page.getByRole('menuitem', { name: 'Imprimer en colonnes…' }).click();
  return page.getByRole('dialog', { name: 'Imprimer en colonnes' });
}
async function setFilter(page: Page, words: string) {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: /^Filtrer les / });
  await dlg.locator('#kanban-filter-text').fill(words);
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dlg).toBeHidden();
}
const history = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 1000 })).length;

test('ce que l’écran montre : cartes dans leurs colonnes, échéance lisible, filtre, colonne repliée, carte archivée, plus de cinq colonnes ; PDF réel relu', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Impression', 0);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const done = await colId(page, projectId, 'Fait');
  let n = 0;
  const mk = async (title: string, columnId: string, fields: Record<string, string> = {}) => {
    const item = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields });
    await api(page, 'board.placeCard', { viewKey: 'kanban', itemId: item.id, columnId, rank: `r${String(++n).padStart(3, '0')}` });
    return item.id;
  };
  await mk('Rédiger le plan', todo, { echeance: '2031-10-15' });
  await mk('Préparer la salle', todo);
  await mk('Réserver le traiteur', doing, { echeance: '2031-12-01' });
  await mk('Inviter les équipes', done);
  const archived = await mk('Ancienne idée', todo);
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [archived] });
  for (const [i, label] of ['Quatrième', 'Cinquième', 'Sixième'].entries()) await api(page, 'board.createColumn', { projectId, viewKey: 'kanban', label, rank: `zzzz${i + 1}` });
  await page.reload();
  await page.getByRole('button', { name: /Impression/ }).first().click().catch(() => undefined);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-col')).toHaveCount(6);
  const events = await history(page, projectId);
  const items = JSON.stringify(await api(page, 'items.list', { projectId, includeDeleted: true }));

  // 1. Sans filtre : la fenêtre dit ce qui sera imprimé ; l'archivée n'y est pas.
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const first = join(out, 'tableau.pdf');
  await stubSave(app, first);
  let dialog = await openPrint(page);
  await expect(dialog.getByTestId('board-print-headline')).toHaveText('Seront imprimées : 4 cartes dans 6 colonnes.');
  await expect(dialog.getByTestId('board-print-promises')).toContainText('Les cartes masquées par le filtre ne sont pas imprimées.');
  await expect(dialog.getByTestId('board-print-promises')).toContainText('Les cartes archivées ne sont pas imprimées.');
  await expect(dialog.getByTestId('board-print-submit')).toBeFocused();
  await shot(page, 't9-imprimer-fenetre');
  await dialog.getByTestId('board-print-submit').click();
  await expect(dialog.getByTestId('board-print-done')).toContainText(`Le PDF est écrit : ${first}`);
  await expect(dialog.getByTestId('board-print-done')).toContainText('4 cartes dans 6 colonnes, 2 tableaux imprimés');
  expect(existsSync(first)).toBe(true);
  const all = await pdfText(first);
  for (const word of ['Impression', 'Colonnes 1 à 5', 'Colonne 6', 'À faire', 'En cours', 'Fait', 'Sixième', 'Rédiger le plan', 'Préparer la salle', 'Réserver le traiteur', 'Inviter les équipes']) expect(all.text, word).toContain(word);
  // Échéance en date lisible (l’extraction du texte de ce PDF perd les deux-points : le mot et la date suffisent).
  expect(all.text.replace(/\s+/g, ' ')).toMatch(/Échéance.{0,4}15 octobre 2031/);
  expect(all.text.replace(/\s+/g, ' ')).toMatch(/Échéance.{0,4}1er décembre 2031/);
  expect(all.text).not.toContain('Ancienne idée');
  expect(all.text).not.toMatch(/aujourd|demain/i);
  await dialog.getByTestId('board-print-close').click();
  await expect(dialog).toBeHidden();
  await expect(menu(page)).toBeFocused();

  // 2. Un filtre actif : les cartes masquées ne sont pas imprimées, la fenêtre le dit.
  await setFilter(page, 'Rédiger');
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  const filtered = join(out, 'filtre.pdf');
  await stubSave(app, filtered);
  dialog = await openPrint(page);
  await expect(dialog.getByTestId('board-print-headline')).toHaveText('Seront imprimées : 1 carte dans 6 colonnes.');
  await expect(dialog.getByTestId('board-print-hidden')).toHaveText('3 cartes sont masquées par le filtre : elles ne sont pas imprimées.');
  await dialog.getByTestId('board-print-submit').click();
  await expect(dialog.getByTestId('board-print-done')).toBeVisible();
  const f = await pdfText(filtered);
  expect(f.text).toContain('Rédiger le plan');
  for (const hidden of ['Préparer la salle', 'Réserver le traiteur', 'Inviter les équipes']) expect(f.text).not.toContain(hidden);
  await dialog.getByTestId('board-print-close').click();
  await setFilter(page, '');

  // 3. Une colonne repliée est imprimée (replier n'est pas filtrer).
  await page.getByTestId('kanban-col-menu').nth(1).click();
  await page.getByRole('menuitem', { name: 'Replier la colonne' }).click();
  const folded = join(out, 'replie.pdf');
  await stubSave(app, folded);
  dialog = await openPrint(page);
  await expect(dialog.getByTestId('board-print-headline')).toHaveText('Seront imprimées : 4 cartes dans 6 colonnes.');
  await dialog.getByTestId('board-print-submit').click();
  await expect(dialog.getByTestId('board-print-done')).toBeVisible();
  const r = await pdfText(folded);
  for (const word of ['Rédiger le plan', 'Réserver le traiteur', 'Inviter les équipes']) expect(r.text, word).toContain(word);
  await dialog.getByTestId('board-print-close').click();

  // 4. Un fichier existant choisi dans la fenêtre du système (qui demande déjà le remplacement) est remplacé et la phrase le dit ; le PDF reste valide.
  await stubSave(app, first);
  dialog = await openPrint(page);
  await dialog.getByTestId('board-print-submit').click();
  await expect(dialog.getByTestId('board-print-done')).toContainText('fichier existant remplacé');
  expect((await pdfText(first)).text).toContain('Rédiger le plan');
  await page.keyboard.press('Escape');
  // Rien n'a été écrit dans le projet : mêmes cartes, mêmes événements.
  expect(await history(page, projectId)).toBe(events);
  expect(JSON.stringify(await api(page, 'items.list', { projectId, includeDeleted: true }))).toBe(items);
  await app.close();
});

test('au clavier seul : ouvrir l’entrée, imprimer, fermer par Échap, le focus revient à « Menu du tableau »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await setupFree(s, 'Clavier', 2);
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const target = join(out, 'clavier.pdf');
  await stubSave(app, target);
  await menu(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Imprimer en colonnes…' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Imprimer en colonnes' });
  await expect(dialog.getByTestId('board-print-submit')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.getByTestId('board-print-done')).toBeVisible();
  expect((await pdfText(target)).text).toContain('Carte 1');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu(page)).toBeFocused();
  await app.close();
});

test('aucune carte affichée : la fenêtre dit « Aucune carte à imprimer. » et rien n’est écrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await setupFree(s, 'Vide', 0);
  const dialog = await openPrint(page);
  await expect(dialog.getByTestId('board-print-blocked')).toHaveText('Aucune carte à imprimer.');
  await expect(dialog.getByTestId('board-print-submit')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeFocused();
  await app.close();
});
