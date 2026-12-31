/**
 * D-1406 (UC-16) sur le produit construit : la liste d'accueil est écrite par l'application, ouverte à la taille d'un téléphone sans réseau ni Project
 * OS, tenue à la porte par deux pages à la fois, et ses arrivées reviennent dans le projet. Un vrai téléphone n'est pas essayé ici.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Item } from '../../src/core/contracts/entities';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { repondre, telephone, tientEtSeLit } from './helpers/telephone';

test('accueil au téléphone : cocher, compter, ajouter une personne, puis reprendre les arrivées', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const [liste, arrivees] = [join(dir, 'accueil.html'), join(dir, 'arrivees.posaccueil')];
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    const definition = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition;
    await appelPont(page, 'methods.importDefinition', { definition });
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Portes ouvertes', methodKey: 'pret.evenement', fields: {} });
    const invite = async (nom: string, fields: Record<string, unknown>, vient: boolean) => {
      const i = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'invite', title: 'Invitation', fields: { nom, ...fields } });
      return vient ? appelPont<Item>(page, 'items.transition', { id: i.id, rev: i.rev, to: 'vient' }) : i;
    };
    const alix = await invite('Alix Martin', { organisation: 'Atelier du Lac', accompagnants: 3, courriel: 'alix@exemple.test' }, true);
    await invite('Bo Lambert', { organisation: 'Une organisation au nom très long, qui passe à la ligne sur un petit écran' }, true);
    const cam = await invite('Cam Petit', {}, false);
    await page.reload();
    await ouvrirProjet(page, 'Portes ouvertes');
    await ongletProjet(page, 'Invités et programme', { exact: true });
    await page.getByRole('tab', { name: 'Accueil (0 sur 5)' }).click();
    const dialog = page.getByRole('dialog');

    await test.step('la page s’enregistre', async () => {
      await page.getByRole('button', { name: 'Accueil au téléphone…' }).click();
      await lisibleClairEtSombre(page, 'Accueil au téléphone');
      await shot(page, 'd1406-preparer');
      await repondre(app, null, liste);
      await dialog.getByRole('button', { name: 'Enregistrer la page' }).click();
      await expect.poll(() => existsSync(liste)).toBe(true);
      expect(readFileSync(liste, 'utf8')).not.toContain('exemple.test');
    });

    await test.step('elle se tient à la porte, sur deux écrans', async () => {
      await telephone(dir, liste, arrivees, async (tel, another) => {
        await expect(tel.locator('#blocked')).toBeHidden();
        await expect(tel.locator('#total')).toHaveText('Arrivées : 0 sur 5 personnes');
        await tel.getByRole('button', { name: 'Enregistrer les arrivées' }).click();
        await expect(tel.locator('#summary')).toContainText('Aucune arrivée n’est encore notée');

        // Une recherche sans accent ni majuscule, puis la coche : quatre personnes, dont trois accompagnants ; il n'en est venu que deux.
        await tel.getByLabel('Chercher un nom').fill('ALIX');
        await expect(tel.locator('.guest:visible')).toHaveCount(1);
        await tel.getByRole('checkbox', { name: /Alix Martin/ }).check();
        await expect(tel.locator('#total')).toHaveText('Arrivées : 4 sur 5 personnes');
        await tel.getByLabel('Accompagnants : Alix Martin').fill('2');
        await expect(tel.locator('#total')).toHaveText('Arrivées : 3 sur 4 personnes');
        await tel.getByLabel('Chercher un nom').fill('personne');
        await expect(tel.locator('#nobody')).toBeVisible();
        await tel.getByLabel('Chercher un nom').press('Enter');
        await expect(tel.locator('#form')).toBeVisible();
        await tel.getByLabel('Chercher un nom').fill('');

        await tel.getByRole('button', { name: 'Noter son arrivée' }).click();
        await expect(tel.locator('#new-error')).toBeVisible();
        await tel.getByLabel('Nom', { exact: true }).fill('Eli <b>Roux</b>');
        await tel.getByLabel('Organisation', { exact: true }).fill('Association');
        await tel.getByLabel('Personnes qui l’accompagnent').fill('1');
        await tel.getByRole('button', { name: 'Noter son arrivée' }).click();
        await expect(tel.locator('#extra')).toContainText('Eli <b>Roux</b>');
        await expect(tel.locator('#total')).toHaveText('Arrivées : 5 sur 6 personnes');
        await expect(tel.locator('#state')).toHaveText('Gardé sur ce téléphone.');
        await tientEtSeLit(tel);
        await tel.evaluate('window.scrollTo(0, 0)');
        await tel.screenshot({ path: test.info().outputPath('telephone.png') });

        // La même page ouverte une seconde fois : elle retrouve tout, et ce qu'elle note revient sur la première.
        const second = await another();
        await expect(second.locator('#total')).toHaveText('Arrivées : 5 sur 6 personnes');
        await second.getByRole('checkbox', { name: /Cam Petit/ }).check();
        await expect(second.locator('#state')).toHaveText('Gardé sur ce téléphone.');
        await second.close();
        await tel.evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
        await expect(tel.getByRole('checkbox', { name: /Cam Petit/ })).toBeChecked();
        await expect(tel.locator('#total')).toHaveText('Arrivées : 6 sur 7 personnes');

        await tel.getByLabel('Cacher les personnes arrivées').check();
        await expect(tel.locator('.guest:visible')).toHaveCount(1);
        await tel.getByRole('button', { name: 'Enregistrer les arrivées' }).click();
        await expect.poll(() => existsSync(arrivees)).toBe(true);
        await expect(tel.locator('#done-title')).toBeFocused();
        await expect(tel.locator('#file-name')).toContainText('Accueil - Portes ouvertes');
        await tientEtSeLit(tel);

        // Tout effacer se confirme en deux touches ; le fichier, repris, ramène les arrivées.
        await tel.getByRole('button', { name: 'Continuer l’accueil' }).click();
        await tel.getByLabel('Cacher les personnes arrivées').uncheck();
        await tel.getByText('Reprendre ou effacer', { exact: true }).click();
        await tel.getByRole('button', { name: 'Tout effacer' }).click();
        await expect(tel.locator('#total')).toHaveText('Arrivées : 6 sur 7 personnes');
        await tel.getByRole('button', { name: 'Toucher encore pour tout effacer' }).click();
        await expect(tel.locator('#total')).toHaveText('Arrivées : 0 sur 5 personnes');
        await tel.locator('#resume').setInputFiles(arrivees);
        await expect(tel.locator('#total')).toHaveText('Arrivées : 6 sur 7 personnes');
      });
    });

    await test.step('les arrivées reviennent, relues d’abord', async () => {
      await repondre(app, arrivees, null);
      await dialog.getByRole('button', { name: 'Reprendre les arrivées…' }).click();
      await expect(dialog).toContainText('2 invités arrivés');
      await expect(dialog).toContainText('Alix Martin : 2 personnes au lieu de 3');
      await expect(dialog.getByRole('checkbox', { name: /Eli <b>Roux<\/b>, Association/ })).toBeChecked();
      await shot(page, 'd1406-relire');
      await lisibleClairEtSombre(page, 'Relire les arrivées');
      await dialog.getByRole('button', { name: 'Noter ces arrivées' }).click();
      await expect(dialog.getByRole('status')).toContainText('2 arrivées notées, 1 invité ajouté');
      // D-1522 : supprimer le fichier laisserait la saisie dans le navigateur du téléphone.
      await expect(dialog).toContainText('touchez « Tout effacer », puis supprimez les fichiers');
      await shot(page, 'd1406-note');
      await dialog.getByRole('button', { name: 'Terminer' }).click();
      await expect(page.getByRole('tab', { name: 'Accueil (6 sur 7)' })).toBeVisible();
      expect((await appelPont<Item>(page, 'items.get', { id: alix.id })).fields).toMatchObject({ arrivee: true, accompagnants: 2 });
      expect((await appelPont<Item>(page, 'items.get', { id: cam.id })).fields.arrivee).toBe(true);
    });

    await test.step('le nombre d’accompagnants se corrige aussi dans l’application', async () => {
      const count = page.getByLabel('Accompagnants : Bo Lambert');
      await count.fill('4');
      await count.press('Enter');
      await expect(page.getByRole('tab', { name: 'Accueil (6 sur 11)' })).toBeVisible();
      await count.fill('');
      await count.blur();
      await expect(count).toHaveValue('4');
    });
  } finally {
    await app.close();
  }
});
