/**
 * SM-33 (D-132 (2), D-145) — durées d'étape en jours de travail, de bout en bout (application réelle) : choix de l'unité au Studio, publication,
 * projet créé sur la version, date proposée en jours de travail avec son calcul dit en clair, jamais écrite d'office ; une méthode sans réglage
 * reste en jours du calendrier.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { addWorkdays } from '../../src/core/domain/workdays';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

test('choisir « jours de travail » au Studio : la date proposée compte les jours de travail, sans rien écrire', async () => {
  const s = sandbox();
  const { page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Durées');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Durées'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Durées');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: /^Copier «\sMéthode par phases\s» v/ }).last().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Étapes' }).click();

  // Choix de l'unité (fiche « Durées des étapes ») : « jours du calendrier » d'office, clavier compris ; la durée de chaque étape est dans la fiche de l'étape.
  const liste = page.getByRole('navigation', { name: 'Étapes et réglages communs' });
  await liste.getByRole('button', { name: 'Durées des étapes' }).click();
  const unit = page.getByLabel('Les durées des étapes se comptent en');
  await expect(unit).toHaveValue('calendar');
  await liste.getByRole('button', { name: /^1\./ }).click();
  await expect(page.getByLabel('Durée indicative de l’étape 1 (jours, facultatif)')).toBeVisible();
  await liste.getByRole('button', { name: 'Durées des étapes' }).click();
  await unit.selectOption('work');
  await liste.getByRole('button', { name: /^1\./ }).click();
  await expect(page.getByLabel('Durée indicative de l’étape 1 (jours de travail, facultatif)')).toBeVisible();
  await page.getByLabel('Durée indicative de l’étape 1 (jours de travail, facultatif)').fill('20');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  // Aucun mot technique dans l'écran des étapes (le reste de la page n'est pas de ce lot).
  expect(await page.locator('#studio-phases').innerText()).not.toMatch(/durationUnit|\bwork\b|\bcalendar\b|\(s\)/);
  await shot(page, 'sm33-01-unite');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Projet créé sur cette version : la date proposée compte les jours de travail (calendrier de l'équipe : lundi à vendredi, fériés d'office).
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode par phases \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet en jours de travail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const today = isoToday();
  const cal = calendarFor(null, { team: null, people: [], project: null }, { asOf: today }).calendar;
  const suggested = addWorkdays(cal, today, 20);
  expect(suggested).not.toBe(addDays(today, 20));
  const row = page.locator('tr[data-phase="cadrage"]');
  await expect(row.locator('[data-suggestion="cadrage"]')).toContainText(`Date suggérée par la méthode : ${formatDateFr(suggested)} (20 jours de travail après l’entrée dans l’étape (${formatDateFr(today)}))`);
  // Jamais écrite d'office.
  await expect(page.getByLabel('Date prévue du jalon « Validation du cadrage »')).toHaveValue('');
  await shot(page, 'sm33-02-date-proposee');
  expect(await row.innerText()).not.toMatch(/durationUnit|\bwork\b|\bcalendar\b|\(s\)/);
});
