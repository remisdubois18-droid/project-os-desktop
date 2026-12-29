/** Une carte datée d'un tableau libre dans « Ma journée » : en retard, cochée d'un clic puis rendue, ajoutée d'une phrase ; l'encart « Cartes » et la page Projets suivent. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, optionsCreation, sandbox } from './app';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const day = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('tableau libre : la carte se retrouve dans « Ma journée », se termine de là, et les autres écrans disent la même chose', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Mon espace'));
  await page.getByLabel('Votre nom').fill('Nadia Exemple');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  const later = page.getByRole('button', { name: 'Plus tard' });
  if (await later.count()) await later.first().click();

  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Fête', methodKey: 'builtin.board' })).id;
  const card = (title: string, due: number) => appelPont<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: { responsable: 'Nadia Exemple', echeance: day(due) } });
  const late = await card('Réserver la salle', -3);
  const shelved = await card('Louer un car', -5);
  await appelPont(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [shelved.id] });

  await partie(page, 'Ma journée');
  const today = page.locator('[data-cockpit="my-work-today"]');
  const line = today.locator(`[data-item-ref="${late.ref}"]`);
  await expect(line).toContainText('Réserver la salle');
  await expect(today).not.toContainText('Louer un car');
  await expect(page.locator('[data-cockpit="my-work-projects"]')).not.toContainText('en retard');

  // La case est celle du tableau ; « Annuler » la rend.
  const done = async () => (await appelPont<{ done: { itemId: string }[] }>(page, 'board.getDone', { projectId })).done.map((d) => d.itemId);
  await line.getByRole('checkbox', { name: new RegExp(`^Terminer .*${late.ref}$`) }).click();
  await expect(line).toHaveCount(0);
  expect(await done()).toEqual([late.id]);
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(line).toBeVisible();
  expect(await done()).toEqual([]);

  // Une phrase garde l'échéance.
  const quick = page.getByTestId('day-plan').getByLabel('Ajouter une tâche');
  await quick.fill('Appeler le traiteur demain #Fête');
  await quick.press('Enter');
  await expect(page.getByText(/ajouté dans «\sFête\s»/)).toBeVisible();
  const made = await appelPont<{ id: string; title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId });
  expect(made.find((i) => i.title === 'Appeler le traiteur')?.fields).toMatchObject({ echeance: day(1), responsable: 'Nadia Exemple' });

  // Page Projets, puis tableau de bord : ni « 0 terminé », ni carte cochée ou archivée.
  await appelPont(page, 'board.setDone', { itemId: late.id, done: true });
  await rubrique(page, 'Projets');
  await expect(page.locator('.project-card', { hasText: 'Fête' }).locator('.project-card-counts')).toHaveText('3 éléments');
  await ouvrirProjet(page, 'Fête');
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  const cards = page.locator('[data-cockpit="vue-1-kanban"]');
  await expect(cards.locator('.cockpit-entry')).toHaveCount(1);
  await expect(cards).toContainText('Appeler le traiteur');
  await expect(cards.locator('.cockpit-count')).toHaveText('1');
  await app.close();
});
