/**
 * stu-T7 — Éléments de départ (Q-STU-4, UC-04). Au Studio, une copie de « Scrum : itérations courtes » montre ses éléments
 * de départ et en reçoit un de plus ; publiée, elle propose à la création d'un projet une étape « Éléments de départ » :
 * élément décoché par défaut non créé, élément décoché par la personne non créé, date de réunion demandée, éléments créés
 * dans le projet ; une date manquante est signalée sans rien envoyer ; Échap après modification demande confirmation. Une
 * étape passée ne crée rien. Une méthode sans éléments de départ garde un assistant en deux étapes.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

async function titles(page: Page, projectName: string): Promise<string[]> {
  return page.evaluate(async (name) => {
    const api = (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown): Promise<{ ok: boolean; data?: unknown }> } }).projectOs;
    const projects = (await api.invoke('projects.list', {})).data as { id: string; name: string }[];
    const project = projects.find((p) => p.name === name)!;
    const items = (await api.invoke('items.list', { projectId: project.id })).data as { title: string }[];
    return items.map((i) => i.title).sort();
  }, projectName);
}

test('éléments de départ : édités au Studio, proposés et décochables à la création d’un projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Départ');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Départ'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Départ');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const dialog = page.getByRole('dialog');

  // Méthode sans éléments de départ : assistant inchangé, deux étapes.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await expect(page.getByTestId('wizard-step')).toHaveText('Étape 1 sur 2');
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Studio : Scrum ajouté puis copié ; ses éléments de départ sont éditables ; un élément ajouté.
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await dialog.getByRole('button', { name: 'Ajouter à l’espace « Scrum : itérations courtes »' }).first().click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await page.getByRole('button', { name: 'Copier « Scrum : itérations courtes » v1.0.0' }).click();
  await expect(dialog.getByLabel('Nom de la méthode')).toHaveValue('Scrum : itérations courtes (copie)');
  await dialog.getByLabel('Nom de la méthode').fill('Scrum maison');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('tab', { name: 'Modules' }).click();
  const starters = page.getByRole('list', { name: 'Éléments de départ de la méthode' });
  await expect(starters.locator('[data-starter-item]')).toHaveCount(5);
  await page.getByLabel('Type du nouvel élément de départ').selectOption({ label: 'Tâche' });
  await page.getByLabel('Titre du nouvel élément de départ').fill('Préparer l’environnement de travail');
  await page.getByRole('button', { name: 'Ajouter l’élément de départ' }).click();
  await expect(starters.locator('[data-starter-item]')).toHaveCount(6);
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Création d'un projet : étape 3 « Éléments de départ ».
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Scrum maison/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByTestId('wizard-step')).toHaveText('Étape 2 sur 3');
  await page.getByLabel('Nom du projet').fill('Portail des familles');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTestId('wizard-step')).toHaveText('Étape 3 sur 3');
  const list = dialog.getByRole('list', { name: 'Éléments de départ' });
  await expect(list.locator('[data-starter]')).toHaveCount(6);
  await expect(list.locator('[data-starter="premier_carnet"] input[type="checkbox"]')).not.toBeChecked();
  await list.locator('[data-starter="definition_termine"] input[type="checkbox"]').uncheck();
  // Date de la réunion manquante : rien n'est envoyé, le champ est signalé.
  await dialog.getByRole('button', { name: 'Créer les éléments cochés' }).click();
  const date = list.locator('[data-starter="planification"]').getByLabel(/^Date — Planification du sprint 1/);
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(list.locator('[data-starter="planification"]')).toContainText('Obligatoire.');
  expect(await titles(page, 'Portail des familles')).toEqual([]);
  // Échap après une modification : confirmation demandée ; refusée, l'étape reste ouverte.
  await page.keyboard.press('Escape');
  const quitter = page.getByRole('dialog', { name: 'Quitter sans créer les éléments de départ ?' });
  await quitter.getByRole('button', { name: 'Rester ici' }).click();
  await expect(quitter).toBeHidden();
  await expect(page.getByTestId('wizard-step')).toHaveText('Étape 3 sur 3');
  await date.fill('2026-11-09');
  await dialog.getByRole('button', { name: 'Créer les éléments cochés' }).click();
  await expect(dialog).toBeHidden();
  expect(await titles(page, 'Portail des familles')).toEqual(
    ['Planification du sprint 1', 'Préparer l’environnement de travail', 'Rédiger la vision du produit', 'Sprint 1'].sort(),
  );

  // Étape passée : le projet existe, sans aucun élément.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Scrum maison/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet sans départ');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await dialog.getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(dialog).toBeHidden();
  expect(await titles(page, 'Projet sans départ')).toEqual([]);
  await app.close();
});
