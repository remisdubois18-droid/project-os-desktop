/**
 * D-1296 — Ctrl + Z dans la liste, le calendrier et « Toutes les tâches » (UC-16), sur l'application assemblée : le dernier geste se défait
 * d'abord, même une fois son annonce partie ; dans un champ, la touche reste celle du champ ; ailleurs, elle ne défait plus rien.
 */
import { expect, test } from '@playwright/test';
import { sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays, toIsoDate } from '../../src/core/domain/dates';

type ItemLite = { id: string; ref: string; state: string; fields: Record<string, unknown>; title: string };

test('Ctrl + Z défait les derniers gestes de la liste, du calendrier et du Kanban commun', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Déménagement', 0, false, /Méthode simple/, 'action');
  const make = (title: string, fields: Record<string, string>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const get = (i: ItemLite) => api<ItemLite>(page, 'items.get', { id: i.id });
  const etat = (i: ItemLite) => expect.poll(async () => (await get(i)).state);
  const date = (i: ItemLite) => expect.poll(async () => (await get(i)).fields.echeance);
  // Deuxième semaine entière du mois affiché : toujours visible, quel que soit le jour de l'essai.
  const mois = toIsoDate(new Date()).slice(0, 7);
  const lundi = addDays(`${mois}-01`, ((8 - new Date(`${mois}-01T12:00:00Z`).getUTCDay()) % 7) + 7);
  const j = (n: number): string => addDays(lundi, n);
  const a = await make('Réserver le camion', { responsable: 'Camille', echeance: j(0) });
  const b = await make('Emballer les archives', { responsable: 'Camille', echeance: j(2) });
  const annonces = page.locator('.toast');
  const fermer = async () => {
    while ((await annonces.count()) > 0) await annonces.first().getByRole('button', { name: 'Fermer la notification' }).click();
  };
  const row = (i: ItemLite) => page.locator(`.view-list tr[data-item-ref="${i.ref}"]`);

  await test.step('liste : trois gestes, défaits du dernier au premier, annonces fermées', async () => {
    await ongletProjet(page, 'Actions', { exact: true });
    await row(a).getByRole('checkbox', { name: `Terminer ${a.ref}` }).click();
    await etat(a).toBe('terminee');
    await row(b).locator('[data-cell$=" echeance"]').click();
    await row(b).locator('input[type="date"]').fill(j(3));
    await page.keyboard.press('Enter');
    await date(b).toBe(j(3));
    await row(b).locator('[data-cell$=" state"]').click();
    await row(b).locator('select').selectOption({ label: 'En cours' });
    await etat(b).toBe('en_cours');
    await expect(annonces.first()).toBeVisible();
    await fermer();
    await page.keyboard.press('Control+z');
    await etat(b).toBe('a_faire');
    await expect(annonces.last()).toContainText(`C’est annulé : « Emballer les archives » (${b.ref}), En cours.`);
    // Deux touches de suite : chacune attend l'écriture d'avant.
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await date(b).toBe(j(2));
    await etat(a).toBe('a_faire');
    // Plus rien à défaire : la touche ne dit rien.
    await fermer();
    await page.keyboard.press('Control+z');
    await expect(annonces).toHaveCount(0);
  });

  await test.step('dans un champ, la touche défait la frappe, jamais le geste d’avant', async () => {
    await row(a).getByRole('checkbox', { name: `Terminer ${a.ref}` }).click();
    await etat(a).toBe('terminee');
    const chercher = page.locator('main input[type="search"], main input[type="text"]').first();
    await chercher.click();
    await page.keyboard.type('camion');
    await page.keyboard.press('Control+z');
    await expect(chercher).not.toHaveValue('camion');
    expect((await get(a)).state).toBe('terminee');
    await chercher.fill('');
    await page.keyboard.press('Escape');
  });

  await test.step('un geste changé depuis n’est pas écrasé ; un écran quitté oublie ses gestes', async () => {
    await fermer();
    await ongletProjet(page, 'Calendrier', { exact: true });
    await expect(page.locator('.calendar-chip').first()).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(annonces).toHaveCount(0);
    expect((await get(a)).state).toBe('terminee');
  });

  await test.step('calendrier : deux dates déplacées, défaites l’une après l’autre', async () => {
    const jour = (iso: string) => page.locator(`td[data-date="${iso}"]`);
    const pastille = (titre: string) => page.locator('.calendar-chip', { hasText: titre });
    const barre = page.getByTestId('calendar-move');
    await pastille('Réserver').dragTo(jour(j(1)));
    await date(a).toBe(j(1));
    await expect(barre.getByRole('button', { name: 'Annuler' })).toBeEnabled();
    await pastille('Emballer').dragTo(jour(j(4)));
    await date(b).toBe(j(4));
    await expect(barre.getByRole('button', { name: 'Annuler' })).toBeEnabled();
    await page.keyboard.press('Control+z');
    await date(b).toBe(j(2));
    await expect(barre.getByRole('status')).toContainText(`Changement annulé. C’était : ${b.ref} déplacé au`);
    await page.keyboard.press('Control+z');
    await date(a).toBe(j(0));
    await expect(barre.getByRole('status')).toContainText(`Changement annulé. C’était : ${a.ref} déplacé au`);
    // Le bouton et la touche partagent la même suite : un geste défait au bouton ne l'est pas deux fois.
    await pastille('Réserver').dragTo(jour(j(1)));
    await date(a).toBe(j(1));
    await pastille('Emballer').dragTo(jour(j(4)));
    await date(b).toBe(j(4));
    await barre.getByRole('button', { name: 'Annuler' }).click();
    await date(b).toBe(j(2));
    await page.keyboard.press('Control+z');
    await date(a).toBe(j(0));
  });

  await test.step('« Toutes les tâches » : le Kanban et le calendrier communs', async () => {
    await rubrique(page, 'Toutes les tâches');
    const main = page.locator('main');
    const colonne = (nom: string) => main.getByRole('region', { name: `Colonne ${nom}`, exact: true });
    const carte = main.locator('.kanban-card', { hasText: 'Emballer' });
    await carte.dragTo(colonne('En cours'));
    await etat(b).toBe('en_cours');
    await expect(annonces.last()).toBeVisible();
    await fermer();
    await page.keyboard.press('Control+z');
    await etat(b).toBe('a_faire');
    await expect(colonne('À faire').locator('.kanban-card', { hasText: 'Emballer' })).toBeVisible();

    await main.getByRole('radio', { name: 'Calendrier' }).check();
    await main.locator('.calendar-chip', { hasText: 'Réserver' }).dragTo(main.locator(`td[data-date="${j(3)}"]`));
    await date(a).toBe(j(3));
    await expect(main.getByTestId('calendar-move').getByRole('button', { name: 'Annuler' })).toBeEnabled();
    await page.keyboard.press('Control+z');
    await date(a).toBe(j(0));
  });

  await app.close();
});
