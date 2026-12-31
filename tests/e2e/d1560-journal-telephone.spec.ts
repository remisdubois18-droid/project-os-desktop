/**
 * D-1560 et D-1561 (UC-16) sur le produit construit : la page « Journal de chantier » est écrite par l'application, ouverte à la taille d'un
 * téléphone sans réseau ni Project OS, remplie avec une photo, fermée puis rouverte, et ses journées reviennent dans le projet, où elles
 * complètent ce qui y est déjà. Un vrai téléphone n'est pas essayé ici.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Item } from '../../src/core/contracts/entities';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { fileLinks } from '../../src/core/domain/link-fields';
import { travaux_1_3_0 } from '../../src/core/methods/library/travaux-1.3.0';
import { siteDayTitle } from '../../src/core/sitelog';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { repondre, telephone, tientEtSeLit } from './helpers/telephone';

test('remplir le journal sur un téléphone, puis le reprendre sans rien doubler', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const [feuille, notes, photo] = ['journal.html', 'notes.posjournal', 'photo.png'].map((f) => join(dir, f)) as [string, string, string];
  writeFileSync(photo, makePng(2400, 1200));
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    const today = isoToday();
    const yesterday = addDays(today, -1);
    await appelPont(page, 'methods.importDefinition', { definition: { ...travaux_1_3_0, key: 'test.travaux' } });
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénover la salle', methodKey: 'test.travaux', fields: {} });
    // Hier est déjà noté sur l'ordinateur : le téléphone le complétera.
    await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'journee_chantier', title: siteDayTitle(yesterday), fields: { jour: yesterday, meteo_matin: 'nuages', effectifs: 'Maçonnerie : 3\nÉlectricité : 1', travaux: 'Coffrage' } });
    const journees = () => appelPont<Item[]>(page, 'items.list', { projectId, typeKeys: ['journee_chantier'] });
    const dialog = page.getByRole('dialog');
    await page.reload();
    await ouvrirProjet(page, 'Rénover la salle');
    await ongletProjet(page, 'Journal de chantier', { exact: true });

    await test.step('la page s’enregistre', async () => {
      await page.getByRole('button', { name: 'Noter avec un téléphone…' }).click();
      await dialog.getByText('Comment l’ouvrir sur le téléphone').click();
      await shot(page, 'd1560-01-preparer');
      await lisibleClairEtSombre(page, 'Noter le journal avec un téléphone');
      await repondre(app, null, feuille);
      await dialog.getByRole('button', { name: 'Enregistrer la page' }).click();
      await expect.poll(() => existsSync(feuille)).toBe(true);
    });

    const remplir = (use: Parameters<typeof telephone>[3]) => telephone(dir, feuille, notes, use);
    await test.step('elle se remplit, se garde et se rouvre', async () => {
      await remplir(async (tel) => {
        await expect(tel.getByRole('heading', { name: 'Journal de chantier' })).toBeVisible();
        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(tel.locator('#summary')).toContainText('Rien n’est encore noté');
        await tel.getByRole('button', { name: 'Noter aujourd’hui' }).click();
        const jour = tel.locator('.card').first();
        await expect(jour.getByLabel('Date', { exact: true })).toHaveValue(today);
        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(jour.getByText('Rien n’est noté pour cette journée')).toBeVisible();

        await jour.getByLabel('Météo du matin').selectOption('Pluie');
        await expect(jour.getByText('Rien n’est noté pour cette journée')).toBeVisible();
        await jour.getByLabel('Température la plus basse (°C)').fill('-2');
        await jour.getByLabel('Température la plus haute (°C)').fill('99');
        // Les entreprises de la dernière journée du projet, sans leurs nombres.
        await jour.getByRole('button', { name: 'Reprendre les entreprises de la dernière fois' }).click();
        await expect(jour.getByLabel('Entreprise 2', { exact: true })).toHaveValue('Électricité');
        await expect(jour.getByLabel('Personnes : Maçonnerie')).toBeFocused();
        await jour.getByLabel('Personnes : Maçonnerie').fill('4');
        await jour.getByLabel('Travaux du jour').fill('Coulage de la dalle');
        await jour.getByLabel('Livraisons').fill('8 h 30, sable\nCiment, 20 sacs');
        await jour.getByLabel('Choisir des photos de cette journée').setInputFiles(photo);
        await expect(jour.getByRole('img', { name: 'Photo' })).toBeVisible();
        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(tel.locator('#summary')).toContainText('2 points sont à corriger.');
        await expect(jour.getByText('Au plus 60.')).toBeVisible();
        await expect(jour.getByText('Écrivez le nombre de personnes')).toBeVisible();
        await tientEtSeLit(tel);
        await jour.getByLabel('Température la plus haute (°C)').fill('4,5');
        await jour.getByLabel('Personnes : Électricité').fill('0');

        // Une seconde journée : hier, proposé d'office. La première se replie.
        await tel.getByRole('button', { name: 'Ajouter une autre journée' }).click();
        const hier = tel.locator('.card').nth(1);
        await expect(hier.getByLabel('Date', { exact: true })).toHaveValue(yesterday);
        await expect(jour.getByLabel('Travaux du jour')).toBeHidden();
        await hier.getByLabel('Date', { exact: true }).fill(today);
        await hier.getByLabel('Travaux du jour').fill('Ferraillage');
        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(hier.getByText('Cette page a déjà une journée à cette date')).toBeVisible();
        await hier.getByLabel('Date', { exact: true }).fill(yesterday);
        await hier.getByLabel('Météo du matin').selectOption('Pluie');
        await hier.getByLabel('Entreprise 1', { exact: true }).fill('Peinture');
        await hier.getByLabel('Personnes : Peinture').fill('2');
        await hier.getByRole('button', { name: 'Ajouter une entreprise' }).click();
        await expect(hier.getByLabel('Entreprise 2', { exact: true })).toBeFocused();
        await hier.getByRole('button', { name: 'Retirer : ligne 2' }).click();
        await expect(hier.getByLabel('Entreprise 2', { exact: true })).toHaveCount(0);
        await expect(tel.locator('#state')).toHaveText('Gardé sur ce téléphone.');

        // L'appareil photo a fait fermer la page : tout est encore là, la dernière journée dépliée.
        await tel.reload();
        await expect(tel.locator('#kept')).toBeVisible();
        await expect(jour.getByLabel('Travaux du jour')).toHaveValue('Coulage de la dalle');
        await expect(jour.getByLabel('Travaux du jour')).toBeVisible();
        await expect(jour.getByLabel('Personnes : Électricité')).toHaveValue('0');
        await expect(jour.getByRole('img', { name: 'Photo' })).toBeVisible();
        await expect(hier.getByLabel('Travaux du jour')).toBeHidden();
        await tientEtSeLit(tel);
        await tel.evaluate('window.scrollTo(0, 0)');
        await tel.screenshot({ path: 'test-results/screens/d1560-02-telephone.png' });
        await jour.getByLabel('Travaux du jour').evaluate((x) => x.scrollIntoView({ block: 'start' }));
        await tel.screenshot({ path: 'test-results/screens/d1560-03-telephone-suite.png' });

        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(tel.getByRole('heading', { name: 'Dernière étape : rapportez le fichier' })).toBeFocused();
        await expect.poll(() => existsSync(notes)).toBe(true);
        await tientEtSeLit(tel);

        // Tout effacer, puis reprendre le fichier.
        await tel.getByRole('button', { name: 'Continuer mes notes' }).click();
        await tel.getByText('Reprendre ou effacer', { exact: true }).click();
        await tel.getByRole('button', { name: 'Tout effacer' }).click();
        await tel.getByRole('button', { name: 'Toucher encore pour tout effacer' }).click();
        await expect(tel.locator('.card')).toHaveCount(0);
        await tel.getByLabel('Reprendre un fichier').setInputFiles(notes);
        await expect(tel.locator('.card')).toHaveCount(2);
        await expect(jour.getByRole('img', { name: 'Photo' })).toBeVisible();
        await expect(tel.locator('#state')).toHaveText('Gardé sur ce téléphone.');
      });
    });

    await test.step('les journées se relisent, puis entrent', async () => {
      await repondre(app, notes, null);
      await dialog.getByRole('button', { name: 'Reprendre les notes…' }).click();
      await expect(dialog.getByRole('heading', { name: 'Relire le journal du téléphone' })).toBeVisible();
      await expect(dialog.locator(`[data-noted="${today}"]`)).toContainText('Journée à créer.');
      await expect(dialog.locator(`[data-noted="${today}"]`)).toContainText('1 photo');
      await expect(dialog.locator(`[data-noted="${yesterday}"]`)).toContainText('Météo du matin : Pluie sur le téléphone, Nuages dans le projet.');
      await shot(page, 'd1560-04-relire');
      await lisibleClairEtSombre(page, 'Relire le journal du téléphone');
      expect(await journees()).toHaveLength(1);
      await dialog.getByRole('button', { name: 'Ajouter au projet' }).click();
      await expect(dialog.getByRole('status')).toContainText(`1 journée créée (${formatDateFr(today)}), 1 journée complétée (${formatDateFr(yesterday)}), 1 photo ajoutée.`);
      await shot(page, 'd1560-05-fini');
      await dialog.getByRole('button', { name: 'Terminer' }).click();
      const [a, b] = [today, yesterday].map((d) => page.locator(`[data-day="${d}"]`));
      await expect(a!).toContainText('1 photo');
      await expect(b!).toContainText('6 personnes');
      const all = await journees();
      expect(all).toHaveLength(2);
      const made = all.find((d) => d.fields.jour === today)!;
      expect(made).toMatchObject({ title: siteDayTitle(today), fields: { meteo_matin: 'pluie', temperature_basse: -2, temperature_haute: 4.5, effectifs: 'Maçonnerie : 4\nÉlectricité : 0', livraisons: '8 h 30, sable\nCiment, 20 sacs' } });
      expect(fileLinks(made.fields.photos)).toHaveLength(1);
      expect(all.find((d) => d.fields.jour === yesterday)!.fields).toMatchObject({ meteo_matin: 'nuages', effectifs: 'Maçonnerie : 3\nÉlectricité : 1\nPeinture : 2', travaux: 'Coffrage\nFerraillage' });
      await shot(page, 'd1560-06-journal');
    });

    await test.step('la même page, continuée : seul le nouveau entre', async () => {
      rmSync(notes);
      await remplir(async (tel) => {
        await expect(tel.locator('#kept')).toBeVisible();
        const jour = tel.locator('.card').first();
        await jour.getByLabel('Incidents').fill('Vitre cassée');
        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect.poll(() => existsSync(notes)).toBe(true);
        await expect(tel.locator('#done')).toBeVisible();
      });
      await page.getByRole('button', { name: 'Noter avec un téléphone…' }).click();
      await dialog.getByRole('button', { name: 'Reprendre les notes…' }).click();
      const relu = dialog.locator(`[data-noted="${today}"]`);
      await expect(relu).toContainText('Vitre cassée');
      await expect(relu).not.toContainText('Coulage');
      await dialog.getByRole('button', { name: 'Ajouter au projet' }).click();
      await expect(dialog.getByRole('status')).toContainText('Aucune journée créée, 1 journée complétée');
      await dialog.getByRole('button', { name: 'Terminer' }).click();
      expect(await journees()).toHaveLength(2);
      await expect(page.locator(`[data-day="${today}"]`)).toContainText('Vitre cassée');
    });
  } finally {
    await app.close();
  }
});
