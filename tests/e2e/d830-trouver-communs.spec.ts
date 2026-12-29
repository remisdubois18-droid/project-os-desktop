/**
 * D-830 et D-831 (UC-16, UC-18) sur le produit construit : un fournisseur, une salle retirée et un déroulé se trouvent par « Rechercher ou demander »
 * et s'ouvrent à leur place, même page déjà affichée et filtrée.
 */
import { expect, test } from '@playwright/test';
import type { Runsheet } from '../../src/core/runsheets/model';
import { launch, sandbox, shot } from './app';
import { decrire, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets, reposer } from './helpers/guide-exemple';
import { appelPont } from './helpers/pont';

test('fournisseur, salle et déroulé trouvés puis ouverts', async () => {
  test.setTimeout(150_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    const vide = { otherNames: [], email: '', address: '', notes: '' };
    for (let n = 0; n < 60; n++) await appelPont(page, 'suppliers.add', { ...vide, name: `Fournisseur ${String(n).padStart(2, '0')}`, contact: '', phone: '' });
    await appelPont(page, 'suppliers.add', { ...vide, name: 'Zénith Énergie', contact: 'Inès Petit', phone: '01 23 45 67 89' });
    for (let n = 0; n < 30; n++) await appelPont(page, 'bookings.addThing', { name: `Bureau ${n}`, kind: 'room', place: '', count: 1, notes: '' });
    const { id: salle } = await appelPont<{ id: string }>(page, 'bookings.addThing', { name: 'Salle Zénith', kind: 'room', place: '1er étage', count: 1, notes: '' });
    await appelPont(page, 'bookings.retireThing', { id: salle, retired: true });
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Messagerie', methodKey: 'builtin.simple', fields: {} })).id;
    const { id } = await appelPont<Runsheet>(page, 'runsheet.create', { projectId, title: 'Bascule Zénith', startAt: '2027-01-12T20:00:00.000Z' });
    await appelPont(page, 'runsheet.addStep', { id, track: 'main', kind: 'step', title: 'Couper les accès', offsetMin: 0, durationMin: 10 });
    await page.reload();

    const dialogue = page.getByRole('dialog', { name: 'Rechercher ou demander' });
    const chercher = async (texte: string) => {
      await page.keyboard.press('Control+k');
      await dialogue.getByRole('combobox').fill(texte);
    };
    const groupe = (nom: string) => dialogue.getByRole('group', { name: nom, exact: true });

    // Les trois familles, coordonnées lisibles sans ouvrir ; clair et sombre mesurés.
    await rubrique(page, 'Fournisseurs et marchés');
    await chercher('zénith');
    await expect(groupe('Fournisseurs').getByRole('option')).toContainText('Inès Petit · 01 23 45 67 89');
    await expect(groupe('Déroulés').getByRole('option')).toContainText('En préparation · début prévu le');
    await expect(groupe('Salles et matériel')).toHaveCount(0);
    for (const theme of ['dark', 'light']) {
      await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
      await reposer(page);
      const { violations } = await mesurerAccessibilite(page);
      expect(violations, decrire(violations)).toEqual([]);
      await shot(page, `d830-recherche-${theme}`);
    }

    // Page déjà affichée, sur « Marchés », et fiche au-delà de la première tranche. Deux fois de suite.
    const fiche = page.getByRole('dialog', { name: 'Modifier « Zénith Énergie »' });
    await groupe('Fournisseurs').getByRole('option').click();
    await expect(fiche.getByLabel('Téléphone (facultatif)')).toHaveValue('01 23 45 67 89');
    await page.keyboard.press('Escape');
    await expect(fiche).toHaveCount(0);
    const lien = page.getByRole('table', { name: 'Annuaire des fournisseurs' }).getByRole('button', { name: 'Zénith Énergie', exact: true });
    await expect(lien).toBeFocused();
    await page.getByRole('searchbox', { name: 'Rechercher' }).fill('fournisseur 01');
    await expect(lien).toHaveCount(0);
    await chercher('zénith');
    await groupe('Fournisseurs').getByRole('option').click();
    await expect(fiche).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lien).toBeInViewport();

    // Une salle retirée : cherchée avec les éléments archivés, montrée malgré le filtre de la page.
    await rubrique(page, 'Matériel et salles');
    await page.getByRole('searchbox', { name: 'Rechercher' }).fill('bureau 1');
    await chercher('salle zénith');
    await dialogue.getByText('Plus de critères').click();
    await dialogue.getByLabel('Chercher aussi dans les éléments archivés et les projets clôturés').check();
    await expect(groupe('Salles et matériel').getByRole('option')).toContainText('Retiré de la liste');
    await groupe('Salles et matériel').getByRole('option').click();
    const ligne = page.locator('.bookings-plan tr.is-found');
    await expect(ligne).toContainText('Salle Zénith');
    await expect(ligne.getByRole('button', { name: 'Gestes de « Salle Zénith »' })).toBeFocused();
    await expect(ligne).toBeInViewport();
    await shot(page, 'd831-salle');

    // Un déroulé, par une étape ; depuis un autre projet, puis de nouveau depuis la liste.
    await ouvrirProjet(page, 'Messagerie');
    const deroule = page.getByTestId('runsheets');
    for (let fois = 0; fois < 2; fois++) {
      await chercher('couper les accès');
      await groupe('Déroulés').getByRole('option').click();
      await expect(deroule.getByText('Couper les accès').first()).toBeVisible();
      await deroule.getByRole('button', { name: 'Tous les déroulés' }).click();
      await expect(deroule.getByText('Couper les accès')).toHaveCount(0);
    }
  } finally {
    await app.close();
  }
});
