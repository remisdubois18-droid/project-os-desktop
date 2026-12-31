/**
 * Planning, suite de la 0.10.12 (UC-16, UC-18, UC-21), sur l'application assemblée :
 * - D-1368 : durées en demi-journées, dans le tableau, sur la barre, dans la fiche, avec la suivante repoussée et un seul « Annuler » ;
 * - D-1366 : un geste qui déplace plus de 200 tâches se confirme, s'écrit en une fois et s'annule ;
 * - D-1367 : jours de travail propres à un projet.
 * Dates fixes, comptées à la main : octobre 2031, à partir du lundi 13, sans jour férié.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

interface Item {
  id: string;
  ref: string;
  fields: Record<string, unknown>;
  startHalf?: true;
  endHalf?: true;
}

async function ouvrir(nom: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
  return { app, page, projectId };
}
const creer = (page: Page, projectId: string, title: string, debut: string, echeance: string) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } });
const place = async (page: Page, id: string) => {
  const i = await appelPont<Item>(page, 'items.get', { id });
  return `${String(i.fields.debut)}${i.startHalf ? ' après-midi' : ''} au ${String(i.fields.echeance)}${i.endHalf ? ' midi' : ''}`;
};
async function gantt(page: Page) {
  await ouvrirProjet(page, 'Déménagement');
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByTestId('planning-switch').getByText('Gantt', { exact: true }).click();
  await expect(page.getByTestId('plan-table')).toBeVisible();
  await page.getByRole('separator', { name: 'Largeur du tableau du planning' }).focus();
  await page.keyboard.press('End');
  return page.getByTestId('plan-table');
}
const duree = (ref: string, dit: string) => new RegExp(`^Durée de ${ref}\\s: ${dit}`);

test('demi-journées : durée tapée, suivante repoussée, fiche, recalcul et « Annuler »', async () => {
  test.setTimeout(180_000);
  const { app, page, projectId } = await ouvrir('Demi');
  const trier = await creer(page, projectId, 'Trier les archives', '2031-10-13', '2031-10-14');
  const charger = await creer(page, projectId, 'Charger le camion', '2031-10-15', '2031-10-16');
  await creer(page, projectId, 'Nettoyer les locaux', '2031-10-20', '2031-10-22');
  await appelPont(page, 'links.create', { projectId, fromId: charger.id, toId: trier.id, kind: 'depends_on' });
  const tableau = await gantt(page);

  await test.step('« 2,5 » : la fin tombe à midi, et la suivante commence l’après-midi', async () => {
    await tableau.getByRole('button', { name: duree(trier.ref, '2 j') }).click();
    await page.keyboard.type('2,5');
    await page.keyboard.press('Enter');
    await expect(tableau.getByRole('button', { name: duree(trier.ref, '2,5 j') })).toBeVisible();
    await expect.poll(() => place(page, trier.id)).toBe('2031-10-13 au 2031-10-15 midi');
    expect(await place(page, charger.id)).toBe('2031-10-15 après-midi au 2031-10-17 midi');
    await shot(page, 'd1368-demi-journees-gantt');
  });
  await test.step('un seul « Annuler » remet dates et demi-journées', async () => {
    await page.getByTestId('gantt-undo').click();
    await expect.poll(async () => [await place(page, trier.id), await place(page, charger.id)]).toEqual(['2031-10-13 au 2031-10-14', '2031-10-15 au 2031-10-16']);
  });
  await test.step('des heures : quatre heures font une demi-journée ; une durée refusée se dit', async () => {
    await tableau.getByRole('button', { name: duree(trier.ref, '2 j') }).click();
    await page.keyboard.type('4 h');
    await page.keyboard.press('Enter');
    await expect.poll(() => place(page, trier.id)).toBe('2031-10-13 au 2031-10-13 midi');
    await tableau.getByRole('button', { name: duree(trier.ref, '0,5 j') }).click();
    await page.keyboard.type('bientôt');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('gantt-view')).toContainText('La durée se compte en jours de travail, de 0,5 à 2000');
    await page.keyboard.press('Escape');
  });
  await test.step('la fiche pose les cases, et le recalcul range la suivante', async () => {
    await tableau.getByRole('button', { name: /^Charger le camion/ }).click();
    const cadre = page.getByTestId('item-scheduling');
    await cadre.getByTestId('item-scheduling-open').click();
    await cadre.getByLabel('Finit à midi').check();
    await shot(page, 'd1368-demi-journees-fiche');
    await cadre.getByTestId('item-scheduling-save').click();
    await expect(cadre.getByTestId('item-scheduling-value')).toHaveText('Finit à midi.');
    expect(await place(page, charger.id)).toBe('2031-10-15 au 2031-10-16 midi');
    await page.keyboard.press('Escape');
    await expect(tableau.getByRole('button', { name: duree(charger.ref, '1,5 j') })).toBeVisible();
    // Changer de thème redessine le diagramme : la mesure attend ses barres.
    for (const theme of ['light', 'dark']) {
      await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
      await expect.poll(async () => decrire(graves((await mesurerAccessibilite(page)).violations)), { message: theme }).toBe('');
    }
  });
  await app.close();
});

test('un geste qui déplace plus de 200 tâches : il se confirme, s’écrit en une fois et s’annule', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrir('Grand');
  const first = await creer(page, projectId, 'Trier', '2031-10-13', '2031-10-14');
  const last = await page.evaluate(
    async ([id, to]) => {
      const bridge = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ data: { id: string } }> } }).projectOs;
      let made = '';
      for (let i = 0; i < 205; i += 1) {
        made = (await bridge.invoke('items.create', { projectId: id, typeKey: 'action', title: `Carton ${i}`, fields: { debut: '2031-10-15', echeance: '2031-10-16' } })).data.id;
        await bridge.invoke('links.create', { projectId: id, fromId: made, toId: to, kind: 'depends_on' });
      }
      return made;
    },
    [projectId, first.id] as const,
  );
  const tableau = await gantt(page);
  const allonger = async () => {
    await tableau.getByRole('button', { name: duree(first.ref, '2 j') }).click();
    await page.keyboard.type('3');
    await page.keyboard.press('Enter');
  };
  const question = page.getByRole('dialog', { name: 'Déplacer 206 tâches ?' }).or(page.getByRole('alertdialog', { name: 'Déplacer 206 tâches ?' }));
  await allonger();
  await expect(question).toContainText('« Annuler » remet toutes les dates');
  await shot(page, 'd1366-grand-deplacement');
  await question.getByRole('button', { name: 'Ne rien changer' }).click();
  await expect(page.getByTestId('gantt-announce')).toContainText('Rien n’a changé.');
  expect([await place(page, first.id), await place(page, last)]).toEqual(['2031-10-13 au 2031-10-14', '2031-10-15 au 2031-10-16']);
  await allonger();
  await question.getByRole('button', { name: 'Déplacer les 206 tâches' }).click();
  await expect.poll(() => place(page, last), { timeout: 30_000 }).toBe('2031-10-16 au 2031-10-17');
  expect(await place(page, first.id)).toBe('2031-10-13 au 2031-10-15');
  await page.getByTestId('gantt-undo').click();
  await expect.poll(async () => [await place(page, first.id), await place(page, last)], { timeout: 30_000 }).toEqual(['2031-10-13 au 2031-10-14', '2031-10-15 au 2031-10-16']);
  // La tâche change pendant la question : l'ancien geste n'écrase rien et ne déplace personne.
  await allonger();
  await expect(question).toBeVisible();
  const { rev } = await appelPont<{ rev: number }>(page, 'items.get', { id: first.id });
  await appelPont(page, 'items.update', { id: first.id, rev, fields: { echeance: '2031-10-20' } });
  await question.getByRole('button', { name: 'Déplacer les 206 tâches' }).click();
  await expect(page.getByTestId('gantt-announce')).toContainText(/changé/);
  expect([await place(page, first.id), await place(page, last)]).toEqual(['2031-10-13 au 2031-10-20', '2031-10-15 au 2031-10-16']);
  await app.close();
});

test('jours de travail du projet : sa semaine compte dans ses durées, et il peut suivre l’équipe de nouveau', async () => {
  test.setTimeout(120_000);
  const { app, page, projectId } = await ouvrir('Jours');
  const trier = await creer(page, projectId, 'Trier', '2031-10-13', '2031-10-20');
  const tableau = await gantt(page);
  await expect(tableau.getByRole('button', { name: duree(trier.ref, '6 j') })).toBeVisible();
  const regler = async () => {
    await page.getByTestId('gantt-more').click();
    await page.getByTestId('gantt-project-days').click();
    return page.getByRole('dialog', { name: 'Jours de travail du projet' });
  };
  let fenetre = await regler();
  await fenetre.getByLabel('A sa propre semaine').check();
  await fenetre.getByLabel(/samedi/i).first().selectOption({ index: 1 });
  await shot(page, 'd1367-jours-du-projet');
  await fenetre.getByTestId('project-days-save').click();
  await expect(fenetre).toHaveCount(0);
  await expect(tableau.getByRole('button', { name: duree(trier.ref, '7 j') })).toBeVisible();
  await shot(page, 'd1367-planning-du-projet');
  fenetre = await regler();
  await fenetre.getByRole('button', { name: 'Suivre de nouveau l’équipe' }).click();
  await expect(tableau.getByRole('button', { name: duree(trier.ref, '6 j') })).toBeVisible();
  // L'avis des jours perdus commence sous les boutons du haut, jamais derrière (PN-08).
  const avis = page.getByTestId('workdays-lost').locator('.banner');
  await expect(avis).toContainText('1 tâche perd');
  await shot(page, 'd1367-jours-perdus');
  const [boutons, cadre] = [await page.locator('.gantt-switch-col').boundingBox(), await avis.boundingBox()];
  expect(cadre!.y).toBeGreaterThanOrEqual(boutons!.y + boutons!.height);
  await app.close();
});
