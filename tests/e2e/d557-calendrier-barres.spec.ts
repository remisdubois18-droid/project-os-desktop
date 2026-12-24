/** Calendrier (D-557, UC-16) dans la vraie application : barres sur plusieurs jours, férié, absence, ajout dans une case et « Annuler », liste. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

interface Item { id: string; ref: string; title: string; fields: Record<string, unknown> }

test('calendrier : barre du début à l’échéance, férié et absence visibles, ajout dans une case, liste', async () => {
  test.setTimeout(120_000);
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
  const mois = await page.evaluate(`new Date().toISOString().slice(0, 7)`) as string;
  const j = (n: number) => `${mois}-${String(n).padStart(2, '0')}`;
  // Une semaine entière du mois affiché : du premier lundi au vendredi.
  const lundi = 1 + ((8 - new Date(`${j(1)}T12:00:00Z`).getUTCDay()) % 7);
  const tache = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title: 'Dessiner les maquettes', fields: { responsable: 'Camille Martin', debut: j(lundi), echeance: j(lundi + 3) } });
  await appelPont(page, 'workcal.setPerson', { account: null, name: 'Camille Martin', rhythms: [], off: [{ from: j(lundi + 1), to: j(lundi + 1), part: 'day' }], worked: [] });
  await appelPont(page, 'workcal.setTeam', { rhythm: null, rhythms: [], closed: [{ from: j(lundi + 4), to: j(lundi + 4), part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });

  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Calendrier', { exact: true });
  const jour = (n: number) => page.locator(`td[data-date="${j(n)}"]`);

  await test.step('la barre va du début à la veille, la pastille est à l’échéance', async () => {
    for (const n of [lundi, lundi + 1, lundi + 2]) await expect(jour(n).locator('.calendar-tail')).toHaveCount(1);
    await expect(jour(lundi).locator('.calendar-tail')).toHaveText('Dessiner les maquettes');
    await expect(jour(lundi + 3).locator('.calendar-chip')).toContainText('Dessiner les maquettes');
    await expect(jour(lundi + 4).locator('.calendar-tail, .calendar-chip')).toHaveCount(0);
  });
  await test.step('le jour fermé est grisé, l’absence est dite', async () => {
    await expect(jour(lundi + 4)).toHaveClass(/is-off/);
    await expect(jour(lundi + 1).getByTestId('calendar-absent')).toContainText('Camille Martin ne travaille pas');
    await expect(jour(lundi + 2).getByTestId('calendar-absent')).toHaveCount(0);
    await lisibleClairEtSombre(page, 'calendrier');
  });
  await test.step('ajouter dans une case, puis annuler', async () => {
    await jour(lundi + 7).hover();
    await jour(lundi + 7).getByRole('button', { name: /^Ajouter le/ }).click();
    await page.keyboard.type('Relire les textes');
    await page.keyboard.press('Enter');
    await expect(jour(lundi + 7).locator('.calendar-chip')).toContainText('Relire les textes');
    const cree = (await appelPont<Item[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Relire les textes')!;
    expect(cree.fields.echeance).toBe(j(lundi + 7));
    await page.getByTestId('calendar-move').getByRole('button', { name: 'Annuler' }).click();
    await expect(jour(lundi + 7).locator('.calendar-chip')).toHaveCount(0);
  });
  await test.step('la liste du mois ouvre la fiche', async () => {
    await page.getByRole('button', { name: 'Liste', exact: true }).click();
    const liste = page.getByTestId('calendar-list');
    await expect(liste.locator('[data-item-ref]')).toHaveCount(1);
    await lisibleClairEtSombre(page, 'liste du mois');
    await liste.locator(`[data-item-ref="${tache.ref}"] button`).click();
    await expect(page.getByRole('dialog')).toContainText('Dessiner les maquettes');
  });
  await app.close();
});
