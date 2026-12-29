/**
 * Tableau du planning et dates imposées (D-555, UC-16) dans la vraie application : lire et changer une ligne à côté des barres, ajouter, annuler,
 * défilement commun, largeur au clavier ; imposer une date depuis la fiche, recalculer, « Pourquoi cette date ? ».
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

interface Item { id: string; ref: string; fields: Record<string, unknown>; percentComplete?: number; constraintType?: string; deadline?: string }

test('planning : tableau modifiable à côté des barres, date imposée puis recalculée', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'builtin.simple', fields: {} })).id;
  const creer = (title: string, debut: string, echeance: string) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } });
  // Lundi 5 au vendredi 9 mars 2029, puis lundi 12 et mardi 13 ; 25 autres tâches pour défiler.
  const a = await creer('Dessiner', '2029-03-05', '2029-03-09');
  const b = await creer('Développer', '2029-03-12', '2029-03-13');
  for (let i = 1; i <= 25; i++) await creer(`Tâche ${i}`, '2029-03-05', '2029-03-06');
  await appelPont(page, 'links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on' });
  const lire = (id: string) => appelPont<Item>(page, 'items.get', { id });

  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByTestId('planning-switch').getByText('Gantt', { exact: true }).click();
  const tableau = page.getByTestId('plan-table');
  await expect(tableau.getByRole('button', { name: /^Dessiner/ })).toBeVisible();

  await test.step('chaque ligne est à la hauteur de sa barre, et défile avec elle', async () => {
    const ecart = () =>
      page.evaluate(`(() => {
        const ligne = document.querySelector('.plan-table [data-plan-row="${b.id}"]').getBoundingClientRect();
        const barre = [...document.querySelectorAll('.pos-gantt .wx-bar')].find((e) => e.textContent.includes('Développer')).getBoundingClientRect();
        return Math.abs(ligne.top + ligne.height / 2 - (barre.top + barre.height / 2));
      })()`) as Promise<number>;
    expect(await ecart()).toBeLessThan(4);
    await tableau.hover();
    await page.mouse.wheel(0, 30);
    await expect.poll(() => page.evaluate(`document.querySelector('.pos-gantt .wx-gantt').scrollTop`)).toBe(30);
    expect(await ecart()).toBeLessThan(4);
    await page.mouse.wheel(0, 2000);
    await expect(tableau.getByRole('button', { name: /^Tâche 25/ })).toBeVisible();
    await page.mouse.wheel(0, -2000);
    await expect(tableau.getByRole('button', { name: /^Dessiner/ })).toBeVisible();
  });

  await test.step('lisible en clair et en sombre', () => lisibleClairEtSombre(page, 'planning et son tableau'));

  await test.step('changer la fin repousse la suivante ; un seul « Annuler »', async () => {
    await tableau.getByRole('button', { name: new RegExp(`^Fin de ${a.ref}\\s:`) }).click();
    await tableau.getByLabel(`Fin de ${a.ref}`, { exact: true }).fill('2029-03-13');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await lire(b.id)).fields.debut).toBe('2029-03-14');
    await page.getByTestId('gantt-undo').click();
    await expect.poll(async () => [(await lire(a.id)).fields.echeance, (await lire(b.id)).fields.debut]).toEqual(['2029-03-09', '2029-03-12']);
  });

  await test.step('élargir au clavier : la durée et l’avancement apparaissent et se changent', async () => {
    await page.getByRole('separator', { name: 'Largeur du tableau du planning' }).focus();
    await page.keyboard.press('End');
    await expect(page.locator('.pos-gantt .wx-bar').first()).toBeVisible();
    await tableau.getByRole('button', { name: new RegExp(`^Durée de ${a.ref}\\s: 5 j`) }).click();
    await page.keyboard.type('3');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await lire(a.id)).fields.echeance).toBe('2029-03-07');
    await tableau.getByRole('button', { name: new RegExp(`^Durée de ${a.ref}\\s: 3 j`) }).click();
    await page.keyboard.type('9');
    await page.keyboard.press('Escape');
    await expect(tableau.getByRole('button', { name: new RegExp(`^Durée de ${a.ref}\\s: 3 j`) })).toBeFocused();
    await tableau.getByRole('button', { name: `Choisir le responsable de ${a.ref}`, exact: true }).click();
    await page.getByRole('menuitem', { name: 'Moi (Camille Martin)' }).click();
    await expect.poll(async () => (await lire(a.id)).fields.responsable).toBe('Camille Martin');
  });

  await test.step('ajouter une tâche au pied du planning, puis annuler', async () => {
    const ajout = page.getByTestId('plan-add');
    await ajout.fill('Mettre en ligne');
    await ajout.press('Enter');
    await expect(page.getByTestId('gantt-announce')).toContainText('« Mettre en ligne » ajouté au planning');
    await expect(ajout).toHaveValue('');
    await page.getByTestId('gantt-undo').click();
    await expect(page.getByTestId('gantt-announce')).toContainText('annulé');
    const reste = await appelPont<{ title: string }[]>(page, 'items.list', { projectId });
    expect(reste.some((i) => i.title === 'Mettre en ligne')).toBe(false);
  });

  await test.step('fiche : imposer une date et une date limite, recalculer, comprendre', async () => {
    await tableau.getByRole('button', { name: /^Développer/ }).click();
    const cadre = page.getByTestId('item-scheduling');
    await cadre.getByTestId('item-scheduling-open').click();
    await cadre.getByLabel('Contrainte').selectOption('snet');
    await cadre.getByTestId('item-scheduling-save').click();
    await expect(cadre.getByRole('alert')).toHaveText('Cette contrainte demande une date.');
    await cadre.getByLabel('Date de la contrainte').fill('2029-03-20');
    await cadre.getByLabel('Date limite').fill('2029-03-20');
    await cadre.getByTestId('item-scheduling-save').click();
    await expect(cadre.getByTestId('item-scheduling-value')).toHaveText('Ne pas commencer avant le 20/03/2029. Date limite : 20/03/2029.');
    await cadre.getByTestId('item-scheduling-why').click();
    await expect(cadre.getByTestId('item-scheduling-reasons')).toContainText('la tâche est placée trop tôt');
    await page.keyboard.press('Escape');
    await page.getByTestId('gantt-recalc-open').click();
    await page.getByTestId('gantt-recalc').getByRole('button', { name: 'Appliquer' }).click();
    await expect.poll(async () => { const i = await lire(b.id); return [i.fields.debut, i.fields.echeance]; }).toEqual(['2029-03-20', '2029-03-21']);
    // Deux jours à partir du 20 : la fin dépasse la date limite, dite dans le tableau et par la flèche rouge.
    await expect(tableau.locator(`[data-plan-row="${b.id}"]`)).toContainText('Date limite dépassée');
    await expect(page.locator('.pos-gantt-limit.is-missed')).toHaveCount(1);
  });
  await test.step('devenue parente : sa contrainte est dite sans effet, et se retire', async () => {
    await appelPont(page, 'items.create', { projectId, typeKey: 'action', parentId: b.id, title: 'Sous-tâche', fields: { debut: '2029-03-05', echeance: '2029-03-06' } });
    await tableau.getByRole('button', { name: /^Développer/ }).first().click();
    const cadre = page.getByTestId('item-scheduling');
    await cadre.getByRole('button', { name: 'Retirer la contrainte' }).click();
    await expect(cadre.getByTestId('item-scheduling-value')).toHaveText('Date limite : 20/03/2029.');
  });
  await app.close();
});
