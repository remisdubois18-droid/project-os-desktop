/**
 * W4-4 (D-222) — les confirmations de gestes sont la fenêtre de l'application (rôle `dialog`, boutons en français), jamais la
 * boîte du système : aucune boîte native n'apparaît (`page.on('dialog')` fait échouer l'essai) ; Échap et « Garder » ne font rien ;
 * le bouton du geste le fait. Application assemblée (Electron réel, Linux, personne devant l'écran).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

/** Une boîte du système serait un défaut : elle est refusée et l'essai échoue à la fin. */
function surveillerBoitesNatives(page: Page): string[] {
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  return natives;
}

async function creerEspace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

async function lire<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('revenir sur une migration : fenêtre de l’application ; Échap et « Garder » ne font rien, le bouton du geste le fait', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const natives = surveillerBoitesNatives(page);
  await creerEspace(page, s.workspaces, 'Confirmations migration');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet ancien');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  await page.getByLabel('Version de la méthode').selectOption('1.0.0');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.0.0.')).toBeVisible();
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner le passage à la version 1.2.0' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Passer à la version 1.2.0' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.2.0.')).toBeVisible();

  await ongletProjet(page, 'Fiche projet');
  const declencheur = page.getByRole('button', { name: 'Annuler le changement de version' });
  await declencheur.click();
  const confirmation = page.getByRole('dialog', { name: 'Annuler le changement de version ?' });
  await expect(confirmation).toContainText('Les éléments reprendront leurs valeurs d’avant ce changement.');
  await expect(confirmation.getByRole('button', { name: 'Garder' })).toBeFocused();
  // Échap : rien n'est fait, le focus revient au déclencheur.
  await page.keyboard.press('Escape');
  await expect(confirmation).toBeHidden();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.2.0.')).toBeVisible();
  await expect(declencheur).toBeFocused();
  // « Garder » : rien n'est fait.
  await declencheur.click();
  await confirmation.getByRole('button', { name: 'Garder' }).click();
  await expect(confirmation).toBeHidden();
  expect((await lire<{ methodVersion: string }[]>(page, 'projects.list'))[0]!.methodVersion).toBe('1.2.0');
  // Le bouton du geste le fait.
  await declencheur.click();
  await confirmation.getByRole('button', { name: 'Annuler le changement de version' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.0.0.')).toBeVisible();
  expect(natives).toEqual([]);
  await app.close();
});

test('supprimer un élément : fenêtre de l’application ; « Garder l’élément » ne supprime rien', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const natives = surveillerBoitesNatives(page);
  await creerEspace(page, s.workspaces, 'Confirmations élément');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: '+ Action' }).click();
  const editeur = page.getByRole('dialog').first();
  await editeur.getByLabel('Titre').fill('À supprimer');
  await editeur.getByLabel('Début').fill(isoToday());
  await editeur.getByRole('button', { name: 'Créer' }).click();
  await expect(editeur).toBeHidden();
  await page.getByRole('button', { name: 'À supprimer' }).click();
  await editeur.getByRole('button', { name: 'Supprimer', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Supprimer cet élément ?' });
  await expect(confirmation.getByRole('button', { name: 'Garder l’élément' })).toBeFocused();
  await confirmation.getByRole('button', { name: 'Garder l’élément' }).click();
  await expect(confirmation).toBeHidden();
  await expect(editeur).toBeVisible();
  const projets = await lire<{ id: string }[]>(page, 'projects.list');
  const lister = () => lire<{ deletedAt?: string | null }[]>(page, 'items.list', { projectId: projets[0]!.id });
  expect((await lister()).filter((i) => !i.deletedAt)).toHaveLength(1);
  await editeur.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await confirmation.getByRole('button', { name: 'Supprimer l’élément' }).click();
  await expect(editeur).toBeHidden();
  expect((await lister()).filter((i) => !i.deletedAt)).toHaveLength(0);
  expect(natives).toEqual([]);
  await app.close();
});

test('Studio : retirer la configuration d’un module et archiver un brouillon, dans la fenêtre de l’application', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const natives = surveillerBoitesNatives(page);
  await creerEspace(page, s.workspaces, 'Confirmations Studio');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode confirmations');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode confirmations v1\.0\.0/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Modules' }).click();
  const finance = page.getByRole('region', { name: 'Module Budget et charge' });
  await finance.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(finance).not.toContainText('Non configuré');
  await finance.getByRole('button', { name: 'Retirer la configuration' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Retirer la configuration du module ?' });
  await expect(confirmation.getByRole('button', { name: 'Garder la configuration' })).toBeFocused();
  await confirmation.getByRole('button', { name: 'Garder la configuration' }).click();
  await expect(finance).not.toContainText('Non configuré'); // refus : la configuration est encore là
  await finance.getByRole('button', { name: 'Retirer la configuration' }).click();
  await confirmation.getByRole('button', { name: 'Retirer la configuration' }).click();
  await expect(finance).toContainText('Non configuré');
  expect(natives).toEqual([]);
  await app.close();
});
