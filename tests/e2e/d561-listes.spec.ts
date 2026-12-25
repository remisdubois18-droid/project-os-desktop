/**
 * D-560, D-561 — la liste et la fiche sur le produit construit (UC-16) : terminer d'une case, modifier une information sur place, choisir
 * plusieurs lignes et décaler leurs échéances, annuler, regrouper, ajouter dans un groupe, garder une vue ; dépendances et sous-tâches.
 */
import { expect, test } from '@playwright/test';
import { isoToday, sandbox, shot } from './app';
import { fermerFiche } from './helpers/fiche';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays } from '../../src/core/domain/dates';

type ItemLite = { id: string; ref: string; title: string; state: string; fields: Record<string, unknown>; parentId?: string };

test('liste : terminer, modifier sur place, gestes groupés, groupes, vue gardée ; fiche : dépendances et sous-tâches', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Déménagement', 0, false, /Méthode simple/, 'action');
  const today = isoToday();
  const make = (title: string, fields: Record<string, string>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const a = await make('Réserver le camion', { responsable: 'Camille', echeance: addDays(today, 2) });
  const b = await make('Emballer les archives', { echeance: addDays(today, 5) });
  const c = await make('Prévenir les services', { responsable: 'Camille' });
  const get = (i: ItemLite) => api<ItemLite>(page, 'items.get', { id: i.id });
  await ongletProjet(page, 'Actions', { exact: true });
  const row = (i: ItemLite) => page.locator(`.view-list tr[data-item-ref="${i.ref}"]`);

  // Terminer d'une case, puis annuler.
  await row(a).getByRole('checkbox', { name: `Terminer ${a.ref}` }).click();
  await expect.poll(async () => (await get(a)).state).toBe('terminee');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect.poll(async () => (await get(a)).state).toBe('a_faire');

  // Modifier l'échéance dans sa case, au clavier : flèches depuis le titre, Entrée, saisie, Entrée.
  await row(b).locator('[data-cell$=" echeance"]').click();
  await row(b).locator('input[type="date"]').fill(addDays(today, 6));
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await get(b)).fields.echeance).toBe(addDays(today, 6));
  await expect(row(b).locator('[data-cell$=" echeance"]')).toBeFocused();
  await row(c).getByRole('button', { name: 'Prévenir les services' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(row(c).locator('.list-cell:focus')).toHaveCount(1);
  // Échap laisse la valeur d'avant.
  await row(b).locator('[data-cell$=" echeance"]').click();
  await row(b).locator('input[type="date"]').fill(addDays(today, 20));
  await page.keyboard.press('Escape');
  await expect(row(b).locator('input[type="date"]')).toHaveCount(0);
  expect((await get(b)).fields.echeance).toBe(addDays(today, 6));
  // Une date à moitié tapée n'efface pas celle qui est enregistrée.
  await row(b).locator('[data-cell$=" echeance"]').click();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Enter');
  await expect(row(b).getByRole('alert')).toContainText('Valeur incomplète');
  await page.keyboard.press('Escape');
  expect((await get(b)).fields.echeance).toBe(addDays(today, 6));
  // Au clavier, parcourir les statuts n'enregistre rien avant Entrée.
  await row(b).locator('[data-cell$=" state"]').click();
  await page.keyboard.press('ArrowDown');
  await expect(row(b).locator('select')).toBeFocused();
  await page.keyboard.press('Escape');
  expect((await get(b)).state).toBe('a_faire');
  // Passer d'une case à l'autre enregistre la première et laisse la seconde ouverte.
  await row(b).locator('[data-cell$=" echeance"]').click();
  await row(b).locator('input[type="date"]').fill(addDays(today, 5));
  await row(c).locator('[data-cell$=" echeance"]').click();
  await expect.poll(async () => (await get(b)).fields.echeance).toBe(addDays(today, 5));
  await expect(row(c).locator('input[type="date"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await row(b).locator('[data-cell$=" echeance"]').click();
  await row(b).locator('input[type="date"]').fill(addDays(today, 6));
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await get(b)).fields.echeance).toBe(addDays(today, 6));
  // Statut choisi dans sa case.
  await row(c).locator('[data-cell$=" state"]').click();
  await row(c).locator('select').selectOption({ label: 'En cours' });
  await expect.poll(async () => (await get(c)).state).toBe('en_cours');

  // Choisir les trois lignes, décaler les échéances de deux jours : celle sans échéance est dite.
  await page.getByRole('checkbox', { name: 'Choisir toutes les lignes' }).check({ force: true });
  const bar = page.getByTestId('list-bulk');
  await expect(bar).toContainText('3 lignes choisies');
  await shot(page, 'd561-lignes-choisies');
  await bar.getByRole('button', { name: 'Changer l’échéance…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Décaler' }).check();
  await dialog.getByLabel('Nombre de jours').fill('2');
  await dialog.getByRole('button', { name: 'Appliquer' }).click();
  await expect.poll(async () => [(await get(a)).fields.echeance, (await get(b)).fields.echeance]).toEqual([addDays(today, 4), addDays(today, 8)]);
  await expect(page.getByText(`1 élément laissé de côté : ${c.ref} (n’a pas d’échéance).`)).toBeVisible();
  await bar.getByRole('button', { name: 'Ne plus choisir' }).click();
  await expect(bar).toHaveCount(0);

  // Regrouper par responsable, ajouter dans le groupe, garder la vue ; elle est encore là après être passé ailleurs.
  await page.getByRole('button', { name: 'Affichage…' }).click();
  await dialog.getByLabel('Regrouper par').selectOption({ label: 'Responsable' });
  await dialog.getByLabel('Enregistrer cette vue sous le nom').fill('Par personne');
  await dialog.getByRole('button', { name: 'Enregistrer la vue' }).click();
  await expect(dialog.getByRole('list', { name: 'Vues enregistrées' })).toContainText('Par personne');
  await shot(page, 'd561-affichage');
  // Un nom déjà pris se voit avant d'enregistrer ; un remplacement et une suppression s'annulent.
  const savedViews = async () => (await api<{ entries: { scope: string; data: { lists?: Record<string, { saved: { name: string; display: { groupBy: string } }[] }> } }[] }>(page, 'ui.getPreferences', undefined)).entries.filter((e) => e.scope === `lists:${projectId}`).flatMap((e) => Object.values(e.data.lists ?? {})).flatMap((l) => l.saved.map((v) => `${v.name} : ${v.display.groupBy}`));
  const byPerson = 'Par personne : field:responsable';
  await expect.poll(savedViews).toEqual([byPerson]);
  await dialog.getByLabel('Regrouper par').selectOption({ label: 'Aucun' });
  await dialog.getByLabel('Enregistrer cette vue sous le nom').fill('par personne');
  await expect(dialog.locator('#list-save-name-hint')).toHaveText('Une vue « Par personne » existe déjà : elle sera remplacée.');
  await expect(dialog.getByRole('button', { name: 'Enregistrer la vue' })).toHaveCount(0);
  await shot(page, 'd561-nom-deja-pris');
  await dialog.getByRole('button', { name: 'Remplacer la vue' }).click();
  const replaced = page.locator('.toast', { hasText: 'Vue « Par personne » remplacée' });
  await expect(replaced).toBeVisible();
  await expect.poll(savedViews).toEqual(['Par personne : none']);
  // Une autre vue enregistrée entre-temps reste là après « Annuler ».
  await dialog.getByLabel('Enregistrer cette vue sous le nom').fill('Simple');
  await dialog.getByRole('button', { name: 'Enregistrer la vue' }).click();
  await expect.poll(savedViews).toEqual(['Par personne : none', 'Simple : none']);
  await shot(page, 'd561-vue-remplacee', { hideNotifications: false });
  await replaced.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(savedViews).toEqual([byPerson, 'Simple : none']);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Supprimer la vue Par personne' }).click();
  const removed = page.locator('.toast', { hasText: 'Vue « Par personne » supprimée' });
  await expect(removed).toBeVisible();
  await expect.poll(savedViews).toEqual(['Simple : none']);
  await expect(dialog.getByRole('list', { name: 'Vues enregistrées' })).not.toContainText('Par personne');
  await expect(dialog.getByLabel('Enregistrer cette vue sous le nom')).toBeFocused();
  await shot(page, 'd561-vue-supprimee', { hideNotifications: false });
  await removed.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(savedViews).toEqual([byPerson, 'Simple : none']);
  // La vue remise s'ouvre d'un clic, avec son regroupement.
  await dialog.getByRole('list', { name: 'Vues enregistrées' }).getByRole('button', { name: 'Par personne', exact: true }).click();
  await expect(dialog.getByLabel('Regrouper par')).toHaveValue('field:responsable');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Ajouter dans Camille' }).click();
  await page.locator('#list-add-title').fill('Rendre les clés');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await api<ItemLite[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Rendre les clés')?.fields.responsable).toBe('Camille');
  await page.keyboard.press('Escape');
  await shot(page, 'd561-groupes');
  await ongletProjet(page, 'Tableau de bord');
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('.list-group')).toHaveCount(2);

  // Fiche : une dépendance et deux sous-tâches collées ; on en termine une sans quitter la fiche.
  await row(b).getByRole('button', { name: 'Emballer les archives' }).click();
  const links = dialog.getByTestId('item-links');
  await links.getByRole('combobox').last().fill('camion');
  await links.getByRole('option', { name: /Réserver le camion/ }).click();
  await expect(links).toContainText('Réserver le camion');
  const wbs = dialog.getByTestId('wbs-section');
  await wbs.getByTestId('wbs-add-title').fill('Acheter des cartons');
  await wbs.getByTestId('wbs-add').click();
  const child = wbs.locator('.task-line').filter({ hasText: 'Acheter des cartons' });
  await child.getByRole('checkbox').click();
  await expect(wbs.getByTestId('wbs-progress')).toContainText('1 sur 1');
  await links.scrollIntoViewIfNeeded();
  await shot(page, 'd560-fiche');
  await fermerFiche(dialog);
  await app.close();
});
